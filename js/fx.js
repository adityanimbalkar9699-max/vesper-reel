/* Vesper Reel — 60fps Canvas2D Golden Bokeh & Celebration Confetti Engine */
(function (global) {
  "use strict";

  const reducedMotion = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;

  class VesperFX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.embers = [];
      this.confetti = [];
      this.enabled = !reducedMotion;
      this.raf = null;
      this.width = 0;
      this.height = 0;
      this.accent = "#c8a45d";

      this.resize();
      this._seedEmbers();
      global.addEventListener("resize", () => this.resize());
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this._stopLoop();
        else this._ensureLoop();
      });
      this._ensureLoop();
    }

    setAccent(color) {
      if (color) this.accent = color;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag) && !reducedMotion;
      if (!this.enabled) {
        this.ctx.clearRect(0, 0, this.width, this.height);
      } else {
        this._ensureLoop();
      }
    }

    resize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.width = global.innerWidth;
      this.height = global.innerHeight;
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _seedEmbers() {
      this.embers = Array.from({ length: 24 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 1.2 + Math.random() * 2.8,
        vy: -0.15 - Math.random() * 0.25,
        vx: (Math.random() - 0.5) * 0.22,
        a: 0.1 + Math.random() * 0.28,
      }));
    }

    burstConfetti(originX, originY, count = 90) {
      if (reducedMotion) return;
      const cx = originX ?? this.width * 0.5;
      const cy = originY ?? this.height * 0.42;
      const colors = [this.accent, "#f2b441", "#4f8e7c", "#e98c6f", "#5080d8", "#fff5e4"];
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
        const speed = 5 + Math.random() * 10;
        this.confetti.push({
          x: cx + (Math.random() - 0.5) * 60,
          y: cy + (Math.random() - 0.5) * 24,
          vx: Math.cos(angle) * speed * (0.7 + Math.random() * 0.7),
          vy: Math.sin(angle) * speed - Math.random() * 2,
          w: 5 + Math.random() * 6,
          h: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.22,
          color: colors[i % colors.length],
          life: 1,
        });
      }
      this._ensureLoop();
    }

    _ensureLoop() {
      if (this.raf || document.hidden) return;
      const step = () => {
        this.ctx.clearRect(0, 0, this.width, this.height);

        if (this.enabled) {
          for (const p of this.embers) {
            p.x += p.vx;
            p.y += p.vy;
            if (p.y < -10) { p.y = this.height + 10; p.x = Math.random() * this.width; }
            if (p.x < -10) p.x = this.width + 10;
            if (p.x > this.width + 10) p.x = -10;
            this.ctx.globalAlpha = p.a;
            this.ctx.fillStyle = this.accent;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            this.ctx.fill();
          }
        }

        const nextConfetti = [];
        for (const c of this.confetti) {
          c.x += c.vx;
          c.y += c.vy;
          c.vy += 0.22;
          c.vx *= 0.99;
          c.rot += c.vrot;
          c.life -= 0.009;
          if (c.life > 0 && c.y < this.height + 40) {
            this.ctx.save();
            this.ctx.translate(c.x, c.y);
            this.ctx.rotate(c.rot);
            this.ctx.globalAlpha = Math.max(0, c.life);
            this.ctx.fillStyle = c.color;
            this.ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
            this.ctx.restore();
            nextConfetti.push(c);
          }
        }
        this.confetti = nextConfetti;
        this.ctx.globalAlpha = 1;

        if (this.enabled || this.confetti.length > 0) {
          this.raf = global.requestAnimationFrame(step);
        } else {
          this.raf = null;
        }
      };
      this.raf = global.requestAnimationFrame(step);
    }

    _stopLoop() {
      if (this.raf) {
        global.cancelAnimationFrame(this.raf);
        this.raf = null;
      }
    }
  }

  global.VesperFX = VesperFX;
})(window);
