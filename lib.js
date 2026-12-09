// Pure helpers shared by the content script, the popup and test.js.
const YTP = {
  DEFAULT_SETTINGS: { modifier: 'alt', preRoll: 0 },
  MIN_RATE: 0.0625,
  MAX_RATE: 16,

  videoIdFromUrl(href) {
    let url;
    try {
      url = new URL(href);
    } catch {
      return null; // tab.url can be empty for restricted pages
    }
    if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
    if (url.pathname === '/watch') return url.searchParams.get('v');
    const m = url.pathname.match(/^\/(shorts|live)\/([\w-]{11})/);
    return m ? m[2] : null;
  },

  // "3:44", "03:44.5", "1:02:03", "90" -> seconds; null when invalid.
  parseTime(str) {
    const parts = String(str).trim().split(':');
    if (parts.length > 3) return null;
    const last = parts.length - 1;
    const valid = parts.every((p, i) => (i === last ? /^\d+(\.\d+)?$/ : /^\d+$/).test(p));
    return valid ? parts.reduce((acc, p) => acc * 60 + Number(p), 0) : null;
  },

  // Seconds -> "mm:ss" or "h:mm:ss", with one decimal when needed.
  formatTime(sec) {
    const tenthsTotal = Math.round(Math.max(0, sec) * 10);
    const tenths = tenthsTotal % 10;
    const total = (tenthsTotal - tenths) / 10;
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    const tail = `${pad(s)}${tenths ? '.' + tenths : ''}`;
    return h ? `${h}:${pad(m)}:${tail}` : `${pad(m)}:${tail}`;
  },

  parseRate(str) {
    const rate = Number(str);
    return Number.isFinite(rate) && rate >= YTP.MIN_RATE && rate <= YTP.MAX_RATE ? YTP.roundRate(rate) : null;
  },

  // YouTube reports custom speeds like 0.7125; two decimals keep the UI readable.
  roundRate(rate) {
    return Math.round(rate * 100) / 100;
  },

  // Keys of a video that hold a checkpoint, in keyboard order: [1, 3] for { 1: ..., 3: ... }.
  occupiedSlots(slots) {
    return Object.keys(slots || {})
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0)
      .sort((a, b) => a - b);
  },

  // Moves a checkpoint to a new place among the filled keys and renumbers them 1..N in the new
  // order, so the hotkey follows the row and an empty key can never become a destination.
  // `to` is the target index in the reordered list, 0-based. Returns a new slots object, or null
  // when the move is impossible or would change nothing.
  moveSlot(slots, from, to) {
    const source = Number(from);
    const target = Number(to);
    const order = YTP.occupiedSlots(slots);
    const index = order.indexOf(source);
    if (index < 0 || !Number.isInteger(target)) return null;
    if (target < 0 || target >= order.length || target === index) return null;
    order.splice(index, 1);
    order.splice(target, 0, source);
    const next = {};
    order.forEach((slot, i) => { next[i + 1] = slots[slot]; });
    return next;
  },

  // Index where a dragged row belongs: how many of the other rows have their vertical middle
  // above the pointer, which is the place the floating row's centre has reached.
  dropIndex(rects, clientY) {
    return rects.reduce((count, rect) => (clientY > rect.top + rect.height / 2 ? count + 1 : count), 0);
  },

  // Maps a keydown-like event to a practice action, or null to let YouTube handle it.
  matchHotkey(e, modifier) {
    const modOk = modifier === 'alt' ? e.altKey : !e.altKey;
    if (!modOk || e.ctrlKey || e.metaKey) return null;
    const digit = e.code.match(/^(Digit|Numpad)(\d)$/);
    if (digit) {
      const n = Number(digit[2]);
      if (n === 0) return e.shiftKey ? null : { action: 'clearLoop' };
      return { action: e.shiftKey ? 'save' : 'jump', slot: n };
    }
    if (e.shiftKey) return null;
    if (e.code === 'KeyA') return { action: 'loopStart' };
    if (e.code === 'KeyB') return { action: 'loopEnd' };
    return null;
  },

  // Prefix shown in UI hints: "Alt+", "Option+" or "".
  modifierLabel(modifier, isMac) {
    if (modifier !== 'alt') return '';
    return isMac ? 'Option+' : 'Alt+';
  },

  // Localized string from _locales; Chrome picks the browser's UI language.
  t(key, ...subs) {
    return chrome.i18n.getMessage(key, subs.map(String));
  },
};

if (typeof module !== 'undefined') module.exports = YTP;
