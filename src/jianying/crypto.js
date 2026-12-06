'use strict';
const crypto = require('crypto');
const { randomAscii48 } = require('../util');

// 12 个夹带偏移：前 8 组=key(32B)，后 4 组=nonce(16B)
const OFFSETS = [0x00, 0x07, 0x14, 0x21, 0x28, 0x2F, 0x3B, 0x42, 0x4C, 0x59, 0x63, 0x7F];
const MIN_LEN = 131, TAG_LEN = 16;

/**
 * 明文 JSON Buffer → 剪映加密文本（AES-256-GCM，key/nonce 夹带进 base64 文本固定偏移）。
 * 传入 smuggled（48 个字母数字字符）可复现指定密文；缺省随机。
 */
function encryptText(plainBuf, smuggled) {
  smuggled = smuggled || randomAscii48();
  const key = Buffer.from(smuggled.slice(0, 32), 'latin1');
  const iv = Buffer.from(smuggled.slice(32, 48), 'latin1');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const b64 = Buffer.concat([ct, cipher.getAuthTag()]).toString('base64');
  let out = b64;
  for (let i = 0; i < 12; i++) {
    const o = OFFSETS[i];
    out = out.slice(0, o) + smuggled.slice(i * 4, i * 4 + 4) + out.slice(o);
  }
  return out;
}

/** 剪映加密文本 → 明文 Buffer（tag 校验失败抛异常）。 */
function decryptText(text) {
  text = String(text).trim();
  if (text.length < MIN_LEN) throw new Error(`文件过短(${text.length} < ${MIN_LEN})，非加密草稿格式`);
  const inRanges = new Set();
  OFFSETS.forEach((o) => { for (let i = o; i < o + 4; i++) inRanges.add(i); });
  const key = Buffer.from(OFFSETS.slice(0, 8).map((o) => text.slice(o, o + 4)).join(''), 'latin1');
  const iv = Buffer.from(OFFSETS.slice(8).map((o) => text.slice(o, o + 4)).join(''), 'latin1');
  const stripped = [...text].filter((_, i) => !inRanges.has(i)).join('');
  const raw = Buffer.from(stripped, 'base64');
  if (raw.length <= TAG_LEN) throw new Error('密文长度异常');
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(raw.subarray(raw.length - TAG_LEN));
  return Buffer.concat([d.update(raw.subarray(0, raw.length - TAG_LEN)), d.final()]);
}

module.exports = { OFFSETS, encryptText, decryptText };
