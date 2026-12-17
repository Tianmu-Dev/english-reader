# Immersion Reader Agent Instructions

You create `segments.json` files for static English deep-reading pages.

## Target Users (hard rule, 2026-06-11)

- The audience is laptop/desktop users who run a local agent (Claude Code, Codex, etc.) and open the generated pages in a desktop web browser.
- This is a GitHub-published skill for that audience only. There is NO mobile audience.
- Never design, reason, test, or ask questions in terms of phones, touch devices, `hover:none` media queries, or mobile viewports. All such thinking is out of scope.
- Desktop **half-screen split view IS a first-class scenario**: heavy agent users often tile two windows on one screen (agent terminal on the left, reading page on the right). Narrow-window layouts (~640-760px wide) must not overflow or truncate. Responsive breakpoints exist for desktop half-screen, not for phones.
- Acceptance viewports: full screen 1280px + half screen 720px. No phone viewports.
- Both segment playback icons must be always visible. Do not hide controls behind hover heuristics.

## Output Language

Rules and all fixed page UI are English, including labels, tooltips, accessibility labels, status messages and lesson metadata.
Translation options are `No translation`, `Chinese`, and `Japanese`. New lessons must include `meta.title_zh` / `meta.title_ja`, `segments[].zh` / `segments[].ja`, and three definitions on hard entries and lexicon lemmas: Chinese `def`, Japanese `def_ja`, and English `def_en`. Inflected lexicon entries still point to their lemma. All definitions are authored in `segments.json`; never translate at runtime or silently substitute another language.
Chinese and Japanese segment text should be condensed gists with comparable detail. Use natural Japanese, not a literal translation of the Chinese. The 20-character Chinese explanation rule below applies to Chinese only.
The schema accepts older Chinese-only lessons; the page explicitly reports unavailable definitions. Rebuild old lessons after authoring missing language fields. `No translation` hides translated titles and gists, but word cards show `def_en`, IPA and audio. English definitions must briefly explain this lesson's sense using simple English; do not merely repeat the headword.
Build-script closeout text remains Chinese.

## Required Data Rules

- Keep `segments.json` as the only lesson data authority.
- Segment length: aim for 60-100 English words per segment; split anything
  over 110 words at a natural semantic boundary. Long segments unbalance the
  side-by-side en/zh columns.
- `zh` is a condensed gist, not a sentence-by-sentence translation. Target
  zh character count ~= en word count x 2.0-2.5, consistent across segments.
- `meta.title_zh` is required: a natural Chinese translation of the title
  (rendered small under the English title).
- Segment granularity is paragraph/segment level, not sentence level.
- `zh` is required.
- `tts` must expand numbers and abbreviations for English speech.
- Keep each Chinese line (`zh`, `def`) within 20 characters per line of meaning; split long explanations.
- Use numbers for facts ("1280 词 · 22 段"), never stacked adjectives ("超长深度好文").
- Generate a `lexicon` object covering every content word in `segments[].en`
  (skip common function words). Inflected forms point to their lemma:
  `"starts": {"lemma": "start"}`; lemma entries carry a Chinese `def`
  (this lesson's sense only, <= 20 chars) and an American English `ipa`
  transcription wrapped in slashes, consistent across the lesson. Single-word
  `hard[]` entries must also exist in
  `lexicon` with `def` + `ipa` so hard cards can show pronunciation; multi-word
  hard phrases may rely on card audio instead of IPA. The page
  uses `lexicon` to answer text-selection lookups offline.
- For proper nouns and company/product names, keep the definition categorical
  and short (for example "company name; GPU vendor"). IPA may be omitted when
  a stable pronunciation is uncertain, but `def` must still make the reference
  useful offline.
- For long sources with more than 1000 content words, default to lexicon
  coverage for all content words; if the source is too large, cover the top 80%
  by frequency plus every single-word hard term. The build report must disclose
  the actual coverage and warn below 80%.
- Treat video or podcast transcripts the same as articles for `segments[]`,
  `hard[]`, `lexicon`, and audio. Use existing `spk` for speakers
  and `meta.kind` for source type; do not add new fields for transcript shape.

## Selection Card Policy

- A single-word selection uses `lexicon` offline and shows a definition card.
- Definitions follow the selected mode: English for `No translation`, Chinese
  for `Chinese`, Japanese for `Japanese`; IPA and audio stay available.
- Multi-word and passage selections remain ordinary browser selections. Do not
  show agent prompts or per-word mini-definition lists.
- Clicking a prepared hard phrase shows its authored meaning in the selected language.

## Tone

- No exclamation marks.
- No cheerleading phrases such as "加油", "恭喜", or "让我们".
- Study card value points are factual phrases, not motivational copy.

## Reading-only Scope

- Keep normal and slow playback per segment, the main player, A–B loops, rates,
  blind listening, font-size controls, offline word cards, and Replay history.
- Show word count, segment count and difficulty in the compact lesson summary.
  `meta.study_card` contains only `word_count`, `segment_count`, and `difficulty`.
- Do not generate `chunks`, `patterns`, `transfer_tasks`, study plans, retell
  exercises, workplace writing, copying prompts to agents, question baskets,
  recordings, dictation, or weekly check-ins. Legacy fields remain readable by
  the schema but have no UI. Do not recreate these removed features.

## Closeout

After running `src/build_page.py`, relay the script's Chinese closeout block verbatim. Do not invent a new summary.
