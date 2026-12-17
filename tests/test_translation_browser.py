"""Desktop behavior checks for the simplified reader."""
import json
import os
import shutil
from pathlib import Path
import pytest
from playwright.sync_api import sync_playwright
from build_page import render_index, validate_lesson
ROOT = Path(__file__).resolve().parents[1]

def lesson(tmp_path):
    data = json.loads((ROOT / 'examples/demo/segments.json').read_text(encoding='utf-8'))
    for key in ['chunks', 'patterns', 'transfer_tasks']:
        data.pop(key, None)
    data['meta']['study_card'] = {k: data['meta']['study_card'][k] for k in ['word_count', 'segment_count', 'difficulty']}
    data['meta']['title_ja'] = '日本語のタイトル'
    data['segments'][0]['ja'] = '日本語の大意'
    data['segments'][0]['hard'][0]['def_ja'] = '日本語の語義'
    validate_lesson(data)
    render_index(data, tmp_path)
    (tmp_path / 'audio').mkdir()
    for i in [1, 2]:
        shutil.copy2(ROOT / f'docs/demo/audio/seg-{i:02}.mp3', tmp_path / f'audio/seg-{i:02}.mp3')
    return data

@pytest.mark.parametrize('width', [1280, 720])
def test_translation_modes(tmp_path, width):
    data = lesson(tmp_path)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get('IR_BROWSER_CHANNEL') or None)
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto((tmp_path / 'index.html').as_uri())
        assert page.locator('.seg-actions').first.locator('button').count() == 2
        assert page.locator('textarea, [data-record], [data-dict], [data-confuse], #chunksBlock, #patternsBlock, #weekBlock, #basketBlock').count() == 0
        assert 'days' not in page.locator('.study-card').inner_text()
        select = page.locator('#zhBtn')
        term = page.locator('[data-term]').first
        assert term.evaluate("el => getComputedStyle(el).backgroundColor") != 'rgb(255, 255, 0)'
        hard = data['segments'][0]['hard'][0]
        for lang, expected in [('zh', hard['def']), ('ja', hard['def_ja']), ('none', hard['def_en'])]:
            select.select_option(lang)
            assert page.locator('.zh').first.is_visible() == (lang != 'none')
            assert page.locator('.title-zh').is_visible() == (lang != 'none')
            term.scroll_into_view_if_needed()
            term.focus()
            page.wait_for_timeout(250)
            term.press('Enter')
            assert page.locator('.pop-def').inner_text() == expected
            assert page.locator('.pop-speak').is_visible()
            assert page.locator('[data-copy-word], [data-copy-passage]').count() == 0
        info = page.evaluate("ImmersionReader.lookupTerm('reliable', null)")
        assert info['def'] == data['lexicon']['reliable']['def_en']
        assert info['ipa']
        page.reload()
        assert select.input_value() == 'none'
        page.evaluate('''() => {
            const en = document.querySelector('.en');
            const range = document.createRange(); range.selectNodeContents(en);
            const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
            en.dispatchEvent(new MouseEvent('mouseup', {bubbles:true}));
        }''')
        assert page.locator('.term-popover').count() == 0
        page.evaluate('getSelection().removeAllRanges()')
        page.locator('#startBlind').click()
        assert not select.is_visible()
        page.locator('#revealBtn').click()
        assert select.is_visible()
        assert 'text hidden' not in page.locator('#pNow2').inner_text()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors
        browser.close()

def test_playback_and_replay_history(tmp_path):
    lesson(tmp_path)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get('IR_BROWSER_CHANNEL') or None)
        page = browser.new_page(reduced_motion='reduce')
        page.goto((tmp_path / 'index.html').as_uri())
        page.locator('[data-play="0"]').click()
        page.wait_for_function('ImmersionReader.state.audio.currentTime > 0')
        assert page.evaluate('ImmersionReader.state.plays[0]') == 1
        assert page.locator('#heatBlock').is_visible()
        assert page.locator('#heatBlock h2').inner_text() == 'Replay history'
        page.locator('[data-rate="1.2"]').click()
        assert page.evaluate('ImmersionReader.state.audio.playbackRate') == 1.2
        page.locator('#abBtn').click()
        page.wait_for_timeout(700)
        page.locator('#abBtn').click()
        assert page.evaluate('ImmersionReader.state.ab.phase') == 2
        page.locator('#abBtn').click()
        assert page.evaluate('ImmersionReader.state.ab.phase') == 0
        page.locator('[data-read="1"]').click()
        assert page.evaluate('ImmersionReader.state.audio.playbackRate') == 0.8
        page.reload()
        assert page.evaluate('ImmersionReader.state.plays[0]') == 1
        assert page.locator('#heatBlock').is_visible()
        assert page.evaluate('ImmersionReader.state.rate') == 1.2
        browser.close()
