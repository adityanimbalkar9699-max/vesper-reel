/* Vesper Reel — Main Interactive Controller (Zero innerHTML / DOM-XSS-Free) */
(function (global) {
  "use strict";

  const S = global.VesperStorage;
  const Audio = global.VesperAudio;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const THEME_ACCENTS = {
    "golden-party": "#c43e27",
    "confetti-cream": "#2553b8",
    "sunset-polaroid": "#a63a1c",
    "cinema-night": "#d4ad5a",
  };
  const CANDLE_COLORS = ["#e05a3e", "#f0b23e", "#4f8e7c", "#5080d8", "#e98c6f", "#f2b441", "#d94f30"];
  const MOTIONS = ["kb-zoom-in", "kb-zoom-out", "kb-pan-left", "kb-pan-right"];

  const state = {
    config: S.loadConfig(),
    wishes: S.loadWishes(),
    media: [],
    filter: "all",
    activeIdx: 0,
    frontLayer: "A",
    playing: false,
    started: false,
    speed: 1,
    slideElapsed: 0,
    slideTimer: null,
    activeVideo: null,
    reasonIdx: 0,
    candlesOut: false,
    lightboxIdx: -1,
    dragIdx: -1,
    fx: null,
    scroll3d: null,
    objectUrls: [],
  };

  const SHARE_KEYS = [
    "friendName",
    "age",
    "birthDate",
    "fromName",
    "eyebrow",
    "subtitle",
    "toastHeadline",
    "toastBody",
    "letter",
    "reasons",
    "capsule",
    "timeline",
    "theme",
    "grain",
    "particles",
    "scroll3d",
    "loop",
  ];

  function isSafeManifestSrc(src) {
    if (typeof src !== "string") return false;
    const trimmed = src.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith("assets/") && !trimmed.includes("..")) return true;
    try {
      const u = new URL(trimmed);
      return u.protocol === "https:";
    } catch {
      return false;
    }
  }

  async function loadManifestMedia() {
    if (!global.location.protocol.startsWith("http")) return [];
    try {
      const resp = await global.fetch("assets/manifest.json", { cache: "no-store" });
      if (!resp.ok) return [];
      const data = await resp.json();
      const rawItems = Array.isArray(data?.items) ? data.items : [];
      return rawItems
        .filter((it) => it && isSafeManifestSrc(it.src))
        .map((it, i) => ({
          id: `manifest-${i}`,
          kind: it.kind === "video" ? "video" : "image",
          isDemo: false,
          isManifest: true,
          name: typeof it.name === "string" ? it.name : `Memory ${i + 1}`,
          caption: typeof it.caption === "string" ? it.caption : "",
          date: typeof it.date === "string" ? it.date : "",
          location: typeof it.location === "string" ? it.location : "",
          duration: Math.max(2, Math.min(60, Number(it.duration) || (it.kind === "video" ? 15 : 6))),
          motion: MOTIONS.includes(it.motion) ? it.motion : MOTIONS[i % MOTIONS.length],
          startSec: Math.max(0, Number(it.startSec) || 0),
          favorite: Boolean(it.favorite),
          src: it.src.trim(),
          order: i,
        }));
    } catch {
      return [];
    }
  }

  function encodeSharePayload(cfg) {
    const picked = {};
    for (const key of SHARE_KEYS) {
      if (cfg[key] !== undefined) picked[key] = cfg[key];
    }
    const bytes = new TextEncoder().encode(JSON.stringify(picked));
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return global.btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function sanitizeSharedConfig(raw) {
    if (!raw || typeof raw !== "object") return null;
    const clean = {};
    const strFields = [
      ["friendName", 40],
      ["birthDate", 10],
      ["fromName", 40],
      ["eyebrow", 60],
      ["subtitle", 220],
      ["toastHeadline", 120],
      ["toastBody", 260],
      ["letter", 2500],
      ["capsule", 800],
    ];
    for (const [k, maxLen] of strFields) {
      if (typeof raw[k] === "string") clean[k] = raw[k].slice(0, maxLen);
    }
    if (raw.age !== undefined && Number.isFinite(Number(raw.age))) {
      clean.age = Math.max(1, Math.min(120, Math.round(Number(raw.age))));
    }
    if (Array.isArray(raw.reasons)) {
      clean.reasons = raw.reasons.filter((s) => typeof s === "string").map((s) => s.slice(0, 240)).slice(0, 20);
    }
    if (Array.isArray(raw.timeline)) {
      clean.timeline = raw.timeline
        .filter((t) => t && typeof t === "object")
        .slice(0, 20)
        .map((t, i) => ({
          id: `tl-s-${i}`,
          year: typeof t.year === "string" ? t.year.slice(0, 24) : "",
          title: typeof t.title === "string" ? t.title.slice(0, 100) : "",
          body: typeof t.body === "string" ? t.body.slice(0, 320) : "",
          tag: typeof t.tag === "string" ? t.tag.slice(0, 24) : "Memory",
        }));
    }
    if (typeof raw.theme === "string" && Object.prototype.hasOwnProperty.call(THEME_ACCENTS, raw.theme)) {
      clean.theme = raw.theme;
    }
    for (const bk of ["grain", "particles", "scroll3d", "loop"]) {
      if (typeof raw[bk] === "boolean") clean[bk] = raw[bk];
    }
    return clean;
  }

  function decodeShareHash() {
    const hash = global.location.hash || "";
    if (!hash.startsWith("#share=")) return null;
    try {
      const token = hash.slice(7).replace(/-/g, "+").replace(/_/g, "/");
      const padded = token + "=".repeat((4 - (token.length % 4)) % 4);
      const bin = global.atob(padded);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      return sanitizeSharedConfig(parsed);
    } catch {
      return null;
    }
  }

  async function copyShareLink() {
    const base = global.location.href.split("#")[0];
    const url = `${base}#share=${encodeSharePayload(state.config)}`;
    if (global.navigator.clipboard?.writeText) {
      try {
        await global.navigator.clipboard.writeText(url);
        showToast("Personalized share link copied!");
        return url;
      } catch {
        // Fallback below
      }
    }
    showToast("Share link ready — copy from prompt.");
    global.prompt("Copy your personalized birthday link:", url);
    return url;
  }

  function toggleShortcuts(force) {
    const modal = $("shortcutsModal");
    const show = typeof force === "boolean" ? force : modal.hidden;
    modal.hidden = !show;
  }

  const $ = (id) => document.getElementById(id);

  function h(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === "className") node.className = v;
        else if (k === "textContent") node.textContent = v;
        else if (k === "value") node.value = v;
        else if (k === "checked") node.checked = Boolean(v);
        else if (k === "disabled") node.disabled = Boolean(v);
        else if (k === "selected") node.selected = Boolean(v);
        else if (k.startsWith("data-")) node.setAttribute(k, String(v));
        else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
        else node.setAttribute(k, v === true ? "" : String(v));
      }
    }
    if (children) {
      for (const child of Array.isArray(children) ? children : [children]) {
        if (child === null || child === undefined || child === false) continue;
        node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  function svgEl(tag, attrs, children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== null && v !== undefined) node.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const child of Array.isArray(children) ? children : [children]) {
        if (child) node.appendChild(child);
      }
    }
    return node;
  }

  function showToast(msg) {
    const region = $("toastRegion");
    region.replaceChildren(h("div", { className: "toast", textContent: msg }));
    global.clearTimeout(state._toastTimer);
    state._toastTimer = global.setTimeout(() => region.replaceChildren(), 2400);
  }

  function revokeUrls() {
    for (const u of state.objectUrls) URL.revokeObjectURL(u);
    state.objectUrls = [];
  }

  async function loadMediaWithUrls() {
    revokeUrls();
    let stored = await S.listMedia();
    if (stored.length === 0) {
      const manifestItems = await loadManifestMedia();
      stored = manifestItems.length ? manifestItems : structuredClone(S.DEFAULT_MEDIA);
    }
    state.media = stored.map((item) => {
      let displaySrc = item.src || "";
      if (item.blob instanceof Blob) {
        displaySrc = URL.createObjectURL(item.blob);
        state.objectUrls.push(displaySrc);
      }
      return { ...item, displaySrc };
    });
    if (state.activeIdx >= state.media.length) state.activeIdx = 0;
  }

  function applyThemeAndPrefs() {
    const theme = state.config.theme || "golden-party";
    document.documentElement.setAttribute("data-theme", theme);
    document.body.classList.toggle("no-grain", !state.config.grain);
    if (state.fx) {
      state.fx.setAccent(THEME_ACCENTS[theme] || "#c43e27");
      state.fx.setEnabled(state.config.particles);
    }
    if (state.scroll3d) {
      state.scroll3d.setTheme(theme);
      state.scroll3d.setEnabled(state.config.scroll3d !== false);
    }
    Audio.setVolume(state.config.volume);
    Audio.mode = state.config.musicMode || "synth";

    document.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.setTheme === theme);
    });
  }

  function renderStory() {
    const c = state.config;
    document.title = `Happy Birthday, ${c.friendName} — Vesper Reel`;
    $("navBrandText").textContent = `A Film For ${c.friendName}`;
    $("heroEyebrow").textContent = c.eyebrow;
    $("heroTitle").textContent = `Happy Birthday, ${c.friendName}.`;
    $("heroSubtitle").textContent = c.subtitle;
    $("displayAge").textContent = String(c.age || "");
    $("displayFrom").textContent = c.fromName;
    $("toastHeadline").textContent = c.toastHeadline;
    $("toastBody").textContent = c.toastBody;
    $("letterSalutation").textContent = `Dear ${c.friendName},`;
    $("letterText").textContent = c.letter;
    $("letterFrom").textContent = c.fromName;
    $("letterDateLine").textContent = `Birthday Letter · ${c.birthDate || "Today"}`;
    $("sealMonogram").textContent = (c.friendName || "B").trim().charAt(0).toUpperCase();
    $("capsuleBody").textContent = c.capsule || "";
    $("capsuleCard").hidden = !c.capsule;
    $("footerText").textContent = `Made for ${c.friendName} with Vesper Reel — 100% private in your browser.`;
    renderCandles();
    renderReason();
    renderTimeline();
    if (state.scroll3d) state.scroll3d.refresh(state.media, state.config);
  }

  function renderCountdown() {
    const raw = state.config.birthDate;
    if (!raw) return;
    const parts = raw.split("-").map(Number);
    if (parts.length !== 3) return;
    const now = new Date();
    const target = new Date(now.getFullYear(), parts[1] - 1, parts[2], 0, 0, 0);
    const sameDay = now.getMonth() === target.getMonth() && now.getDate() === target.getDate();

    if (sameDay) {
      $("countdownStrip").hidden = true;
      $("cdBanner").hidden = false;
      return;
    }
    $("countdownStrip").hidden = false;
    $("cdBanner").hidden = true;
    if (target <= now) target.setFullYear(now.getFullYear() + 1);
    const diff = Math.max(0, target - now);
    $("cdDays").textContent = String(Math.floor(diff / 86400000)).padStart(2, "0");
    $("cdHours").textContent = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, "0");
    $("cdMins").textContent = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
    $("cdSecs").textContent = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
  }

  /* ---------- Cinema Reel Player ---------- */
  function renderChapterBars() {
    const wrap = $("chapterBars");
    wrap.replaceChildren();
    state.media.forEach((item, idx) => {
      const fill = h("span", {
        className: "chapter-bar-fill",
        style: idx < state.activeIdx ? { width: "100%" } : null,
      });
      const btn = h(
        "button",
        {
          type: "button",
          className: "chapter-bar" + (idx < state.activeIdx ? " is-done" : ""),
          "aria-label": `Jump to scene ${idx + 1}: ${item.name || "Memory"}`,
        },
        fill
      );
      btn.addEventListener("click", () => goToSlide(idx, true));
      wrap.appendChild(btn);
    });
  }

  function updateCaption() {
    const item = state.media[state.activeIdx];
    const cap = $("reelCaption");
    if (!item || !state.started) {
      cap.hidden = true;
      return;
    }
    cap.hidden = false;
    $("captionIndex").textContent = `${String(state.activeIdx + 1).padStart(2, "0")} / ${String(state.media.length).padStart(2, "0")}`;
    $("captionDate").textContent = item.date || "";
    $("captionLocation").textContent = item.location || "";
    $("captionText").textContent = item.caption || item.name || "";
    $("sceneReadout").textContent = `${String(state.activeIdx + 1).padStart(2, "0")} / ${String(state.media.length).padStart(2, "0")} · ${item.kind === "video" ? "Video" : "Photo"}`;
  }

  function clearSlideTimer() {
    if (state.slideTimer) {
      global.clearInterval(state.slideTimer);
      state.slideTimer = null;
    }
  }

  function pauseCurrentVideo() {
    if (state.activeVideo) state.activeVideo.pause();
  }

  function showSlide(idx) {
    if (!state.media.length) return;
    state.activeIdx = ((idx % state.media.length) + state.media.length) % state.media.length;
    const item = state.media[state.activeIdx];
    const durSec = Math.max(2, Number(item.duration) || 6) / state.speed;

    const nextKey = state.frontLayer === "A" ? "B" : "A";
    const incoming = $("reelLayer" + nextKey);
    const outgoing = $("reelLayer" + state.frontLayer);
    pauseCurrentVideo();
    state.activeVideo = null;

    incoming.replaceChildren();
    incoming.style.setProperty("--slide-dur", `${durSec}s`);
    incoming.classList.remove("is-paused");

    if (item.kind === "video") {
      const vid = h("video", { src: item.displaySrc, playsinline: true, muted: true });
      vid.playbackRate = state.speed;
      vid.currentTime = Number(item.startSec) || 0;
      vid.onended = () => {
        if (state.playing) nextSlide();
      };
      incoming.appendChild(vid);
      state.activeVideo = vid;
      if (state.playing) vid.play().catch(() => {});
    } else {
      const img = h("img", {
        src: item.displaySrc,
        alt: item.caption || item.name || "Friendship memory",
        className: item.motion || MOTIONS[state.activeIdx % MOTIONS.length],
      });
      incoming.appendChild(img);
    }

    outgoing.classList.remove("is-active");
    incoming.classList.add("is-active");
    state.frontLayer = nextKey;
    state.slideElapsed = 0;

    renderChapterBars();
    updateCaption();
    startSlideTicker(durSec * 1000, item.kind === "video");
  }

  function startSlideTicker(durationMs, isVideo) {
    clearSlideTimer();
    const bars = $("chapterBars").querySelectorAll(".chapter-bar-fill");
    const activeFill = bars[state.activeIdx];
    if (!activeFill || !state.playing) return;

    const tickMs = 80;
    state.slideTimer = global.setInterval(() => {
      if (!state.playing) return;
      if (isVideo && state.activeVideo && Number.isFinite(state.activeVideo.duration) && state.activeVideo.duration > 0) {
        const start = Number(state.media[state.activeIdx].startSec) || 0;
        const pct = ((state.activeVideo.currentTime - start) / Math.max(1, state.activeVideo.duration - start)) * 100;
        activeFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
        return;
      }
      state.slideElapsed += tickMs;
      activeFill.style.width = `${Math.min(100, (state.slideElapsed / durationMs) * 100)}%`;
      if (state.slideElapsed >= durationMs) nextSlide();
    }, tickMs);
  }

  function syncPlayIcons() {
    $("iconPlay").style.display = state.playing ? "none" : "block";
    $("iconPause").style.display = state.playing ? "block" : "none";
    $("iconPlay").hidden = state.playing;
    $("iconPause").hidden = !state.playing;
  }

  function startFilm() {
    state.started = true;
    state.playing = true;
    $("curtainOverlay").classList.add("is-hidden");
    syncPlayIcons();
    showSlide(state.activeIdx);
    if (state.fx) state.fx.burstConfetti(global.innerWidth * 0.5, global.innerHeight * 0.34, 65);
    if (state.config.musicMode !== "off") {
      Audio.play();
      syncSoundIcons();
    }
  }

  function togglePlay() {
    if (!state.started) {
      startFilm();
      return;
    }
    state.playing = !state.playing;
    syncPlayIcons();
    $("reelLayer" + state.frontLayer).classList.toggle("is-paused", !state.playing);
    if (state.activeVideo) {
      if (state.playing) state.activeVideo.play().catch(() => {});
      else state.activeVideo.pause();
    }
    if (state.playing) {
      const item = state.media[state.activeIdx];
      startSlideTicker((Math.max(2, Number(item.duration) || 6) / state.speed) * 1000, item.kind === "video");
      if (state.config.musicMode !== "off") Audio.play();
    } else {
      clearSlideTimer();
      Audio.stop();
    }
    syncSoundIcons();
  }

  function goToSlide(idx, autoStart) {
    if (autoStart && !state.started) {
      state.started = true;
      state.playing = true;
      $("curtainOverlay").classList.add("is-hidden");
      syncPlayIcons();
    }
    showSlide(idx);
  }

  function nextSlide() {
    if (state.activeIdx + 1 >= state.media.length && !state.config.loop) {
      state.playing = false;
      syncPlayIcons();
      clearSlideTimer();
      return;
    }
    showSlide(state.activeIdx + 1);
  }

  function syncSoundIcons() {
    const on = Audio.playing && state.config.musicMode !== "off";
    $("iconSoundOn").style.display = on ? "block" : "none";
    $("iconSoundOff").style.display = on ? "none" : "block";
    $("iconSoundOn").hidden = !on;
    $("iconSoundOff").hidden = on;
  }

  /* ---------- Timeline ---------- */
  function renderTimeline() {
    const list = $("timelineList");
    const items = state.config.timeline || [];
    list.replaceChildren(
      ...items.map((t) =>
        h("li", { className: "timeline-item" }, [
          h("div", { className: "timeline-year", textContent: t.year || "" }),
          h("div", null, [
            h("h3", { textContent: t.title || "" }),
            h("p", { textContent: t.body || "" }),
          ]),
          h("span", { className: "timeline-tag", textContent: t.tag || "Memory" }),
        ])
      )
    );
  }

  /* ---------- Gallery & Lightbox ---------- */
  function filteredMedia() {
    return state.media.filter((item) => {
      if (state.filter === "image") return item.kind === "image";
      if (state.filter === "video") return item.kind === "video";
      if (state.filter === "favorite") return Boolean(item.favorite);
      return true;
    });
  }

  function renderGallery() {
    const grid = $("memoryGrid");
    const items = filteredMedia();
    if (!items.length) {
      grid.replaceChildren(
        h("p", { className: "section-lede", textContent: "No memories match this filter yet. Drop photos or videos above to build your archive." })
      );
      return;
    }
    grid.replaceChildren(
      ...items.map((item) => {
        const mediaNode =
          item.kind === "video"
            ? h("video", { src: item.displaySrc, muted: true, preload: "metadata", playsinline: true })
            : h("img", { src: item.displaySrc, alt: item.caption || item.name || "Memory" });

        const btn = h(
          "button",
          {
            type: "button",
            className: "memory-media",
            "aria-label": `Open ${item.kind}: ${item.caption || item.name}`,
          },
          [
            mediaNode,
            h("span", { className: "media-kind-badge", textContent: item.isDemo ? "Demo" : item.kind === "video" ? "Video" : "Photo" }),
          ]
        );
        btn.addEventListener("click", () => openLightbox(state.media.findIndex((m) => m.id === item.id)));

        const starSvg = svgEl(
          "svg",
          { width: 16, height: 16, viewBox: "0 0 24 24", fill: item.favorite ? "currentColor" : "none", stroke: "currentColor", "stroke-width": 1.8 },
          svgEl("path", { d: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" })
        );
        const fav = h(
          "button",
          {
            type: "button",
            className: "fav-toggle" + (item.favorite ? " is-fav" : ""),
            "aria-label": item.favorite ? "Remove from favorites" : "Add to favorites",
          },
          starSvg
        );
        fav.addEventListener("click", async (evt) => {
          evt.stopPropagation();
          item.favorite = !item.favorite;
          if (!item.isDemo) {
            const { displaySrc, ...raw } = item;
            await S.putMedia(raw);
          }
          renderGallery();
        });

        const body = h("div", { className: "memory-body" }, [
          h("div", { className: "memory-meta" }, [
            h("span", { textContent: item.date || "" }),
            h("span", { textContent: item.location || "" }),
          ]),
          h("p", { textContent: item.caption || item.name || "" }),
        ]);

        return h("article", { className: "memory-card" }, [btn, fav, body]);
      })
    );
  }

  function openLightbox(idx) {
    if (idx < 0 || idx >= state.media.length) return;
    state.lightboxIdx = idx;
    const item = state.media[idx];
    const mediaBox = $("lbMedia");
    const node =
      item.kind === "video"
        ? h("video", { src: item.displaySrc, controls: true, autoplay: true, playsinline: true })
        : h("img", { src: item.displaySrc, alt: item.caption || item.name || "Memory" });
    mediaBox.replaceChildren(node);
    $("lbTitle").textContent = item.caption || item.name || "";
    $("lbMeta").textContent = [item.date, item.location].filter(Boolean).join(" · ");
    $("lightbox").hidden = false;
  }

  function closeLightbox() {
    $("lightbox").hidden = true;
    $("lbMedia").replaceChildren();
    state.lightboxIdx = -1;
  }

  /* ---------- Interactive Cake & Envelope ---------- */
  function renderCandles() {
    const g = $("candleGroup");
    const count = Math.min(7, Math.max(3, Number(state.config.age) || 5));
    const startX = 152;
    const endX = 268;
    const step = count === 1 ? 0 : (endX - startX) / (count - 1);
    const nodes = [];
    for (let i = 0; i < count; i += 1) {
      const cx = startX + i * step;
      const delay = `${(i * 0.19).toFixed(2)}s`;
      const smoke = svgEl("circle", {
        class: "smoke-puff" + (state.candlesOut ? " is-rising" : ""),
        cx,
        cy: 64,
        r: 5,
        style: `animation-delay:${delay}`,
      });
      const flame = svgEl(
        "g",
        { class: "candle-flame" + (state.candlesOut ? " is-out" : ""), style: `animation-delay:${delay}` },
        [
          svgEl("circle", { cx, cy: 62, r: 18, fill: "url(#flameGlow)" }),
          svgEl("path", { d: `M${cx} 48 C${cx + 7} 58 ${cx + 7} 69 ${cx} 71 C${cx - 7} 69 ${cx - 7} 58 ${cx} 48 Z`, fill: "#f6c453" }),
          svgEl("path", { d: `M${cx} 54 C${cx + 3} 60 ${cx + 3} 67 ${cx} 68 C${cx - 3} 67 ${cx - 3} 60 ${cx} 54 Z`, fill: "#fff7d6" }),
        ]
      );
      const stripe = CANDLE_COLORS[i % CANDLE_COLORS.length];
      nodes.push(
        svgEl("g", { class: "candle", "data-candle": i }, [
          svgEl("rect", { x: cx - 4.5, y: 78, width: 9, height: 36, rx: 3.5, fill: "#fffaf3", stroke: "rgba(42,30,23,0.12)", "stroke-width": 0.8 }),
          svgEl("line", { x1: cx - 3.5, y1: 88, x2: cx + 3.5, y2: 83, stroke: stripe, "stroke-width": 2.4 }),
          svgEl("line", { x1: cx - 3.5, y1: 99, x2: cx + 3.5, y2: 94, stroke: stripe, "stroke-width": 2.4 }),
          svgEl("line", { x1: cx - 3.5, y1: 110, x2: cx + 3.5, y2: 105, stroke: stripe, "stroke-width": 2.4 }),
          svgEl("line", { x1: cx, y1: 78, x2: cx, y2: 71, stroke: "#3b2f24", "stroke-width": 1.5 }),
          smoke,
          flame,
        ])
      );
    }
    g.replaceChildren(...nodes);
  }

  function blowOutCandles() {
    if (state.candlesOut) return;
    state.candlesOut = true;
    renderCandles();
    $("btnBlowCandles").hidden = true;
    $("btnRelight").hidden = false;
    Audio.stopMic();
    Audio.playChime();
    const rect = $("cakeSvg").getBoundingClientRect();
    state.fx.burstConfetti(rect.left + rect.width / 2, rect.top + rect.height * 0.3, 120);
    openLetter();
    showToast("Make a wish! Your letter is open.");
  }

  function relightCandles() {
    state.candlesOut = false;
    renderCandles();
    $("btnBlowCandles").hidden = false;
    $("btnRelight").hidden = true;
    $("micStatus").textContent = "";
  }

  function openLetter() {
    $("envelope").classList.add("is-open");
    $("btnOpenLetter").setAttribute("aria-expanded", "true");
    $("letterPaper").setAttribute("aria-hidden", "false");
  }

  /* ---------- Reasons & Guestbook ---------- */
  function renderReason() {
    const reasons = (state.config.reasons || []).filter(Boolean);
    if (!reasons.length) return;
    state.reasonIdx = ((state.reasonIdx % reasons.length) + reasons.length) % reasons.length;
    $("reasonCount").textContent = `${String(state.reasonIdx + 1).padStart(2, "0")} / ${String(reasons.length).padStart(2, "0")}`;
    $("reasonQuote").textContent = `“${reasons[state.reasonIdx]}”`;
  }

  function renderWishes() {
    $("wishesWall").replaceChildren(
      ...state.wishes.map((w) =>
        h("article", { className: "wish-note" }, [
          h("div", { className: "wish-note-head" }, [
            h("strong", { textContent: w.author + (w.tag ? ` · ${w.tag}` : "") }),
            h("span", { textContent: w.date || "" }),
          ]),
          h("p", { textContent: w.message || "" }),
        ])
      )
    );
  }

  /* ---------- Upload Files to IndexedDB ---------- */
  async function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (!files.length) {
      showToast("Please select image or video files.");
      return;
    }
    const existingStored = await S.listMedia();
    let nextOrder = existingStored.length;
    for (const file of files) {
      const isVideo = file.type.startsWith("video/");
      await S.putMedia({
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: isVideo ? "video" : "image",
        isDemo: false,
        name: file.name.replace(/\.[^.]+$/, ""),
        caption: file.name.replace(/[-_]/g, " ").replace(/\.[^.]+$/, ""),
        date: new Date().toLocaleDateString(undefined, { month: "short", year: "numeric" }),
        location: "",
        duration: isVideo ? 15 : 6,
        motion: MOTIONS[nextOrder % MOTIONS.length],
        startSec: 0,
        favorite: false,
        blob: file,
        order: nextOrder,
      });
      nextOrder += 1;
    }
    await loadMediaWithUrls();
    renderChapterBars();
    renderGallery();
    renderStudioMedia();
    if (state.scroll3d) state.scroll3d.refresh(state.media, state.config);
    if (state.started) showSlide(state.media.length - 1);
    showToast(`Added ${files.length} ${files.length === 1 ? "memory" : "memories"} privately.`);
  }

  function bindDropzone(el, inputEl, onFiles) {
    el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("is-dragover"); });
    el.addEventListener("dragleave", () => el.classList.remove("is-dragover"));
    el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("is-dragover"); onFiles(e.dataTransfer.files); });
    inputEl.addEventListener("change", (e) => { onFiles(e.target.files); inputEl.value = ""; });
  }

  /* ---------- Customize Studio Drawer ---------- */
  function openStudio(tab = "media") {
    $("studioBackdrop").hidden = false;
    $("studioDrawer").hidden = false;
    switchStudioTab(tab);
    populateStoryForm();
    renderStudioMedia();
    renderStudioTimeline();
    $("chkGrain").checked = Boolean(state.config.grain);
    $("chkParticles").checked = Boolean(state.config.particles);
    $("chkScroll3d").checked = state.config.scroll3d !== false;
    $("chkLoop").checked = Boolean(state.config.loop);
    $("selMusicMode").value = state.config.musicMode || "synth";
    $("inVolume").value = String(state.config.volume ?? 0.45);
    $("audioFileName").textContent = state.config.audioName || "Upload MP3 / M4A / WAV (optional)";
  }

  function closeStudio() {
    $("studioBackdrop").hidden = true;
    $("studioDrawer").hidden = true;
  }

  function switchStudioTab(tab) {
    document.querySelectorAll(".studio-tab").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll(".studio-panel").forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  }

  function populateStoryForm() {
    const c = state.config;
    $("inFriendName").value = c.friendName || "";
    $("inAge").value = c.age || "";
    $("inBirthDate").value = c.birthDate || "";
    $("inFromName").value = c.fromName || "";
    $("inEyebrow").value = c.eyebrow || "";
    $("inSubtitle").value = c.subtitle || "";
    $("inToastHeadline").value = c.toastHeadline || "";
    $("inToastBody").value = c.toastBody || "";
    $("inLetter").value = c.letter || "";
    $("inReasons").value = (c.reasons || []).join("\n");
    $("inCapsule").value = c.capsule || "";
  }

  async function persistAllRealOnlyOrClone() {
    const stored = await S.listMedia();
    if (!stored.length) {
      for (const d of state.media) {
        const { displaySrc, ...raw } = d;
        await S.putMedia(raw);
      }
    }
  }

  async function saveMediaEdit(item) {
    if (item.isDemo) {
      await persistAllRealOnlyOrClone();
      return;
    }
    const { displaySrc, ...raw } = item;
    await S.putMedia(raw);
  }

  function renderStudioMedia() {
    $("mediaCountLabel").textContent = `${state.media.length} scene${state.media.length === 1 ? "" : "s"}`;
    const list = $("studioMediaList");
    list.replaceChildren(
      ...state.media.map((item, idx) => {
        const thumb =
          item.kind === "video"
            ? h("video", { className: "studio-thumb", src: item.displaySrc, muted: true, preload: "metadata" })
            : h("img", { className: "studio-thumb", src: item.displaySrc, alt: "" });

        const capIn = h("input", { type: "text", value: item.caption || "", placeholder: "Caption..." });
        const dateIn = h("input", { type: "text", value: item.date || "", placeholder: "Date" });
        const locIn = h("input", { type: "text", value: item.location || "", placeholder: "Location" });
        const durIn = h("input", { type: "number", min: 2, max: 60, value: Number(item.duration) || 6 });

        let secondControl;
        if (item.kind === "video") {
          secondControl = h("input", { type: "number", min: 0, max: 600, value: Number(item.startSec) || 0 });
          secondControl.addEventListener("change", async () => { item.startSec = Number(secondControl.value); await saveMediaEdit(item); });
        } else {
          secondControl = h(
            "select",
            null,
            [
              ["kb-zoom-in", "Zoom In"],
              ["kb-zoom-out", "Zoom Out"],
              ["kb-pan-left", "Pan Left"],
              ["kb-pan-right", "Pan Right"],
            ].map(([val, lbl]) => h("option", { value: val, selected: item.motion === val, textContent: lbl }))
          );
          secondControl.addEventListener("change", async () => { item.motion = secondControl.value; await saveMediaEdit(item); });
        }

        [
          [capIn, "caption", false],
          [dateIn, "date", false],
          [locIn, "location", false],
          [durIn, "duration", true],
        ].forEach(([inp, field, isNum]) => {
          inp.addEventListener("change", async () => {
            item[field] = isNum ? Number(inp.value) : inp.value;
            await saveMediaEdit(item);
            renderGallery();
            updateCaption();
          });
        });

        const upBtn = h("button", { type: "button", className: "mini-btn", disabled: idx === 0, textContent: "↑ Up" });
        const dnBtn = h("button", { type: "button", className: "mini-btn", disabled: idx === state.media.length - 1, textContent: "↓ Down" });
        const playBtn = h("button", { type: "button", className: "mini-btn", textContent: "Play Here" });
        const scrollBtn = item.kind === "video"
          ? h("button", {
              type: "button",
              className: "mini-btn",
              textContent: state.config.scrollVideoId === item.id ? "3D Scroll Active" : "Use in 3D Scroll",
            })
          : null;
        const delBtn = h("button", { type: "button", className: "mini-btn is-danger", textContent: "Remove" });

        upBtn.addEventListener("click", () => moveMedia(idx, -1));
        dnBtn.addEventListener("click", () => moveMedia(idx, 1));
        playBtn.addEventListener("click", () => { closeStudio(); goToSlide(idx, true); });
        if (scrollBtn) {
          scrollBtn.addEventListener("click", () => {
            state.config.scrollVideoId = item.id;
            S.saveConfig(state.config);
            if (state.scroll3d) state.scroll3d.refresh(state.media, state.config);
            renderStudioMedia();
            showToast("Bound clip to 3D Scroll Cinema!");
          });
        }
        delBtn.addEventListener("click", async () => {
          if (!item.isDemo) await S.deleteMedia(item.id);
          if (state.config.scrollVideoId === item.id) {
            state.config.scrollVideoId = "";
            S.saveConfig(state.config);
          }
          state.media.splice(idx, 1);
          renderChapterBars();
          renderGallery();
          renderStudioMedia();
          if (state.scroll3d) state.scroll3d.refresh(state.media, state.config);
          showToast("Removed scene.");
        });

        const card = h("div", { className: "studio-media-item", draggable: "true", "data-idx": idx }, [
          h("div", { className: "studio-media-top" }, [
            thumb,
            h("div", { style: { display: "grid", gap: "6px" } }, [capIn, h("div", { className: "field-row" }, [dateIn, locIn])]),
          ]),
          h("div", { className: "field-row" }, [
            h("label", { className: "field" }, [h("span", { textContent: "Duration (sec)" }), durIn]),
            h("label", { className: "field" }, [h("span", { textContent: item.kind === "video" ? "Start offset (sec)" : "Motion" }), secondControl]),
          ]),
          h("div", { className: "studio-item-actions" }, [upBtn, dnBtn, playBtn, scrollBtn, delBtn]),
        ]);
        card.addEventListener("dragstart", (e) => {
          const activeTag = (document.activeElement?.tagName || "").toLowerCase();
          if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") {
            e.preventDefault();
            return;
          }
          state.dragIdx = idx;
          card.classList.add("is-dragging");
          e.dataTransfer?.setData("text/plain", String(idx));
        });
        card.addEventListener("dragover", (e) => {
          if (state.dragIdx < 0 || state.dragIdx === idx) return;
          e.preventDefault();
          card.classList.add("is-drop-target");
        });
        card.addEventListener("dragleave", () => card.classList.remove("is-drop-target"));
        card.addEventListener("drop", async (e) => {
          e.preventDefault();
          card.classList.remove("is-drop-target");
          const from = state.dragIdx;
          state.dragIdx = -1;
          if (from >= 0 && from !== idx) await reorderMedia(from, idx);
        });
        card.addEventListener("dragend", () => {
          state.dragIdx = -1;
          card.classList.remove("is-dragging");
          document.querySelectorAll(".studio-media-item.is-drop-target").forEach((n) => n.classList.remove("is-drop-target"));
        });
        return card;
      })
    );
  }

  async function reorderMedia(fromIdx, toIdx) {
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= state.media.length || toIdx >= state.media.length) return;
    await persistAllRealOnlyOrClone();
    const [moved] = state.media.splice(fromIdx, 1);
    state.media.splice(toIdx, 0, moved);
    for (let i = 0; i < state.media.length; i += 1) {
      state.media[i].order = i;
      const { displaySrc, ...raw } = state.media[i];
      await S.putMedia(raw);
    }
    renderChapterBars();
    renderGallery();
    renderStudioMedia();
    if (state.scroll3d) state.scroll3d.refresh(state.media, state.config);
    showToast("Scene order updated.");
  }

  async function moveMedia(idx, delta) {
    await reorderMedia(idx, idx + delta);
  }

  function renderStudioTimeline() {
    const list = $("studioTimelineList");
    list.replaceChildren(
      ...(state.config.timeline || []).map((ch, idx) => {
        const yIn = h("input", { type: "text", value: ch.year || "", placeholder: "Year / Chapter" });
        const tIn = h("input", { type: "text", value: ch.tag || "", placeholder: "Tag" });
        const titleIn = h("input", { type: "text", value: ch.title || "", placeholder: "Milestone title" });
        const bodyIn = h("textarea", { rows: 2, value: ch.body || "", placeholder: "Short memory note" });
        [
          [yIn, "year"],
          [tIn, "tag"],
          [titleIn, "title"],
          [bodyIn, "body"],
        ].forEach(([inp, key]) => {
          inp.addEventListener("change", () => {
            ch[key] = inp.value;
            S.saveConfig(state.config);
            renderTimeline();
          });
        });
        const del = h("button", { type: "button", className: "mini-btn is-danger", textContent: "Delete Chapter" });
        del.addEventListener("click", () => {
          state.config.timeline.splice(idx, 1);
          S.saveConfig(state.config);
          renderTimeline();
          renderStudioTimeline();
        });
        return h("div", { className: "studio-tl-item" }, [
          h("div", { className: "field-row" }, [yIn, tIn]),
          titleIn,
          bodyIn,
          h("div", { className: "studio-item-actions" }, del),
        ]);
      })
    );
  }

  /* ---------- Guest Mode ---------- */
  function setGuestMode(enabled) {
    document.body.classList.toggle("is-guest", enabled);
    if (enabled) closeStudio();
    showToast(enabled ? "Guest Preview active — edit controls hidden." : "Edit Mode restored.");
  }

  /* ---------- Export Video & JSON ---------- */
  async function handleExportVideo() {
    const prog = $("exportProgress");
    const fill = $("exportFill");
    const status = $("exportStatus");
    const btn = $("btnExportVideo");
    prog.hidden = false;
    btn.disabled = true;
    try {
      const blob = await global.VesperExporter.exportReelWebM(state.config, state.media, (pct, msg) => {
        fill.style.width = `${Math.round(pct * 100)}%`;
        status.textContent = msg;
      });
      const url = URL.createObjectURL(blob);
      const a = h("a", {
        href: url,
        download: `happy-birthday-${(state.config.friendName || "friend").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webm`,
      });
      a.click();
      global.setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast("Birthday .webm reel downloaded!");
    } catch (err) {
      status.textContent = err.message || "Export failed in this browser.";
      showToast("Could not export video in this browser.");
    } finally {
      btn.disabled = false;
    }
  }

  function exportJsonBackup() {
    const payload = { version: 1, config: state.config, wishes: state.wishes };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = h("a", {
      href: url,
      download: `vesper-reel-${(state.config.friendName || "story").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`,
    });
    a.click();
    global.setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast("Story backup downloaded.");
  }

  /* ---------- Event Wiring ---------- */
  function wireEvents() {
    $("btnStartFilm").addEventListener("click", startFilm);
    $("btnHeroAddMedia").addEventListener("click", () => openStudio("media"));
    $("btnPlayPause").addEventListener("click", togglePlay);
    $("btnNextSlide").addEventListener("click", () => goToSlide(state.activeIdx + 1, true));
    $("btnPrevSlide").addEventListener("click", () => goToSlide(state.activeIdx - 1, true));

    $("btnToggleSound").addEventListener("click", () => {
      if (state.config.musicMode === "off") { state.config.musicMode = "synth"; S.saveConfig(state.config); }
      if (Audio.playing) Audio.stop();
      else Audio.play();
      syncSoundIcons();
    });

    const speeds = [0.75, 1, 1.25];
    $("btnSpeed").addEventListener("click", () => {
      const next = speeds[(speeds.indexOf(state.speed) + 1) % speeds.length];
      state.speed = next;
      $("btnSpeed").textContent = `${next}×`;
      if (state.activeVideo) state.activeVideo.playbackRate = next;
      showToast(`Speed: ${next}×`);
    });

    $("btnConfetti").addEventListener("click", () => { Audio.playChime(); state.fx.burstConfetti(global.innerWidth * 0.5, global.innerHeight * 0.4, 110); });
    $("btnQuickExport").addEventListener("click", () => openStudio("export"));
    $("btnFullscreen").addEventListener("click", () => {
      const shell = $("theaterShell");
      if (!document.fullscreenElement) shell.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    $("filterBar").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter]");
      if (!chip) return;
      state.filter = chip.dataset.filter;
      document.querySelectorAll(".filter-chip").forEach((c) => c.classList.toggle("is-active", c === chip));
      renderGallery();
    });

    bindDropzone($("galleryDropzone"), $("quickFileInput"), handleFiles);
    bindDropzone($("studioDropzone"), $("studioFileInput"), handleFiles);

    $("btnBlowCandles").addEventListener("click", blowOutCandles);
    $("cakeSvg").addEventListener("click", blowOutCandles);
    $("btnRelight").addEventListener("click", relightCandles);
    $("btnMicBlow").addEventListener("click", () => { Audio.startMicBlowDetection(blowOutCandles, (msg) => { $("micStatus").textContent = msg; }); });
    $("btnOpenLetter").addEventListener("click", openLetter);

    $("btnPrevReason").addEventListener("click", () => { state.reasonIdx -= 1; renderReason(); });
    $("btnNextReason").addEventListener("click", () => { state.reasonIdx += 1; renderReason(); });
    $("btnToggleCapsule").addEventListener("click", () => {
      const body = $("capsuleBody");
      const open = body.hidden;
      body.hidden = !open;
      $("btnToggleCapsule").setAttribute("aria-expanded", String(open));
      $("btnToggleCapsule").textContent = open ? "Hide Promise" : "Peek Promise";
    });
    $("btnCloseShortcuts").addEventListener("click", () => toggleShortcuts(false));
    $("shortcutsModal").addEventListener("click", (e) => { if (e.target === $("shortcutsModal")) toggleShortcuts(false); });

    $("wishForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const author = $("wishAuthor").value.trim();
      const tag = $("wishTag").value.trim();
      const message = $("wishMessage").value.trim();
      if (!author || !message) return;
      state.wishes.unshift({ id: `w-${Date.now()}`, author, tag, message, date: new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" }) });
      S.saveWishes(state.wishes);
      renderWishes();
      e.target.reset();
      state.fx.burstConfetti(global.innerWidth * 0.65, global.innerHeight * 0.5, 55);
      showToast("Wish added to the guestbook!");
    });

    $("btnOpenStudio").addEventListener("click", () => openStudio("media"));
    $("btnEditTimeline").addEventListener("click", () => openStudio("story"));
    $("btnCloseStudio").addEventListener("click", closeStudio);
    $("studioBackdrop").addEventListener("click", closeStudio);
    document.querySelectorAll(".studio-tab").forEach((b) => b.addEventListener("click", () => switchStudioTab(b.dataset.tab)));

    $("btnClearDemos").addEventListener("click", async () => {
      const reals = await S.listMedia();
      if (!reals.length) { showToast("Upload at least one photo or video before removing demo posters."); return; }
      state.media = state.media.filter((m) => !m.isDemo);
      renderChapterBars();
      renderGallery();
      renderStudioMedia();
      if (state.scroll3d) state.scroll3d.refresh(state.media, state.config);
      showToast("Demo posters hidden.");
    });

    $("storyForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.config.friendName = $("inFriendName").value.trim() || "Friend";
      state.config.age = Number($("inAge").value) || 21;
      state.config.birthDate = $("inBirthDate").value;
      state.config.fromName = $("inFromName").value.trim() || "Your Friend";
      state.config.eyebrow = $("inEyebrow").value.trim() || "Birthday Tribute";
      state.config.subtitle = $("inSubtitle").value.trim();
      state.config.toastHeadline = $("inToastHeadline").value.trim();
      state.config.toastBody = $("inToastBody").value.trim();
      state.config.letter = $("inLetter").value.trim();
      state.config.reasons = $("inReasons").value.split("\n").map((s) => s.trim()).filter(Boolean);
      state.config.capsule = $("inCapsule").value.trim();
      S.saveConfig(state.config);
      renderStory();
      renderCountdown();
      showToast("Story saved!");
    });

    $("btnAddTimeline").addEventListener("click", () => {
      state.config.timeline = state.config.timeline || [];
      state.config.timeline.push({ id: `tl-${Date.now()}`, year: "New", title: "New milestone", body: "Add your favorite memory here.", tag: "Moment" });
      S.saveConfig(state.config);
      renderTimeline();
      renderStudioTimeline();
    });

    document.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.addEventListener("click", () => { state.config.theme = btn.dataset.setTheme; S.saveConfig(state.config); applyThemeAndPrefs(); });
    });

    $("chkGrain").addEventListener("change", (e) => { state.config.grain = e.target.checked; S.saveConfig(state.config); applyThemeAndPrefs(); });
    $("chkParticles").addEventListener("change", (e) => { state.config.particles = e.target.checked; S.saveConfig(state.config); applyThemeAndPrefs(); });
    $("chkScroll3d").addEventListener("change", (e) => { state.config.scroll3d = e.target.checked; S.saveConfig(state.config); applyThemeAndPrefs(); });
    $("chkLoop").addEventListener("change", (e) => { state.config.loop = e.target.checked; S.saveConfig(state.config); });
    $("selMusicMode").addEventListener("change", (e) => { state.config.musicMode = e.target.value; S.saveConfig(state.config); Audio.setMode(e.target.value); syncSoundIcons(); });
    $("inVolume").addEventListener("input", (e) => { state.config.volume = Number(e.target.value); S.saveConfig(state.config); Audio.setVolume(state.config.volume); });

    $("audioFileInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await S.saveCustomAudio(file, file.name);
      state.config.audioName = file.name;
      state.config.musicMode = "custom";
      S.saveConfig(state.config);
      Audio.setCustomBlob(file);
      Audio.setMode("custom");
      $("selMusicMode").value = "custom";
      $("audioFileName").textContent = file.name;
      showToast(`Loaded soundtrack: ${file.name}`);
    });

    $("btnExportVideo").addEventListener("click", handleExportVideo);
    $("btnCopyShareLink").addEventListener("click", copyShareLink);
    $("btnExportJson").addEventListener("click", exportJsonBackup);
    $("importJsonInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed.config) { state.config = { ...structuredClone(S.DEFAULT_CONFIG), ...parsed.config }; S.saveConfig(state.config); }
        if (Array.isArray(parsed.wishes)) { state.wishes = parsed.wishes; S.saveWishes(state.wishes); }
        applyThemeAndPrefs(); renderStory(); renderCountdown(); renderWishes(); populateStoryForm();
        showToast("Story backup imported!");
      } catch {
        showToast("Invalid JSON backup file.");
      }
      e.target.value = "";
    });

    $("btnGuestToggle").addEventListener("click", () => setGuestMode(true));
    $("btnEnterGuest").addEventListener("click", () => setGuestMode(true));
    $("btnExitGuest").addEventListener("click", () => setGuestMode(false));
    $("btnResetDemo").addEventListener("click", async () => {
      if (!global.confirm("Reset all customized text, uploaded photos/videos, and wishes back to the demo?")) return;
      await S.resetAll();
      state.config = S.loadConfig(); state.wishes = S.loadWishes();
      Audio.setCustomBlob(null);
      await loadMediaWithUrls();
      applyThemeAndPrefs(); renderStory(); renderCountdown(); renderChapterBars(); renderGallery(); renderWishes(); renderStudioMedia(); renderStudioTimeline();
      showToast("Reset to demo content.");
    });

    $("lbClose").addEventListener("click", closeLightbox);
    $("lbPrev").addEventListener("click", () => openLightbox((state.lightboxIdx - 1 + state.media.length) % state.media.length));
    $("lbNext").addEventListener("click", () => openLightbox((state.lightboxIdx + 1) % state.media.length));
    $("lightbox").addEventListener("click", (e) => { if (e.target === $("lightbox")) closeLightbox(); });

    document.addEventListener("keydown", (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      const typing = tag === "input" || tag === "textarea" || tag === "select";
      if (e.key === "Escape") {
        if (!$("lightbox").hidden) closeLightbox();
        else if (!$("shortcutsModal").hidden) toggleShortcuts(false);
        else if (!$("studioDrawer").hidden) closeStudio();
        return;
      }
      if (typing) return;
      if (e.key === "?") { toggleShortcuts(); }
      else if (e.key === " ") { e.preventDefault(); togglePlay(); }
      else if (e.key === "ArrowRight") {
        if (!$("lightbox").hidden) openLightbox((state.lightboxIdx + 1) % state.media.length);
        else goToSlide(state.activeIdx + 1, true);
      } else if (e.key === "ArrowLeft") {
        if (!$("lightbox").hidden) openLightbox((state.lightboxIdx - 1 + state.media.length) % state.media.length);
        else goToSlide(state.activeIdx - 1, true);
      } else if (e.key.toLowerCase() === "e" && !document.body.classList.contains("is-guest")) openStudio("media");
      else if (e.key.toLowerCase() === "p") setGuestMode(!document.body.classList.contains("is-guest"));
      else if (e.key.toLowerCase() === "c") { Audio.playChime(); state.fx.burstConfetti(); }
    });
  }

  function setupScrollReveal() {
    if (!("IntersectionObserver" in global)) {
      document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) { entry.target.classList.add("is-visible"); io.unobserve(entry.target); }
        }
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  }

  async function init() {
    state.fx = new global.VesperFX($("fxCanvas"));
    const shared = decodeShareHash();
    if (shared) {
      state.config = { ...structuredClone(S.DEFAULT_CONFIG), ...shared };
      document.body.classList.add("is-guest");
    }
    await loadMediaWithUrls();
    const customAudio = await S.loadCustomAudio();
    if (customAudio?.blob) Audio.setCustomBlob(customAudio.blob);
    applyThemeAndPrefs();
    renderStory();
    renderCountdown();
    global.setInterval(renderCountdown, 1000);
    renderChapterBars();
    renderGallery();
    renderWishes();
    if (state.media.length) {
      const layerA = $("reelLayerA");
      layerA.replaceChildren(h("img", { src: state.media[0].displaySrc, alt: "" }));
      layerA.classList.add("is-active");
    }
    wireEvents();
    state.scroll3d = new global.VesperScroll3D({
      section: $("scrollCinema"),
      frame: $("scFrame"),
      glare: $("scGlare"),
      mediaStack: $("scMediaStack"),
      canvas: $("scrollFxCanvas"),
      orbits: [$("scOrbit0"), $("scOrbit1"), $("scOrbit2"), $("scOrbit3")],
      beats: Array.from(document.querySelectorAll(".sc-beat")),
      ticks: Array.from(document.querySelectorAll(".sc-tick")),
      progressFill: $("scProgressFill"),
      timecodeEl: $("scTimecode"),
      modePillEl: $("scModePill"),
      hintEl: $("scHint"),
      labelEl: $("scFrameLabel"),
      buntingEl: document.querySelector(".bunting-garland"),
      ageEl: $("displayAge"),
    });
    state.scroll3d.refresh(state.media, state.config);
    setupScrollReveal();
    if (new URLSearchParams(global.location.search).get("guest") === "1") {
      document.body.classList.add("is-guest");
    }
    if (shared) {
      showToast(`Opened personalized birthday film for ${state.config.friendName}!`);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
