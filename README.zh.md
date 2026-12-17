# 英语沉浸阅读 (Immersion Reader)

页面固定界面使用英文。工具栏提供 **No translation / Chinese / Japanese**
三个选项，选择保存在本机。新课程同时生成中文和日文标题、段落大意及词义解释；
旧课程需在 `segments.json` 中补充日文字段并重新构建，缺失翻译会明确提示。
No translation 隐藏段落译文，但保留英文释义、音标和发音。
顶部只显示词数、段数、难度，构建报告保留中文。
分享课程时请保留 `index.html`、`app.js`、`style.css` 和 `audio/` 的目录结构，
单独发送 HTML 不包含完整课程。目前支持 1280px 全屏和 720px 桌面半屏窗口。

把英文长文或逐字稿编译成本地静态精读页。

[English](README.md) | [简体中文](README.zh.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Demo: GitHub Pages ready](https://img.shields.io/badge/demo-GitHub%20Pages%20ready-3b5bdb.svg)](docs/demo/index.html)

![Immersion Reader demo](docs/assets/demo.gif)

## 这是什么

- 面向英语学习者，尤其是本地已有 agent（Claude Code / Codex / OpenCode）的用户：agent 负责编译课程，你负责学。
- 产物是可离线打开的 HTML5 学习页。
- 默认使用 Edge TTS 生成 mp3。
- 朗读逐词高亮，读到哪亮到哪；点任意单词即从该词播放。
- 保留播放、盲听、离线查词和 Replay history 回放热力。

## 这不是什么

- 不是 App。
- 不是平台。
- 没有账号。
- 没有后端。
- 没有数据库。
- 公开版不包含本地 agent CLI bridge。

已删除录音、听写、写作、词块列表、复制给 agent 和打卡功能。

## 划词卡策略

- 单词划选显示离线词典卡。
- No translation 使用英文 `def_en`，Chinese 使用 `def`，Japanese 使用 `def_ja`。
- 多词或整段划选保持浏览器默认行为，不弹出 agent 提示。
- 点击正文中预设的难词或短语，仍可查看对应语言的释义。

## 先体验再安装

编译好的示例课在 [`docs/demo/index.html`](docs/demo/index.html)——clone 后浏览器直接打开即可，无需安装。

同一页面已通过 GitHub Pages 在线提供：<https://rayw-lab.github.io/english-immersion-reader/demo/>。

## 快速开始

```bash
python3.13 -m venv .venv  # 或任意 Python >= 3.10
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[dev]'
python src/build_page.py examples/demo/segments.json --out lessons/demo
python src/tts_generate.py examples/demo/segments.json --out lessons/demo/audio --dry-run
python3 -m http.server 8770 --directory lessons/demo
```

然后打开 `http://localhost:8770/index.html`。

生成课默认放在 `lessons/`，该目录已被 git 忽略。用户自己抓取的 transcript、私有文章和生成音频不要入仓，除非你拥有发布权。

## Skill 安装

把 `skills/immersion-reader/` 复制到 `~/.claude/skills/` 或项目 `.claude/skills/`。OpenCode 和 Codex 用户保留本仓库的 `AGENTS.md`，让 agent 按数据契约生成课程。

## 验证

```bash
python -m pytest -q
python -m playwright install chromium
python -m pytest tests/test_translation_browser.py -q
```

## License

MIT。见 [`LICENSE`](LICENSE)。
