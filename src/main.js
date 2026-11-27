// src/main.js — 启动：域名锁 → 真实进度预载 → 画布/换装游戏 → UI → 主菜单
import { enforceDomainLock } from "core/domainlock.js";
import { GAME } from "config/game.config.js";
import { UI, toast } from "ui/ui.js";
import { StyleGame, DEFAULT_LOOK } from "game/main.js";
import { AssetLoader } from "core/loader.js";
import { ensureMeta } from "core/share.js";
import { whenReady, bindGamePause } from "core/ads.js";
import { resumeContext, loadAudio, musicStart, muteAll, unmuteAll, sfx, toggleMute, audioState } from "core/audio.js";
import { applyTheme } from "art/theme.js";
import { bindKeys, detectTouch } from "game/input.js";
import { LAYER_META, layerFile } from "config/wardrobe.js";

enforceDomainLock();
applyTheme();
detectTouch();
ensureMeta({
  title: document.title.replace(" | pipygames.com", ""),
  description: document.querySelector('meta[name="description"]')?.content || "",
  image: "poster.jpg"
});

/** 固定设计舞台整体等比缩放，保证画布与 DOM UI 同框 */
function fitStage() {
  const s = Math.min(window.innerWidth / GAME.design.width,
    window.innerHeight / GAME.design.height);
  document.documentElement.style.setProperty("--stage-scale", String(s));
}
fitStage();
window.addEventListener("resize", fitStage);

const canvas = document.createElement("canvas");
canvas.id = "game-canvas";
canvas.width = GAME.design.width;
canvas.height = GAME.design.height;
document.getElementById("game-root").appendChild(canvas);

/** 开屏关键资源：首屏真正要画的 1 张背景 + 5 张默认造型 + 4 帧光效。
 *  进度条绑定这一批的真实完成数（红线 8），不再为 548 张图排队。 */
function criticalUrls(manifest) {
  const urls = ["assets/images/bg_studio.png"];
  for (const key of DEFAULT_LOOK) urls.push(layerFile(key));
  for (const [name, def] of Object.entries(manifest.fx || {})) {
    for (let i = 0; i < def.frames; i++) {
      urls.push(`${GAME.frames.dir}fx/${name}_${String(i + 1).padStart(2, "0")}.png`);
    }
  }
  return urls;
}

/** 后台预热清单：其余分层按「默认分类优先」排序，主菜单出现后再分批补齐。
 *  266 张缩略图不预载 —— UI 的 <img src> 只在切到该分类时由浏览器按需请求。 */
function deferredUrls() {
  const rank = (k) => (k.startsWith("Hair/") ? 0 : k.startsWith("Bodies/") ? 1 : 2);
  return Object.keys(LAYER_META).sort((a, b) => rank(a) - rank(b)).map(layerFile);
}

async function boot() {
  const res = await fetch(GAME.frames.manifest);
  if (!res.ok) throw new Error("frame-manifest.json missing");
  const manifest = await res.json();

  const load = new AssetLoader({ concurrency: 6 });
  // 开屏进度绑定真实资源完成数（禁止静态进度条）
  load.on("progress", (ratio) => UI.bootProgress(ratio));
  load.on("complete", (info) => {
    UI.bootProgress(1, "boot.ready");
    if (info.failed.length) console.warn("[boot] missing assets:", info.failed.length);
  });

  const images = await load.run(criticalUrls(manifest));
  // 音频移出首屏关键路径：后台 fetch + 解码，就绪或首次交互时自动起 BGM
  let userInteracted = false;
  loadAudio().then(() => {
    if (userInteracted && !audioState().musicPlaying) musicStart("bgm", { volume: GAME.audio.musicVolume });
  });

  const game = new StyleGame({ canvas, images, manifest, loader: load });

  UI.init({
    start: (mode) => game.start(mode || "challenge"),
    selectLevel: (i) => { game.level = i; game.save(); game.start("challenge"); },
    category: (cat) => game.setCategory(cat),
    equip: (key) => game.equip(key),
    submit: () => game.submitLook(),
    reset: () => game.resetLook(),
    random: () => game.randomLook(),
    photo: () => game.photo(),
    pause: () => game.pause(),
    resume: () => game.resume(),
    restart: () => game.retry(),
    next: () => game.nextLevel(),
    home: () => game.home(),
    revive: () => game.revive(),
    reward: ({ kind }) => game.reward({ kind }),
    "guide-done": () => {},
    touch: ({ dir }) => UI.page(dir)
  });

  bindKeys({
    prev: () => UI.page(-1),
    next: () => UI.page(1),
    submit: () => game.submitLook(),
    reset: () => game.resetLook(),
    random: () => game.randomLook(),
    photo: () => game.photo(),
    pause: () => (game.paused ? game.resume() : game.pause())
  });

  bindGamePause(() => game.pause(), () => game.resume(), muteAll, unmuteAll);
  whenReady().then((ok) => { if (!ok) console.warn("[boot] pipysdk not ready, ads run in local fallback"); });

  // 首次交互解锁 WebAudio 并启动轻快循环 BGM；未成功则保留监听等待下次点击
  const unlock = () => {
    userInteracted = true;
    resumeContext();
    if (!audioState().musicPlaying) musicStart("bgm", { volume: GAME.audio.musicVolume });
    if (audioState().musicPlaying) document.removeEventListener("pointerdown", unlock);
  };
  document.addEventListener("pointerdown", unlock);

  // 全局卡通点击音：按钮 / 分类 / 单品 / 分享平台统一一层轻快反馈
  document.addEventListener("pointerdown", (e) => {
    if (e.target?.closest?.(".btn, .cat, .tray__item, .share__item, .chip--tap")) {
      sfx("sfx_pop", { volume: .32, rate: .96 + Math.random() * .08 });
    }
  }, true);

  // 单一渲染循环：惯性衣架 + 逐帧光效 + 分层合成
  const loop = (now) => {
    UI.tick(now);
    game.update(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  game.draw();
  UI.bootDone();
  UI.menu({ best: game.best, level: game.level });
  // 主菜单可见后再静默预热剩余分层；绘制时若未到达会按需补加载并重绘
  load.prefetch(deferredUrls());

  // 供无头抽查脚本读取运行状态
  window.__STYLE_CAROUSEL__ = { game, UI, images, GAME, load,
    audio: { state: audioState, toggleMute, sfx } };
}

boot().catch((err) => {
  console.error("[boot]", err);
  const tip = document.getElementById("boot-tip");
  if (tip) tip.textContent = "Failed to load assets. Reload the page.";
});
