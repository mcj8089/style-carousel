// src/ui/ui.js — DOM 覆盖层：菜单 / 换装 HUD / 惯性衣架 / 引导 / 结算 / 分享
// 全部控件由 styles.css 的糖果卡通材质 + 内联 SVG 绘制（零 UI 生图），文案一律走 t()。
import { t } from "core/i18n.js";
import { open as shareOpen, PLATFORMS, inviteText } from "core/share.js";
import { rewarded, canShow, track } from "core/ads.js";
import { sfx, toggleMute } from "core/audio.js";
import { KineticStrip } from "game/input.js";
import { thumbFile } from "config/wardrobe.js";
import { GAME } from "config/game.config.js";
import { PLAY_CATEGORIES, CATEGORY_ICONS } from "art/theme.js";
import { LEVELS } from "config/levels.js";

const root = () => document.getElementById("ui-root");
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};

/** 文字写入统一走 textContent，用户输入绝不拼进 innerHTML */
function button(labelKey, variant = "", onClick, iconSvg = "") {
  const b = el("button", `btn ${variant}`);
  if (iconSvg) { const i = el("span", "btn__icon"); i.innerHTML = iconSvg; b.appendChild(i); }
  const s = el("span", "btn__label", t(labelKey));
  b.appendChild(s);
  b.addEventListener("click", onClick);
  return b;
}

/* SVG 统一不带内部 class，尺寸/居中全部交给 .btn__icon（此前 SVG 自带同名 class 导致缩小且左上角对齐） */
const ICONS = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-5H9v5H5a1 1 0 01-1-1z"/></svg>',
  levels: '<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9.2"/><path d="M9.6 9.2a2.6 2.6 0 115 1c-.6 1-2.6 1.4-2.6 3M12 17.2h.01"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  extra: '<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.6-5.2 4.6 1.6 6.8L12 17.3 5.8 20.9l1.6-6.8L2.2 8.9l6.9-.6z"/></svg>',
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11a8 8 0 108-8v3l5-4-5-4v3A11 11 0 001 11"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="14" r="3.6"/></svg>',
  dice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.01M16 16h.01M12 12h.01"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.7 5.7 21l1.5-7L2 9.3l7-.8z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7z"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7z"/></svg>',
  free: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6M19.6 6.4a8 8 0 010 11.2"/></svg>',
  muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6"/></svg>'
};

/** 10 个平台各自独立的内联 SVG 品牌图标（此前全部复用同一个空心圆） */
const SHARE_ICONS = {
  fb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 21v-8h2.8l.4-3.2h-3.2V7.7c0-.9.3-1.5 1.6-1.5h1.7V3.3c-.4-.1-1.4-.2-2.6-.2-2.6 0-4.4 1.6-4.4 4.5v2.2H7.6V13h3.2v8z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20"/></svg>',
  reddit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 6V3l3.6.8M5.5 8.5L4 7.7M18.5 8.5L20 7.7M9 13h.01M15 13h.01M8.8 16.4c1.9 1.3 4.5 1.3 6.4 0"/></svg>',
  discord: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7.5c3.4-1.3 7.6-1.3 11 0l1.6 9.2c-2 1.6-4.3 2.3-7.1 2.3s-5.1-.7-7.1-2.3z"/><path d="M9.5 12h.01M14.5 12h.01M9 15.2c1.7 1 4.3 1 6 0"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 11.6a8.2 8.2 0 01-12 7.2L4 20.2l1.4-4.2a8.2 8.2 0 1114.8-4.4z"/><path d="M8.6 9.2c.2 2.8 2.5 5.1 5.3 5.3l.8-1.4-1.9-1-.7.8c-1-.4-1.8-1.2-2.2-2.2l.8-.7-1-1.9z"/></svg>',
  telegram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4L3 11l5 2 2 6 3-4 5 3z"/><path d="M8 13l9-7-6 10"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7.5 10v7M7.5 7.2h.01M11 17v-4c0-1.7 1-2.7 2.5-2.7S16 11.3 16 13v4"/></svg>',
  yt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2.2" y="5" width="19.6" height="14" rx="4"/><path d="M10 9.2l5 2.8-5 2.8z"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v11.4a3.6 3.6 0 11-3-3.5"/><path d="M14 3c.4 2.7 2.2 4.4 5 4.7"/></svg>',
  ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.4 6.6h.01"/></svg>'
};

const SHARE_COLORS = {
  fb: "#4267b2", x: "#2b2b33", reddit: "#f4511e", discord: "#5865f2",
  whatsapp: "#1fab54", telegram: "#229ed9", linkedin: "#0a66c2",
  yt: "#e62117", tiktok: "#d81b60", ig: "#c13584"
};

/** 角落/工具图标按钮：只显示图标，尺寸与所有 .btn 一致 */
function iconBtn(labelKey, iconKey, onClick) {
  const b = el("button", "btn btn--ghost btn--bare");
  b.setAttribute("aria-label", t(labelKey));
  b.title = t(labelKey);
  const i = el("span", "btn__icon"); i.innerHTML = ICONS[iconKey] || ICONS.share;
  b.appendChild(i);
  b.addEventListener("click", onClick);
  return b;
}

function corner(actions) {
  const c = el("div", "corner-actions");
  actions.forEach((a) => c.appendChild(a));
  return c;
}

export const UI = {
  onAction: null,
  guideKey: null,
  strip: null,
  stripEl: null,
  _trayCat: "",
  _dressLayer: null,

  init(handlers) { this.onAction = handlers; },
  act(name, payload) { this.onAction?.[name]?.(payload); },

  /** 清屏（与结算面板 clear 区分，避免对象字面量同名方法静默覆盖） */
  reset() {
    root().replaceChildren();
    this.strip = null; this.stripEl = null; this._trayCat = ""; this._dressLayer = null;
  },

  /* ---------------- 主菜单：居中糖果卡片 ---------------- */
  menu({ best = 0, level = 1 } = {}) {
    this.reset();
    const screen = el("div", "menu-screen");
    const panel = el("div", "panel menu-card menu");
    panel.appendChild(el("div", "menu-card__badge", "★"));
    panel.appendChild(el("h1", "panel__title", t("game.title")));
    panel.appendChild(el("p", "panel__sub", t("game.tagline")));
    const stats = el("div", "hud__group menu-card__stats");
    stats.append(el("span", "chip", `${t("hud.level")} ${level}`),
      el("span", "chip", `${t("overlay.bestLabel")} ${best}`));
    panel.appendChild(stats);
    const row = el("div", "btn-row");
    row.append(button("menu.play", "btn--primary", () => this.act("start", "challenge"), ICONS.play));
    panel.appendChild(row);
    panel.appendChild(corner([
      iconBtn("menu.free", "free", () => this.act("start", "free")),
      iconBtn("menu.levels", "levels", () => this.levels()),
      iconBtn("menu.howTo", "help", () => this.coach(this.guideSteps())),
      iconBtn("menu.share", "share", () => this.share({}))
    ]));
    screen.appendChild(panel);
    root().appendChild(screen);
  },

  /** 24 关选择：6x4 网格，一屏排下，不出现滚动条 */
  levels() {
    const m = el("div", "modal");
    const box = el("div", "panel modal__box");
    box.appendChild(el("h2", "panel__title", t("menu.levels")));
    const grid = el("div", "share__grid level-grid");
    grid.style.gridTemplateColumns = "repeat(6, 1fr)";
    for (const lv of LEVELS) {
      const b = el("button", "share__item level-chip", String(lv.id));
      b.addEventListener("click", () => { m.remove(); this.act("selectLevel", lv.id); });
      grid.appendChild(b);
    }
    box.appendChild(grid);
    const row = el("div", "btn-row");
    row.append(button("menu.play", "btn--primary", () => m.remove()));
    box.appendChild(row);
    m.appendChild(box);
    root().appendChild(m);
    m.addEventListener("click", (e) => { if (e.target === m) m.remove(); });
    return m;
  },

  /* ---------------- 换装主界面 ---------------- */
  /** 首建/刷新 HUD、主题卡、分类栏与主操作行；衣架由 setTray 单独维护 */
  dressing(snap) {
    let layer = root().querySelector(".dress-layer");
    if (!layer) {
      layer = el("div", "dress-layer");
      layer.style.cssText = "position:absolute;inset:0;pointer-events:none";
      root().appendChild(layer);
      layer.append(this._buildHud(), this._buildBrief(), this._buildCatRail(),
        this._buildActions(), this._buildTray());
    }
    this._dressLayer = layer;
    this._updateHud(snap);
    this._updateBrief(snap);
    layer.querySelectorAll(".cat").forEach((c) => {
      c.classList.toggle("is-active", c.dataset.cat === snap.activeCat);
    });
    const submit = layer.querySelector(".action-row .btn--primary .btn__label");
    if (submit) submit.textContent = snap.mode === "free" ? t("look.photo") : t("look.submit");
  },

  _soundBtn() {
    const b = iconBtn("hud.sound", "sound", () => {
      const m = toggleMute();
      b.querySelector(".btn__icon").innerHTML = m ? ICONS.muted : ICONS.sound;
      b.setAttribute("aria-label", t(m ? "hud.muted" : "hud.sound"));
      b.title = t(m ? "hud.muted" : "hud.sound");
      if (!m) sfx("sfx_pop", { volume: .4 });
    });
    b.classList.add("hud__sound");
    return b;
  },

  _buildHud() {
    const top = el("div", "hud hud--dress");
    top.style.cssText = "position:absolute;left:16px;right:16px;top:12px";
    const left = el("div", "hud__group");
    left.append(el("span", "chip hud__stage"), el("span", "chip hud__score"),
      el("span", "chip hud__coins"));
    const right = el("div", "hud__group");
    right.append(el("span", "chip hud__stars"), el("span", "chip hud__chances"),
      this._soundBtn(), iconBtn("menu.pause", "pause", () => this.act("pause")));
    top.append(left, right);
    return top;
  },

  _updateHud(s) {
    const q = (sel, txt) => { const n = this._dressLayer?.querySelector(sel); if (n) n.textContent = txt; };
    q(".hud__stage", `${t("hud.level")} ${s.level}`);
    q(".hud__score", `${t("hud.score")} ${s.score}`);
    q(".hud__coins", `${t("hud.coins")} ${s.coins}`);
    q(".hud__stars", `${t("hud.stars")} ${s.stars}`);
    q(".hud__chances", `${t("hud.chances")} ${s.chances}`);
  },

  _buildBrief() {
    const card = el("div", "brief");
    card.append(el("div", "brief__ribbon"), el("div", "brief__title"),
      el("div", "brief__tags"), el("div", "brief__hint", t("look.hint")));
    return card;
  },

  _updateBrief(s) {
    const card = this._dressLayer?.querySelector(".brief");
    if (!card) return;
    const title = card.querySelector(".brief__title");
    const tags = card.querySelector(".brief__tags");
    title.textContent = s.mode === "free" ? t("look.freeTitle") : t("look.brief", { theme: s.theme });
    tags.replaceChildren();
    for (const tag of s.tags) {
      const c = el("span", `tag-chip ${s.hitTags.includes(tag.id) ? "is-hit" : ""}`, tag.label);
      tags.appendChild(c);
    }
  },

  _buildCatRail() {
    const rail = el("div", "cat-rail");
    rail.appendChild(el("div", "cat-rail__title", t("wardrobe.title")));
    const grid = el("div", "cat-rail__grid");
    for (const cat of PLAY_CATEGORIES) {
      const b = el("button", "cat");
      b.dataset.cat = cat;
      b.setAttribute("aria-label", t(`cat.${cat}`));
      b.title = t(`cat.${cat}`);
      const i = el("span", "cat__icon"); i.innerHTML = CATEGORY_ICONS[cat];
      b.appendChild(i);
      b.appendChild(el("span", "cat__name", t(`cat.${cat}`)));
      b.addEventListener("click", () => this.act("category", cat));
      grid.appendChild(b);
    }
    rail.appendChild(grid);
    return rail;
  },

  _buildActions() {
    const row = el("div", "action-row action-dock");
    const tools = el("div", "action-dock__group");
    tools.append(
      iconBtn("look.reset", "reset", () => this.act("reset")),
      iconBtn("look.random", "dice", () => this.act("random")),
      iconBtn("look.photo", "camera", () => this.act("photo"))
    );
    const social = el("div", "action-dock__group");
    social.append(
      iconBtn("menu.share", "share", () => this.share({ score: this._lastScore || 0, canvas: document.getElementById("game-canvas") })),
      iconBtn("menu.home", "home", () => this.act("home")),
      iconBtn("ad.extraLife", "extra", async () => {
        const ok = await rewarded("revive", () => this.act("reward", { kind: "extraLife" }));
        if (!ok) toast(t("ad.unavailable"));
      })
    );
    row.append(tools, el("span", "action-dock__divider"),
      button("look.submit", "btn--primary", () => this.act("submit")),
      el("span", "action-dock__divider"), social);
    return row;
  },

  /* ---------------- 惯性衣架 ---------------- */
  _buildTray() {
    const tray = el("div", "tray");
    const prev = iconBtn("look.prev", "prev", () => this.strip?.page(-1));
    prev.classList.add("tray__arrow");
    const next = iconBtn("look.next", "next", () => this.strip?.page(1));
    next.classList.add("tray__arrow");
    const viewport = el("div", "tray__viewport");
    const stripEl = el("div", "tray__strip");
    viewport.appendChild(stripEl);
    // 分类标签是 absolute 装饰，放在最前，保证 next 箭头仍是 tray 最后一个 button
    tray.append(el("div", "tray__cat"), prev, viewport, next);

    const onChange = (offset) => {
      if (this.stripEl) this.stripEl.style.transform = `translateX(${-offset}px)`;
    };
    this.stripEl = stripEl;
    const step = GAME.play.trayItemW + GAME.play.trayItemGap;
    this.strip = new KineticStrip({
      step, count: 1, viewportWidth: viewport.clientWidth || 600,
      timeConstant: GAME.play.inertiaTimeConstant,
      snapMs: GAME.play.snapMs,
      wheelDelta: GAME.play.wheelDelta,
      onChange
    });

    viewport.addEventListener("pointerdown", (e) => {
      this.strip.begin(e.clientX);
    });
    viewport.addEventListener("pointermove", (e) => {
      if (this.strip.dragging) this.strip.move(e.clientX);
    });
    // 不调用 setPointerCapture：捕获会把 click 目标改成 viewport，单品按钮收不到点击
    const end = () => { if (this.strip?.dragging) this.strip.end(); };
    viewport.addEventListener("pointerup", end);
    viewport.addEventListener("pointercancel", end);
    window.addEventListener("pointerup", end);
    viewport.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.strip.wheel(e.deltaY || e.deltaX);
    }, { passive: false });
    return tray;
  },

  setTray(keys, activeKey = "", cat = this._trayCat) {
    if (!this.strip || !this.stripEl) return;
    const changedCat = cat !== this._trayCat;
    this._trayCat = cat;
    const viewport = this.stripEl.parentElement;
    const step = GAME.play.trayItemW + GAME.play.trayItemGap;
    const frag = document.createDocumentFragment();
    keys.forEach((key, i) => {
      const b = el("button", "tray__item");
      b.dataset.key = key;
      b.dataset.index = String(i);
      if (key === activeKey) b.classList.add("is-active");
      const im = document.createElement("img");
      im.alt = "";
      im.src = thumbFile(key);
      im.onerror = () => { im.style.visibility = "hidden"; };
      b.appendChild(im);
      b.addEventListener("click", () => {
        if (this.strip.didDrag || this.strip.auto || this.strip.dragging) return;
        this.act("equip", key);
        this.strip.snapToIndex(i);
      });
      frag.appendChild(b);
    });
    this.stripEl.replaceChildren(frag);
    this.strip.setBounds(keys.length, viewport.clientWidth || 600);
    if (changedCat) this.strip.reset();
    this.stripEl.style.gridGap = `${GAME.play.trayItemGap}px`;
    this.stripEl.querySelectorAll(".tray__item").forEach((n) => {
      n.style.inlineSize = `${GAME.play.trayItemW}px`;
    });
    const label = this._dressLayer?.querySelector(".tray__cat");
    if (label) label.textContent = t(`cat.${cat}`);
  },

  tick(now) { this.strip?.update(now); },
  page(dir) { this.strip?.page(dir); },

  /* ---------------- 触屏控制 ---------------- */
  touchControls() {
    if (!document.body.classList.contains("pg-touch")) return;
    const wrap = el("div", "touch-controls");
    const mk = (dir) => {
      const b = el("button", "btn btn--ghost btn--bare");
      b.setAttribute("aria-label", t(dir < 0 ? "look.prev" : "look.next"));
      const i = el("span", "btn__icon");
      i.innerHTML = dir < 0 ? ICONS.prev : ICONS.next;
      b.appendChild(i);
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); this.page(dir); });
      return b;
    };
    wrap.append(mk(-1), mk(1));
    root().appendChild(wrap);
  },

  /* ---------------- 新手引导：居中紧凑卡片 ---------------- */
  guideSteps() {
    return [["guide.category", "1"], ["guide.equip", "2"], ["guide.swipe", "↔"], ["guide.submit", "★"]];
  },

  guide(force = false, storeKey = "pg-guide-done") {
    if (!force && localStorage.getItem(storeKey)) return false;
    const overlay = el("div", "guide");
    const card = el("div", "panel guide__card");
    card.appendChild(el("div", "guide__badge", "✦"));
    card.appendChild(el("h2", "panel__title", t("guide.title")));
    card.appendChild(el("p", "panel__sub guide__sub", t("guide.subtitle")));
    const steps = el("div", "guide__steps");
    this.guideSteps().forEach(([k, key]) => {
      const step = el("div", "guide__step");
      step.append(el("kbd", "key pulse", key), el("span", "guide__step-text", t(k)));
      steps.appendChild(step);
    });
    card.appendChild(steps);
    const foot = el("div", "guide__foot");
    const ok = button("guide.skip", "btn--primary", () => {
      localStorage.setItem(storeKey, "1"); overlay.remove();
      this.guideKey = null; this.act("guide-done");
    });
    ok.classList.add("guide__ok");
    foot.appendChild(ok);
    card.appendChild(foot);
    overlay.appendChild(card);
    root().appendChild(overlay);
    this.guideKey = "active";
    return true;
  },

  coach(steps = this.guideSteps(), { storeKey = "pg-coach-done" } = {}) {
    if (localStorage.getItem(storeKey)) return false;
    const overlay = el("div", "coach");
    const tip = el("div", "coach__tip");
    overlay.appendChild(tip);
    let idx = 0;
    const render = () => {
      const [textKey, key] = steps[idx];
      tip.replaceChildren();
      const line = el("div", "coach__line");
      line.append(el("kbd", "key pulse", key || ""), el("span", "coach__text", t(textKey)));
      tip.appendChild(line);
      const last = idx === steps.length - 1;
      tip.appendChild(button(last ? "guide.skip" : "guide.next", "btn--primary", () => {
        if (last) {
          overlay.remove(); this.guideKey = null;
          localStorage.setItem(storeKey, "1"); this.act("guide-done");
        } else { idx++; render(); }
      }));
    };
    render();
    root().appendChild(overlay);
    this.guideKey = "active";
    return true;
  },

  banner(textKey, { duration = 4000 } = {}) {
    const b = el("div", "hint-banner");
    b.appendChild(el("span", "hint-banner__text", t(textKey)));
    root().appendChild(b);
    setTimeout(() => b.remove(), duration);
    return b;
  },

  closeGuide() {
    root().querySelectorAll(".guide, .coach, .hint-banner").forEach((n) => n.remove());
    this.guideKey = null;
  },

  /* ---------------- 暂停 / 过关 / 失败 ---------------- */
  pause() {
    const m = el("div", "modal");
    const box = el("div", "panel modal__box");
    box.appendChild(el("h2", "panel__title", t("overlay.paused")));
    const row = el("div", "btn-row");
    row.append(
      button("menu.resume", "btn--primary", () => { m.remove(); this.act("resume"); }),
      button("menu.restart", "btn--warn", () => { m.remove(); this.act("restart"); })
    );
    box.appendChild(row);
    box.appendChild(corner([
      iconBtn("menu.share", "share", () => this.share({ canvas: document.getElementById("game-canvas") })),
      iconBtn("menu.levels", "home", () => { m.remove(); this.act("home"); })
    ]));
    m.appendChild(box);
    root().appendChild(m);
    return m;
  },

  clear({ level, score, coins, stars = 0, hits = 0 } = {}) {
    const m = el("div", "modal");
    const box = el("div", "panel modal__box");
    box.append(el("h2", "panel__title", t("overlay.clearTitle")),
      el("p", "panel__sub", `${t("overlay.scoreLabel")} ${score} · ${t("overlay.stars")} ${stars} · ${t("overlay.matched")} ${hits}`));
    const row = el("div", "btn-row");
    if (canShow("doubleCoins")) {
      row.append(button("ad.double", "btn--good", async (e) => {
        e.currentTarget.disabled = true;
        const ok = await rewarded("doubleCoins", () => this.act("reward", { kind: "doubleCoins" }));
        if (!ok) { toast(t("ad.unavailable")); e.currentTarget.disabled = false; }
      }));
    }
    row.append(button("overlay.next", "btn--primary", () => { m.remove(); this.act("next"); }));
    box.appendChild(row);
    box.appendChild(corner([
      iconBtn("menu.share", "share", () => this.share({ score, canvas: document.getElementById("game-canvas") })),
      iconBtn("menu.levels", "home", () => { m.remove(); this.act("home"); })
    ]));
    m.appendChild(box);
    root().appendChild(m);
    return m;
  },

  fail({ level, score, threshold } = {}) {
    const m = el("div", "modal");
    const box = el("div", "panel modal__box");
    box.append(el("h2", "panel__title", t("overlay.failTitle")),
      el("p", "panel__sub", `${t("overlay.scoreLabel")} ${score} / ${threshold}`));
    const row = el("div", "btn-row");
    if (canShow("revive")) {
      row.append(button("ad.revive", "btn--primary", async (e) => {
        const btn = e.currentTarget; btn.disabled = true;
        toast(t("ad.waiting"));
        const ok = await rewarded("revive", () => { m.remove(); this.act("revive"); });
        if (!ok) { toast(t("ad.unavailable")); btn.disabled = false; }
      }));
    }
    row.append(button("overlay.retry", "btn--warn", () => { m.remove(); this.act("restart"); }));
    box.appendChild(row);
    const acts = [iconBtn("ad.extraLife", "extra", async () => {
      const ok = await rewarded("revive", () => this.act("reward", { kind: "extraLife" }));
      toast(ok ? t("ad.rewarded") : t("ad.unavailable"));
    })];
    acts.push(iconBtn("menu.share", "share", () => this.share({ score, canvas: document.getElementById("game-canvas") })));
    acts.push(iconBtn("overlay.home", "home", () => { m.remove(); this.act("home"); }));
    box.appendChild(corner(acts));
    m.appendChild(box);
    root().appendChild(m);
    return m;
  },

  /* ---------------- 分享面板：10 个独立品牌图标 ---------------- */
  share({ score = "", canvas = null } = {}) {
    this._lastScore = score;
    sfx("sfx_share", { volume: .5 });
    const m = el("div", "modal");
    const box = el("div", "panel modal__box share");
    box.appendChild(el("h2", "panel__title", t("share.title")));
    const field = el("div", "share__field");
    const input = el("input", "input");
    input.placeholder = t("share.namePlaceholder");
    input.maxLength = 24;
    const preview = el("span", "panel__sub", inviteText(""));
    input.addEventListener("input", () => { preview.textContent = inviteText(input.value.trim()); });
    field.append(input);
    box.append(field, preview);
    const grid = el("div", "share__grid");
    for (const p of PLATFORMS) {
      const b = el("button", "share__item");
      b.style.setProperty("--brand", SHARE_COLORS[p.id] || "#a259c4");
      const icon = el("span", "share__icon");
      icon.innerHTML = SHARE_ICONS[p.id] || SHARE_ICONS.ig;
      b.append(icon, el("span", "share__name", t(p.labelKey)));
      b.addEventListener("click", async () => {
        track("share_platform", { platform: p.id });
        await shareOpen(p.id, { name: input.value.trim(), score, canvas });
        toast(p.cardOnly ? t("share.savedImage") : t("share.copied"));
      });
      grid.appendChild(b);
    }
    box.appendChild(grid);
    const row = el("div", "btn-row");
    const copy = el("button", "btn btn--ghost");
    copy.append(el("span", "btn__label", t("share.copy")));
    copy.addEventListener("click", async () => {
      await navigator.clipboard?.writeText?.(inviteText(input.value.trim()));
      track("share_copy"); toast(t("share.copied"));
    });
    row.append(copy, button("share.close", "btn--primary", () => m.remove()));
    box.appendChild(row);
    m.appendChild(box);
    root().appendChild(m);
    m.addEventListener("click", (e) => { if (e.target === m) m.remove(); });
    return m;
  },

  /** 拍照闪光：CSS 逐帧白闪，播完销毁 */
  flash() {
    const f = el("div", "flash");
    root().appendChild(f);
    setTimeout(() => f.remove(), 480);
  },

  /** 开屏加载：真实资源进度 + 呼吸字/跳动点动画 */
  bootProgress(ratio, labelKey = "boot.loading") {
    const fill = document.getElementById("boot-fill");
    const tip = document.getElementById("boot-tip");
    if (fill) fill.style.width = `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`;
    if (tip) tip.textContent = t(labelKey);
  },
  bootDone() { document.getElementById("boot")?.classList.add("is-done"); }
};

export function toast(text) {
  const n = el("div", "toast", text);
  root().appendChild(n);
  setTimeout(() => n.remove(), 1800);
}
