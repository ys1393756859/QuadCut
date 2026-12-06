'use strict';
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileP = promisify(execFile);

/**
 * ffprobe 探测媒体：{ durUs, width, height, fps, hasAudio }
 * 结果按 path 缓存。
 */
const cache = new Map();

async function probe(path) {
  if (cache.has(path)) return cache.get(path);
  const { stdout } = await execFileP('ffprobe', [
    '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path,
  ], { maxBuffer: 10 * 1024 * 1024 });
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  if (!v) throw new Error(`无视频流: ${path}`);
  const durS = parseFloat(v.duration || (j.format && j.format.duration) || 0);
  const [rn, rd] = String(v.r_frame_rate || '24/1').split('/').map(Number);
  const fps = rd ? rn / rd : 24;
  const info = {
    path,
    durUs: Math.round(durS * 1e6),
    width: v.width, height: v.height,
    fps: Math.round(fps),
    hasAudio: !!a,
  };
  cache.set(path, info);
  return info;
}

module.exports = { probe };
