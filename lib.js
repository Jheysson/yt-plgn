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
