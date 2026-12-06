'use strict';
const fs = require('fs');
const path = require('path');
const { usToFrames, framesToTc } = require('../util');

/**
 * 生成 CMX3600 EDL（所有 NLE 通用兜底：Premiere/Resolve/FCP 均可导入）。
 */
function writeEdl(tl, outFile, { title = null } = {}) {
  const fps = tl.fps;
  const offsets = tl.offsets;
  const lines = [`TITLE: ${tl.name || title || 'NLE STITCH'}`, 'FCM: NON-DROP FRAME', ''];
  tl.clips.forEach((c, i) => {
    const inF = usToFrames(c.inUs, fps);
    const durF = usToFrames(c.durUs, fps);
    const recIn = usToFrames(offsets[i], fps);
    const recOut = recIn + durF;
    const num = String(i + 1).padStart(3, '0');
    lines.push(
      `${num}  ${String(i + 1).padStart(3, '0')}      V     C        ` +
      `${framesToTc(inF, fps)} ${framesToTc(inF + durF, fps)} ${framesToTc(recIn, fps)} ${framesToTc(recOut, fps)}`);
    lines.push(`* FROM CLIP NAME: ${path.basename(c.path)}`);
    lines.push('');
  });
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, lines.join('\n'));
  return { outFile, events: tl.clips.length };
}

module.exports = { writeEdl };
