'use strict';
const { Timeline } = require('./timeline');
const { probe } = require('./probe');
const jianyingCrypto = require('./jianying/crypto');
const { buildDraft } = require('./jianying/draft');
const { decryptDrafts } = require('./jianying/decrypt');
const { writeFcpxml } = require('./resolve/fcpxml');
const { writeXmeml } = require('./premiere/xmeml');
const { writeEdl } = require('./edl/edl');
const path = require('path');
const { ensureDir } = require('./util');

const build = {
  /** DaVinci Resolve: FCPXML */
  resolve: (tl, { outFile }) => writeFcpxml(tl, outFile),
  /** Premiere Pro: FCP7 XML (XMEML) */
  premiere: (tl, { outFile }) => writeXmeml(tl, outFile),
  /** CMX3600 EDL（全 NLE 通用） */
  edl: (tl, { outFile }) => writeEdl(tl, outFile),
  /** 剪映专业版：加密草稿包（直接出现在首页） */
  jianying: (tl, opts) => buildDraft(tl, opts),

  /**
   * 一键出全部工程包。
   * build.all(tl, { outDir, jianyingRoot, targets: { jianying: true, resolve: true, premiere: true, edl: true } })
   */
  async all(tl, { outDir = './out', jianyingRoot = 'D:/JianyingPro Drafts',
                  targets = { jianying: true, resolve: true, premiere: true, edl: true } } = {}) {
    await tl.resolve();
    const results = {};
    if (targets.jianying) {
      results.jianying = await build.jianying(tl, { root: jianyingRoot, name: tl.name });
    }
    ensureDir(outDir);
    const safe = tl.name.replace(/[\\/:*?"<>|]/g, '_');
    if (targets.resolve) results.resolve = build.resolve(tl, { outFile: path.join(outDir, safe + '.fcpxml') });
    if (targets.premiere) results.premiere = build.premiere(tl, { outFile: path.join(outDir, safe + '.pr.xml') });
    if (targets.edl) results.edl = build.edl(tl, { outFile: path.join(outDir, safe + '.edl') });
    return results;
  },
};

module.exports = {
  Timeline, probe, build,
  jianying: { ...jianyingCrypto, buildDraft, decryptDrafts },
  resolve: { writeFcpxml },
  premiere: { writeXmeml },
  edl: { writeEdl },
};
