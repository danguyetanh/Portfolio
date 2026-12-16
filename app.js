(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let current = null;                       // which page is showing (declared first so nothing reads it too early)
  const stub = () => document.createElement("div");  // stands in for any section your HTML does not have

  /* ---------- missing-image helper: tries other file types for the logo, and tells you in the console ---------- */
  addEventListener("error", e => {
    const im = e.target;
    if (!im || im.tagName !== "IMG") return;
    const exts = (im.dataset.altExt || "").split(" ").filter(Boolean);
    if (exts.length) { const base = im.getAttribute("src").replace(/\.[a-zA-Z0-9]+$/, ""); im.dataset.altExt = exts.slice(1).join(" "); im.src = `${base}.${exts[0]}`; return; }
    console.warn("Image not found:", im.getAttribute("src"), "(check the file name and folder in README.md)");
  }, true);

  /* ---------- lining up blur and clear images ----------
     A blurred export has extra empty space around it, which made the clear image look bigger and shifted.
     This finds the visible shape in both files and lays one exactly over the other. */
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

  /* ---------- works gallery ---------- */
  const rail = $("#rail") || stub();
  // vertical wheel scrolls sideways, smoothly
  let target = 0, raf = 0;
  const loop = () => {
    const d = target - rail.scrollLeft;
    if (Math.abs(d) < .5) { rail.scrollLeft = target; raf = 0; return; }
    rail.scrollLeft += d * .14; raf = requestAnimationFrame(loop);
  };
  rail.addEventListener("wheel", e => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;          // trackpad sideways: native
    e.preventDefault();
    if (!raf) target = rail.scrollLeft;
    const max = rail.scrollWidth - rail.clientWidth;
    target = Math.max(0, Math.min(max, target + e.deltaY * 1.3));
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: false });
  // click and drag
  let dx = 0, sl = 0, down = false, moved = false;
  rail.addEventListener("pointerdown", e => { if (e.target.closest("a")) return; down = true; moved = false; dx = e.clientX; sl = rail.scrollLeft; });
  addEventListener("pointermove", e => {
    if (!down) return;
    const d = e.clientX - dx;
    if (Math.abs(d) > 4) { moved = true; rail.classList.add("drag"); }
    if (moved) { rail.scrollLeft = sl - d; target = rail.scrollLeft; }
  });
  addEventListener("pointerup", () => { down = false; rail.classList.remove("drag"); });
  addEventListener("keydown", e => {
    if (current !== "works") return;
    if (e.key === "ArrowRight") { target = Math.min(rail.scrollWidth, rail.scrollLeft + innerWidth * .6); if (!raf) raf = requestAnimationFrame(loop); }
    if (e.key === "ArrowLeft")  { target = Math.max(0, rail.scrollLeft - innerWidth * .6); if (!raf) raf = requestAnimationFrame(loop); }
    if (e.key === "Escape") { if (lb.classList.contains("open")) closeLb(); else location.hash = "#/works"; }
  });

  // pink panel: restart the dice animation every time at least half of it is on screen
  const roll = $("#roll");
  if (roll) new IntersectionObserver(([en]) => {
    if (en.intersectionRatio > .5) { roll.classList.remove("play"); void roll.offsetWidth; roll.classList.add("play"); }
    else roll.classList.remove("play");
  }, { root: rail, threshold: [0, .5] }).observe(roll);


  /* ---------- full-screen viewer: click a work to see it big ---------- */
  const lb = document.createElement("div");
  lb.className = "lb"; lb.setAttribute("aria-hidden", "true");
  document.body.appendChild(lb);
  const closeLb = () => { lb.classList.remove("open"); lb.setAttribute("aria-hidden", "true"); };
  lb.addEventListener("click", e => { if (!e.target.closest("video")) { closeLb(); lb.innerHTML = ""; } });
  rail.addEventListener("click", e => {
    const p = e.target.closest(".panel");
    if (!p || moved || e.target.closest("a")) return;       // ignore the end of a drag
    lb.innerHTML = "";
    if (p.classList.contains("roll")) {
      const c = p.cloneNode(true); c.removeAttribute("id"); c.classList.add("play"); lb.appendChild(c);
    } else if (p.querySelector("video")) {
      const v = document.createElement("video"); v.src = p.querySelector("video").src;
      v.controls = v.autoplay = v.loop = v.playsInline = true; lb.appendChild(v);
    } else {
      const im = p.querySelector("img"); if (!im) return;
      const big = document.createElement("img"); big.src = im.currentSrc || im.src; big.alt = im.alt; lb.appendChild(big);
    }
    const x = document.createElement("span"); x.className = "x"; x.textContent = "Close"; lb.appendChild(x);
    lb.classList.add("open"); lb.setAttribute("aria-hidden", "false");
  });

  /* ---------- router ---------- */
  const views = Object.fromEntries($$(".view").map(v => [v.dataset.view, v]));
  const info = $("#info") || stub();

  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const [a, b] = h.split("/");
    const name = ["about", "archives", "works"].includes(a) ? a : "home";
    const open = name === "works" && b === "info";

    if (name !== current) {
      closeLb(); lb.innerHTML = "";
      Object.entries(views).forEach(([k, v]) => v.classList.toggle("on", k === name));
      if (!views[name] && views.home) views.home.classList.add("on");
      if (name === "works") { rail.scrollLeft = 0; target = 0; }
      current = name;
    }
    document.body.dataset.page = name;
    $$("[data-nav]").forEach(l => l.classList.toggle("on", l.dataset.nav === name));
    if (views.works) views.works.classList.toggle("pushed", open);
    info.classList.toggle("open", open);
    info.setAttribute("aria-hidden", String(!open));
    document.title = name === "home" ? "Angie Ngo" : `${name[0].toUpperCase() + name.slice(1)}, Angie Ngo`;
  }
  addEventListener("hashchange", route);
  route();
})();