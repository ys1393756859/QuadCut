'use strict';
const fs = require('fs');
const path = require('path');
const { usToRational, fileUrl } = require('../util');

/**
 * 生成 DaVinci Resolve 可导入的 FCPXML（1.9）。
 * Resolve: File → Import → Timeline（或拖入 Media Pool）。
 */
function writeFcpxml(tl, outFile) {
  const fr = `100/${tl.fps * 100}s`; // 单帧时长 = 1/fps s
  const seqDur = usToRational(tl.durationUs);
  const offsets = tl.offsets;

  const assets = []; // {id, clip 首次引用}
  const assetIdByPath = new Map();
  const assetLines = [];
  for (const c of tl.clips) {
    if (!assetIdByPath.has(c.path)) {
      const id = `asset-${assetIdByPath.size + 1}`;
      assetIdByPath.set(c.path, id);
      assets.push(id);
      assetLines.push(
        `    <asset id="${id}" name="${esc(path.basename(c.path))}" src="${fileUrl(c.path)}"` +
        ` start="0/100s" duration="${usToRational(c.probe.durUs)}" hasVideo="1"` +
        (c.probe.hasAudio ? ' hasAudio="1" audioSources="1" audioChannels="2" audioRate="48000"' : ' hasAudio="0"') +
        ` format="format-1"/>`);
    }
  }

  const clipLines = tl.clips.map((c, i) => {
    const ref = assetIdByPath.get(c.path);
    return `        <asset-clip name="${esc(path.basename(c.path))}" ref="${ref}"` +
      ` offset="${usToRational(offsets[i])}" start="${usToRational(c.inUs)}"` +
      ` duration="${usToRational(c.durUs)}"/>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="format-1" name="FFVideoFormatCustom" frameDuration="${fr}" width="${tl.width}" height="${tl.height}" colorSpace="1-1-1 (Rec. 709)"/>
${assetLines.join('\n')}
  </resources>
  <library>
    <event name="NLE Stitch">
      <project name="${esc(tl.name)}">
        <sequence format="format-1" duration="${seqDur}" tcStart="0s" tcFormat="NDF">
          <spine>
${clipLines.join('\n')}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, xml);
  return { outFile, assets: assets.length, clips: tl.clips.length };
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = { writeFcpxml };
