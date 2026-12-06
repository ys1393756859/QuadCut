'use strict';
/** 端到端测试：自带 fixture（ffmpeg 生成测试片）→ 4 种工程包 + 剪映包自验证 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileP = promisify(execFile);
const sdk = require('../src/index');

const FIXTURES = path.join(__dirname, 'fixtures');
const OUT = path.join(__dirname, '..', 'out');
const JY_ROOT = process.env.JY_ROOT || 'D:/JianyingPro Drafts';

const GEN = [
  ['a.mp4', 'testsrc2=size=720x1280:rate=24'],
  ['b.mp4', 'smptehdbars=size=720x1280:rate=24'],
  ['c.mp4', 'gradients=size=720x1280:rate=24:c0=0x2244cc:c1=0xff55aa:speed=0.05'],
];

async function ensureFixtures() {
  fs.mkdirSync(FIXTURES, { recursive: true });
  for (const [f, src] of GEN) {
    const p = path.join(FIXTURES, f);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) continue;
    await execFileP('ffmpeg', ['-y', '-f', 'lavfi', '-i', src, '-t', '6',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '24', p]);
  }
}

async function main() {
  await ensureFixtures();
  const fx = (f) => path.join(FIXTURES, f).replace(/\\/g, '/');
  const jobs = [
    { name: 'SDK自包含测试1', clips: ['a.mp4', 'b.mp4', 'c.mp4', 'a.mp4', 'b.mp4'] },
    { name: 'SDK自包含测试2', clips: [{ path: 'c.mp4', in: 1, duration: 3 }, 'a.mp4', 'b.mp4'] },
  ];
  let allOk = true;
  for (const j of jobs) {
    const tl = new sdk.Timeline({ name: j.name });
    for (const c of j.clips) {
      if (typeof c === 'string') tl.addClip(fx(c), { duration: 5 });
      else tl.addClip(fx(c.path), { in: c.in, duration: c.duration });
    }
    const r = await sdk.build.all(tl, { outDir: OUT, jianyingRoot: JY_ROOT });
    if (r.jianying) {
      allOk &= r.jianying.ok;
      console.log(`[jianying] ${j.name} -> ${r.jianying.draftPath} | 自验证: ${r.jianying.ok ? 'PASS' : 'FAIL'}`);
    }
    for (const k of ['resolve', 'premiere', 'edl']) {
      if (r[k]) console.log(`[${k}] ${j.name} -> ${r[k].outFile}`);
    }
  }
  console.log('\nSDK 端到端:', allOk ? 'ALL PASS' : 'HAS FAILURES');
  if (!allOk) process.exit(1);
}

main().catch((e) => { console.error('ERROR:', e); process.exit(1); });
