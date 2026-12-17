---
name: immersion-reader
description: Build a local H5 English deep-reading lesson from an article URL, YouTube transcript, podcast transcript, or prepared segments.json.
---

# Immersion Reader

## Setup (run once before first use)

1. Locate the repo root: this skill folder lives at `<repo>/skills/immersion-reader/`
   — resolve the real path of this file and go up two directories. If you only have
   the skill folder (no repo), clone it first:
   `git clone https://github.com/rayw-lab/english-immersion-reader`
2. Install the two Python dependencies (Python >= 3.10):
   `python3 -m pip install jsonschema edge-tts`
   (or, inside the repo: `python3 -m pip install -e .`)
3. `edge-tts` needs network access at synthesis time; the script manages proxy
   env vars itself, so no proxy setup is required.

Follow `AGENTS.md` in this repository.

## Interface and translation languages

Use English for fixed UI. Author Chinese and Japanese titles and segment gists,
plus English, Chinese and Japanese vocabulary definitions in `segments.json`, using the fields
documented in `AGENTS.md` and `src/segments.schema.json`. The page offers
`No translation`, `Chinese`, and `Japanese`, and remembers the selection.
`No translation` hides title and segment translations but shows English word
definitions (`def_en`). Chinese uses `def`, Japanese uses `def_ja`. Keep
pronunciation and audio available in every mode. Definitions must explain the
meaning in this lesson using simple English, not repeat the headword.
When upgrading Chinese-only lessons, add Japanese title, segment gists, hard-term
and lexicon definitions, plus `def_en` on hard terms and lexicon lemmas, before rebuilding.
Missing legacy translations are displayed as unavailable; no network translation
service is used. Preserve the Chinese build closeout below.

## Reading-only scope

Each segment has exactly two always-visible actions: normal and slow playback.
Keep the main player, rates, A–B loops, blind listening, font size, offline word
cards and Replay history. Show only word count, segment count and difficulty in
the lesson summary, alongside the listening/resume actions.
Do not generate reusable-phrase lists, sentence-pattern sections, retell tasks,
workplace writing, agent-copy prompts, question baskets, recordings, dictation,
or weekly check-ins. Omit `chunks`, `patterns`, `transfer_tasks`, and study-plan
fields from new lessons; the schema accepts those fields only for legacy files.
Single-word selections open dictionary cards. Longer selections remain normal
browser selections; prepared hard phrases may still show their authored meaning.

## Compile flow

1. Write `lessons/<slug>/segments.json` per `AGENTS.md` (segments + hard +
   full `lexicon`, with English/Chinese/Japanese definitions). `meta.study_card`
   needs only `word_count`, `segment_count`, and `difficulty`.
2. `python src/tts_generate.py lessons/<slug>/segments.json --out lessons/<slug>/audio`
   — one command produces segment mp3s, per-word audio for every lexicon term
   (default `--word-audio full`, so card/selection playback never falls back to
   browser TTS), and `.words.json` sidecars that power the karaoke word
   highlight. Needs network.
3. `python src/build_page.py lessons/<slug>/segments.json --out lessons/<slug>`
   — validates the contract, injects data + word timings, prints the Chinese
   closeout block. Relay that block verbatim; do not invent a summary.
4. Upgrading an older lesson: rerun step 2 (word audio fills in incrementally);
   add `--force` to regenerate segment mp3s so they gain timing sidecars.

Use this skill when the user asks for any of these:

- turn an English article URL into an immersion reading lesson
- turn a YouTube video or transcript into an English listening lesson
- build an H5/static HTML lesson with original English text
- create local audio, offline word cards, blind listening, or synchronized reading from source English

Default output stays local under `lessons/`; generated lessons and transcripts are not committed unless the user owns the rights and explicitly asks.
