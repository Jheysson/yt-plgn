// Popup: how-to, checkpoints of the current video and global settings.
const $ = (sel) => document.querySelector(sel);
const isMac = /Mac/i.test(navigator.userAgent);

function localize() {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = YTP.t(el.dataset.i18n);
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function keyChips(keys) {
  const parts = keys.flatMap((k, i) => (i ? ['+', el('kbd', { textContent: k })] : [el('kbd', { textContent: k })]));
  return el('span', { className: 'keys' }, ...parts);
}

// Save comes first: it is the step every other shortcut depends on.
function renderHelp(modifier) {
  const mod = modifier === 'alt' ? [isMac ? '⌥ Option' : 'Alt'] : [];
  const items = [
    [[...mod, 'Shift', '1–9'], 'helpSave'],
    [[...mod, '1–9'], 'helpJump'],
    [[...mod, 'A'], 'helpLoop', [...mod, 'B']],
    [[...mod, '0'], 'helpStop'],
  ];
  $('#help').replaceChildren(...items.map(([keys, msg, keys2]) => {
    const chips = keys2 ? el('span', { className: 'keys' }, keyChips(keys), '→', keyChips(keys2)) : keyChips(keys);
    return el('li', {}, chips, el('span', { textContent: YTP.t(msg) }));
  }));
}

async function initSettings() {
  const { settings: stored } = await chrome.storage.local.get('settings');
  const settings = { ...YTP.DEFAULT_SETTINGS, ...stored };
  $('#modifier').value = settings.modifier;
  $('#preRoll').value = settings.preRoll;
  renderHelp(settings.modifier);

  const save = () => {
    const preRoll = Number($('#preRoll').value);
    const valid = Number.isFinite(preRoll) && preRoll >= 0 && preRoll <= 30;
    $('#preRoll').setAttribute('aria-invalid', String(!valid));
    if (!valid) return;
    const next = { modifier: $('#modifier').value, preRoll };
    renderHelp(next.modifier);
    chrome.storage.local.set({ settings: next });
  };
  $('#modifier').addEventListener('change', save);
  $('#preRoll').addEventListener('change', save);
}

async function initSlots() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const id = YTP.videoIdFromUrl(tab?.url);
  if (!id) {
    $('#video').textContent = YTP.t('noVideo');
    return;
  }

  const key = `video:${id}`;
  const data = (await chrome.storage.local.get(key))[key] || { slots: {} };
  data.title ||= tab.title.replace(/ - YouTube$/, '');
  $('#video').textContent = data.title;
  $('#video').title = data.title;

  const persist = () => chrome.storage.local.set({ [key]: data });
  const rows = [];
  // Show saved slots plus the first free one for manual entry; nine empty rows are just noise.
  const updateVisibility = () => {
    const firstFree = rows.find((r) => !r.classList.contains('filled'));
    rows.forEach((r) => { r.hidden = !r.classList.contains('filled') && r !== firstFree; });
    $('#emptyHint').hidden = rows.some((r) => r.classList.contains('filled'));
  };

  for (let n = 1; n <= 9; n++) {
    const cp = data.slots[n];
    const label = el('input', { type: 'text', value: cp?.label ?? '', placeholder: YTP.t('namePlaceholder'), ariaLabel: YTP.t('slotName', n) });
    const time = el('input', { type: 'text', value: cp ? YTP.formatTime(cp.t) : '', placeholder: YTP.t('emptyPlaceholder'), ariaLabel: YTP.t('slotTime', n) });
    const rate = el('input', { type: 'number', value: cp?.rate ?? 1, min: YTP.MIN_RATE, max: YTP.MAX_RATE, step: 0.05, ariaLabel: YTP.t('slotSpeed', n) });
    const clear = el('button', { className: 'clear', textContent: '✕', title: YTP.t('clearSlot', n), ariaLabel: YTP.t('clearSlot', n) });
    const tr = el('tr', {}, el('td', {}, el('span', { className: 'slot', textContent: n })), ...[label, time, rate, clear].map((c) => el('td', {}, c)));
    tr.classList.toggle('filled', Boolean(cp));
    clear.hidden = !cp;

    const onChange = () => {
      const t = YTP.parseTime(time.value);
      const r = YTP.parseRate(rate.value);
      const empty = time.value.trim() === '';
      time.setAttribute('aria-invalid', String(!empty && t == null));
      rate.setAttribute('aria-invalid', String(r == null));
      if (empty) delete data.slots[n];
      else if (t == null || r == null) return;
      else data.slots[n] = { t, rate: r, label: label.value.trim() };
      tr.classList.toggle('filled', !empty);
      clear.hidden = empty;
      updateVisibility();
      persist();
    };
    [label, time, rate].forEach((c) => c.addEventListener('change', onChange));
    clear.addEventListener('click', () => {
      time.value = label.value = '';
      rate.value = 1;
      onChange();
    });
    rows.push(tr);
  }

  $('#slots').replaceChildren(...rows);
  updateVisibility();
  $('#slotsSection').hidden = false;
}

localize();
initSettings();
initSlots();
