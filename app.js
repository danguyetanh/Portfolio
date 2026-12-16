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

  /* ---------- logo dots (positions measured from the recording, as fractions of the logo box) ---------- */
  const DOTS = [[.02,.92],[.27,.18],[.61,.01],[.88,.16],[.39,.80],[.47,.70],[.55,.81],[.68,.73],[.88,.60],[.98,.75]];
  $$(".logo .dots").forEach(box => {
    box.innerHTML = DOTS.map(([x, y], i) => `<i style="left:${x * 100}%;top:${y * 100}%"></i>`).join("");
  });

  /* ---------- text hover: each letter gets its own box with its exact measured width, so the pop on hover
     (CSS .wig:hover .c) never changes how wide the word is. Widths are in em, so they survive resizing. ---------- */
  const splitLetters = () => $$(".wig").forEach(el => {
    if (el.dataset.split || el.children.length) return;
    const node = el.firstChild;
    if (!node || node.nodeType !== 3) return;
    const text = node.textContent, fs = parseFloat(getComputedStyle(el).fontSize);
    const rng = document.createRange(), frag = document.createDocumentFragment();
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (/\s/.test(ch)) { frag.appendChild(document.createTextNode(ch)); continue; }
      rng.setStart(node, i); rng.setEnd(node, i + 1);
      const w = rng.getBoundingClientRect().width / fs;
      const s = document.createElement("span");
      s.className = "c"; s.textContent = ch; s.setAttribute("aria-hidden", "true"); s.style.width = w + "em";
      frag.appendChild(s);
    }
    el.setAttribute("aria-label", text); el.dataset.split = "1";
    el.replaceChild(frag, node);
  });
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(splitLetters);

  /* ---------- stickers: crisp hover image, groups hover together ---------- */
  const stickers = $$(".stk");
  stickers.forEach(s => {
    const b = $(".b", s);
    if (b) b.addEventListener("error", () => { b.remove(); s.removeAttribute("data-hover"); });
    const group = s.dataset.group ? stickers.filter(o => o.dataset.group === s.dataset.group) : [s];
    s.addEventListener("pointerenter", () => group.forEach(o => o.classList.add("hov")));
    s.addEventListener("pointerleave", () => group.forEach(o => o.classList.remove("hov")));
  });

  /* ---------- about: stagger ---------- */
  $$(".about .col").forEach(col => [...col.children].forEach((c, i) => c.style.setProperty("--i", i)));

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
  lb.addEventListener("click", closeLb);
  rail.addEventListener("click", e => {
    const p = e.target.closest(".panel");
    if (!p || moved || e.target.closest("a,video")) return;       // ignore the end of a drag
    lb.innerHTML = "";
    if (p.classList.contains("roll")) {
      const c = p.cloneNode(true); c.removeAttribute("id"); c.classList.add("play"); lb.appendChild(c);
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