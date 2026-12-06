# nle-stitch-sdk

**一条时间线 → 四种非编工程包**。面向批量混剪/自动剪辑流水线：喂一个素材清单，同时产出

| 目标 | 产物 | 导入方式 |
|---|---|---|
| 剪映专业版 12.x | 加密草稿包（AES-256-GCM，原生格式） | 重启剪映后首页直接出现 |
| DaVinci Resolve | FCPXML 1.9 | File → Import → Timeline |
| Premiere Pro | FCP7 XML（XMEML v4，音视频链接轨） | 文件 → 导入 |
| 任何 NLE | CMX3600 EDL | 文件 → 导入 |

零 npm 依赖（仅 Node ≥18 内置模块 + 系统 ffprobe/ffmpeg）。

## 快速开始

```js
const sdk = require('./src/index');

const tl = new sdk.Timeline({ name: '混剪1' });
tl.addClip('C:/Media/clipA.mp4');                        // 全长
tl.addClip('C:/Media/clipB.mp4', { duration: 5 });       // 前 5 秒
tl.addClip('C:/Media/clipC.mp4', { in: 2, duration: 3 }); // 素材内 2s 起取 3s

await sdk.build.all(tl, {
  outDir: './out',
  jianyingRoot: 'D:/JianyingPro Drafts',
});
```

CLI：

```bash
node cli.js probe C:/Media/clipA.mp4 C:/Media/clipB.mp4   # 探测规格
node cli.js build jobs.json                   # 批量生成，任务清单见下方
node cli.js decrypt "D:/JianyingPro Drafts" ./decrypted   # 批量解密剪映草稿
node cli.js encrypt draft_content.json -i     # 明文 JSON 原地加密
```

jobs.json：

```json
[
  {
    "name": "混剪测试1",
    "clips": [
      "C:/Media/clipA.mp4",
      { "path": "C:/Media/clipC.mp4", "in": 2, "duration": 3 }
    ],
    "out": "./out",
    "jianyingRoot": "D:/JianyingPro Drafts",
    "targets": { "jianying": true, "resolve": true, "premiere": true, "edl": true }
  }
]
```

## 目录结构

```
src/
├── timeline.js        统一时间线模型（微秒制，素材自动 ffprobe）
├── probe.js           ffprobe 探测（时长/画幅/帧率/音轨）
├── jianying/
│   ├── crypto.js      AES-256-GCM 加解密（key/nonce 夹带于 base64 固定偏移）
│   ├── draft.js       加密草稿包生成（12.0 真实结构）
│   └── decrypt.js     批量解密
├── resolve/fcpxml.js  FCPXML 1.9
├── premiere/xmeml.js  FCP7 XML v4
└── edl/edl.js         CMX3600 EDL
data/                  剪映草稿模板与辅助文件（净化脱敏后打包）
```

## 剪映格式要点（逆向结论，12.0.0.14960 实测）

- 加密文件 = 一行 base64；12 个固定字节偏移（`0x00,0x07,0x14,0x21,0x28,0x2F,0x3B,0x42`=key 32B，`0x4C,0x59,0x63,0x7F`=nonce 16B）夹带字母数字字符
- 剔除 48 个夹带字符 → base64 解码 = `ciphertext ‖ tag(16B)`
- **12.0 草稿必须含 Timelines 结构**：主 `draft_content.json` 的 `id` = `Timelines/<uuid>/` 子草稿，且两个 content 内容相同；`Timelines/project.json`（明文）登记 `main_timeline_id`
- meta 的 `draft_id` 与 content.id 不同属正常；应用收编外部草稿时会重写 meta 并重新分配 draft_id
- 段字段：`render_timerange` 恒为 `{}`；首段 `target/source_timerange` 不带 `start` 键
- 素材按绝对路径原地引用，不需要加密媒体文件

## 路线图

- [ ] 音频/图片素材（剪映 photo/audio 材质类型）
- [ ] 转场与关键帧
- [ ] Resolve .drp 直写（需 Resolve 脚本 API 桥接）
