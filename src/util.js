'use strict';
const crypto = require('crypto');

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** 48 个字母数字字符（剪映夹带 key32+nonce16 的取值空间，与真实文件观测一致） */
function randomAscii48() {
  let s = '';
  for (let i = 0; i < 48; i++) s += ALNUM[crypto.randomBytes(1)[0] % ALNUM.length];
  return s;
}

function uuid() { return crypto.randomUUID(); }

/** 秒(float) → 微秒(int) */
const secToUs = (s) => Math.round(s * 1e6);
/** 微秒 → rational 字符串 "N/Ds"（分母 100，厘秒精度） */
function usToRational(us, den = 100) {
  return `${Math.round(us / 10000) * (den / 100)}/${den}s`;
}
/** 微秒 → 帧数 */
const usToFrames = (us, fps) => Math.round(us * fps / 1e6);
/** 帧数 → EDL 时间码 HH:MM:SS:FF */
function framesToTc(frames, fps) {
  const f = frames % fps;
  const totalSec = Math.floor(frames / fps);
  const s = totalSec % 60, m = Math.floor(totalSec / 60) % 60, h = Math.floor(totalSec / 3600);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)}:${p(f)}`;
}

/** Windows 路径 → file:// URL（编码非 ASCII 字符） */
function fileUrl(winPath) {
  const p = winPath.replace(/\\/g, '/');
  return encodeURI(p.startsWith('/') ? 'file://' + p : 'file:///' + p);
}

function ensureDir(p) { require('fs').mkdirSync(p, { recursive: true }); }

module.exports = { randomAscii48, uuid, secToUs, usToRational, usToFrames, framesToTc, fileUrl, ensureDir };
