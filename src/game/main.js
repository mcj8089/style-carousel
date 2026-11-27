// src/game/main.js — Style Carousel 核心：分层合成 / 惯性衣架 / 互斥叠穿 / 主题评分
// 玩法事实来自 .analysis/source-facts-stylecarousel.md（参考源码 game.js 反混淆结论）。
import { GAME } from "config/game.config.js";
import { LEVELS, TAG_LABELS } from "config/levels.js";
import { LAYER_META, CATEGORY_COUNT, layerFile, thumbFile } from "config/wardrobe.js";
import { LAYER_ORDER, EXCLUSIVE, PLAY_CATEGORIES, lookFor, tagFor } from "art/theme.js";
import { Animator, playFx } from "core/animator.js";
import { sfx } from "core/audio.js";
import { t, lang } from "core/i18n.js";
import { UI, toast } from "ui/ui.js";
import { runStart, levelCleared, runFail, track } from "core/ads.js";

const SAVE_KEY = "style-carousel-save-v1";
export const DEFAULT_LOOK = ["Bodies/1", "Hair/1", "Lips/1", "Eyes/1", "Eyebrows/12"];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") || {}; }
  catch { return {}; }
}

export class StyleGame {
  constructor({ canvas, images, manifest, loader }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.images = images;
    this.manifest = manifest;
    this.loader = loader;
    this.animator = new Animator(manifest, images);

    const save = loadSave();
    this.level = clamp(save.level || 1, 1, LEVELS.length);
    this.coins = Number.isFinite(save.coins) ? save.coins : GAME.play.startCoins;
    this.best = save.best || 0;
    this.unlocked = new Set(save.unlocked || []);

    this.equipped = new Map();
    this.activeCat = "Hair";
    this.mode = "challenge";
    this.score = 0;
    this.stars = 0;
    this.chances = GAME.play.startChances;
    this.running = false;
    this.paused = false;
    this.lastFrame = performance.now();
    this.setDefaultLook();
  }

  /** 取图自愈：后台预热未到达时按需补加载，下一帧 RAF 自动绘出 */
  image(url) {
    const im = this.images.get(url);
    if (!im && this.loader) this.loader.ensure(url, { priority: 1 });
    return im || null;
  }
  levelData() { return LEVELS[this.level - 1]; }

  setDefaultLook() {
    this.equipped.clear();
    for (const key of DEFAULT_LOOK) this.equipped.set(key.split("/")[0], key);
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        level: this.level, coins: this.coins, best: this.best,
        unlocked: [...this.unlocked]
      }));
    } catch { /* 隐私模式下忽略 */ }
  }

  /* ---------------- 单品解锁（原创经济） ---------------- */
  isLocked(key) {
    const [cat, num] = key.split("/");
    if (cat === "Bodies" || cat === "Shoes") return false;
    const n = Number(num) || 0;
    return n % 9 === 0 && !this.unlocked.has(key);
  }

  unlock(key) {
    if (this.coins < GAME.play.unlockCost) { toast(t("look.noCoins")); return false; }
    this.coins -= GAME.play.unlockCost;
    this.unlocked.add(key);
    this.save();
    toast(t("look.unlocked"));
    sfx("sfx_coin");
    track("item_unlock", { item: key });
    return true;
  }

  /* ---------------- 装备与叠穿互斥 ---------------- */
  equip(key) {
    if (!LAYER_META[key]) return false;
    if (this.isLocked(key) && !this.unlock(key)) return false;
    const cat = key.split("/")[0];
    for (const blocked of EXCLUSIVE[cat] || []) this.equipped.delete(blocked);
    this.equipped.set(cat, key);
    // 交互命中的图层提到最高优先级，保证换装即时可见
    this.loader?.ensure(layerFile(key), { priority: 3 });

    const mh = GAME.stage.modelH;
    const mw = mh * GAME.stage.sourceW / GAME.stage.sourceH;
    playFx(this.animator, "sparkle", GAME.stage.modelX + mw * .5,
      GAME.stage.modelY + mh * .42, { scale: 2.1 });
    sfx("sfx_click", { volume: .5 });
    track("equip", { category: cat, item: key });
    UI.closeGuide();
    this.refresh();
    return true;
  }

  setCategory(cat) {
    if (!PLAY_CATEGORIES.includes(cat)) return;
    this.activeCat = cat;
    sfx("sfx_tap", { volume: .45 });
    UI.closeGuide();
    track("category", { category: cat });
    this.refresh();
  }

  trayKeys(cat = this.activeCat) {
    const n = CATEGORY_COUNT[cat] || 0;
    return Array.from({ length: n }, (_, i) => `${cat}/${i + 1}`);
  }

  resetLook() {
    this.setDefaultLook();
    sfx("sfx_tap");
    toast(t("look.reset"));
    this.refresh();
  }

  randomLook() {
    this.setDefaultLook();
    const pool = ["Hair", "Eyebrows", "Eyes", "Lips", "Glasses", "Shoes"];
    for (const c of pool) {
      const keys = this.trayKeys(c);
      const pick = keys[Math.floor(Math.random() * keys.length)];
      if (pick && !this.isLocked(pick)) this.equipped.set(c, pick);
    }
    const outfit = Math.random() < .5 ? "Dresses" : "Top";
    const oKeys = this.trayKeys(outfit);
    const oPick = oKeys[Math.floor(Math.random() * oKeys.length)];
    if (oPick && !this.isLocked(oPick)) {
      for (const b of EXCLUSIVE[outfit] || []) this.equipped.delete(b);
      this.equipped.set(outfit, oPick);
    }
    if (outfit === "Top") {
      const sKeys = this.trayKeys("Skirt");
      const sPick = sKeys[Math.floor(Math.random() * sKeys.length)];
      if (sPick && !this.isLocked(sPick)) this.equipped.set("Skirt", sPick);
    }
    sfx("sfx_star");
    playFx(this.animator, "sparkle", GAME.stage.modelX + 210, GAME.stage.modelY + 240, { scale: 2.5 });
    this.refresh();
  }

  /* ---------------- 评分 / 关卡 ---------------- */
  matchedTags() {
    const have = new Set([...this.equipped.values()].map(tagFor));
    return this.levelData().tags.filter((x) => have.has(x));
  }

  evaluate() {
    const lv = this.levelData();
    const hits = this.matchedTags();
    let score = GAME.play.scoreBase + hits.length * GAME.play.scorePerTag;
    if (this.equipped.size >= 6) score += GAME.play.scoreFullLook;
    score += Math.floor(Math.random() * GAME.play.scoreRandom);
    score = Math.min(100, score);
    const passed = score >= lv.threshold;
    const stars = passed ? (score >= GAME.play.star3 ? 3 : score >= GAME.play.star2 ? 2 : 1) : 0;
    return { score, stars, passed, hits, threshold: lv.threshold };
  }

  submitLook() {
    if (!this.running || this.mode === "free") { this.photo(); return; }
    const r = this.evaluate();
    this.score = r.score;
    this.stars = r.stars;
    this.refresh();
    if (r.passed) {
      const gain = this.levelData().reward + r.stars * GAME.play.coinPerStar;
      this.coins += gain;
      this.best = Math.max(this.best, r.score);
      this.save();
      levelCleared({ level: this.level, score: r.score, stars: r.stars });
      sfx("sfx_win");
      playFx(this.animator, "sparkle", GAME.stage.modelX + 210, GAME.stage.modelY + 210, { scale: 3 });
      UI.clear({ level: this.level, score: r.score, coins: this.coins, stars: r.stars, hits: r.hits.length });
    } else {
      this.chances = Math.max(0, this.chances - 1);
      runFail({ level: this.level, score: r.score });
      sfx("sfx_fail", { volume: .8 });
      UI.fail({ level: this.level, score: r.score, threshold: r.threshold });
    }
    track("submit_look", { level: this.level, ...r });
  }

  nextLevel() {
    this.level = Math.min(LEVELS.length, this.level + 1);
    this.score = 0; this.stars = 0;
    this.chances = GAME.play.startChances;
    this.save();
    this.start(this.mode);
  }

  retry() { this.start(this.mode); }
  revive() {
    this.chances = Math.max(1, this.chances);
    toast(t("ad.rewarded"));
    this.start(this.mode);
  }
  reward({ kind }) {
    if (kind === "doubleCoins") { this.coins *= 2; this.save(); toast(t("ad.rewarded")); }
    if (kind === "extraLife") { this.chances += 2; this.coins += 25; this.save(); toast(t("ad.rewarded")); }
    sfx("sfx_coin", { volume: .8 });
    this.refresh();
  }

  /* ---------------- 生命周期 ---------------- */
  start(mode = "challenge") {
    this.mode = mode;
    this.running = true;
    this.paused = false;
    this.chances = Math.max(1, this.chances);
    runStart({ level: this.level, mode });
    UI.reset();
    UI.dressing(this.snapshot());
    UI.setTray(this.trayKeys(), this.equipped.get(this.activeCat) || "", this.activeCat);
    UI.touchControls();
    if (mode === "free") UI.banner("banner.free");
    const seen = localStorage.getItem("style-carousel-guided");
    if (!seen) { localStorage.setItem("style-carousel-guided", "1"); UI.guide(true); }
    else UI.coach([["coach.category", "↔"], ["coach.equip", "●"], ["coach.submit", "✓"]]);
    track("run_begin", { level: this.level, mode });
    this.draw();
  }

  pause() {
    if (!this.running) return;
    this.paused = true;
    UI.pause();
  }
  resume() { this.paused = false; }
  home() {
    this.running = false; this.paused = false;
    UI.reset();
    UI.menu({ best: this.best, level: this.level });
  }

  /** 拍照 = 闪光 + 快门音 + 保存 PNG；分享是独立按钮，不再自动弹分享框 */
  photo() {
    UI.flash();
    sfx("sfx_camera", { volume: .85 });
    track("photo", { level: this.level, mode: this.mode });
    try {
      this.canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = `style-carousel-look-${Date.now()}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast(t("look.photoSaved"));
      }, "image/png");
    } catch { toast(t("look.photoSaved")); }
  }

  snapshot() {
    const lv = this.levelData();
    return {
      level: this.level,
      score: this.score,
      coins: this.coins,
      stars: this.stars,
      chances: this.chances,
      best: this.best,
      items: this.equipped.size,
      theme: (lv.name && lv.name[lang]) || lv.name.en,
      tags: lv.tags.map((x) => ({ id: x, label: TAG_LABELS[x][lang] || TAG_LABELS[x].en })),
      hitTags: this.matchedTags(),
      mode: this.mode,
      activeCat: this.activeCat,
      equipped: this.equipped.get(this.activeCat) || ""
    };
  }

  refresh() {
    if (!this.running) return;
    const snap = this.snapshot();
    UI.dressing(snap);
    UI.setTray(this.trayKeys(), snap.equipped, this.activeCat);
  }

  /* ---------------- 渲染 ---------------- */
  draw() {
    const ctx = this.ctx;
    const W = GAME.design.width, H = GAME.design.height;
    ctx.clearRect(0, 0, W, H);

    const bg = this.image("assets/images/bg_studio.png");
    const look = lookFor(this.level);
    if (bg) {
      ctx.save();
      ctx.filter = look.filter;
      const s = Math.max(W / bg.width, H / bg.height);
      const bw = bg.width * s, bh = bg.height * s;
      ctx.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh);
      ctx.restore();
    } else {
      ctx.fillStyle = "#3a1030";
      ctx.fillRect(0, 0, W, H);
    }

    // 舞台柔光（层次感，非纯色底）
    const glow = ctx.createRadialGradient(W * .38, H * .42, 20, W * .38, H * .42, W * .48);
    glow.addColorStop(0, look.glow);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const mh = GAME.stage.modelH;
    const scale = mh / GAME.stage.sourceH;
    const mw = GAME.stage.sourceW * scale;
    const mx = GAME.stage.modelX, my = GAME.stage.modelY;

    // 脚下柔和投影
    ctx.save();
    const sh = ctx.createRadialGradient(mx + mw / 2, my + mh - 12, 4, mx + mw / 2, my + mh - 12, mw * .55);
    sh.addColorStop(0, "rgba(40,8,32,.42)");
    sh.addColorStop(1, "rgba(40,8,32,0)");
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(mx + mw / 2, my + mh - 10, mw * .5, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 分层合成：所有层共用 768x1024 源坐标，按 spriteSourceSize 偏移叠加
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(scale, scale);
    for (const cat of LAYER_ORDER) {
      const key = this.equipped.get(cat);
      if (!key) continue;
      const m = LAYER_META[key];
      const im = this.image(layerFile(key));
      if (!m || !im) continue;
      ctx.drawImage(im, m[0], m[1], m[2], m[3]);
    }
    ctx.restore();

    this.animator.draw(ctx);
  }

  /** 由 src/main.js 的 requestAnimationFrame 驱动 */
  update(now) {
    const dt = Math.min(.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.running && !this.paused) this.animator.update(dt);
    this.draw();
  }
}
