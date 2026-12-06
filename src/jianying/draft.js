'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileP = promisify(execFile);

const { uuid } = require('../util');
const { encryptText, decryptText } = require('./crypto');

const DATA = path.join(__dirname, '..', '..', 'data');
const readData = (f) => fs.readFileSync(path.join(DATA, f));

function compact(o) { return JSON.stringify(o, (k, v) => (v === undefined ? null : v)); }

/**
 * 生成剪映 12.x 加密草稿包（真实结构：主 content + Timelines 子草稿 + project.json）。
 * @returns {Promise<{draftPath, tlId, ok}>}
 */
async function buildDraft(timeline, { root = 'D:/JianyingPro Drafts', name = null, cover = true } = {}) {
  await timeline.resolve();
  name = name || timeline.name;
  const dfolder = path.join(root, name);
  const tlId = uuid(), projId = uuid();
  const nowUs = Date.now() * 1000;

  const content = JSON.parse(readData('template_content.json'));
  const tplSeg = content.tracks[0].segments[0];
  const tplVmat = content.materials.videos[0];
  const refIndex = new Map();
  for (const [sub, entries] of Object.entries(content.materials)) {
    if (Array.isArray(entries)) {
      for (const e of entries) {
        if (e && typeof e === 'object' && tplSeg.extra_material_refs.includes(e.id)) {
          refIndex.set(e.id, [sub, e]);
        }
      }
    }
  }

  let t = 0;
  const newVmats = [], newSegs = [];
  for (const [i, c] of timeline.clips.entries()) {
    const p = c.probe;
    const vm = structuredClone(tplVmat);
    vm.id = uuid();
    vm.path = c.path.replace(/\\/g, '/');
    vm.material_name = path.basename(c.path);
    vm.duration = p.durUs;
    vm.width = p.width; vm.height = p.height;
    newVmats.push(vm);

    const seg = structuredClone(tplSeg);
    seg.id = uuid();
    seg.material_id = vm.id;
    seg.source_timerange = i === 0 ? { duration: c.durUs } : { start: c.inUs, duration: c.durUs };
    seg.target_timerange = i === 0 ? { duration: c.durUs } : { start: t, duration: c.durUs };
    seg.render_timerange = {};
    const refs = [];
    for (const rid of seg.extra_material_refs) {
      if (refIndex.has(rid)) {
        const [sub, entry] = refIndex.get(rid);
        const ne = structuredClone(entry);
        ne.id = uuid();
        content.materials[sub].push(ne);
        refs.push(ne.id);
      } else refs.push(rid);
    }
    seg.extra_material_refs = refs;
    newSegs.push(seg);
    t += c.durUs;
  }

  content.id = tlId;
  content.duration = timeline.durationUs;
  content.canvas_config = { width: timeline.width, height: timeline.height };
  content.tracks = [content.tracks[0]];
  content.tracks[0].segments = newSegs;
  content.materials.videos = newVmats;
  const plainText = compact(content);

  const meta = JSON.parse(readData('template_meta.json'));
  meta.draft_id = uuid();
  meta.draft_name = name;
  meta.draft_fold_path = dfolder.replace(/\\/g, '/');
  meta.tm_draft_create = nowUs;
  meta.tm_draft_modified = nowUs;
  meta.draft_materials = [];

  // ---- Timelines 结构 ----
  const tlDir = path.join(dfolder, 'Timelines', tlId);
  fs.mkdirSync(tlDir, { recursive: true });
  const proj = {
    config: { color_space: -1, hdr_vivid: false, mixed_track_mode_on: false,
              render_index_track_mode_on: false, use_float_render: false },
    create_time: nowUs, id: projId, main_timeline_id: tlId,
    timelines: [{ create_time: nowUs, id: tlId, is_marked_delete: false, name: '时间线01', update_time: nowUs }],
    update_time: nowUs, version: 0,
  };
  const projText = compact(proj);
  fs.writeFileSync(path.join(dfolder, 'Timelines', 'project.json'), projText);
  fs.writeFileSync(path.join(dfolder, 'Timelines', 'project.json.bak'), projText);
  fs.writeFileSync(path.join(tlDir, 'draft_content.json'), plainText);
  for (const aux of ['tl_attachment_editing.json', 'tl_attachment_pc_common.json']) {
    fs.copyFileSync(path.join(DATA, aux), path.join(tlDir, aux.slice(3)));
  }

  // ---- 主目录 ----
  fs.writeFileSync(path.join(dfolder, 'draft_content.json'), plainText);
  for (const [src, dst] of [
    ['aux_attachment_pc_common.json', 'attachment_pc_common.json'],
    ['aux_draft_agency_config.json', 'draft_agency_config.json'],
    ['aux_draft_biz_config.json', 'draft_biz_config.json'],
    ['draft_extra.bin', 'draft.extra'],
  ]) fs.copyFileSync(path.join(DATA, src), path.join(dfolder, dst));
  fs.mkdirSync(path.join(dfolder, 'adjust_mask'), { recursive: true });
  const caDir = path.join(dfolder, 'common_attachment');
  fs.mkdirSync(caDir, { recursive: true });
  for (const [src, dst] of [
    ['ca_ai_create.json', 'attachment_ai_create.json'],
    ['ca_id_mapping.json', 'attachment_id_mapping.json'],
    ['ca_pc_timeline.json', 'attachment_pc_timeline.json'],
  ]) fs.copyFileSync(path.join(DATA, src), path.join(caDir, dst));
  fs.writeFileSync(path.join(dfolder, '.locked'), '');

  // ---- 封面 ----
  if (cover) {
    try {
      await execFileP('ffmpeg', ['-y', '-i', timeline.clips[0].path, '-frames:v', '1',
        path.join(dfolder, 'draft_cover.jpg')], { capture: true });
    } catch (e) { /* 封面非必需 */ }
  }

  // ---- 加密三个文件 ----
  const encTargets = [
    path.join(dfolder, 'draft_content.json'),
    path.join(tlDir, 'draft_content.json'),
    path.join(dfolder, 'draft_meta_info.json'),
  ];
  fs.writeFileSync(path.join(dfolder, 'draft_meta_info.json'), compact(meta));
  for (const p of encTargets) {
    const plain = fs.readFileSync(p);
    fs.writeFileSync(p, Buffer.from(encryptText(plain), 'latin1'));
  }

  // ---- 验证 ----
  let ok = true;
  for (const p of encTargets) {
    try {
      const plain = JSON.parse(decryptText(fs.readFileSync(p, 'latin1')).toString('utf-8'));
      if (p.endsWith('draft_content.json')) ok &= plain.id === tlId;
      else ok &= !!plain.draft_id;
    } catch (e) { ok = false; }
  }
  ok &= proj.main_timeline_id === tlId;
  return { draftPath: dfolder, tlId, ok: !!ok };
}

module.exports = { buildDraft };
