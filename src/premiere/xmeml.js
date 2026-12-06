'use strict';
const fs = require('fs');
const path = require('path');
const { usToFrames, framesToTc, fileUrl } = require('../util');

/**
 * 生成 Premiere Pro 原生可导入的 FCP7 XML（XMEML v4，含音视频链接轨）。
 * Premiere: 文件 → 导入。
 */
function writeXmeml(tl, outFile) {
  const fps = tl.fps, tb = fps >= 23.976 && fps < 24 ? 24 : fps;
  const offsets = tl.offsets;
  const rate = `<rate><timebase>${tb}</timebase><ntsc>FALSE</ntsc></rate>`;

  // 文件引用去重
  const fileIdByPath = new Map();
  const fileDefs = new Map();
  for (const c of tl.clips) {
    if (!fileIdByPath.has(c.path)) {
      const id = `file-${fileIdByPath.size + 1}`;
      fileIdByPath.set(c.path, id);
      fileDefs.set(id, fileXml(id, c, tb));
    }
  }

  let vItems = '', aItems = '';
  tl.clips.forEach((c, i) => {
    const fid = fileIdByPath.get(c.path);
    const inF = usToFrames(c.inUs, tb);
    const durF = usToFrames(c.durUs, tb);
    const startF = usToFrames(offsets[i], tb);
    const endF = startF + durF;
    const nm = esc(path.basename(c.path));
    vItems += `
     <clipitem id="clipitem-v-${i + 1}">
      <name>${nm}</name>
      <enabled>TRUE</enabled>
      <duration>${usToFrames(c.probe.durUs, tb)}</duration>
      ${rate}
      <start>${startF}</start>
      <end>${endF}</end>
      <in>${inF}</in>
      <out>${inF + durF}</out>
      ${fileDefs.get(fid)}
      <link><linkclipref>clipitem-v-${i + 1}</linkclipref><mediatype>video</mediatype><trackindex>1</trackindex><clipindex>${i + 1}</clipindex></link>
      <link><linkclipref>clipitem-a-${i + 1}</linkclipref><mediatype>audio</mediatype><trackindex>1</trackindex><clipindex>${i + 1}</clipindex></link>
     </clipitem>`;
    aItems += `
     <clipitem id="clipitem-a-${i + 1}">
      <name>${nm}</name>
      <enabled>TRUE</enabled>
      <duration>${usToFrames(c.probe.durUs, tb)}</duration>
      ${rate}
      <start>${startF}</start>
      <end>${endF}</end>
      <in>${inF}</in>
      <out>${inF + durF}</out>
      ${fileDefs.get(fid)}
      <sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>
      <link><linkclipref>clipitem-v-${i + 1}</linkclipref><mediatype>video</mediatype><trackindex>1</trackindex><clipindex>${i + 1}</clipindex></link>
      <link><linkclipref>clipitem-a-${i + 1}</linkclipref><mediatype>audio</mediatype><trackindex>1</trackindex><clipindex>${i + 1}</clipindex></link>
     </clipitem>`;
  });

  const totalF = usToFrames(tl.durationUs, tb);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
 <sequence id="sequence-1">
  <name>${esc(tl.name)}</name>
  <duration>${totalF}</duration>
  ${rate}
  <media>
   <video>
    <format>
     <samplecharacteristics>
      ${rate}
      <width>${tl.width}</width>
      <height>${tl.height}</height>
      <anamorphic>FALSE</anamorphic>
      <pixelaspectratio>square</pixelaspectratio>
      <fielddominance>none</fielddominance>
     </samplecharacteristics>
    </format>
    <track>${vItems}
    </track>
   </video>
   <audio>
    <numOutputChannels>2</numOutputChannels>
    <format>
     <samplecharacteristics>
      <rate><timebase>48000</timebase><ntsc>FALSE</ntsc></rate>
      <depth>16</depth>
     </samplecharacteristics>
    </format>
    <track currentExplodedTrackIndex="0" totalExplodedTrackCount="2" premiereChannelType="stereo">${aItems}
    </track>
   </audio>
  </media>
 </sequence>
</xmeml>
`;
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, xml);
  return { outFile, clips: tl.clips.length };
}

function fileXml(id, c, tb) {
  const p = c.probe;
  return `<file id="${id}">
      <name>${esc(path.basename(c.path))}</name>
      <pathurl>${fileUrl(c.path)}</pathurl>
      <rate><timebase>${tb}</timebase><ntsc>FALSE</ntsc></rate>
      <duration>${usToFrames(p.durUs, tb)}</duration>
      <media>
       <video>
        <samplecharacteristics>
         <rate><timebase>${tb}</timebase><ntsc>FALSE</ntsc></rate>
         <width>${p.width}</width>
         <height>${p.height}</height>
        </samplecharacteristics>
       </video>
       <audio>
        <channelcount>2</channelcount>
       </audio>
      </media>
     </file>`;
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = { writeXmeml };
