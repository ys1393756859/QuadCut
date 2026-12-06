#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const sdk = require('./src/index');

const [, , cmd, ...args] = process.argv;
const HELP = `nle-stitch — 一条时间线，四种工程包（剪映加密草稿 / Resolve FCPXML / Premiere XMEML / EDL）

用法:
  node cli.js build <jobs.json>        按任务清单批量生成
  node cli.js probe <文件...>          探测素材规格
  node cli.js decrypt <草稿目录> <输出目录>   批量解密剪映草稿
  node cli.js encrypt <文件...> [-i]   明文 JSON → 剪映加密格式（-i 原地）

jobs.json 示例:
[
  {
    "name": "混剪测试1",
    "clips": [
      "C:/Media/clipA.mp4",
      { "path": "C:/Media/clipB.mp4", "duration": 5 },
      { "path": "C:/Media/clipC.mp4", "in": 2, "duration": 3 }
    ],
    "out": "./out",
    "jianyingRoot": "D:/JianyingPro Drafts",
    "targets": { "jianying": true, "resolve": true, "premiere": true, "edl": true }
  }
]`;

async function main() {
  if (!cmd || cmd === 'help' || cmd === '-h') { console.log(HELP); return 0; }

  if (cmd === 'probe') {
    for (const f of args) {
      const p = await sdk.probe(f);
      console.log(`${path.basename(f)} | ${p.width}x${p.height} | ${p.fps}fps | ${(p.durUs / 1e6).toFixed(2)}s | audio:${p.hasAudio}`);
    }
    return 0;
  }

  if (cmd === 'decrypt') {
    const [src, out] = args;
    const r = sdk.jianying.decryptDrafts(src, out);
    console.log(`decrypted:${r.decrypted} failed:${r.failed} already-plain:${r.plain} too-short:${r.short}`);
    for (const f of r.files) if (f.status === 'FAIL') console.log('  FAIL', f.path, f.error);
    console.log('output:', out);
    return r.failed ? 1 : 0;
  }

  if (cmd === 'encrypt') {
    const inplace = args.includes('-i');
    const files = args.filter((a) => a !== '-i');
    for (const f of files) {
      const plain = fs.readFileSync(f);
      const text = sdk.jianying.encryptText(plain);
      const dst = inplace ? f : f + '.encrypted';
      fs.writeFileSync(dst, Buffer.from(text, 'latin1'));
      console.log(`${f} -> ${dst} (${text.length}B)`);
    }
    return 0;
  }

  if (cmd === 'build') {
    const jobs = JSON.parse(fs.readFileSync(args[0], 'utf-8'));
    let rc = 0;
    for (const job of jobs) {
      const tl = new sdk.Timeline({ name: job.name });
      for (const c of job.clips) {
        if (typeof c === 'string') tl.addClip(c);
        else tl.addClip(c.path, { in: c.in, duration: c.duration });
      }
      const targets = job.targets || { jianying: true, resolve: true, premiere: true, edl: true };
      const r = await sdk.build.all(tl, {
        outDir: job.out || './out',
        jianyingRoot: job.jianyingRoot,
        targets,
      });
      if (r.jianying) {
        console.log(`[剪映] ${job.name} -> ${r.jianying.draftPath} (验证: ${r.jianying.ok ? 'PASS' : 'FAIL'})`);
        if (!r.jianying.ok) rc = 1;
      }
      for (const k of ['resolve', 'premiere', 'edl']) {
        if (r[k]) console.log(`[${k}] ${job.name} -> ${r[k].outFile}`);
      }
    }
    return rc;
  }

  console.log('未知命令:', cmd, '\n' + HELP);
  return 2;
}

main().then((rc) => process.exit(rc)).catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
