(() => {
  const data = window.__LESSON_DATA__;
  const audioStatus = window.__AUDIO_STATUS__ || { missing: [], count: 0 };
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const KEYS = {
    last: "ir_last",
    seen: "ir_seen_terms",
    plays: "ir_plays",
    rate: "ir_rate",
    zh: "ir_zh", // legacy preference
    translation: "ir_translation",
    fs: "ir_fs",
    voice: "ir_voice"
  };

  const TYPE_CN = { term: "Term", word: "Word", idiom: "Idiom", chunk: "Phrase" };

  const state = {
    translation: readJSON(KEYS.translation, null) || (localStorage.getItem(KEYS.zh) === "0" ? "none" : "zh"),
    cur: -1,
    audio: null,
    rate: parseFloat(localStorage.getItem(KEYS.rate) || "1"),
    seen: readJSON(KEYS.seen, {}),
    plays: readJSON(KEYS.plays, {}),
    blind: false,
    blindPlayed: new Set(),
    durations: {},
    toastTimer: null,
    // A-B loop: phase 0=off, 1=A set, 2=looping
    ab: { phase: 0, a: 0, b: 0 }
  };

  function readJSON(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function esc(text) {
    return String(text || "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function root() {
    return $("#app");
  }

  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
  }

  /* ---------- render ---------- */

  function render() {
    const meta = data.meta;
    const safeUrl = meta.url && /^https?:\/\//i.test(meta.url) ? meta.url : "";
    const sourceLine = [
      esc(meta.source),
      safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener">Source ↗</a>` : ""
    ].filter(Boolean).join(" · ");
    root().innerHTML = `
      <header class="topbar">
        <div class="topbar-inner">
          <div class="brand"><span class="brand-dot"></span>Immersion Reader<span class="brand-cn">· Deep reading</span></div>
          <div class="toolbar">
            <button id="revealBtn" class="tool primary hidden">Reveal text</button>
            <select id="zhBtn" class="tool" aria-label="Translation" title="Translation"><option value="none">No translation</option><option value="zh">Chinese</option><option value="ja">Japanese</option></select>
            <button id="fsDown" class="tool" title="Decrease text size">A−</button>
            <button id="fsUp" class="tool" title="Increase text size">A+</button>
            <button id="resetBtn" class="tool danger" title="Clear lesson progress (keep preferences)">Reset</button>
          </div>
        </div>
      </header>
      <section class="hero">
        <p class="kicker">${meta.kind === "video" ? "Video lesson" : "Reading lesson"} · Immersion Reader</p>
        <h1>${esc(meta.title)}</h1>
        <p class="title-zh"></p>
        <p class="source">${sourceLine}</p>
        ${audioStatus.missing.length ? `<p class="audio-note">🔈 ${audioStatus.missing.length} audio files missing; using browser speech</p>` : ""}
      </section>
      ${renderStudyCard()}
      <section id="blindGrid" class="blind-grid hidden"></section>
      <section id="segments" class="segments">${data.segments.map(renderSegment).join("")}</section>
      <section class="learning-block heat-block hidden" id="heatBlock"></section>
      <footer class="player">
        <div class="player-inner">
          <button id="playBtn" class="p-main" title="Play / pause" aria-label="Play or pause">▶</button>
          <button id="prevBtn" class="p-step" title="Previous segment" aria-label="Previous segment">⏮</button>
          <button id="nextBtn" class="p-step" title="Next segment" aria-label="Next segment">⏭</button>
          <button id="abBtn" class="p-step p-ab" title="Set A, then B to loop; click again to cancel" aria-label="A-B loop">A·B</button>
          <div id="nowPlaying" class="p-now" title="Jump to a segment">
            <span id="pNow1">No segment selected</span>
            <span id="pNow2">Select a segment or press Play</span>
          </div>
          <div class="p-rate" role="group" aria-label="Speed">
            <button class="rate" data-rate="0.8">0.8×</button>
            <button class="rate" data-rate="1">1.0×</button>
            <button class="rate" data-rate="1.2">1.2×</button>
            <button class="rate" data-rate="1.5">1.5×</button>
          </div>
        </div>
      </footer>
    `;
    applyInitialPrefs();
    bindBaseEvents();
    renderHeat();
    observeFadeIns();
    startHalo();
  }

  function renderStudyCard() {
    const card = data.meta.study_card;
    return `<section class="study-card">
      <div class="study-line">
        <span>${card.word_count} words</span><span>·</span>
        <span>${data.segments.length} segments</span><span>·</span>
        <span>${esc(card.difficulty)}</span>
      </div>
      <div class="study-actions">${studyActions().join("")}</div>
    </section>`;
  }

  function studyActions() {
    const last = readJSON(KEYS.last, null);
    const fresh = last && Date.now() - last.ts < 48 * 60 * 60 * 1000;
    if (fresh) {
      return [
        `<button class="primary" data-jump="${esc(last.id)}">Continue §${segmentNumber(last.id)}</button>`,
        `<button class="secondary" id="startBlind">Listen without text</button>`
      ];
    }
    return [`<button class="primary" id="startBlind">Start listening</button>`];
  }

  function segmentNumber(id) {
    const idx = data.segments.findIndex(seg => seg.id === id);
    return idx >= 0 ? idx + 1 : 1;
  }

  function renderSegment(seg, i) {
    // Two always-visible segment actions: normal and slow playback.
    return `
      <article class="seg" data-i="${i}" id="${esc(seg.id)}">
        <div class="seg-head">
          <span class="seg-id">§${i + 1}</span>
          ${seg.spk ? `<span class="seg-spk">${esc(seg.spk)}</span>` : ""}
          <span class="seg-flex"></span>
          <div class="seg-actions">
            <button class="icbtn primary-play" title="Play segment" aria-label="Play §${i + 1}" data-play="${i}">▶</button>
            <button class="icbtn" title="Play segment at 0.8×" aria-label="Play slowly §${i + 1}" data-read="${i}">🔊</button>
          </div>
        </div>
        <div class="seg-body">
          <p class="en">${renderHard(seg.en, seg.hard)}</p>
          <p class="zh">${esc(translated(seg, "zh", "ja"))}</p>
        </div>
      </article>
    `;
  }

  function renderHard(text, hard) {
    // longest-first placeholder swap: avoids nested marks when one term contains another
    const items = [...(hard || [])].sort((a, b) => b.w.length - a.w.length);
    let out = text;
    const slots = [];
    items.forEach((item, idx) => {
      const pos = out.toLowerCase().indexOf(item.w.toLowerCase());
      if (pos < 0) return;
      const shown = out.slice(pos, pos + item.w.length);
      const token = `__IR_HARD_${idx}__`;
      out = out.slice(0, pos) + token + out.slice(pos + item.w.length);
      slots.push({ token, item, shown });
    });
    out = esc(out);
    slots.forEach(({ token, item, shown }) => {
      const seen = state.seen[item.w.toLowerCase()] ? " seen" : "";
      const type = item.type || "word";
      // replacer function: keeps "$&"-style sequences in defs from being expanded by String.replace
      out = out.replace(
        token,
        () => `<mark class="hl ${esc(type)}${seen}" data-term="${esc(item.w)}" data-def="${esc(definition(item, item.w))}" data-type="${esc(type)}" tabindex="0" role="button">${esc(shown)}</mark>`
      );
    });
    return out;
  }

  /* ---------- audio ---------- */

  function audioSrc(i) {
    const tts = data.segments[i].tts || "";
    if (/\.mp3($|\?)/.test(tts)) return tts.includes("/") ? tts : `audio/${tts}`;
    return `audio/${data.segments[i].id}.mp3`;
  }

  function wordAudioSlug(term) {
    return String(term || "")
      .trim()
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-|-$/g, "") || "term";
  }

  function wordAudioSrc(term) {
    return `audio/w/${wordAudioSlug(term)}.mp3`;
  }

  function preferredSpeechVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
    const saved = localStorage.getItem(KEYS.voice);
    const savedHit = saved ? voices.find(voice => voice.name === saved) : null;
    if (savedHit) return savedHit;
    const enUs = voices.filter(voice => /^en-US\b/i.test(voice.lang || ""));
    const picked = enUs.find(voice => voice.localService === false) || enUs[0] || null;
    if (picked) localStorage.setItem(KEYS.voice, picked.name);
    return picked;
  }

  function speakText(text, rate = 0.95, onend = null) {
    if (!("speechSynthesis" in window)) {
      setPlayIcon(false);
      if (onend) onend();
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = rate;
    const voice = preferredSpeechVoice();
    if (voice) utter.voice = voice;
    utter.onend = () => {
      setPlayIcon(false);
      if (onend) onend();
    };
    speechSynthesis.cancel();
    speechSynthesis.speak(utter);
  }

  function playWordAudio(term) {
    stopAudio();
    let didFallback = false;
    const fallback = () => {
      if (didFallback) return;
      didFallback = true;
      speakText(term, 0.95);
    };
    const audio = new Audio(wordAudioSrc(term));
    audio.onerror = fallback;
    audio.play().catch(fallback);
  }

  function writeLast(i) {
    writeJSON(KEYS.last, { id: data.segments[i].id, ts: Date.now() });
  }

  function setPlayIcon(playing) {
    const btn = $("#playBtn");
    if (btn) btn.textContent = playing ? "⏸" : "▶";
  }

  function setNow(i) {
    const seg = data.segments[i];
    const n1 = $("#pNow1");
    const n2 = $("#pNow2");
    if (n1) n1.textContent = `Segment ${String(i + 1).padStart(2, "0")} of ${data.segments.length}${seg.spk ? ` · ${seg.spk}` : ""}`;
    if (n2) n2.textContent = state.blind ? "Listening · text hidden" : seg.en.slice(0, 46) + (seg.en.length > 46 ? "…" : "");
  }

  function stopAudio() {
    stopKaraoke();
    if (state.audio) {
      const old = state.audio;
      state.audio = null;
      // detach handlers BEFORE touching src: clearing src fires a media error
      // event, and a live onerror would speak the old segment over the new one
      old.onended = null;
      old.onerror = null;
      old.ontimeupdate = null;
      old.pause();
      old.removeAttribute("src");
      old.load();
    }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setPlayIcon(false);
  }

  function handleEnded(i) {
    setPlayIcon(false);
    if (state.blind) {
      state.blindPlayed.add(i);
      renderBlindGrid();
      if (i + 1 < data.segments.length) playSeg(i + 1, true);
      else renderBlindComplete();
    }
  }


  /* ---------- 逐词高亮（karaoke）: build 期 WordBoundary 对齐数据驱动 ---------- */

  const wordTimings = window.__WORD_TIMINGS__ || {};
  const karaoke = { raf: null, segI: null, ranges: null, times: null, idx: -1 };
  let seekTimer = null;

  function karaokeSupported() {
    return typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";
  }

  function charRangeIn(el, c0, c1) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let pos = 0;
    let node;
    let start = null;
    while ((node = walker.nextNode())) {
      const len = node.textContent.length;
      if (start === null && c0 < pos + len) start = [node, c0 - pos];
      if (c1 <= pos + len) {
        if (!start) return null;
        const range = new Range();
        range.setStart(start[0], Math.max(0, start[1]));
        range.setEnd(node, c1 - pos);
        return range;
      }
      pos += len;
    }
    return null;
  }

  function stopKaraoke() {
    if (karaoke.raf) cancelAnimationFrame(karaoke.raf);
    karaoke.raf = null;
    karaoke.segI = null;
    karaoke.ranges = null;
    karaoke.times = null;
    karaoke.idx = -1;
    if (karaokeSupported()) CSS.highlights.delete("karaoke");
  }

  function startKaraoke(i) {
    stopKaraoke();
    if (!karaokeSupported() || state.blind) return;
    const entries = wordTimings[data.segments[i].id];
    if (!entries || !entries.length) return;
    const en = document.querySelector(`.seg[data-i="${i}"] .en`);
    if (!en) return;
    const ranges = [];
    const times = [];
    entries.forEach(([t0, t1, c0, c1]) => {
      const range = charRangeIn(en, c0, c1);
      if (range) { ranges.push(range); times.push(t0); }
    });
    if (!ranges.length) return;
    karaoke.segI = i;
    karaoke.ranges = ranges;
    karaoke.times = times;
    const tick = () => {
      if (karaoke.segI !== i || !state.audio) return;
      const t = state.audio.currentTime;
      // 最后一个 t0 <= t 的词保持高亮到下一词开始: 停顿期不闪烁
      let lo = 0, hi = times.length - 1, idx = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (times[mid] <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1;
      }
      if (idx !== karaoke.idx) {
        karaoke.idx = idx;
        if (idx < 0) CSS.highlights.delete("karaoke");
        else CSS.highlights.set("karaoke", new Highlight(ranges[idx]));
      }
      karaoke.raf = requestAnimationFrame(tick);
    };
    karaoke.raf = requestAnimationFrame(tick);
  }

  function seekSeg(i, t) {
    if (state.cur === i && state.audio) {
      state.audio.currentTime = t;
      if (state.audio.paused) {
        state.audio.play().catch(() => {});
        setPlayIcon(true);
      }
      return;
    }
    playSeg(i, false);
    const audio = state.audio;
    if (!audio) return;
    const apply = () => { if (state.audio === audio) audio.currentTime = t; };
    if (audio.readyState >= 1) apply();
    else audio.addEventListener("loadedmetadata", apply, { once: true });
  }

  function charOffsetFromPoint(en, x, y) {
    let node = null;
    let offset = 0;
    if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(x, y);
      if (r) { node = r.startContainer; offset = r.startOffset; }
    } else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(x, y);
      if (pos) { node = pos.offsetNode; offset = pos.offset; }
    }
    if (!node || node.nodeType !== Node.TEXT_NODE || !en.contains(node)) return null;
    let acc = 0;
    const walker = document.createTreeWalker(en, NodeFilter.SHOW_TEXT);
    let cur;
    while ((cur = walker.nextNode())) {
      if (cur === node) return acc + offset;
      acc += cur.textContent.length;
    }
    return null;
  }

  function handleWordSeekClick(event) {
    if (state.blind) return;
    if (event.detail > 1) return; // 双击是Selection查询, 不抢
    const en = event.target.closest?.(".seg .en");
    if (!en) return;
    if (event.target.closest("mark.hl, button, textarea, a")) return;
    const segEl = en.closest(".seg");
    const i = Number(segEl.dataset.i);
    const entries = wordTimings[data.segments[i] ? data.segments[i].id : ""];
    if (!entries || !entries.length) return;
    const off = charOffsetFromPoint(en, event.clientX, event.clientY);
    if (off === null) return;
    const hit = entries.find(entry => off >= entry[2] && off < entry[3]);
    if (!hit) return;
    clearTimeout(seekTimer);
    // 延迟一拍: 若随后形成选区(Selection/双击), 放弃跳播
    seekTimer = setTimeout(() => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      if (document.querySelector(".term-popover")) return;
      seekSeg(i, Math.max(0, hit[0] - 0.05));
    }, 260);
  }

  /* ---------- A-B loop ---------- */

  function resetAB() {
    state.ab = { phase: 0, a: 0, b: 0 };
    updateABBtn();
  }

  function updateABBtn() {
    const btn = $("#abBtn");
    if (!btn) return;
    const labels = ["A·B", "A ✓ →B", "A-B looping"];
    btn.textContent = labels[state.ab.phase];
    btn.classList.toggle("on", state.ab.phase > 0);
  }

  function cycleAB() {
    const audio = state.audio;
    if (state.ab.phase === 2) {
      resetAB();
      toast("A-B loop stopped");
      return;
    }
    if (!audio || !audio.src || audio.paused) {
      toast("Play an MP3 segment, then set A and B");
      return;
    }
    if (state.ab.phase === 0) {
      state.ab = { phase: 1, a: audio.currentTime, b: 0 };
      toast("A set; click again at the end to set B");
    } else {
      if (audio.currentTime <= state.ab.a + 0.3) {
        toast("B must come after A; keep listening");
        return;
      }
      state.ab = { phase: 2, a: state.ab.a, b: audio.currentTime };
      audio.currentTime = state.ab.a;
      toast("A-B loop started; click again to cancel");
    }
    updateABBtn();
  }

  function playSeg(i, auto = false) {
    if (i < 0 || i >= data.segments.length) return;
    stopAudio();
    if (state.cur !== i) resetAB();
    state.cur = i;
    if (state.blind) renderBlindGrid();
    $$(".seg").forEach(el => el.classList.remove("active"));
    const el = document.querySelector(`.seg[data-i="${i}"]`);
    if (el) el.classList.add("active");
    setNow(i);
    setPlayIcon(true);
    const audio = new Audio(audioSrc(i));
    state.audio = audio;
    audio.playbackRate = state.rate;
    startKaraoke(i);
    // guard on identity: play() rejections and error events can arrive after a
    // segment switch; a stale fallback would talk over the current segment
    const isCurrent = () => state.audio === audio;
    audio.onended = () => { if (isCurrent()) handleEnded(i); };
    audio.onerror = () => { if (isCurrent()) speakSeg(i, () => handleEnded(i)); };
    audio.ontimeupdate = () => {
      if (isCurrent() && state.ab.phase === 2 && audio.currentTime >= state.ab.b) {
        audio.currentTime = state.ab.a;
      }
    };
    audio.play().catch(() => { if (isCurrent()) speakSeg(i, () => handleEnded(i)); });
    if (!auto) {
      state.plays[i] = (Number(state.plays[i]) || 0) + 1;
      writeJSON(KEYS.plays, state.plays);
      writeLast(i);
      renderHeat();
    }
  }

  function playSegSlow(i) {
    if (i < 0 || i >= data.segments.length) return;
    stopAudio();
    if (state.cur !== i) resetAB();
    state.cur = i;
    $$(".seg").forEach(el => el.classList.remove("active"));
    const el = document.querySelector(`.seg[data-i="${i}"]`);
    if (el) el.classList.add("active");
    setNow(i);
    setPlayIcon(true);
    const audio = new Audio(audioSrc(i));
    state.audio = audio;
    audio.playbackRate = 0.8;
    const isCurrent = () => state.audio === audio;
    let didFallback = false;
    const fallback = () => {
      if (!isCurrent() || didFallback) return;
      didFallback = true;
      speakText(data.segments[i].tts || data.segments[i].en, 0.95);
    };
    audio.onended = () => { if (isCurrent()) setPlayIcon(false); };
    audio.onerror = fallback;
    audio.play().catch(fallback);
  }

  function speakSeg(i, onend = null) {
    speakText(data.segments[i].tts || data.segments[i].en, state.rate, onend);
  }

  /* ---------- term popover ---------- */

  function markSeenTerm(term) {
    state.seen[term.toLowerCase()] = Date.now();
    writeJSON(KEYS.seen, state.seen);
    $$(`[data-term="${CSS.escape(term)}"]`).forEach(el => el.classList.add("seen"));
  }

  function closePopovers() {
    $$(".term-popover").forEach(el => el.remove());
  }

  function lookupLexicon(term) {
    const lex = data.lexicon || {};
    const lower = term.toLowerCase();
    const raw = lex[lower];
    if (!raw) return null;
    const entry = raw.def ? raw : (raw.lemma ? lex[raw.lemma] : null);
    if (!entry || !entry.def) return null;
    return {
      def: definition(entry, term),
      type: "word",
      ipa: entry.ipa || "",
      lemma: raw.lemma || ""
    };
  }

  function mergeLexiconInfo(term, base) {
    const lexHit = lookupLexicon(term);
    if (!lexHit) return base;
    return {
      ...base,
      ipa: base.ipa || lexHit.ipa || "",
      lemma: base.lemma || lexHit.lemma || ""
    };
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function termOccurrences(term) {
    const re = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
    const hits = [];
    data.segments.forEach((seg, i) => {
      if (re.test(seg.en)) hits.push(i + 1);
    });
    return hits;
  }

  function lookupTerm(term, anchor) {
    if (anchor && anchor.dataset && anchor.dataset.def) {
      return mergeLexiconInfo(term, { def: anchor.dataset.def, type: anchor.dataset.type || "word" });
    }
    const lower = term.toLowerCase();
    for (const seg of data.segments) {
      const hit = (seg.hard || []).find(item => item.w.toLowerCase() === lower);
      if (hit) return mergeLexiconInfo(term, { def: definition(hit, term), type: hit.type || "word" });
    }
    const lexHit = lookupLexicon(term);
    if (lexHit) return lexHit;
    return { def: "", type: "word" };
  }

  function positionPopover(popover, anchor) {
    const rect = anchor.getBoundingClientRect();
    const w = popover.offsetWidth;
    const h = popover.offsetHeight;
    // 左缘对齐选区起点（不再水平居中），减少对正文的覆盖面
    let left = Math.max(12, Math.min(rect.left, window.innerWidth - w - 12));
    // 默认在选区下方 8px；放不下翻到上方；再放不下贴底 clamp
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 12) top = rect.top - h - 8;
    if (top < 12) top = Math.max(12, window.innerHeight - h - 12);
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
  }

  function popCardHTML(word, info, context) {
    const occ = termOccurrences(word);
    const occLine = occ.length
      ? `${occ.length} occurrences · ${occ.slice(0, 4).map(n => `<button class="pop-seglink" data-jump-seg="${n - 1}">§${n}</button>`).join(" ")}`
      : "";
    const metaBits = [
      info.lemma ? `${esc(word.toLowerCase())} → ${esc(info.lemma)}` : "",
      occLine
    ].filter(Boolean);
    return `
      <div class="pop-head">
        <span class="pop-word">${esc(word)}</span>
        <span class="pop-type ${esc(info.type)}">${esc(info.badge || TYPE_CN[info.type] || "Entry")}</span>
        <button class="pop-speak" data-speak="${esc(word)}" title="Read aloud">🔊</button>
      </div>
      ${info.ipa ? `<div class="pop-ipa">${esc(info.ipa)}</div>` : ""}
      <div class="pop-def" lang="${state.translation === "none" ? "en" : state.translation}">${esc(info.def || "Definition unavailable for this lesson")}</div>
      ${info.eg ? `<div class="pop-eg">Example: ${esc(info.eg)}</div>` : ""}
      ${metaBits.length ? `<div class="pop-meta">${metaBits.join('<span class="pop-dot">·</span>')}</div>` : ""}
    `;
  }

  function showTermPopover(anchor, term, context) {
    markSeenTerm(term);
    closePopovers();
    const info = lookupTerm(term, anchor);
    const popover = document.createElement("div");
    popover.className = "term-popover";
    popover.innerHTML = popCardHTML(term, info, context);
    document.body.appendChild(popover);
    positionPopover(popover, anchor);
  }

  /* ---------- selection popover (Selection复制, S4 冗余通道) ---------- */

  function selectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const text = String(sel).trim();
    if (!/^[\p{L}]+(?:[’'\-][\p{L}]+)*$/u.test(text)) return null;
    const range = sel.getRangeAt(0);
    const start = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    const end = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
    const en = start?.closest?.(".en");
    if (!en || en !== end?.closest?.(".en")) return null;
    return { text, range };
  }

  function showSelectionPopover(info) {
    closePopovers();
    const hit = lookupTerm(info.text, null);
    if (hit.def) markSeenTerm(info.text);
    const popover = document.createElement("div");
    popover.className = "term-popover";
    popover.innerHTML = popCardHTML(info.text, hit);
    document.body.appendChild(popover);
    positionPopover(popover, info.range);
  }

  function handleSelectionEnd(event) {
    if (event.target.closest?.(".term-popover, input, select, .player")) return;
    const info = selectionInfo();
    if (info) showSelectionPopover(info);
    else closePopovers();
  }

  /* ---------- heat strip ---------- */

  function renderHeat() {
    const block = $("#heatBlock");
    if (!block) return;
    const vals = data.segments.map((_, i) => Number(state.plays[i]) || 0);
    const max = Math.max(...vals);
    if (!max) {
      block.innerHTML = "";
      block.classList.add("hidden");
      return;
    }
    block.classList.remove("hidden");
    block.innerHTML = `
      <h2>Replay history</h2>
      <p class="block-sub">Darker cells mean more replays · click to review</p>
      <div class="heat-strip">${vals.map((count, i) => `
        <button class="heat-cell" style="background:rgba(59,91,219,${(0.14 + 0.78 * (count / max)).toFixed(2)})" title="§${i + 1} · ${count} plays" data-jump="${esc(data.segments[i].id)}" aria-label="§${i + 1} ${count} plays"></button>
      `).join("")}</div>
    `;
  }

  /* ---------- blind listening ---------- */

  function fmtDuration(sec) {
    const s = Math.round(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  let durationRefresh = null;
  function loadDurations() {
    data.segments.forEach((seg, i) => {
      if (state.durations[i] || audioStatus.missing.includes(seg.id)) return;
      const probe = new Audio(audioSrc(i));
      probe.preload = "metadata";
      probe.onloadedmetadata = () => {
        state.durations[i] = probe.duration;
        clearTimeout(durationRefresh);
        durationRefresh = setTimeout(() => {
          if (state.blind) renderBlindGrid();
        }, 120);
      };
    });
  }

  function enterBlind() {
    closePopovers();
    state.blind = true;
    loadDurations();
    document.body.classList.add("blind");
    $("#revealBtn").classList.remove("hidden");
    $("#zhBtn").classList.add("hidden");
    renderBlindGrid();
    playSeg(0, true);
  }

  function exitBlind() {
    state.blind = false;
    document.body.classList.remove("blind");
    $("#revealBtn").classList.add("hidden");
    $("#zhBtn").classList.remove("hidden");
    $("#blindGrid").classList.add("hidden");
    stopAudio();
    if (state.cur >= 0) setNow(state.cur);
  }

  function renderBlindGrid() {
    const grid = $("#blindGrid");
    if (!grid) return;
    grid.classList.remove("hidden");
    const done = state.blindPlayed.size;
    grid.innerHTML = `
      <div class="blind-head">
        <span class="blind-title">Listening mode</span>
        <span class="blind-sub">Listen without text · auto-advance · ${done}/${data.segments.length} completed</span>
      </div>
      <div class="blind-chips">${data.segments.map((seg, i) => {
        const cls = [
          "blind-chip",
          i === state.cur ? "current" : "",
          state.blindPlayed.has(i) ? "done" : ""
        ].filter(Boolean).join(" ");
        const label = state.blindPlayed.has(i) ? "✓" : `§${i + 1}`;
        const dur = state.durations[i];
        const chipTitle = dur ? `§${i + 1} · ${fmtDuration(dur)}` : `§${i + 1}`;
        return `<button class="${cls}" title="${chipTitle}" data-blind-play="${i}">${label}</button>`;
      }).join("")}</div>
    `;
  }

  function renderBlindComplete() {
    const grid = $("#blindGrid");
    if (!grid || $("#blindDoneReveal")) return;
    grid.insertAdjacentHTML("beforeend", `<button class="primary-btn reveal-all" id="blindDoneReveal">Listening complete — reveal text</button>`);
  }

  /* ---------- reset / navigation ---------- */

  function resetLesson() {
    [KEYS.last, KEYS.seen, KEYS.plays].forEach(key => localStorage.removeItem(key));
    location.reload();
  }

  function jumpToSegment(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("jump-highlight");
    setTimeout(() => el.classList.remove("jump-highlight"), 1400);
  }

  function toggleSegNav(anchorEl) {
    const existing = document.querySelector(".segnav-popover");
    if (existing) { existing.remove(); return; }
    if (state.blind) return; // 盲听态已有自己的 chip 网格
    closePopovers();
    const pop = document.createElement("div");
    pop.className = "term-popover segnav-popover";
    pop.innerHTML = `
      <div class="pop-head"><span class="pop-word">Jump to segment</span></div>
      <div class="segnav-chips">${data.segments.map((seg, i) => `<button class="blind-chip${i === state.cur ? " current" : ""}" data-nav-seg="${i}">§${i + 1}</button>`).join("")}</div>
    `;
    document.body.appendChild(pop);
    const rect = anchorEl.getBoundingClientRect();
    pop.style.left = `${Math.max(12, Math.min(rect.left - 8, window.innerWidth - pop.offsetWidth - 12))}px`;
    pop.style.top = `${Math.max(12, rect.top - pop.offsetHeight - 12)}px`;
  }

  /* ---------- ambience: entrance stagger + halo ---------- */

  function observeFadeIns() {
    const els = $$(".study-card, .seg, .learning-block");
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !("IntersectionObserver" in window)) {
      els.forEach(el => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach((entry, k) => {
        const el = entry.target;
        io.unobserve(el);
        setTimeout(() => el.classList.add("in"), Math.min(k * 70, 420));
      });
    }, { threshold: 0.06 });
    els.forEach(el => io.observe(el));
  }

  function startHalo() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = document.getElementById("halo");
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    let W, H;
    const size = () => {
      W = canvas.width = window.innerWidth;
      H = canvas.height = Math.min(window.innerHeight, 720);
    };
    size();
    window.addEventListener("resize", size);
    const blobs = [
      { x: .2, y: .2, r: 230, c: "59,91,219", a: .10, dx: .00006, dy: .00009 },
      { x: .8, y: .15, r: 200, c: "194,65,12", a: .07, dx: -.00007, dy: .00006 },
      { x: .6, y: .35, r: 260, c: "21,128,61", a: .06, dx: .00005, dy: -.00008 }
    ];
    let tlast = null;
    const draw = ts => {
      if (tlast === null) tlast = ts;
      const dt = Math.min(ts - tlast, 50);
      tlast = ts;
      ctx.clearRect(0, 0, W, H);
      blobs.forEach(b => {
        b.x += b.dx * dt;
        b.y += b.dy * dt;
        if (b.x < .05 || b.x > .95) b.dx *= -1;
        if (b.y < .05 || b.y > .55) b.dy *= -1;
        const g = ctx.createRadialGradient(b.x * W, b.y * H, 0, b.x * W, b.y * H, b.r);
        g.addColorStop(0, `rgba(${b.c},${b.a})`);
        g.addColorStop(1, `rgba(${b.c},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x * W, b.y * H, b.r, 0, 7);
        ctx.fill();
      });
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  /* ---------- prefs & events ---------- */

  function translated(item, zhKey, jaKey) {
    if (state.translation === "none") return "";
    return item[state.translation === "ja" ? jaKey : zhKey] || "Translation unavailable for this lesson";
  }

  function definition(item, term = "") {
    const key = { none: "def_en", zh: "def", ja: "def_ja" }[state.translation];
    const raw = (data.lexicon || {})[term.toLowerCase()];
    const entry = raw?.lemma ? data.lexicon[raw.lemma] : raw;
    return item[key] || entry?.[key] || "Definition unavailable for this lesson";
  }

  function applyTranslation() {
    if (!["none", "zh", "ja"].includes(state.translation)) state.translation = "zh";
    $("#zhBtn").value = state.translation;
    document.body.classList.toggle("hide-zh", state.translation === "none");
    const title = $(".title-zh");
    title.textContent = translated(data.meta, "title_zh", "title_ja");
    title.lang = state.translation;
    $$(".seg").forEach((el, i) => {
      const seg = data.segments[i];
      $(".zh", el).textContent = translated(seg, "zh", "ja");
      $(".zh", el).lang = state.translation;
      $$("[data-term]", el).forEach(mark => {
        const hard = seg.hard.find(item => item.w === mark.dataset.term);
        mark.dataset.def = definition(hard || {}, mark.dataset.term);
      });
    });
    closePopovers();
  }

  function applyInitialPrefs() {
    applyTranslation();
    const fs = localStorage.getItem(KEYS.fs);
    if (fs) document.documentElement.style.setProperty("--fs", `${fs}px`);
    $$(".rate").forEach(btn => btn.classList.toggle("on", parseFloat(btn.dataset.rate) === state.rate));
  }

  function markContext(mark) {
    const segEl = mark.closest(".seg");
    if (segEl) return data.segments[Number(segEl.dataset.i)].en;
    return mark.textContent;
  }

  function bindBaseEvents() {
    document.addEventListener("click", handleWordSeekClick);
    document.addEventListener("click", event => {
      const raw = event.target;
      if (!raw || !raw.closest) return;
      const mark = raw.closest("mark.hl[data-term]");
      const target = raw.closest("button");
      // a live selection means the mouseup handler just opened the selection
      // popover; closing here would kill it before the user can click it
      const hasSelection = !!String(window.getSelection() || "").trim();
      if (!mark && !hasSelection && !raw.closest(".term-popover")) closePopovers();
      if (mark) {
        showTermPopover(mark, mark.dataset.term, markContext(mark));
        return;
      }
      const nowEl = raw.closest("#nowPlaying");
      if (nowEl) {
        toggleSegNav(nowEl);
        return;
      }
      const navChip = raw.closest("[data-nav-seg]");
      if (navChip) {
        closePopovers();
        jumpToSegment(data.segments[Number(navChip.dataset.navSeg)].id);
        return;
      }
      if (!target) return;

      const speakBtn = event.target.closest("[data-speak]");
      if (speakBtn) {
        playWordAudio(speakBtn.dataset.speak);
        return;
      }
      const segLink = event.target.closest("[data-jump-seg]");
      if (segLink) {
        closePopovers();
        const target = document.querySelector(`.seg[data-i="${segLink.dataset.jumpSeg}"]`);
        target?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      if (target.dataset.play) playSeg(Number(target.dataset.play));
      if (target.dataset.read) {
        const i = Number(target.dataset.read);
        playSegSlow(i);
        writeLast(i);
      }
      if (target.dataset.jump) jumpToSegment(target.dataset.jump);
      if (target.dataset.blindPlay) playSeg(Number(target.dataset.blindPlay), true);
      if (target.id === "startBlind") enterBlind();
      if (target.id === "revealBtn" || target.id === "blindDoneReveal") exitBlind();
      if (target.id === "resetBtn") resetLesson();
      if (target.classList.contains("rate")) {
        state.rate = parseFloat(target.dataset.rate);
        localStorage.setItem(KEYS.rate, String(state.rate));
        if (state.audio) state.audio.playbackRate = state.rate;
        $$(".rate").forEach(btn => btn.classList.toggle("on", btn === target));
      }
      if (target.id === "playBtn") {
        if (state.audio && !state.audio.paused && state.audio.src) {
          state.audio.pause();
          setPlayIcon(false);
        } else if (state.audio && state.audio.paused && state.audio.src) {
          state.audio.play().catch(() => {});
          setPlayIcon(true);
        } else {
          playSeg(state.cur >= 0 ? state.cur : 0);
        }
      }
      if (target.id === "prevBtn") playSeg(Math.max(0, state.cur - 1));
      if (target.id === "nextBtn") playSeg(Math.min(data.segments.length - 1, state.cur + 1));
      if (target.id === "abBtn") cycleAB();
    });

    document.addEventListener("mouseup", handleSelectionEnd);

    document.addEventListener("keydown", event => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches?.("mark.hl[data-term]")) {
        event.preventDefault();
        event.target.click();
      }
      if (event.key === "Escape" && document.querySelector(".term-popover")) closePopovers();
    });

    window.addEventListener("scroll", closePopovers, { passive: true });

    $("#zhBtn").addEventListener("change", event => {
      state.translation = event.target.value;
      writeJSON(KEYS.translation, state.translation);
      applyTranslation();
    });

    $("#fsUp").addEventListener("click", () => adjustFont(1));
    $("#fsDown").addEventListener("click", () => adjustFont(-1));

  }

  function adjustFont(delta) {
    const current = parseInt(localStorage.getItem(KEYS.fs) || "20", 10);
    const next = Math.max(16, Math.min(24, current + delta));
    localStorage.setItem(KEYS.fs, String(next));
    document.documentElement.style.setProperty("--fs", `${next}px`);
  }

  window.ImmersionReader = {
    data, state, KEYS, readJSON, writeJSON, playSeg, playSegSlow,
    enterBlind, exitBlind, lookupTerm, applyTranslation, renderHeat
  };

  console.log(
    "%c📖 Immersion Reader%c compiled from segments.json — poke around: window.ImmersionReader",
    "color:#3b5bdb;font-weight:700",
    "color:inherit"
  );
  render();
})();
