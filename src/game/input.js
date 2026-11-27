// src/game/input.js — 键盘 + 触屏 + 惯性滑动条
// 惯性参数照参考源码：timeConstantScroll=325、吸附 500ms、deltaWheel=180。
import { GAME } from "config/game.config.js";

export function detectTouch() {
  const touch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  document.body.classList.toggle("pg-touch", touch);
  return touch;
}

/** 语义按键绑定（原生事件，不依赖游戏循环，后台节流也不会锁死） */
export function bindKeys(handlers) {
  const map = {
    ArrowLeft: "prev", ArrowRight: "next", KeyA: "prev", KeyD: "next",
    Enter: "submit", KeyR: "reset", KeyP: "photo", Escape: "pause", Space: "random"
  };
  const onKey = (e) => {
    if (e.target && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    const action = map[e.code];
    if (!action) return;
    e.preventDefault();
    handlers[action]?.();
  };
  window.addEventListener("keydown", onKey);
  return { dispose: () => window.removeEventListener("keydown", onKey) };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * 惯性滑动条：拖动 → 指数衰减滑行 → 半格吸附；与参考源码的 KineticScrollingRemake 等价。
 * offset 单位 px，向右滑动浏览后续单品。
 */
export class KineticStrip {
  constructor({ step, count, viewportWidth, timeConstant = 325, snapMs = 500, wheelDelta = 180, onChange }) {
    this.step = step;
    this.count = count;
    this.viewportWidth = viewportWidth;
    this.timeConstant = timeConstant;
    this.snapMs = snapMs;
    this.wheelDelta = wheelDelta;
    this.onChange = onChange || (() => {});
    this.offset = 0;
    this.maxOffset = Math.max(0, count * step - viewportWidth);
    this.dragging = false;
    this.didDrag = false;
    this.auto = false;
    this.tween = null;
    this.amplitude = 0;
    this.targetX = 0;
    this.timestamp = 0;
    this.lastX = 0;
    this.lastT = 0;
    this.velocity = 0;
    this._emit();
  }

  _emit() { this.onChange(this.offset); }

  setBounds(count, viewportWidth) {
    this.count = count;
    this.viewportWidth = viewportWidth;
    this.maxOffset = Math.max(0, count * this.step - viewportWidth);
    this.offset = clamp(this.offset, 0, this.maxOffset);
    this._emit();
  }

  reset() {
    this.offset = 0; this.auto = false; this.tween = null;
    this.amplitude = 0; this.targetX = 0; this._emit();
  }

  begin(x) {
    this.dragging = true; this.didDrag = false;
    this.auto = false; this.tween = null; this.amplitude = 0;
    this.startX = x;
    this.lastX = x; this.lastT = performance.now(); this.velocity = 0;
  }

  move(x) {
    if (!this.dragging) return;
    const now = performance.now();
    const dx = x - this.lastX;
    const dt = Math.max(1, now - this.lastT);
    this.velocity = dx / dt;
    if (Math.abs(x - this.startX) > 6) this.didDrag = true;
    this.offset = clamp(this.offset - dx, 0, this.maxOffset);
    this.lastX = x; this.lastT = now;
    this._emit();
  }

  end() {
    if (!this.dragging) return;
    this.dragging = false;
    // 纯点击（无位移）不产生惯性与吸附，否则 click 会被 isSettled 误拦
    if (!this.didDrag) return;
    this.timestamp = performance.now();
    this.targetX = this.offset;
    this.amplitude = clamp(this.velocity * 190, -1600, 1600);
    this.auto = Math.abs(this.amplitude) > 6;
    if (!this.auto) this.snap();
  }

  wheel(delta) {
    this.auto = false; this.tween = null;
    const dir = Math.sign(delta) || 1;
    this.offset = clamp(this.offset + dir * this.wheelDelta * 0.7, 0, this.maxOffset);
    this._emit();
    this.snap();
  }

  page(dir) {
    this.auto = false;
    const target = clamp(this.offset + dir * this.step * Math.max(1, GAME.play.trayVisible - 1), 0, this.maxOffset);
    this._tweenTo(Math.round(target / this.step) * this.step);
  }

  /** 半格吸附：靠近哪一半就落到哪一格（源码 update() 的吸附逻辑） */
  snap() {
    const idx = Math.round(this.offset / this.step);
    this._tweenTo(clamp(idx * this.step, 0, this.maxOffset));
  }

  snapToIndex(index) {
    this._tweenTo(clamp(index * this.step, 0, this.maxOffset));
  }

  _tweenTo(target) {
    this.tween = { from: this.offset, to: target, start: performance.now() };
  }

  isSettled() { return !this.dragging && !this.auto && !this.tween; }
  indexAt(offset) { return clamp(Math.round(offset / this.step), 0, Math.max(0, this.count - 1)); }

  /** 每帧推进；now 来自 requestAnimationFrame */
  update(now) {
    if (this.tween) {
      const p = clamp((now - this.tween.start) / this.snapMs, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      this.offset = this.tween.from + (this.tween.to - this.tween.from) * eased;
      this._emit();
      if (p >= 1) { this.offset = this.tween.to; this.tween = null; this._emit(); }
      return;
    }
    if (!this.auto) return;
    const elapsed = now - this.timestamp;
    const delta = -this.amplitude * Math.exp(-elapsed / this.timeConstant);
    // 源码 game.js:107：残差 <10 即停止惯性并吸附，避免滑行时间过长
    if (Math.abs(delta) > 10) {
      this.offset = clamp(this.targetX - delta, 0, this.maxOffset);
      this._emit();
    } else {
      this.auto = false;
      this.offset = clamp(this.targetX, 0, this.maxOffset);
      this.snap();
    }
  }
}
