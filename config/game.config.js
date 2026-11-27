// config/game.config.js — Style Carousel 全局配置（数值唯一出口）
export const GAME = {
  id: "style-carousel",
  name: "Style Carousel",
  slug: "style-carousel",
  version: "1.0.0",

  // 横屏全屏渲染（原参考游戏为竖屏，按交付规范改 16:9）
  design: { width: 1280, height: 720, aspect: 16 / 9 },

  theme: { hue: 318, accent: null },
  levelsFile: "levels.js",

  frames: {
    dir: "assets/images/frames/",
    manifest: "assets/images/frame-manifest.json",
    canvas: 128,
    baseline: 16
  },

  // 模特源画布：所有换装图层的 spriteSourceSize 都基于这个坐标系
  stage: {
    sourceW: 768,
    sourceH: 1024,
    modelH: 566,
    modelX: 452,
    modelY: 74
  },

  audio: {
    dir: "assets/audio/",
    master: 0.85,
    musicVolume: 0.32,
    // tools/gen_audio.py 程序合成的轻快循环 BGM + 卡通音效
    files: ["bgm.wav", "sfx_pop.wav", "sfx_click.wav", "sfx_tap.wav",
      "sfx_camera.wav", "sfx_coin.wav", "sfx_star.wav", "sfx_win.wav",
      "sfx_fail.wav", "sfx_share.wav"]
  },

  // 玩法数值：惯性参数来自参考源码（timeConstantScroll=325 / 吸附 500ms / deltaWheel=180）
  play: {
    trayVisible: 5,
    trayItemW: 132,
    trayItemGap: 12,
    inertiaTimeConstant: 325,
    snapMs: 500,
    wheelDelta: 180,
    startCoins: 90,
    unlockCost: 20,
    startChances: 3,
    // 评分：不命中任何风格键最多 46 分，一定低于首关阈值 58 → 主题匹配决定过关
    scoreBase: 30,
    scorePerTag: 22,
    scoreFullLook: 10,
    scoreRandom: 6,
    star2: 78,
    star3: 92,
    starBonus: 8,
    coinPerStar: 12
  }
};
