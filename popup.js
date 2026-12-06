// Popup: checkpoints of the current video, plus settings in a sheet behind the gear.
const $ = (sel) => document.querySelector(sel);
const isMac = /Mac/i.test(navigator.userAgent);
const SUPPORTED = ['en', 'es', 'fr', 'it', 'pt'];
const STEP = 0.05;
const SLOT_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

let settings = { ...YTP.DEFAULT_SETTINGS };
let videoKey = null;
let tabId = null;
let data = { slots: {} };

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

const ALT_KEY = isMac ? '⌥ Option' : 'Alt';
const ALT_GLYPH = isMac ? '⌥' : 'Alt';
const modKeys = (modifier) => (modifier === 'alt' ? [ALT_KEY] : []);
const modLabel = (modifier) => (modifier === 'alt' ? `${ALT_KEY} + ` : '');
const modGlyph = (modifier) => (modifier === 'alt' ? ALT_GLYPH : '');

function localize() {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = YTP.t(node.dataset.i18n);
  $('#openSettings').ariaLabel = YTP.t('settingsTitle');
  $('#closeSettings').ariaLabel = YTP.t('close');
  $('#preRollDown').ariaLabel = '−';
  $('#preRollUp').ariaLabel = '+';
}

function chips(keys) {
  return el('span', { className: 'chips' }, ...keys.flatMap((k, i) => (i ? ['+', el('kbd', { textContent: k })] : [el('kbd', { textContent: k })])));
}

function renderShortcuts() {
  const mod = modKeys(settings.modifier);
  const rows = [
    [[...mod, 'Shift', '1–9'], 'helpSave'],
    [[...mod, '1–9'], 'helpJump'],
    [[...mod, 'A'], 'helpLoop', [...mod, 'B']],
    [[...mod, '0'], 'helpStop'],
  ];
  $('#shortcutList').replaceChildren(...rows.map(([keys, msg, keys2]) => {
    const keysRow = keys2 ? el('span', { className: 'chips' }, chips(keys), '→', chips(keys2)) : chips(keys);
    return el('li', {}, keysRow, el('small', { textContent: YTP.t(msg) }));
  }));
  $('#saveKeys').textContent = `${YTP.modifierLabel(settings.modifier, isMac)}Shift+1–9`;
  $('#loopKeys').replaceChildren(
    chips([...mod, 'A']), '→', chips([...mod, 'B']), '·', chips([...mod, '0']),
    el('span', { className: 'stop-label', textContent: YTP.t('helpStop') }),
  );
}

function persist() {
  return chrome.storage.local.set({ [videoKey]: data });
}

function speedControl(n, getRate, setRate) {
  const out = el('output', { textContent: `${YTP.roundRate(getRate()).toFixed(2)}×` });
  const down = el('button', { type: 'button', textContent: '−', ariaLabel: `${YTP.t('speedDown')} ${n}` });
  const up = el('button', { type: 'button', textContent: '+', ariaLabel: `${YTP.t('speedUp')} ${n}` });
  const wrap = el('span', { className: 'speed' }, down, out, up);

  for (const [btn, delta] of [[down, -STEP], [up, STEP]]) {
    btn.addEventListener('click', () => {
      const next = YTP.roundRate(Math.min(YTP.MAX_RATE, Math.max(YTP.MIN_RATE, getRate() + delta)));
      setRate(next);
      out.textContent = `${next.toFixed(2)}×`;
      persist();
    });
  }
  return wrap;
}

function buildRow(n) {
  const slot = data.slots[n];
  const filled = Boolean(slot);

  const name = el('input', {
    type: 'text', className: 'name', value: slot?.label ?? '', placeholder: YTP.t('namePlaceholder'),
    ariaLabel: YTP.t('slotName', n), autocomplete: 'off',
  });
  const time = el('input', {
    type: 'text', className: 'time', value: slot ? YTP.formatTime(slot.t) : '', placeholder: YTP.t('emptyPlaceholder'),
    ariaLabel: YTP.t('slotTime', n), inputMode: 'decimal', autocomplete: 'off',
  });
  const rate = { rate: slot?.rate ?? 1 };
  const speed = speedControl(
    n,
    () => data.slots[n]?.rate ?? rate.rate,
    (value) => {
      if (data.slots[n]) data.slots[n].rate = value;
      rate.rate = value;
    },
  );
  const clear = el('button', { type: 'button', className: 'clear', textContent: '✕', ariaLabel: YTP.t('clearSlot', n) });
  // The jump key belongs on the slot it jumps to, not only in the settings sheet.
  const badge = filled
    ? el('button', {
        type: 'button', className: 'badge', textContent: n, title: YTP.t('jumpToSlot', n),
        ariaLabel: `${YTP.t('jumpToSlot', n)} · ${modLabel(settings.modifier)}${n}`,
      })
    : el('span', { className: 'badge', textContent: n, 'aria-hidden': 'true' });
  if (filled) badge.addEventListener('click', () => jumpToSlot(n));
  // The jump key has to be visible; an aria-label alone leaves it undiscoverable.
  const jumpKey = el('kbd', { className: 'jump-key', textContent: `${modGlyph(settings.modifier)}+${n}` });
  const timeKids = filled ? [time, jumpKey] : [time];
  const row = el('li', { className: filled ? 'card filled' : 'card' },
    badge,
    el('span', { className: 'fields' }, name, el('span', { className: 'time-row' }, ...timeKids)),
    speed,
    clear);
  if (!filled) clear.hidden = true;
  if (!filled) for (const btn of speed.querySelectorAll('button')) btn.disabled = true;

  const commit = () => {
    const trimmed = time.value.trim();
    if (trimmed === '') {
      delete data.slots[n];
    } else {
      const seconds = YTP.parseTime(trimmed);
      time.setAttribute('aria-invalid', String(seconds == null));
      if (seconds == null) return;
      data.slots[n] = { t: seconds, rate: YTP.roundRate(rate.rate), label: name.value.trim() };
    }
    data.title ||= $('#title').textContent;
    persist();
    render();
  };

  name.addEventListener('change', commit);
  time.addEventListener('change', commit);
  clear.addEventListener('click', () => {
    delete data.slots[n];
    persist();
    render();
  });
  return row;
}

let statusTimer;
function showStatus(msg) {
  const node = $('#saveStatus');
  node.textContent = msg;
  node.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { node.hidden = true; }, 4000);
}

// Saves the moment the video is at right now, so the popup button matches what a hotkey would record.
async function saveCurrentMoment() {
  if (!videoKey || !tabId) return;
  const slot = SLOT_NUMBERS.find((n) => !data.slots[n]);
  if (!slot) return showStatus(YTP.t('saveNoSlot'));

  let state;
  try {
    state = await chrome.tabs.sendMessage(tabId, { type: 'ytp:state' });
  } catch {
    return showStatus(YTP.t('saveFailed'));
  }
  if (!state) return showStatus(YTP.t('saveFailed'));

  data.slots[slot] = { t: Math.round(state.t * 10) / 10, rate: YTP.roundRate(state.rate), label: '' };
  data.title ||= $('#title').textContent;
  await persist();
  render();
  showStatus(YTP.t('savedInSlot', slot));
}

async function jumpToSlot(slot) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'ytp:jump', slot });
    showStatus(YTP.t('jumpedTo', slot));
  } catch {
    showStatus(YTP.t('saveFailed'));
  }
}

function render() {
  const filled = Object.keys(data.slots);
  const rows = SLOT_NUMBERS.map(buildRow);
  $('#slots').replaceChildren(...rows);
  $('#slots').hidden = false;
  $('#slots').ariaLabel = YTP.t('checkpointsTitle');
  $('#emptyHint').hidden = filled.length > 0;
  $('#footer').hidden = false;
  $('#subtitle').textContent = `${YTP.t('checkpointsTitle')} · ${filled.length}`;
}

async function renderSheetData() {
  const all = await chrome.storage.local.get(null);
  const videos = Object.keys(all).filter((k) => k.startsWith('video:'));
  const slots = videos.reduce((sum, k) => sum + Object.keys(all[k].slots || {}).length, 0);
  $('#dataCount').textContent = YTP.t('dataStored', videos.length, slots);
  $('#clearVideo').textContent = YTP.t('clearThisVideo');

  const uiLang = chrome.i18n.getUILanguage();
  const base = uiLang.split('-')[0];
  let name = uiLang;
  try {
    name = new Intl.DisplayNames([uiLang], { type: 'language' }).of(base) || uiLang;
  } catch {
    // Older engines: fall back to the raw tag.
  }
  $('#languageName').textContent = `${name} (${uiLang})`;
  $('#languageNote').textContent = YTP.t(SUPPORTED.includes(base) ? 'languageAuto' : 'languageMissing');
}

function openSheet() {
  $('#sheet').classList.add('open');
  document.body.classList.add('sheet-open');
  $('#closeSettings').focus();
  renderSheetData();
}

function closeSheet() {
  $('#sheet').classList.remove('open');
  document.body.classList.remove('sheet-open');
  $('#openSettings').focus();
}

async function initSettings() {
  const stored = (await chrome.storage.local.get('settings')).settings;
  settings = { ...YTP.DEFAULT_SETTINGS, ...stored };
  for (const radio of document.querySelectorAll('#modifierGroup input')) radio.checked = radio.value === settings.modifier;
  $('#preRoll').value = Number(settings.preRoll).toFixed(1);
  renderShortcuts();

  const save = () => {
    const preRoll = Number($('#preRoll').value);
    const valid = Number.isFinite(preRoll) && preRoll >= 0 && preRoll <= 30;
    $('#preRoll').setAttribute('aria-invalid', String(!valid));
    if (!valid) return;
    settings = { ...settings, preRoll };
    chrome.storage.local.set({ settings });
  };

  $('#modifierGroup').addEventListener('change', (e) => {
    if (!e.target.matches('input')) return;
    settings = { ...settings, modifier: e.target.value };
    chrome.storage.local.set({ settings });
    renderShortcuts();
  });

  const nudge = (delta) => {
    const next = Math.min(30, Math.max(0, Math.round((Number($('#preRoll').value) + delta) * 2) / 2));
    $('#preRoll').value = next.toFixed(1);
    save();
  };
  $('#preRollDown').addEventListener('click', () => nudge(-0.5));
  $('#preRollUp').addEventListener('click', () => nudge(0.5));
  $('#preRoll').addEventListener('change', save);

  $('#openSettings').addEventListener('click', openSheet);
  $('#closeSettings').addEventListener('click', closeSheet);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#sheet').classList.contains('open')) closeSheet();
  });

  let confirming = false;
  let confirmTimer;
  $('#clearVideo').addEventListener('click', async () => {
    if (!confirming) {
      confirming = true;
      $('#clearVideo').textContent = YTP.t('confirmClear');
      confirmTimer = setTimeout(() => {
        confirming = false;
        $('#clearVideo').textContent = YTP.t('clearThisVideo');
      }, 4000);
      return;
    }
    clearTimeout(confirmTimer);
    confirming = false;
    if (videoKey) await chrome.storage.local.remove(videoKey);
    else await chrome.storage.local.clear();
    data = { slots: {} };
    $('#clearVideo').textContent = YTP.t('clearThisVideo');
    render();
    renderSheetData();
  });
}

async function initVideo() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let id = YTP.videoIdFromUrl(tab?.url);
  // Without the tabs permission tab.url can be empty; the page itself knows which video it is.
  if (!id && tab?.id) {
    try {
      id = (await chrome.tabs.sendMessage(tab.id, { type: 'ytp:state' }))?.id ?? null;
    } catch {
      id = null;
    }
  }
  if (!id) {
    $('#noVideo').textContent = YTP.t('noVideo');
    $('#noVideo').hidden = false;
    $('#slots').hidden = true;
    $('#subtitle').textContent = '';
    document.querySelector('.save-bar').hidden = true;
    return;
  }
  videoKey = `video:${id}`;
  tabId = tab?.id ?? null;
  data = (await chrome.storage.local.get(videoKey))[videoKey] || { slots: {} };
  $('#title').textContent = data.title || (tab.title || '').replace(/ - YouTube$/, '');
  $('#title').title = $('#title').textContent;
  $('#saveMoment').addEventListener('click', saveCurrentMoment);
  $('#saveMoment').disabled = false;
  render();
}

localize();
initSettings();
initVideo();
