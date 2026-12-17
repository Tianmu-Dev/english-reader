# Immersion Reader

The UI is English. Choose **No translation**, **Chinese**, or **Japanese** in the
toolbar; the preference is saved locally. New lessons include both translations
for titles, segment gists and vocabulary. Older lessons need Japanese fields added
to `segments.json` and a rebuild; missing translations are marked unavailable.
No translation hides translated passages but keeps English word definitions, IPA and audio.
The compact summary shows words, segments and difficulty; build reports remain Chinese.
Share the entire lesson folder (`index.html`, `app.js`, `style.css`, `audio/`),
not HTML alone. Supported layouts are desktop windows at 1280px and 720px.

Turn a long-form English article or transcript into a local static deep-reading page.

[English](README.md) | [简体中文](README.zh.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Demo: GitHub Pages ready](https://img.shields.io/badge/demo-GitHub%20Pages%20ready-3b5bdb.svg)](docs/demo/index.html)

![Immersion Reader demo](docs/assets/demo.gif)

## What this is

- A static lesson package compiler.
- Built for English learners who already live in a local coding agent (Claude Code, Codex, or OpenCode): your agent compiles the lesson, you study it.
- Output opens as local HTML.
- Edge TTS is the default audio path.
- Karaoke-style word highlight follows the audio; click any word to play from it.

## What this is not

- No account.
- No backend.
- No database.
- No cloud sync.
- No public local-agent CLI bridge.
- No in-page agent server.

The reading page keeps playback, blind listening, offline definitions and Replay history.
Recording, dictation, writing tasks, phrase lists, agent prompts and check-ins are removed.

## Selection Card Policy

- A single-word selection opens an offline dictionary card.
- No translation uses English `def_en`; Chinese uses `def`; Japanese uses `def_ja`.
- Multi-word selections remain normal browser selections without agent prompts.
- Prepared hard phrases can still show their authored meaning.

## Try it first

A compiled demo lesson lives at [`docs/demo/index.html`](docs/demo/index.html) — clone, then open it directly in a browser. No install needed.

The same page is served via GitHub Pages: <https://rayw-lab.github.io/english-immersion-reader/demo/>.

## Quickstart

```bash
python3.13 -m venv .venv  # or any Python >= 3.10
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[dev]'
python src/build_page.py examples/demo/segments.json --out lessons/demo
python src/tts_generate.py examples/demo/segments.json --out lessons/demo/audio --dry-run
python3 -m http.server 8770 --directory lessons/demo
```

Then open `http://localhost:8770/index.html`.

Generated lessons belong in `lessons/`, which is ignored by git. Do not commit user-captured transcripts, private articles, or generated lesson audio unless you own the rights.

## Skill Install

Copy `skills/immersion-reader/` into `~/.claude/skills/` or your project `.claude/skills/` directory. OpenCode and Codex users should keep this repository's `AGENTS.md` with the lesson project so the agent follows the data contract.

## Verification

```bash
python -m pytest -q
python -m playwright install chromium
python -m pytest tests/test_translation_browser.py -q
```

## License

MIT. See [`LICENSE`](LICENSE).
