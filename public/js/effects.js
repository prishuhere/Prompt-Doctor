import { PETAL_SPECS, STAR_COORDS, STORY_CHAPTERS } from "./constants.js";

function populateStoryParticles() {
  const starField = document.getElementById("story-stars");
  if (starField && starField.childElementCount === 0) {
    const frag = document.createDocumentFragment();
    for (const [left, top, twinkleSec] of STAR_COORDS) {
      const star = document.createElement("i");
      star.style.left = `${left}%`;
      star.style.top = `${top}%`;
      star.style.setProperty("--tw", `${twinkleSec}s`);
      frag.appendChild(star);
    }
    starField.appendChild(frag);
  }

  const petalField = document.getElementById("story-petals");
  if (petalField && petalField.childElementCount === 0) {
    const frag = document.createDocumentFragment();
    for (const [xPct, sizePx, durSec, delaySec, swayVw] of PETAL_SPECS) {
      const petal = document.createElement("span");
      petal.style.setProperty("--x", `${xPct}%`);
      petal.style.setProperty("--s", `${sizePx}px`);
      petal.style.setProperty("--d", `${durSec}s`);
      petal.style.setProperty("--dl", `${delaySec}s`);
      petal.style.setProperty("--sway", `${swayVw}vw`);
      frag.appendChild(petal);
    }
    petalField.appendChild(frag);
  }
}

function initMicroInteractions() {
  document.addEventListener("pointermove", (e) => {
    const panel = e.target.closest && e.target.closest(".panel");
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    panel.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    panel.style.setProperty("--my", `${e.clientY - rect.top}px`);
  });

  document.addEventListener("pointerdown", (e) => {
    const btn =
      e.target.closest && e.target.closest(".btn, .preset-chip, .jump-btn");
    if (!btn || btn.disabled) return;
    const rect = btn.getBoundingClientRect();
    const dot = document.createElement("span");
    dot.className = "ripple";
    dot.setAttribute("aria-hidden", "true");
    dot.style.left = `${e.clientX - rect.left}px`;
    dot.style.top = `${e.clientY - rect.top}px`;
    btn.appendChild(dot);
    window.setTimeout(() => dot.remove(), 650);
  });

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08 }
    );
    document.querySelectorAll(".feature-band, .hero-band").forEach((section) => {
      section.classList.add("reveal-on-scroll");
      io.observe(section);
    });
  }
}

function initScrollStory() {
  const bg = document.getElementById("story-bg");
  const hud = document.getElementById("story-hud");
  if (!bg || !hud) return;

  const idxEl = document.getElementById("story-index");
  const titleEl = document.getElementById("story-title");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  let ticking = false;
  let lastChapter = -1;

  function update() {
    ticking = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? clamp(window.scrollY / max) : 0;
    const set = (k, v) => bg.style.setProperty(k, v.toFixed(4));

    set("--p", p);
    if (!reduce) set("--gate", smooth(0, 0.2, p));
    set("--o-sun", 1 - smooth(0, 0.3, p));
    set("--o-fuji", smooth(0.1, 0.26, p) * (1 - smooth(0.5, 0.68, p)));
    set("--o-petal", smooth(0.28, 0.42, p) * (1 - smooth(0.62, 0.8, p)));
    set("--o-pagoda", smooth(0.5, 0.68, p) * (1 - smooth(0.88, 1, p) * 0.4));
    set("--o-waves", smooth(0.72, 0.92, p));
    set("--o-night", smooth(0.55, 0.9, p));

    hud.style.setProperty("--p", p.toFixed(4));

    const chapterIdx = STORY_CHAPTERS.findIndex((c) => p < c[0]);
    if (chapterIdx !== -1 && chapterIdx !== lastChapter) {
      lastChapter = chapterIdx;
      idxEl.textContent = STORY_CHAPTERS[chapterIdx][1];
      titleEl.textContent = STORY_CHAPTERS[chapterIdx][2];
    }
  }

  const schedule = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  update();
}

export function initVisualEffects() {
  populateStoryParticles();
  initMicroInteractions();
  initScrollStory();
}
