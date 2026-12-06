'use strict';
const { probe } = require('./probe');
const { secToUs } = require('./util');

/**
 * 统一时间线模型。
 *   const tl = new Timeline({ name: '混剪1', fps: 24, width: 720, height: 1280 });
 *   tl.addClip('C:/Media/clipA.mp4');                  // 全长
 *   tl.addClip('C:/Media/clipB.mp4', { duration: 5 }); // 前 5 秒
 *   tl.addClip('C:/Media/clipC.mp4', { in: 2, duration: 3 }); // 素材内 2s 起，取 3s
 * 时间内部一律用微秒。fps/width/height 缺省时从首个素材探测。
 */
class Timeline {
  constructor({ name = 'timeline', fps = null, width = null, height = null } = {}) {
    this.name = name;
    this.fps = fps;
    this.width = width;
    this.height = height;
    this.clips = []; // { path, inUs, durUs, probe }
  }

  /** opts: { in?: 秒, duration?: 秒 }，缺省 duration = 全长 */
  addClip(path, opts = {}) {
    this.clips.push({ path, inUs: opts.in != null ? secToUs(opts.in) : 0, durUs: null, durSec: opts.duration ?? null });
    return this;
  }

  /** 探测所有素材并补齐时长/画幅/fps（幂等） */
  async resolve() {
    for (const c of this.clips) {
      c.probe = await probe(c.path);
      c.durUs = c.durSec != null ? secToUs(c.durSec) : c.probe.durUs - c.inUs;
      if (c.durUs <= 0) throw new Error(`片段时长无效(${c.durUs}µs): ${c.path}`);
    }
    if (!this.clips.length) throw new Error('时间线为空');
    const p0 = this.clips[0].probe;
    if (!this.fps) this.fps = p0.fps;
    if (!this.width) this.width = p0.width;
    if (!this.height) this.height = p0.height;
    return this;
  }

  get durationUs() { return this.clips.reduce((s, c) => s + c.durUs, 0); }

  /** 各片段在时间线上的起点（微秒） */
  get offsets() {
    let t = 0;
    return this.clips.map((c) => { const o = t; t += c.durUs; return o; });
  }
}

module.exports = { Timeline };
