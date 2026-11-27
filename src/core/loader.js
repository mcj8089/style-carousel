// src/core/loader.js — 真实资源进度加载器
// 首屏只等「关键资源」；其余图层后台低优先级预热，绘制时按需 ensure 自愈。
// 缩略图不进预载：UI 的 <img src> 由浏览器按当前分类惰性请求，省掉 266 个开屏连接。
export class AssetLoader {
  constructor({ concurrency = 6 } = {}) {
    this.listeners = new Map();
    this.images = new Map();
    this.failed = [];
    this.missing = new Set();
    this.pending = new Map();   // url -> { promise, resolve, priority }
    this.queue = [];
    this.active = 0;
    this.concurrency = concurrency;
  }

  on(event, cb) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(cb);
    return this;
  }

  emit(event, ...args) {
    for (const cb of this.listeners.get(event) || []) {
      try { cb(...args); } catch (err) { console.warn("[loader]", err); }
    }
  }

  get(url) { return this.images.get(url) || null; }

  /** 请求单张图片；已缓存立即返回；并发请求复用同一个 pending，失败只尝试一次 */
  ensure(url, { priority = 0 } = {}) {
    const hit = this.images.get(url);
    if (hit) return Promise.resolve(hit);
    if (this.missing.has(url)) return Promise.resolve(null);
    const running = this.pending.get(url);
    if (running) {
      if (priority > running.priority) running.priority = priority;
      return running.promise;
    }
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    const task = { url, priority, promise, resolve };
    this.pending.set(url, task);
    this.queue.push(task);
    if (priority > 0) this.queue.sort((a, b) => b.priority - a.priority);
    this._pump();
    return promise;
  }

  _pump() {
    while (this.active < this.concurrency && this.queue.length) {
      const task = this.queue.shift();
      if (!this.pending.has(task.url)) continue;
      this.active += 1;
      const im = new Image();
      let settled = false;
      const finish = (okFlag) => {
        if (settled) return;
        settled = true;
        this.active -= 1;
        if (okFlag) this.images.set(task.url, im);
        else { this.failed.push(task.url); this.missing.add(task.url); }
        this.pending.delete(task.url);
        this.emit("asset", task.url, okFlag);
        task.resolve(okFlag ? im : null);
        this._pump();
      };
      im.onload = () => finish(true);
      im.onerror = () => finish(false);
      im.src = task.url;
      if (im.complete && im.naturalWidth) finish(true);
    }
  }

  /** 首屏关键资源：逐张完成上报真实比例，全部就绪才放开开屏 */
  async run(urls) {
    const total = Math.max(1, urls.length);
    let done = 0;
    const ok = await Promise.all(urls.map((url) => this.ensure(url, { priority: 2 })
      .then((im) => {
        done += 1;
        this.emit("progress", done / total);
        return !!im;
      })));
    this.emit("complete", { loaded: ok.filter(Boolean).length, failed: this.failed });
    return this.images;
  }

  /** 后台预热：主菜单出现后用空闲时间分批入队，不抢首屏带宽 */
  prefetch(urls) {
    const rest = urls.filter((u) => !this.images.has(u) && !this.pending.has(u) && !this.missing.has(u));
    const idle = window.requestIdleCallback
      ? (cb) => window.requestIdleCallback(cb, { timeout: 1200 })
      : (cb) => setTimeout(cb, 80);
    const batch = (i) => {
      if (i >= rest.length) return;
      for (const u of rest.slice(i, i + 6)) this.ensure(u, { priority: 0 });
      idle(() => batch(i + 6));
    };
    batch(0);
  }
}
