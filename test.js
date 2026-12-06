// Run with: node test.js
const assert = require('node:assert/strict');
const YTP = require('./lib.js');

// videoIdFromUrl
assert.equal(YTP.videoIdFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), 'dQw4w9WgXcQ');
assert.equal(YTP.videoIdFromUrl('https://m.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.equal(YTP.videoIdFromUrl('https://www.youtube.com/'), null);
assert.equal(YTP.videoIdFromUrl('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
assert.equal(YTP.videoIdFromUrl(undefined), null);
assert.equal(YTP.videoIdFromUrl('not a url'), null);

// parseTime
assert.equal(YTP.parseTime('3:44'), 224);
assert.equal(YTP.parseTime('03:44.5'), 224.5);
assert.equal(YTP.parseTime('1:02:03'), 3723);
assert.equal(YTP.parseTime('90'), 90);
assert.equal(YTP.parseTime(''), null);
assert.equal(YTP.parseTime('abc'), null);
assert.equal(YTP.parseTime('1.5:00'), null);
assert.equal(YTP.parseTime('1:2:3:4'), null);

// formatTime
assert.equal(YTP.formatTime(224), '03:44');
assert.equal(YTP.formatTime(224.5), '03:44.5');
assert.equal(YTP.formatTime(224.1), '03:44.1');
assert.equal(YTP.formatTime(3723), '1:02:03');
assert.equal(YTP.parseTime(YTP.formatTime(224.1)), 224.1);

// parseRate
assert.equal(YTP.parseRate('0.65'), 0.65);
assert.equal(YTP.parseRate('0'), null);
assert.equal(YTP.parseRate('20'), null);
assert.equal(YTP.parseRate('x'), null);

// roundRate keeps two decimals, so a YouTube custom speed never reaches the UI as 0.7125
assert.equal(YTP.roundRate(0.7125), 0.71);
assert.equal(YTP.roundRate(1), 1);
assert.equal(YTP.roundRate(0.666666), 0.67);
assert.equal(YTP.parseRate('0.7125'), 0.71);

// matchHotkey
const ev = (code, mods = {}) => ({ code, altKey: false, shiftKey: false, ctrlKey: false, metaKey: false, ...mods });
assert.deepEqual(YTP.matchHotkey(ev('Digit1', { altKey: true }), 'alt'), { action: 'jump', slot: 1 });
assert.deepEqual(YTP.matchHotkey(ev('Numpad5', { altKey: true }), 'alt'), { action: 'jump', slot: 5 });
assert.deepEqual(YTP.matchHotkey(ev('Digit3', { altKey: true, shiftKey: true }), 'alt'), { action: 'save', slot: 3 });
assert.deepEqual(YTP.matchHotkey(ev('Digit0', { altKey: true }), 'alt'), { action: 'clearLoop' });
assert.deepEqual(YTP.matchHotkey(ev('KeyA', { altKey: true }), 'alt'), { action: 'loopStart' });
assert.deepEqual(YTP.matchHotkey(ev('KeyB', { altKey: true }), 'alt'), { action: 'loopEnd' });
assert.equal(YTP.matchHotkey(ev('Digit1'), 'alt'), null); // YouTube keeps its own 1-9
assert.equal(YTP.matchHotkey(ev('Digit1', { altKey: true, ctrlKey: true }), 'alt'), null);
assert.deepEqual(YTP.matchHotkey(ev('Digit1'), 'none'), { action: 'jump', slot: 1 });
assert.equal(YTP.matchHotkey(ev('Digit1', { altKey: true }), 'none'), null);
assert.equal(YTP.matchHotkey(ev('KeyK', { altKey: true }), 'alt'), null);

// i18n: every locale has the same keys and substitutions, and every key used in code exists.
const fs = require('node:fs');
const load = (lang) => require(`./_locales/${lang}/messages.json`);
const en = load('en');
const subs = (m) => (m.match(/\$\d/g) || []).sort().join();
for (const lang of fs.readdirSync(`${__dirname}/_locales`)) {
  const msgs = load(lang);
  assert.deepEqual(Object.keys(msgs).sort(), Object.keys(en).sort(), `${lang} keys differ from en`);
  for (const k of Object.keys(en)) assert.equal(subs(msgs[k].message), subs(en[k].message), `${lang}.${k} substitutions`);
}
const code = ['content.js', 'popup.js', 'popup.html', 'manifest.json'].map((f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8')).join('\n');
const used = [...code.matchAll(/YTP\.t\('(\w+)'|data-i18n(?:-\w+)?="(\w+)"|__MSG_(\w+)__/g)].map((m) => m[1] || m[2] || m[3]);
assert.ok(used.length > 10, 'i18n keys found in code');
for (const k of used) assert.ok(en[k], `missing i18n key: ${k}`);

// Every id the popup script queries must exist in popup.html, or the popup dies at runtime.
const popupJs = fs.readFileSync(`${__dirname}/popup.js`, 'utf8');
const popupHtml = fs.readFileSync(`${__dirname}/popup.html`, 'utf8');
const queriedIds = [...new Set([...popupJs.matchAll(/\$\('#([\w-]+)'\)/g)].map((m) => m[1]))];
const htmlIds = new Set([...popupHtml.matchAll(/id="([\w-]+)"/g)].map((m) => m[1]));
assert.ok(queriedIds.length > 10, 'popup ids found');
for (const id of queriedIds) assert.ok(htmlIds.has(id), `popup.html is missing #${id}`);

console.log('ok');
