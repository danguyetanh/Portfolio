(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let current = null;                       // which page is showing (declared first so nothing reads it too early)
  const stub = () => document.createElement("div");  // stands in for any section your HTML does not have

  addEventListener("error", e => {
    const im = e.target;
    if (!im || im.tagName !== "IMG") return;
    const exts = (im.dataset.altExt || "").split(" ").filter(Boolean);
    if (exts.length) { const base = im.getAttribute("src").replace(/\.[a-zA-Z0-9]+$/, ""); im.dataset.altExt = exts.slice(1).join(" "); im.src = `${base}.${exts[0]}`; return; }
    console.warn("Image not found:", im.getAttribute("src"), "(check the file name and folder in README.md)");
  }, true);

  /* lining up blur and clear images */
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const ready = img => img.decode ? img.decode().then(() => img) : load(img.src);
  // Figma SVGs can contain <foreignObject>, which stops the browser from reading their pixels
  async function readable(img) {
    if (!/\.svg$/i.test(img.src)) return img;
    try {
      const text = (await (await fetch(img.src)).text()).replace(/<foreignObject[\s\S]*?<\/foreignObject>/g, "");
      return await load(URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })));
    } catch { return img; }
  }
  function shape(img) {
    const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 800 / Math.max(W, H));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(W * k)); cv.height = Math.max(1, Math.round(H * k));
    const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.drawImage(img, 0, 0, cv.width, cv.height);
    const data = cx.getImageData(0, 0, cv.width, cv.height).data;
    let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      if (data[(y * cv.width + x) * 4 + 3] < 128) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    }
    if (x1 <= x0) { x0 = y0 = 0; x1 = cv.width; y1 = cv.height; }
    return { W, H, w: (x1 - x0) / k, h: (y1 - y0) / k, x: (x0 + x1) / 2 / k, y: (y0 + y1) / 2 / k,
             alpha: (u, v) => data[(Math.floor(v * (cv.height - 1)) * cv.width + Math.floor(u * (cv.width - 1))) * 4 + 3] };
  }
  function overlay(base, top, el) {          // position `el` (showing `top`) over `base`
    const s = (base.w / top.w + base.h / top.h) / 2;
    el.style.width  = top.W * s / base.W * 100 + "%";
    el.style.left   = (base.x - top.x * s) / base.W * 100 + "%";
    el.style.top    = (base.y - top.y * s) / base.H * 100 + "%";
  }

  /* ---------- stickers: each one hovers on its own, only over its visible shape ---------- */
  const home = $('.view[data-view="home"]');
  const stickers = $$(".stk").map((el, i) => ({ el, z: (+el.style.zIndex || 0) * 100 + i, shape: null }));
  stickers.sort((p, q) => q.z - p.z);                     // front-most first
  stickers.forEach(st => {
    const a = $(".a", st.el), b = $(".b", st.el);
    ready(a).then(readable).then(img => { st.shape = shape(img); return ready(b); })
            .then(() => overlay(st.shape, shape(b), b))
            .catch(() => console.warn("Could not line up", a.getAttribute("src")));
  });
  let hovered = null;
  const hover = e => {
    const hit = e && stickers.find(st => {
      const r = $(".a", st.el).getBoundingClientRect();
      const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
      return u >= 0 && u <= 1 && v >= 0 && v <= 1 && (!st.shape || st.shape.alpha(u, v) > 60);
    });
    const el = hit ? hit.el : null;
    if (el === hovered) return;
    if (hovered) hovered.classList.remove("hov");
    if (el) el.classList.add("hov");
    hovered = el;
  };
  if (home) {
    home.addEventListener("pointermove", hover);
    home.addEventListener("pointerdown", hover);
    home.addEventListener("pointerleave", () => hover(null));
  }

  /* ---------- landing page: keep the objects between the header and the pink fade ---------- */
  const stage = $(".stage");
  function fitStage() {
    if (!stage) return;
    const items = [...stage.children], W = innerWidth, H = innerHeight;
    const top = Math.min(...items.map(e => e.offsetTop - (e.classList.contains("num") ? e.offsetHeight / 2 : 0)));
    const bottom = Math.max(...items.map(e => e.offsetTop + e.offsetHeight));
    const head = Math.max(H * .15, W * .09), limit = H * .91;      // lowest the objects may reach (bigger = lower)
    const s = Math.min(1, (limit - head) / (bottom - top));
    const y = Math.max(head - s * top, limit - s * bottom);
    stage.style.transform = `translate(${W * (1 - s) / 2}px, ${y}px) scale(${s})`;
  }
  addEventListener("resize", fitStage);
  $$(".stage img").forEach(i => i.addEventListener("load", fitStage));
  fitStage();

  /* ---------- works labels spacing ---------- */
  function fitLabels() {
    $$(".project").forEach(p => {
      const first = $(".panel", p), meta = $(".meta", p);
      if (first && meta && first.offsetWidth > 50) meta.style.width = first.offsetWidth + "px";
    });
  }
  addEventListener("resize", fitLabels);
  $$(".panel img").forEach(i => i.addEventListener("load", fitLabels));
  $$(".panel video").forEach(v => v.addEventListener("loadedmetadata", fitLabels));
  fitLabels();

  /* ---------- works: each project row scrolls sideways on its own ---------- */
  const projects = $("#projects") || stub();
  const rows = $$(".row");
  let drag = null, moved = false;
  rows.forEach(row => row.addEventListener("pointerdown", e => {
    moved = false;
    if (e.pointerType === "mouse") drag = { row, x: e.clientX, left: row.scrollLeft };   // touch scrolls natively
  }));
  addEventListener("pointermove", e => {
    if (!drag) return;
    const d = e.clientX - drag.x;
    if (Math.abs(d) > 4) { moved = true; drag.row.classList.add("drag"); }
    if (moved) drag.row.scrollLeft = drag.left - d;
  });
  addEventListener("pointerup", () => { if (drag) drag.row.classList.remove("drag"); drag = null; });
  let activeRow = rows[0];
  rows.forEach(row => row.addEventListener("pointerenter", () => activeRow = row));
  addEventListener("keydown", e => {
    if (current !== "works") return;
    if (activeRow && (e.key === "ArrowRight" || e.key === "ArrowLeft"))
      activeRow.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * innerWidth * .6, behavior: "smooth" });
    if (e.key === "Escape") { if (lb.classList.contains("open")) closeLb(); else location.hash = "#/works"; }
  });

  /* ---------- full-screen viewer: click a work to see it big ---------- */
  const lb = document.createElement("div");
  lb.className = "lb"; lb.setAttribute("aria-hidden", "true");
  document.body.appendChild(lb);
  const closeLb = () => { lb.classList.remove("open"); lb.setAttribute("aria-hidden", "true"); };
  lb.addEventListener("click", e => { if (!e.target.closest("video")) { closeLb(); lb.innerHTML = ""; } });
  projects.addEventListener("click", e => {
    const p = e.target.closest(".panel");
    if (!p || moved || e.target.closest("a")) return;       // ignore the end of a drag
    lb.innerHTML = "";
    if (p.querySelector("video")) {
      const v = document.createElement("video"); v.src = p.querySelector("video").src;
      v.controls = v.autoplay = v.loop = v.playsInline = true; lb.appendChild(v);
    } else {
      const im = p.querySelector("img"); if (!im) return;
      const big = document.createElement("img"); big.src = im.currentSrc || im.src; big.alt = im.alt; lb.appendChild(big);
    }
    const x = document.createElement("span"); x.className = "x"; x.textContent = "Close"; lb.appendChild(x);
    lb.classList.add("open"); lb.setAttribute("aria-hidden", "false");
  });

  /* ---------- archives: filters and grid / scroll switch ---------- */
  const picked = { cat: "all", year: "all", mode: "grid" };
  $$(".filters button").forEach(btn => btn.addEventListener("click", () => {
    picked[btn.dataset.f] = btn.dataset.v;
    $$(`.filters [data-f="${btn.dataset.f}"]`).forEach(o => o.setAttribute("aria-pressed", String(o === btn)));
    $$(".item").forEach(it => it.hidden =
      !(picked.cat === "all" || it.dataset.cat.split(" ").includes(picked.cat)) ||
      !(picked.year === "all" || it.dataset.year === picked.year));
    $(".grid").classList.toggle("scroll", picked.mode === "scroll");
  }));

    /* ---------- archives: endless moving carousel ---------- */
  const track = $(".archive .grid");
  if (track) {
    const first = $(".item", track);
    const copies = $$(".item", track).map(it => { const c = it.cloneNode(true); c.classList.add("dup"); return track.appendChild(c); });
    let pos = 0, last = 0, pauseUntil = 0;
    const pause = () => pauseUntil = performance.now() + 2000;   // rests 2 seconds after you scroll
    ["pointerdown", "touchstart", "touchmove"].forEach(n => track.addEventListener(n, pause, { passive: true }));
    track.addEventListener("wheel", e => {
      if (document.body.classList.contains("vlayout")) return;     // vertical mode scrolls normally
      pause();
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); track.scrollLeft += e.deltaY; }
      if (track.scrollLeft <= 0) track.scrollLeft += copies[0].offsetLeft - first.offsetLeft;
    }, { passive: false });
    const move = now => {
      const dt = Math.min(now - last, 50), loop = copies[0] ? copies[0].offsetLeft - first.offsetLeft : 0;
      last = now;
      if (current === "archives" && loop > 0) {
        if (Math.abs(track.scrollLeft - pos) > 2) pos = track.scrollLeft;
        if (now > pauseUntil) { pos += dt * .04; if (pos >= loop) pos -= loop; track.scrollLeft = pos; }   // .04 = speed
      }
      requestAnimationFrame(move);
    };
    requestAnimationFrame(move);
  }

    /* ---------- archives: click a picture to see it full screen ---------- */
  $(".archive .grid")?.addEventListener("click", e => {
    const im = e.target.closest(".thumb img");
    if (!im) return;
    lb.innerHTML = "";
    const big = document.createElement("img"); big.src = im.src; big.alt = im.alt;
    const x = document.createElement("span"); x.className = "x"; x.textContent = "Close";
    lb.append(big, x);
    lb.classList.add("open"); lb.setAttribute("aria-hidden", "false");
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && current === "archives") closeLb(); });

    /* ---------- nav hover words: all three use the Archives picture's scale, centred on the typed word ---------- */
  const plays = $$(".nav .play");
  async function fitPlays() {
    const ref = plays.find(p => /archives/i.test(p.src));
    if (!ref) return;
    const info = await Promise.all(plays.map(p => ready(p).then(shape)));
    const link = p => p.parentElement, fs = p => parseFloat(getComputedStyle(link(p)).fontSize);
    const k = link(ref).offsetWidth / fs(ref) / info[plays.indexOf(ref)].w;        // em per picture pixel
    plays.forEach((p, i) => {
      const s = info[i], f = fs(p), mid = link(p).offsetWidth / f / 2;
      p.style.width = s.W * k + "em";
      p.style.left = mid - s.x * k + "em";
      p.style.top = .432 - s.y * k + "em";                                          // .432em = middle of the capital letters
      p.style.translate = "none";
    });
  }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(fitPlays);

    /* ---------- project labels: hover swaps the typed text for assets/play-<text>.png ----------
     File names are the text in lowercase with no spaces or symbols: play-xucxac.png, play-identity.png,
     play-moreinfo.png, play-atozoom.png ... Until a file exists the text just turns pink. */
  const slug = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const labs = $$(".meta .m1, .meta .m2, .meta .more");
  const cache = {};
  const labShape = src => cache[src] || (cache[src] = load(src).then(img => ({ img, s: shape(img) })).catch(() => null));
  const capMid = el => {                                   // middle of the capital letters, measured from the top of the text box, in em
    const cs = getComputedStyle(el), f = parseFloat(cs.fontSize), m = document.createElement("canvas").getContext("2d");
    m.font = `${cs.fontWeight} ${f}px ${cs.fontFamily}`;
    const t = m.measureText("H"), lh = parseFloat(cs.lineHeight) || f * 1.2;
    return ((lh - (t.fontBoundingBoxAscent + t.fontBoundingBoxDescent)) / 2 + t.fontBoundingBoxAscent - t.actualBoundingBoxAscent / 2) / f;
  };
  async function fitLabels2() {
    const found = [];
    for (const el of labs) {
      const hit = await labShape(`assets/play-${slug(el.textContent)}.png`) || await labShape(`assets/play-${slug(el.textContent)}.svg`);
      if (hit) found.push({ el, ...hit });
    }
    if (!found.length) return;
    const ref = found.find(x => /moreinfo/.test(x.img.src)) || found[0];     // everything uses the "More Info!" picture's scale
    const em = el => parseFloat(getComputedStyle(el).fontSize);
    const box = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
    const k = box(ref.el).width / em(ref.el) / ref.s.w * 1.2; 
    found.forEach(({ el, img, s }) => {
      const f = em(el), b = box(el), left = (b.left - el.getBoundingClientRect().left) / f;
      let p = $(".play", el);
      if (!p) { p = img.cloneNode(); p.className = "play"; p.alt = ""; el.appendChild(p); el.classList.add("has-play"); el.setAttribute("aria-label", el.textContent); }
      p.style.width = s.W * k + "em";
      p.style.left = left + b.width / f / 2 - s.x * k + "em";
      p.style.top = capMid(el) - s.y * k + "em";
    });
  }
  labs.forEach(el => el.classList.add("lab"));
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(fitLabels2);
  addEventListener("resize", fitLabels2);

    /* ---------- Works and Archives: horizontal / vertical scroll switch ---------- */
  $$(".vmode").forEach(b => b.addEventListener("click", () => {
    const on = document.body.classList.toggle("vlayout");
    $$(".vmode").forEach(x => x.textContent = on ? "Scroll: Vertical" : "Scroll: Horizontal");
    $$(".row, .archive .grid, .projects").forEach(el => { el.scrollLeft = 0; el.scrollTop = 0; });
    fitLabels();
  }));

  /* ---------- router ---------- */
  const views = Object.fromEntries($$(".view").map(v => [v.dataset.view, v]));
  const info = $("#info") || stub();

  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const [a, b, id] = h.split("/");
    const name = ["about", "archives", "works"].includes(a) ? a : "home";
    const open = name === "works" && b === "info";

    if (name !== current) {
      closeLb(); lb.innerHTML = "";
      Object.entries(views).forEach(([k, v]) => v.classList.toggle("on", k === name));
      if (!views[name] && views.home) views.home.classList.add("on");
      if (name === "works") { projects.scrollTop = 0; rows.forEach(r => r.scrollLeft = 0); }
      if (name === "home") requestAnimationFrame(fitStage);
      if (name === "works") requestAnimationFrame(fitLabels);
      current = name;
    }
    document.body.dataset.page = name;
    $$("[data-nav]").forEach(l => l.classList.toggle("on", l.dataset.nav === name));
    if (views.works) views.works.classList.toggle("info-open", open);
    if (open) $$(".say-wrap", info).forEach(w => w.classList.toggle("show", w.dataset.project === (id || "xucxac")));
    info.classList.toggle("open", open);
    info.setAttribute("aria-hidden", String(!open));
    document.title = name === "home" ? "Angie Ngo" : `${name[0].toUpperCase() + name.slice(1)}, Angie Ngo`;
  }
  addEventListener("hashchange", route);
  route();
})();