// src/core/animator.js — 逐帧 PNG 序列播放器（不依赖任何外部引擎）
// 换装品类没有角色骨骼动作帧：唯一的逐帧序列是 fx.sparkle（4 帧 once）。
// 规则：帧序列必须按序播放、一次性动作播完立即销毁，禁止两张静态图来回切换。

export const MIN_FRAMES = { loop: 4, once: 3 };
export const frameFile = (name, i) => `${name}_${String(i + 1).padStart(2, "0")}.png`;

/** 追加一帧到序列（真实图像对象，不占位） */
export function addFrame(sequence, image) {
  if (!image) return sequence;
  const list = Array.isArray(sequence) ? sequence : sequence.frames;
  list.push(image);
  return sequence;
}

/** 由清单 + 已加载图片建立全部序列；帧数低于下限直接抛错 */
export function createAnims(manifest, images, baseDir = manifest.dir || "assets/images/frames/") {
  const out = new Map();
  for (const [name, def] of Object.entries(manifest.fx || {})) {
    const n = def.frames || 0;
    if (n < MIN_FRAMES.once) throw new Error(`[animator] ${name} 只有 ${n} 帧，低于 once 下限`);
    const seq = { frames: [], fps: def.fps || 18, type: def.type || "once", width: 128, height: 128 };
    for (let i = 0; i < n; i++) {
      const url = `${baseDir}fx/${frameFile(name, i)}`;
      addFrame(seq, images.get(url));
    }
    if (seq.frames.some((f) => !f)) console.warn(`[animator] ${name} 有缺失帧`);
    out.set(name, seq);
  }
  return out;
}

export class Animator {
  constructor(manifest, images, baseDir) {
    this.sequences = createAnims(manifest, images, baseDir);
    this.active = [];
  }

  /** @returns {object|null} 播放实例；once 播完自动从 active 移除（对象回收） */
  play(name, x, y, opts = {}) {
    const seq = this.sequences.get(name);
    if (!seq || !seq.frames.length) return null;
    const inst = {
      name, seq, x, y, t: 0,
      scale: opts.scale || 1,
      alpha: opts.alpha ?? 1,
      loop: opts.loop ?? (seq.type === "loop"),
      dead: false
    };
    this.active.push(inst);
    return inst;
  }

  update(dt) {
    for (const inst of this.active) {
      inst.t += dt;
      const dur = inst.seq.frames.length / inst.seq.fps;
      if (inst.t >= dur) {
        if (inst.loop) inst.t %= dur;
        else inst.dead = true;
      }
    }
    this.active = this.active.filter((i) => !i.dead);
  }

  draw(ctx) {
    for (const inst of this.active) {
      const idx = Math.min(inst.seq.frames.length - 1,
        Math.floor(inst.t * inst.seq.fps));
      const im = inst.seq.frames[idx];
      if (!im) continue;
      const w = inst.seq.width * inst.scale, h = inst.seq.height * inst.scale;
      ctx.save();
      ctx.globalAlpha = inst.alpha;
      ctx.drawImage(im, inst.x - w / 2, inst.y - h / 2, w, h);
      ctx.restore();
    }
  }

  clear() { this.active.length = 0; }
}

/** 播放一次性光效：绝不使用描边框 / 整块染色 / 常亮 Graphics */
export function playFx(animator, name, x, y, opts = {}) {
  return animator.play(name, x, y, { ...opts, loop: false });
}
