'use strict';
const fs = require('fs');
const path = require('path');
const { decryptText } = require('./crypto');

const SKIP_EXT = new Set(['.mp4', '.jpg', '.png', '.jpeg', '.wav', '.mp3', '.srt', '.face',
  '.toml', '.exe', '.dll', '.pyd', '.zip', '.db', '.m4a', '.aac', '.flac']);

/**
 * 批量解密：遍历 dir，把剪映加密文件解密为明文 JSON，镜像目录结构输出到 outDir。
 * @returns {{decrypted: number, failed: number, plain: number, short: number, files: Array}}
 */
function decryptDrafts(dir, outDir) {
  const files = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else files.push(p);
    }
  })(dir);

  let decrypted = 0, failed = 0, plain = 0, short = 0;
  const report = [];
  for (const p of files) {
    if (SKIP_EXT.has(path.extname(p).toLowerCase())) continue;
    const data = fs.readFileSync(p);
    const head = data.slice(0, 1).toString();
    if (head === '{' || head === '[') { plain++; continue; }
    const text = data.toString('latin1').trim();
    if (text.length < 131) { short++; continue; }
    let out;
    try {
      out = decryptText(text);
      JSON.parse(out.toString('utf-8')); // 校验
    } catch (e) {
      failed++; report.push({ path: p, status: 'FAIL', error: e.message }); continue;
    }
    const rel = path.relative(dir, p) + '.dec.json';
    const dst = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, out);
    decrypted++; report.push({ path: p, status: 'OK', out: dst });
  }
  return { decrypted, failed, plain, short, files: report };
}

module.exports = { decryptDrafts };
