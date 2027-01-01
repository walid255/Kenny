"use strict";
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  /* Length guides for search titles and descriptions */
  for (const el of $$("[data-count]")) {
    const best = Number(el.dataset.count), p = document.createElement("p");
    const say = () => { p.textContent = `${el.value.length} of about ${best} characters`; p.className = el.value.length > best ? "count over" : "count"; };
    el.after(p);
    el.addEventListener("input", say);
    say();
  }

  /* Writing tools */
  for (const bar of $$("[data-md-for]")) {
    const area = document.getElementById(bar.dataset.mdFor);
    const view = $(`[data-preview-for="${bar.dataset.mdFor}"]`);
    bar.hidden = false;
    const put = (text, from, to) => { area.focus(); area.setRangeText(text, from, to, "select"); area.dispatchEvent(new Event("input", { bubbles: true })); };
    const lines = (mark) => {
      const v = area.value, from = v.lastIndexOf("\n", area.selectionStart - 1) + 1;
      const end = v.indexOf("\n", area.selectionEnd), to = end < 0 ? v.length : end;
      put(v.slice(from, to).split("\n").map((l, i) => mark(i) + l).join("\n"), from, to);
    };
    const picked = () => area.value.slice(area.selectionStart, area.selectionEnd);
    const acts = {
      h2: () => lines(() => "## "), list: () => lines(() => "- "), steps: () => lines((i) => `${i + 1}. `),
      bold: () => put(`**${picked() || "bold text"}**`, area.selectionStart, area.selectionEnd),
      link: () => put(`[${picked() || "link text"}](/contacts)`, area.selectionStart, area.selectionEnd),
      preview: async (b) => {
        if (!view.hidden) { view.hidden = true; area.hidden = false; b.textContent = "Preview"; return; }
        const body = new FormData();
        body.set("text", area.value);
        const res = await fetch("/admin/preview", { method: "POST", body });
        if (!res.ok || res.redirected) { window.siteTools.toast("Could not load the preview. Check that you are still signed in."); return; }
        view.innerHTML = await res.text(); // Built by this site's own text converter, which shows raw HTML as plain text.
        view.hidden = false; area.hidden = true; b.textContent = "Keep writing";
      },
    };
    bar.addEventListener("click", (e) => { const b = e.target.closest("[data-md]"); if (b) acts[b.dataset.md](b); });
    area.addEventListener("invalid", () => { view.hidden = true; area.hidden = false; $('[data-md="preview"]', bar).textContent = "Preview"; });
  }

  /* Warn before leaving with unsaved writing */
  for (const form of $$("[data-unsaved]")) {
    let changed = false;
    form.addEventListener("input", () => { changed = true; });
    form.addEventListener("submit", () => { changed = false; });
    addEventListener("beforeunload", (e) => { if (changed) e.preventDefault(); });
  }

  /* Campaign links */
  const utm = $("[data-utm]");
  if (utm) {
    const out = $("[data-utm-out]", utm);
    const clean = (id) => document.getElementById(id).value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const build = () => {
      const u = new URL(document.getElementById("u-page").value, utm.dataset.utm);
      for (const k of ["source", "medium", "campaign"]) { const v = clean(`u-${k}`); if (v) u.searchParams.set(`utm_${k}`, v); }
      out.value = u.toString();
    };
    utm.addEventListener("input", build);
    utm.addEventListener("submit", (e) => e.preventDefault());
    $("[data-utm-copy]", utm).addEventListener("click", async () => window.siteTools.toast((await window.siteTools.copy(out.value)) ? "Copied" : "Could not copy"));
    build();
  }

  /* Photos: shrink in the browser, then send a full and a small copy */
  const photo = $("[data-photo-form]");
  if (photo) {
    const status = $("[data-photo-status]", photo);
    const blob = (canvas, type, q) => new Promise((done) => canvas.toBlob(done, type, q));
    const shrink = async (bitmap, max) => {
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let file = await blob(canvas, "image/webp", 0.78);
      if (file.type !== "image/webp") { // Older Safari cannot write WebP, and JPEG needs a solid background.
        ctx.globalCompositeOperation = "destination-over"; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        file = await blob(canvas, "image/jpeg", 0.8);
      }
      return { file, width: canvas.width, height: canvas.height };
    };
    photo.addEventListener("submit", async (e) => {
      e.preventDefault();
      const button = $("button", photo), file = $("[data-photo-file]", photo).files[0];
      button.disabled = true;
      status.textContent = "Making the photo smaller...";
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        const full = await shrink(bitmap, 1600), small = await shrink(bitmap, 800);
        const body = new FormData();
        body.set("alt", $("#alt", photo).value); body.set("full", full.file, "full"); body.set("small", small.file, "small");
        body.set("width", full.width); body.set("height", full.height);
        status.textContent = "Saving...";
        const res = await fetch("/admin/photos", { method: "POST", body });
        if (res.redirected) throw new Error("You have been signed out. Sign in and try again.");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        location.assign("/admin/photos?done=saved");
      } catch (err) {
        status.textContent = err instanceof DOMException ? "This photo could not be opened. Save it as a JPEG and try again." : err.message;
        button.disabled = false;
      }
    });
  }
})();
