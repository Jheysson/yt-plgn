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

const DRAG_THRESHOLD = 4;
const REDUCE_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

const rowFor = (slot) => document.querySelector(`#slots li[data-slot="${slot}"]`);
const filledRows = () => [...document.querySelectorAll('#slots li.filled')];

// The handle borrows the badge cell: on hover or focus the number fades out and the grip fades in
// in the same 30x28 cell, so the row keeps its width and the whole cell is a drag target. A click
// without movement keeps the number's old action (jump); dragging moves the row, and the drop
// renumbers the keys 1..N in the new order, so an empty key can never be a destination.
function moveGrip(n) {
  const label = YTP.t('moveSlot', n);
  const grip = el('button', { type: 'button', className: 'grip', title: label, ariaLabel: label });

  let drag = null;
  let suppressClick = false;

  // FLIP: remember where every row sat, move the hole, then play the difference back.
  const moveHole = (clientY) => {
    const others = filledRows().filter((row) => row !== drag.row);
    const index = YTP.dropIndex(others.map((row) => row.getBoundingClientRect()), clientY);
    const anchor = index < others.length ? others[index] : (others.at(-1)?.nextElementSibling ?? null);
    if (drag.hole.nextElementSibling === anchor) return;

    const list = $('#slots');
    const before = new Map([...list.children].map((node) => [node, node.getBoundingClientRect().top]));
    list.insertBefore(drag.hole, anchor);
    if (REDUCE_MOTION.matches) return;
    for (const node of list.children) {
      if (!before.has(node)) continue;
      const delta = before.get(node) - node.getBoundingClientRect().top;
      if (!delta) continue;
      node.classList.remove('shifting');
      node.style.transform = `translateY(${delta}px)`;
      node.getBoundingClientRect();
      node.classList.add('shifting');
      node.style.transform = '';
      setTimeout(() => {
        node.classList.remove('shifting');
        node.style.transform = '';
      }, 200);
    }
  };

  // The row only leaves the list once the pointer really moved, so a plain click still jumps.
  const beginDrag = () => {
    const row = drag.row;
    const rect = row.getBoundingClientRect();
    const hole = el('li', { className: 'hole' });
    hole.style.height = `${rect.height}px`;
    $('#slots').insertBefore(hole, row);
    row.classList.add('floating');
    Object.assign(row.style, {
      left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, transform: 'scale(1.02)',
    });
    document.body.append(row);
    document.body.classList.add('reordering');
    drag.hole = hole;
    drag.originTop = rect.top;
    drag.started = true;
  };

  const onMove = (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    if (!drag.started) {
      if (Math.abs(dy) < DRAG_THRESHOLD) return;
      beginDrag();
    }
    drag.row.style.transform = `translateY(${dy}px) scale(1.02)`;
    const rect = drag.row.getBoundingClientRect();
    moveHole(rect.top + rect.height / 2);
    // Nudge the popup at its edges, so a full 9-slot list stays reachable while dragging.
    if (e.clientY < 56) window.scrollBy(0, -10);
    else if (e.clientY > window.innerHeight - 56) window.scrollBy(0, 10);
  };

  const finish = () => {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', finish);
    document.removeEventListener('pointercancel', finish);
    const current = drag;
    drag = null;
    if (!current?.started) return; // a click, not a drag: the browser still jumps on click
    suppressClick = true; // the browser still fires a click after the gesture

    // The hole counts the filled rows it passed, which is the index the row lands on.
    let to = 0;
    for (const node of $('#slots').children) {
      if (node === current.hole) break;
      if (node.classList.contains('filled') && node !== current.row) to += 1;
    }

    const settle = () => {
      const next = YTP.moveSlot(data.slots, n, to);
      const landed = next ? to + 1 : n;
      current.row.remove();
      current.hole.remove();
      document.body.classList.remove('reordering');
      if (next) {
        data.slots = next;
        persist();
        showStatus(YTP.t('movedTo', landed));
      }
      render();
      rowFor(landed)?.querySelector('.grip')?.focus();
    };

    const dy = current.hole.getBoundingClientRect().top - current.originTop;
    if (REDUCE_MOTION.matches || !dy) return settle();
    current.row.style.transition = 'transform 180ms cubic-bezier(.2, .8, .2, 1)';
    current.row.style.transform = `translateY(${dy}px) scale(1)`;
    setTimeout(settle, 190);
  };

  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    suppressClick = false;
    drag = { row: grip.closest('li'), startY: e.clientY, started: false, hole: null, originTop: 0 };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', finish);
    document.addEventListener('pointercancel', finish);
  });

  grip.addEventListener('click', (e) => {
    if (suppressClick) {
      suppressClick = false;
      e.preventDefault();
      return;
    }
    jumpToSlot(n);
  });

  // Keyboard path: the handle is a button, so Enter still jumps and the arrows move the row.
  grip.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const to = YTP.occupiedSlots(data.slots).indexOf(n) + (e.key === 'ArrowUp' ? -1 : 1);
    const next = YTP.moveSlot(data.slots, n, to);
    if (!next) return;
    e.preventDefault();
    data.slots = next;
    persist();
    showStatus(YTP.t('movedTo', to + 1));
    render();
    rowFor(to + 1)?.querySelector('.grip')?.focus();
  });

  return grip;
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
  const lead = el('span', { className: 'lead' }, badge, ...(filled ? [moveGrip(n)] : []));
  const row = el('li', { className: filled ? 'card filled' : 'card' },
    lead,
    el('span', { className: 'fields' }, name, el('span', { className: 'time-row' }, time, ...(filled ? [jumpKey] : []))),
    speed,
    clear);
  row.dataset.slot = String(n);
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
