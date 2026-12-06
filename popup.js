// Popup: edit checkpoints of the current video and global settings.
const $ = (sel) => document.querySelector(sel);
const isMac = /Mac/i.test(navigator.userAgent);

function renderHelp(modifier) {
  const k = YTP.modifierLabel(modifier, isMac);
  const items = [
    [`${k}1…9`, 'jump to checkpoint at its speed'],
    [`${k}Shift+1…9`, 'save current time and speed'],
    [`${k}A / ${k}B`, 'set loop start / end'],
    [`${k}0`, 'stop loop'],
  ];
  $('#help').replaceChildren(...items.map(([keys, text]) => {
    const li = document.createElement('li');
    const kbd = document.createElement('kbd');
    kbd.textContent = keys;
    li.append(kbd, ` ${text}`);
    return li;
  }));
}

function input(type, value, attrs = {}) {
  const el = document.createElement('input');
  Object.assign(el, { type, value }, attrs);
  return el;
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
    $('#video').textContent = 'Open a YouTube video to edit its checkpoints.';
    return;
  }

  const key = `video:${id}`;
  const data = (await chrome.storage.local.get(key))[key] || { slots: {} };
  data.title ||= tab.title.replace(/ - YouTube$/, '');
  $('#video').textContent = data.title;
  $('#video').title = data.title;

  const persist = () => chrome.storage.local.set({ [key]: data });
  const rows = [];

  for (let n = 1; n <= 9; n++) {
    const cp = data.slots[n];
    const label = input('text', cp?.label ?? '', { placeholder: 'e.g. Solo', ariaLabel: `Slot ${n} label` });
    const time = input('text', cp ? YTP.formatTime(cp.t) : '', { placeholder: 'mm:ss', ariaLabel: `Slot ${n} time` });
    const rate = input('number', cp?.rate ?? 1, { min: YTP.MIN_RATE, max: YTP.MAX_RATE, step: 0.05, ariaLabel: `Slot ${n} speed` });
    const clear = document.createElement('button');
    clear.textContent = '✕';
    clear.ariaLabel = `Clear slot ${n}`;

    const onChange = () => {
      const t = YTP.parseTime(time.value);
      const r = YTP.parseRate(rate.value);
      const empty = time.value.trim() === '';
      time.setAttribute('aria-invalid', String(!empty && t == null));
      rate.setAttribute('aria-invalid', String(r == null));
      if (empty) delete data.slots[n];
      else if (t == null || r == null) return;
      else data.slots[n] = { t, rate: r, label: label.value.trim() };
      persist();
    };
    [label, time, rate].forEach((el) => el.addEventListener('change', onChange));
    clear.addEventListener('click', () => {
      time.value = label.value = '';
      rate.value = 1;
      onChange();
    });

    const tr = document.createElement('tr');
    const num = document.createElement('td');
    num.textContent = n;
    tr.append(num, ...[label, time, rate, clear].map((el) => {
      const td = document.createElement('td');
      td.append(el);
      return td;
    }));
    rows.push(tr);
  }

  $('#slots tbody').replaceChildren(...rows);
  $('#slots').hidden = false;
}

initSettings();
initSlots();
