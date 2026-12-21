/* Vesper Reel — 3D Scroll-Driven Video & Depth Cinema Engine (Zero innerHTML) */
(function (global) {
  "use strict";

  const reducedMotion = Boolean(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const finePointer = Boolean(global.matchMedia && global.matchMedia("(pointer: fine)").matches);

  const THEME_PALETTES = {
    "golden-party": { primary: "#c43e27", gold: "#f2b441", sage: "#4f8e7c", coral: "#e98c6f", sky: "#5080d8", glow: "rgba(242,180,65,0.20)" },
    "confetti-cream": { primary: "#2553b8", gold: "#f09e38", sage: "#3d8b7d", coral: "#e06d5b", sky: "#6fa0f0", glow: "rgba(37,83,184,0.14)" },
    "sunset-polaroid": { primary: "#a63a1c", gold: "#e39b3c", sage: "#6f8d72", coral: "#df7852", sky: "#c98b78", glow: "rgba(227,155,60,0.22)" },
    "cinema-night": { primary: "#d4ad5a", gold: "#e8c474", sage: "#6d9d8b", coral: "#e06d4f", sky: "#7e9ad0", glow: "rgba(212,173,90,0.16)" },
  };

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function makeSvgEl(tag, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
    return el;
  }

  class VesperScroll3D {
    constructor(opts) {
      this.section = opts.section;
      this.frame = opts.frame;
      this.glare = opts.glare;
      this.mediaStack = opts.mediaStack;
      this.canvas = opts.canvas;
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.orbits = opts.orbits || [];
      this.beats = opts.beats || [];
      this.ticks = opts.ticks || [];
      this.progressFill = opts.progressFill;
      this.timecodeEl = opts.timecodeEl;
      this.modePillEl = opts.modePillEl;
      this.hintEl = opts.hintEl;
      this.labelEl = opts.labelEl;
      this.buntingEl = opts.buntingEl;
      this.ageEl = opts.ageEl;

      this.enabled = !reducedMotion;
      this.theme = "golden-party";
      this.media = [];
      this.config = {};
      this.videoItem = null;
      this.videoEl = null;
      this.photoLayers = [];
      this.targetP = 0;
      this.smoothP = 0;
      this.raf = null;
      this.width = 1;
      this.height = 1;
      this.ribbonSeeds = [];
      this.bokehSeeds = [];
      this.boundCards = new WeakSet();
      this._lastSeekTime = -1;

      this._seedDepthField();
      this.resize();
      this._bindGlobal();
      this.bindCardTilts();
    }

    _seedDepthField() {
      this.bokehSeeds = Array.from({ length: 22 }, (_, i) => ({
        x: ((i * 37) % 100) / 100,
        y: ((i * 53 + 19) % 100) / 100,
        z: 0.25 + ((i * 29) % 75) / 100,
        r: 18 + (i % 5) * 14,
        speed: 0.12 + (i % 4) * 0.08,
        phase: i * 0.7,
      }));
      this.ribbonSeeds = Array.from({ length: 30 }, (_, i) => ({
        x: ((i * 41 + 7) % 98) / 100,
        baseY: ((i * 61 + 11) % 140) / 100 - 0.2,
        w: 8 + (i % 4) * 4,
        h: 4 + (i % 3) * 2.5,
        z: 0.35 + ((i * 17) % 65) / 100,
        spin: 2.2 + (i % 5) * 1.1,
        phase: i * 0.9,
        colorIdx: i % 5,
      }));
    }

    _bindGlobal() {
      global.addEventListener("resize", () => {
        this.resize();
        this._updateTargetFromScroll();
        this._scheduleFrame();
      }, { passive: true });
      global.addEventListener("scroll", () => {
        this._updateTargetFromScroll();
        this._scheduleFrame();
      }, { passive: true });
    }

    resize() {
      if (!this.canvas) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.width = Math.max(1, Math.round(rect.width));
      this.height = Math.max(1, Math.round(rect.height));
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag) && !reducedMotion;
      if (!this.section) return;
      this.section.classList.toggle("is-disabled", !this.enabled);
      if (this.enabled) {
        this.resize();
        this._updateTargetFromScroll();
        this._renderFrame(this.smoothP);
      } else {
        if (this.buntingEl) this.buntingEl.style.transform = "";
        if (this.ageEl) this.ageEl.style.transform = "";
      }
    }

    setTheme(theme) {
      this.theme = THEME_PALETTES[theme] ? theme : "golden-party";
      this._scheduleFrame();
    }

    refresh(media, config) {
      this.media = Array.isArray(media) ? media : [];
      this.config = config || {};
      this.theme = THEME_PALETTES[this.config.theme] ? this.config.theme : "golden-party";
      this.setEnabled(this.config.scroll3d !== false);

      this._updateBeatsCopy();
      this._rebuildMediaStage();
      this._rebuildOrbits();
      this.bindCardTilts();
      this._updateTargetFromScroll();
      this._renderFrame(this.smoothP);
    }

    _updateBeatsCopy() {
      const name = this.config.friendName || "Friend";
      const tl = Array.isArray(this.config.timeline) ? this.config.timeline : [];
      const beatCopy = [
        { k: "01 · Opening Frame", t: `Scroll the film made for ${name}.`, s: this.config.subtitle || "Every twist, laugh, and milestone suspended in depth." },
        { k: "02 · The Memories", t: tl[1]?.title || "Unplanned nights that became classics.", s: tl[1]?.body || "Frames tilt forward as you scroll — upload a video clip to scrub it live." },
        { k: "03 · Turning Point", t: tl[2]?.title || "Always showing up when it mattered.", s: tl[2]?.body || "The kind of friendship that turns ordinary years into a story worth replaying." },
        { k: "04 · Next Orbit", t: `Here is to chapter ${this.config.age || 21}, ${name}.`, s: this.config.capsule || "Keep scrolling to blow out the candles and unseal your birthday letter." },
      ];
      this.beats.forEach((el, i) => {
        const b = beatCopy[i];
        if (!el || !b) return;
        const kEl = el.querySelector(".sc-beat-kicker");
        const hEl = el.querySelector(".sc-beat-title");
        const pEl = el.querySelector(".sc-beat-sub");
        if (kEl) kEl.textContent = b.k;
        if (hEl) hEl.textContent = b.t;
        if (pEl) pEl.textContent = b.s;
      });
    }

    _pickVideoItem() {
      const vids = this.media.filter((m) => m.kind === "video" && m.displaySrc);
      if (!vids.length) return null;
      if (this.config.scrollVideoId) {
        const chosen = vids.find((m) => m.id === this.config.scrollVideoId);
        if (chosen) return chosen;
      }
      return vids[0];
    }

    _rebuildMediaStage() {
      if (!this.mediaStack) return;
      this.mediaStack.replaceChildren();
      this.videoEl = null;
      this.photoLayers = [];
      this._lastSeekTime = -1;

      const videoItem = this._pickVideoItem();
      this.videoItem = videoItem;

      if (videoItem) {
        const vid = document.createElement("video");
        vid.src = videoItem.displaySrc;
        vid.className = "sc-media-layer is-visible";
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = "auto";
        vid.setAttribute("aria-label", videoItem.caption || videoItem.name || "Scroll-controlled birthday video");
        vid.addEventListener("loadedmetadata", () => {
          this._renderFrame(this.smoothP);
        });
        this.mediaStack.appendChild(vid);
        this.videoEl = vid;
        if (this.modePillEl) this.modePillEl.textContent = "Live Video Scrub";
        if (this.labelEl) this.labelEl.textContent = `Scrubbing · ${videoItem.name || "Video Clip"}`;
        if (this.hintEl) this.hintEl.textContent = "Scroll down to scrub your video frame-by-frame in 3D";
        return;
      }

      const imgs = this.media.filter((m) => m.kind !== "video" && m.displaySrc);
      const sourceList = imgs.length ? imgs : [];
      sourceList.slice(0, 6).forEach((item, i) => {
        const img = document.createElement("img");
        img.src = item.displaySrc;
        img.alt = item.caption || item.name || "Birthday memory frame";
        img.className = "sc-media-layer" + (i === 0 ? " is-visible" : "");
        this.mediaStack.appendChild(img);
        this.photoLayers.push(img);
      });
      if (!sourceList.length) {
        const svg = makeSvgEl("svg", { viewBox: "0 0 800 450", class: "sc-media-layer is-visible" });
        svg.appendChild(makeSvgEl("rect", { width: 800, height: 450, fill: "#fdeede" }));
        this.mediaStack.appendChild(svg);
      }
      if (this.modePillEl) this.modePillEl.textContent = "3D Photo Sequence";
      if (this.labelEl) this.labelEl.textContent = "3D Scroll Reel";
      if (this.hintEl) this.hintEl.textContent = "Scroll slowly to glide through memories in 3D depth";
    }

    _rebuildOrbits() {
      const photos = this.media.filter((m) => m.kind !== "video" && m.displaySrc);
      const pool = photos.length ? photos : this.media;
      this.orbits.forEach((card, i) => {
        const item = pool[i % Math.max(1, pool.length)];
        const imgEl = card.querySelector("img");
        const capEl = card.querySelector(".sc-orbit-cap");
        if (!item) {
          card.hidden = true;
          return;
        }
        card.hidden = false;
        if (imgEl) {
          if (item.kind === "video") {
            imgEl.style.display = "none";
          } else {
            imgEl.style.display = "block";
            imgEl.src = item.displaySrc;
            imgEl.alt = item.name || "Memory preview";
          }
        }
        if (capEl) capEl.textContent = item.date || item.name || `Frame 0${i + 1}`;
      });
    }

    _updateTargetFromScroll() {
      if (!this.section || !this.enabled) return;
      const rect = this.section.getBoundingClientRect();
      const vh = global.innerHeight || 900;
      const stickyTop = 68;
      const runway = Math.max(1, rect.height - (vh - stickyTop));
      const traveled = stickyTop - rect.top;
      this.targetP = clamp(traveled / runway, 0, 1);

      // Subtle global page parallax
      const scrollY = global.scrollY || 0;
      if (this.buntingEl) {
        const shift = clamp(scrollY * 0.14, 0, 38);
        this.buntingEl.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
      }
      if (this.ageEl) {
        const ageRect = this.ageEl.getBoundingClientRect();
        const norm = clamp((vh - ageRect.top) / (vh + ageRect.height), 0, 1);
        const y = lerp(24, -18, norm);
        const sc = lerp(0.94, 1.04, smoothstep(norm * 1.4));
        this.ageEl.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
      }
    }

    _scheduleFrame() {
      if (this.raf || !this.enabled) return;
      const tick = () => {
        const delta = this.targetP - this.smoothP;
        this.smoothP += delta * 0.16;
        if (Math.abs(delta) < 0.0007) this.smoothP = this.targetP;

        this._renderFrame(this.smoothP);

        if (Math.abs(this.targetP - this.smoothP) >= 0.0007) {
          this.raf = global.requestAnimationFrame(tick);
        } else {
          this.raf = null;
        }
      };
      this.raf = global.requestAnimationFrame(tick);
    }

    _renderFrame(p) {
      if (!this.frame) return;

      // 1. 3D Cinema Frame choreography (tilt in -> hero lock -> depth glide out)
      let rx = 0;
      let ry = 0;
      let tz = 0;
      let sc = 1;
      if (p < 0.30) {
        const t = smoothstep(p / 0.30);
        rx = lerp(20, 0, t);
        ry = lerp(-13, 0, t);
        tz = lerp(-140, 0, t);
        sc = lerp(0.80, 1.0, t);
      } else if (p < 0.72) {
        const t = (p - 0.30) / 0.42;
        rx = Math.sin(t * Math.PI) * -2.8;
        ry = Math.sin(t * Math.PI * 2) * 4.5;
        tz = lerp(0, 44, Math.sin(t * Math.PI));
        sc = lerp(1.0, 1.055, Math.sin(t * Math.PI));
      } else {
        const t = smoothstep((p - 0.72) / 0.28);
        rx = lerp(0, -14, t);
        ry = lerp(0, 9, t);
        tz = lerp(44, -95, t);
        sc = lerp(1.0, 0.86, t);
      }

      this.frame.style.transform = `translate3d(0, 0, ${tz.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
      if (this.glare) {
        const gx = clamp(50 - ry * 3.4, 8, 92);
        const gy = clamp(50 - rx * 2.4, 12, 88);
        const go = clamp(0.18 + (Math.abs(rx) + Math.abs(ry)) * 0.015, 0.14, 0.42);
        this.glare.style.background = `radial-gradient(circle at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(255,255,255,${go.toFixed(2)}), rgba(255,255,255,0) 60%)`;
      }

      // 2. Real <video> scroll scrubbing OR smooth cross-dissolving photo sequence
      const virtualTotalSec = this.videoEl && Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0
        ? Math.max(0.5, this.videoEl.duration - (Number(this.videoItem?.startSec) || 0))
        : Math.max(4, this.photoLayers.length * 4);

      if (this.videoEl && Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0) {
        const start = clamp(Number(this.videoItem?.startSec) || 0, 0, Math.max(0, this.videoEl.duration - 0.2));
        const targetTime = clamp(start + p * virtualTotalSec, start, Math.max(start, this.videoEl.duration - 0.05));
        if (!this.videoEl.seeking && Math.abs(targetTime - this._lastSeekTime) > 0.025) {
          this._lastSeekTime = targetTime;
          try { this.videoEl.currentTime = targetTime; } catch { /* Safari seek guard */ }
        }
      } else if (this.photoLayers.length > 0) {
        const n = this.photoLayers.length;
        const scaled = p * Math.max(0, n - 1);
        const activeIdx = Math.round(scaled);
        this.photoLayers.forEach((img, idx) => {
          const signed = idx - scaled;
          const dist = Math.abs(signed);
          const isFront = idx === activeIdx;
          const op = isFront ? 1 : clamp(1 - (dist - 0.42) * 8.0, 0, 0.35);
          const tx = isFront ? clamp(signed * 10, -10, 10) : clamp(signed * 28, -40, 40);
          const zoom = isFront ? 1.02 + p * 0.03 : 0.94;
          img.style.opacity = op.toFixed(3);
          img.style.zIndex = isFront ? "2" : "1";
          img.style.transform = `translate3d(${tx.toFixed(1)}%, 0, 0) scale(${zoom.toFixed(3)})`;
          img.classList.toggle("is-visible", op > 0.02);
        });
      }

      // 3. Orbiting 3D Polaroid cards at distinct Z-depths (kept comfortably inside viewport)
      const orbitVectors = [
        { x0: -6, x1: 22, y0: 36, y1: -44, z0: -120, z1: 70, r0: -10, r1: -3, ry0: 20, ry1: 10 },
        { x0: 6, x1: -22, y0: -38, y1: 42, z0: 80, z1: -100, r0: 9, r1: 3, ry0: -18, ry1: -9 },
        { x0: -4, x1: 24, y0: -44, y1: 32, z0: 95, z1: -80, r0: 7, r1: -5, ry0: 15, ry1: 8 },
        { x0: 4, x1: -22, y0: 42, y1: -36, z0: -110, z1: 90, r0: -9, r1: 5, ry0: -20, ry1: -8 },
      ];
      this.orbits.forEach((card, i) => {
        const v = orbitVectors[i % orbitVectors.length];
        const x = lerp(v.x0, v.x1, p);
        const y = lerp(v.y0, v.y1, p);
        const z = lerp(v.z0, v.z1, p);
        const rz = lerp(v.r0, v.r1, p);
        const ryCard = lerp(v.ry0, v.ry1, p);
        const op = clamp(Math.sin(p * Math.PI) * 1.65 + 0.16, 0.18, 0.96);
        card.style.opacity = op.toFixed(3);
        card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${ryCard.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg)`;
      });

      // 4. Story beats crossfade
      const windows = [
        [0.0, 0.27],
        [0.25, 0.54],
        [0.52, 0.78],
        [0.76, 1.01],
      ];
      this.beats.forEach((el, i) => {
        const [a, b] = windows[i];
        let op = 0;
        if (p >= a && p <= b) {
          const local = (p - a) / (b - a);
          const fadeIn = i === 0 ? 1 : smoothstep(local / 0.22);
          const fadeOut = i === this.beats.length - 1 ? 1 : smoothstep((1 - local) / 0.22);
          op = Math.min(fadeIn, fadeOut);
        }
        const lift = lerp(16, 0, op);
        el.style.opacity = op.toFixed(3);
        el.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0)`;
        el.classList.toggle("is-active", op > 0.35);
      });

      // 5. Progress bar, ticks, timecode
      if (this.progressFill) this.progressFill.style.transform = `scaleX(${p.toFixed(4)})`;
      this.ticks.forEach((tk, i) => tk.classList.toggle("is-reached", p >= i / Math.max(1, this.ticks.length - 1) - 0.04));
      if (this.timecodeEl) {
        this.timecodeEl.textContent = `${fmtTime(p * virtualTotalSec)} / ${fmtTime(virtualTotalSec)}`;
      }

      // 6. Scroll-driven procedural 3D Canvas backdrop
      this._drawCanvas(p);
    }

    _drawCanvas(p) {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const pal = THEME_PALETTES[this.theme] || THEME_PALETTES["golden-party"];
      const ribbonColors = [pal.primary, pal.gold, pal.sage, pal.coral, pal.sky];

      ctx.clearRect(0, 0, w, h);

      // Soft rotating golden sunbeams radiating behind 3D frame
      ctx.save();
      ctx.translate(w * 0.5, h * 0.48);
      const maxR = Math.hypot(w, h) * 0.65;
      const rayCount = 12;
      const rotBase = p * Math.PI * 0.65;
      for (let i = 0; i < rayCount; i += 1) {
        const a0 = rotBase + (i / rayCount) * Math.PI * 2;
        const a1 = a0 + Math.PI / (rayCount * 2.4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxR, a0, a1);
        ctx.closePath();
        ctx.fillStyle = pal.glow;
        ctx.globalAlpha = 0.22 + 0.12 * Math.sin(p * Math.PI + i);
        ctx.fill();
      }

      // Delicate expanding aperture ring driven by scroll
      const ringR = Math.min(w, h) * lerp(0.28, 0.56, p);
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.08, p));
      ctx.stroke();

      ctx.globalAlpha = 0.08;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Parallax depth bokeh orbs
      for (const b of this.bokehSeeds) {
        const cx = (b.x + Math.sin(p * 4 + b.phase) * 0.03 * b.z) * w;
        const cy = (b.y - (p - 0.5) * b.speed * 1.4 * b.z) * h;
        const radius = b.r * (0.75 + p * 0.45 * b.z);
        ctx.globalAlpha = 0.06 + 0.08 * b.z;
        ctx.fillStyle = ribbonColors[Math.floor(b.phase) % ribbonColors.length];
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Simulated 3D tumbling confetti ribbons scrubbed by scroll position
      for (const r of this.ribbonSeeds) {
        const rx = (r.x + Math.sin(p * 5 + r.phase) * 0.035) * w;
        const ry = (r.baseY + p * (0.45 + r.z * 0.65)) * h;
        const flip = Math.cos(p * r.spin * Math.PI + r.phase);
        const angle = p * Math.PI * (1.5 + r.z) + r.phase;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(angle);
        ctx.scale(Math.max(0.18, Math.abs(flip)), 1);
        ctx.globalAlpha = 0.34 + r.z * 0.34;
        ctx.fillStyle = ribbonColors[r.colorIdx];
        ctx.fillRect(-r.w / 2, -r.h / 2, r.w, r.h);
        ctx.restore();
      }

      ctx.globalAlpha = 1;
    }

    bindCardTilts() {
      if (!finePointer || reducedMotion) return;
      const targets = document.querySelectorAll(".memory-card, .envelope");
      targets.forEach((el) => {
        if (this.boundCards.has(el)) return;
        this.boundCards.add(el);
        el.addEventListener("pointermove", (e) => {
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const px = (e.clientX - rect.left) / rect.width - 0.5;
          const py = (e.clientY - rect.top) / rect.height - 0.5;
          const rx = clamp(-py * 7, -5, 5);
          const ry = clamp(px * 8, -6, 6);
          el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
        });
        el.addEventListener("pointerleave", () => {
          el.style.transform = "";
        });
      });
    }
  }

  global.VesperScroll3D = VesperScroll3D;
})(window);
