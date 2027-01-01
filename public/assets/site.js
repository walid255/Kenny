"use strict";
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* Private browsing can refuse storage. */ } },
    drop(k) { try { localStorage.removeItem(k); } catch { /* Same. */ } },
  };

  let toastTimer;
  const toast = (text) => {
    const el = $("[data-toast]");
    if (!el) return;
    el.textContent = text;
    requestAnimationFrame(() => el.classList.add("on"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("on"), 2500);
  };

  /* Light or dark display */
  const themeButton = $("[data-theme-toggle]");
  if (themeButton) {
    const root = document.documentElement;
    const label = () => themeButton.setAttribute("aria-label", root.dataset.theme === "dark" ? "Use light display" : "Use dark display");
    label();
    themeButton.hidden = false;
    themeButton.addEventListener("click", () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      store.set("theme", root.dataset.theme);
      label();
    });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
      if (!store.get("theme")) { root.dataset.theme = e.matches ? "dark" : "light"; label(); }
    });
  }

  /* Copy buttons */
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
  };
  for (const b of $$("[data-copy]")) {
    b.hidden = false;
    b.addEventListener("click", async () => toast((await copy(b.dataset.copy)) ? "Copied" : "Could not copy. Select the text and copy it instead."));
  }

  /* Show and hide passwords */
  for (const b of $$("[data-reveal]")) {
    const input = document.getElementById(b.dataset.reveal);
    b.hidden = false;
    b.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      b.setAttribute("aria-pressed", String(show));
      $("span", b).textContent = show ? "Hide" : "Show";
    });
  }

  /* Ask before anything that cannot be undone */
  const box = $("[data-confirm-box]");
  if (box) {
    let waiting = null;
    document.addEventListener("submit", (e) => {
      const form = e.target;
      if (!form.dataset.confirm || form === waiting) return;
      e.preventDefault();
      $("h2", box).textContent = form.dataset.confirm;
      $("p", box).textContent = form.dataset.confirmText;
      $("[data-yes]", box).textContent = form.dataset.confirmYes;
      box.showModal();
      $("[data-no]", box).focus();
      $("[data-yes]", box).onclick = () => { waiting = form; box.close(); form.requestSubmit(); };
    });
    $("[data-no]", box).addEventListener("click", () => box.close());
  }

  /* Back to top */
  const up = $("[data-to-top]");
  if (up) {
    const check = () => { up.hidden = scrollY < 700; };
    addEventListener("scroll", check, { passive: true });
    check();
    up.addEventListener("click", (e) => { e.preventDefault(); scrollTo({ top: 0 }); $(".brand")?.focus({ preventScroll: true }); });
  }

  /* Search box */
  const searchBox = $("[data-search]");
  const opener = $("[data-open-search]");
  if (searchBox && opener) {
    const input = $("input", searchBox), out = $("[data-results]", searchBox);
    opener.addEventListener("click", (e) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); searchBox.showModal(); input.select(); });
    $("[data-close]", searchBox).addEventListener("click", () => searchBox.close());
    searchBox.addEventListener("click", (e) => { if (e.target === searchBox || e.target.closest("[data-results] a")) searchBox.close(); });
    let timer, latest = 0;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value.trim(), turn = ++latest;
      if (q.length < 2) { out.replaceChildren(); return; }
      timer = setTimeout(async () => {
        try {
          const hits = await (await fetch(`/api/search?q=${encodeURIComponent(q)}`)).json();
          if (turn !== latest) return;
          if (!hits.length) { const p = document.createElement("p"); p.textContent = searchBox.dataset.none; out.replaceChildren(p); return; }
          const ul = document.createElement("ul");
          for (const h of hits) {
            const li = document.createElement("li"), a = document.createElement("a"), s = document.createElement("span");
            a.href = h.path; a.textContent = h.title; s.textContent = h.text; a.append(s); li.append(a); ul.append(li);
          }
          out.replaceChildren(ul);
        } catch { out.replaceChildren(); }
      }, 220);
    });
  }

  /* FAQ: links to one question open it */
  const openTarget = () => {
    const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el instanceof HTMLDetailsElement) { el.open = true; el.scrollIntoView(); }
  };
  openTarget();
  addEventListener("hashchange", openTarget);
  for (const p of $$(".pop")) p.addEventListener("click", (e) => { if (e.target.closest("a")) p.hidePopover(); });
  const all = $("[data-open-all]");
  if (all) {
    const items = $$(".faqs details");
    all.hidden = false;
    all.addEventListener("click", () => {
      const open = items.some((d) => !d.open);
      for (const d of items) d.open = open;
      all.textContent = open ? all.dataset.closeAll : all.dataset.openAll;
    });
  }

  /* Converter */
  const conv = $("[data-converter]");
  const code = $("#conv-code"), amount = $("#conv-amount"), answer = $("[data-answer]");
  const figure = (n, d) => n.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  const work = () => {
    const n = Number(amount.value.replace(/[,\s]/g, ""));
    const side = conv.elements.side.value, opt = code.selectedOptions[0];
    if (!(n > 0) || n > 1e12) { answer.textContent = conv.dataset.empty; return; }
    answer.textContent = side === "buy"
      ? `${figure(n, n % 1 ? 2 : 0)} ${opt.value} ${conv.dataset.about} ${figure(n * opt.dataset.buy, 0)} ${conv.dataset.word}`
      : `${figure(n, n % 1 ? 2 : 0)} ${conv.dataset.word} ${conv.dataset.about} ${figure(n / opt.dataset.sell, 2)} ${opt.value}`;
  };
  if (conv) {
    conv.hidden = false;
    let side = "buy";
    conv.addEventListener("input", () => {
      const next = conv.elements.side.value;
      if (next !== side) { side = next; amount.value = next === "sell" ? "100000" : "100"; }
      work();
    });
    conv.addEventListener("submit", (e) => e.preventDefault());
    work();
  }

  /* Keep the rates current while the page stays open */
  const table = $("[data-rates]");
  if (table) {
    let last = Date.now();
    const num = (n) => n.toLocaleString("en-GB", { minimumFractionDigits: n < 10 ? 4 : 2, maximumFractionDigits: n < 10 ? 4 : 2 });
    const day = (iso, opts) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Dar_es_Salaam", ...opts }).format(new Date(iso));
    const refresh = async () => {
      if (document.hidden || Date.now() - last < 6e5) return;
      last = Date.now();
      try {
        const now = await (await fetch("/api/rates")).json();
        for (const r of now.rates) {
          const row = $(`tr[data-code="${r.code}"]`, table);
          const opt = code && [...code.options].find((o) => o.value === r.code);
          if (opt) { opt.dataset.buy = r.buy; opt.dataset.sell = r.sell; }
          if (!row || (Number(row.dataset.buy) === r.buy && Number(row.dataset.sell) === r.sell)) continue;
          row.dataset.buy = r.buy; row.dataset.sell = r.sell;
          for (const k of ["buy", "sell", "mean"]) { const cell = $(`[data-f="${k}"]`, row); if (cell) cell.textContent = num(r[k]); }
          row.classList.add("changed");
          setTimeout(() => row.classList.remove("changed"), 3000);
        }
        for (const el of $$("[data-trade-date]")) el.textContent = day(now.tradeDate);
        const checked = $("[data-checked]");
        if (checked) { checked.dateTime = now.checkedAt; checked.textContent = day(now.checkedAt, { hour: "2-digit", minute: "2-digit" }); }
        if (conv) work();
      } catch { /* The figures on screen keep their date, so they stay correct. */ }
    };
    setInterval(refresh, 6e4);
    document.addEventListener("visibilitychange", refresh);
  }

  /* Quick tools on the home page */
  for (const box of $$("[data-tabs]")) {
    const tabs = $$("[role=tab]", box);
    const show = (tab) => { for (const t of tabs) {
      const on = t === tab, pane = document.getElementById(t.getAttribute("aria-controls"));
      t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
      pane.hidden = !on; pane.setAttribute("role", "tabpanel"); pane.setAttribute("aria-labelledby", t.id);
    } };
    $("[role=tablist]", box).hidden = false;
    box.classList.add("tabbed");
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => show(t));
      t.addEventListener("keydown", (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const next = tabs[(i + step + tabs.length) % tabs.length];
        show(next); next.focus();
      });
    });
    show(conv ? tabs[0] : tabs[1]);
  }

  /* Installed app, and use without internet */
  if ("serviceWorker" in navigator && !location.pathname.startsWith("/admin")) navigator.serviceWorker.register("/sw.js").catch(() => {});
  const offline = $("[data-offline]");
  if (offline) {
    const check = () => { offline.hidden = navigator.onLine; };
    addEventListener("online", check); addEventListener("offline", check); check();
  }
  const install = $("[data-install]");
  if (install) {
    let ask = null;
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask = e; install.hidden = false; });
    addEventListener("appinstalled", () => { install.hidden = true; });
    install.addEventListener("click", async () => { if (!ask) return; const a = ask; ask = null; install.hidden = true; await a.prompt(); });
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios && !navigator.standalone) $("[data-install-ios]").hidden = false;
  }

  /* Contact form: the plate number matters only for vehicles */
  const topic = $("#topic"), plateField = $("[data-plate-field]");
  if (topic && plateField) {
    const sync = () => { plateField.hidden = !["insurance", "claim"].includes(topic.value); };
    topic.addEventListener("change", sync);
    sync();
  }

  /* Cookie choice, and the campaign name in the link that brought the visitor */
  const notice = $("[data-cookie]");
  const query = new URLSearchParams(location.search);
  const campaign = ["utm_source", "utm_medium", "utm_campaign"].map((k) => query.get(k)).filter(Boolean).join(" / ").slice(0, 190);
  const fill = () => { const from = campaign || (store.get("cookie-choice") === "allow" && store.get("campaign")) || ""; for (const i of $$("[data-source]")) i.value = from; };
  const keep = () => { if (campaign && store.get("cookie-choice") === "allow") store.set("campaign", campaign); };
  if (notice) {
    notice.hidden = !!store.get("cookie-choice");
    for (const b of $$("[data-choice]", notice)) b.addEventListener("click", () => {
      store.set("cookie-choice", b.dataset.choice);
      if (b.dataset.choice === "no") store.drop("campaign");
      keep(); fill();
      notice.hidden = true;
    });
    for (const b of $$("[data-cookie-open]")) { b.hidden = false; b.addEventListener("click", () => { notice.hidden = false; $("button", notice).focus(); }); }
  }
  keep();
  fill();

  window.siteTools = { toast, copy };
})();
