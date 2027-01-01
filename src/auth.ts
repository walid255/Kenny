import type { Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Env, User } from "./types.ts";
import { randomId, sha256 } from "./util.ts";

const ITERATIONS = 100_000; // The most that Cloudflare Workers allows for PBKDF2.
const SESSION_DAYS = 7;

const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function derive(password: string, salt: string, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromHex(salt), iterations }, key, 256));
}

export async function hashPassword(password: string) {
  const salt = randomId(16);
  return `pbkdf2$${ITERATIONS}$${salt}$${await derive(password, salt, ITERATIONS)}`;
}

export function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Checked when the email is unknown, so that both cases take the same time.
const DUMMY = `pbkdf2$${ITERATIONS}$${"00".repeat(16)}$${"00".repeat(32)}`;

export async function verifyPassword(password: string, stored: string | null | undefined) {
  const [, iterations, salt, hash] = (stored ?? DUMMY).split("$");
  return sameText(await derive(password, salt, Number(iterations)), hash) && !!stored;
}

export const passwordProblem = (p: string) =>
  p.length < 10 ? "Use at least 10 characters." : p.length > 200 ? "Use 200 characters or fewer." : null;

const cookieName = (c: Context) => (new URL(c.req.url).protocol === "https:" ? "__Host-session" : "session");

export async function startSession(c: Context<any, any, any>, userId: number) {
  const token = randomId(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await (c.env as Env).DB.batch([
    c.env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(new Date().toISOString()),
    c.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)").bind(await sha256(token), userId, expires.toISOString()),
  ]);
  setCookie(c, cookieName(c), token, {
    path: "/", httpOnly: true, sameSite: "Lax", secure: cookieName(c).startsWith("__Host-"), expires,
  });
}

export async function currentUser(c: Context<any, any, any>): Promise<User | null> {
  const token = getCookie(c, cookieName(c));
  if (!token) return null;
  return (c.env as Env).DB.prepare(
    `SELECT u.id, u.email, u.name, u.role, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(await sha256(token), new Date().toISOString()).first<User>();
}

export async function endSession(c: Context<any, any, any>) {
  const token = getCookie(c, cookieName(c));
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  deleteCookie(c, cookieName(c), { path: "/", secure: cookieName(c).startsWith("__Host-") });
}

/** Counts one attempt and says whether this key is still within its limit. */
export async function withinLimit(db: D1Database, key: string, max: number, minutes: number) {
  const now = Date.now();
  const row = await db.prepare(
    `INSERT INTO throttle (key, count, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN throttle.reset_at < ?3 THEN 1 ELSE throttle.count + 1 END,
       reset_at = CASE WHEN throttle.reset_at < ?3 THEN ?2 ELSE throttle.reset_at END
     RETURNING count`,
  ).bind(key, now + minutes * 60_000, now).first<{ count: number }>();
  return (row?.count ?? 1) <= max;
}

export const clientKey = async (c: Context) => (await sha256(`ip:${c.req.header("cf-connecting-ip") ?? "local"}`)).slice(0, 24);
