// Runs on youtube.com: hotkeys for checkpoints, A-B loop and on-player toasts.
(() => {
  const isMac = /Mac/i.test(navigator.userAgent);
  let settings = { ...YTP.DEFAULT_SETTINGS };
  let loop = null; // { id, a, b }
  let toastEl;
  let toastTimer;

  // Settings are cached so the keydown handler can call preventDefault synchronously.
  chrome.storage.local.get('settings').then((r) => Object.assign(settings, r.settings));
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings) settings = { ...YTP.DEFAULT_SETTINGS, ...changes.settings.newValue };
  });

  const getVideo = () => document.querySelector('video.html5-main-video') || document.querySelector('video');
  const keyHint = () => YTP.modifierLabel(settings.modifier, isMac);

  function toast(msg, ms = 1500) {
    const host = document.querySelector('#movie_player') || document.body;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'ytp-practice-toast';
      toastEl.setAttribute('role', 'status');
      Object.assign(toastEl.style, {
        position: 'absolute', top: '12px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
        padding: '6px 12px', borderRadius: '6px', background: 'rgba(0,0,0,.8)', color: '#fff',
        font: '600 14px/1.4 system-ui, sans-serif', pointerEvents: 'none', transition: 'opacity .2s',
      });
    }
    if (toastEl.parentNode !== host) host.appendChild(toastEl);
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, ms);
  }

  function isTyping(e) {
    const el = e.composedPath()[0];
    return el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  }

  async function loadVideoData(key) {
    return (await chrome.storage.local.get(key))[key] || { slots: {} };
  }

  async function handle({ action, slot }, video, id) {
    const key = `video:${id}`;
    const now = video.currentTime;

    if (action === 'jump') {
      const cp = (await loadVideoData(key)).slots[slot];
      if (!cp) return toast(YTP.t('toastEmpty', slot, `${keyHint()}Shift+${slot}`));
      video.currentTime = Math.max(0, cp.t - settings.preRoll);
      video.playbackRate = cp.rate;
      video.play();
      return toast(`${slot}${cp.label ? ` · ${cp.label}` : ''} → ${YTP.formatTime(cp.t)} @ ${cp.rate}x`);
    }

    if (action === 'save') {
      const data = await loadVideoData(key);
      data.title = document.title.replace(/ - YouTube$/, '');
      data.slots[slot] = { t: Math.round(now * 10) / 10, rate: YTP.roundRate(video.playbackRate), label: data.slots[slot]?.label || '' };
      await chrome.storage.local.set({ [key]: data });
      return toast(YTP.t('toastSaved', slot, YTP.formatTime(now), YTP.roundRate(video.playbackRate)));
    }

    if (action === 'loopStart') {
      const b = loop?.id === id && loop.b > now ? loop.b : null;
      loop = { id, a: now, b };
      return toast(YTP.t('toastLoopStart', YTP.formatTime(now), `${keyHint()}B`, `${keyHint()}0`), 3200);
    }

    if (action === 'loopEnd') {
      if (loop?.id !== id) return toast(YTP.t('toastLoopNeedStart', `${keyHint()}A`));
      if (now <= loop.a) return toast(YTP.t('toastLoopOrder'));
      loop.b = now;
      video.currentTime = loop.a;
      return toast(YTP.t('toastLooping', YTP.formatTime(loop.a), YTP.formatTime(loop.b), `${keyHint()}0`), 3200);
    }

    if (action === 'clearLoop') {
      loop = null;
      return toast(YTP.t('toastLoopOff'));
    }
  }

  // Capture phase on window runs before YouTube's own key handlers.
  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    const hit = YTP.matchHotkey(e, settings.modifier);
    const video = getVideo();
    const id = YTP.videoIdFromUrl(location.href);
    if (!hit || !video || !id) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    handle(hit, video, id);
  }, true);

  // timeupdate does not bubble, but a capturing listener on document still receives it.
  // ponytail: timeupdate fires ~4x/s, so the loop may overshoot B by ~250ms; switch to requestVideoFrameCallback if that matters.
  document.addEventListener('timeupdate', (e) => {
    if (!loop || loop.b == null || !(e.target instanceof HTMLVideoElement)) return;
    if (YTP.videoIdFromUrl(location.href) !== loop.id) { loop = null; return; }
    if (e.target.currentTime >= loop.b) e.target.currentTime = loop.a;
  }, true);

  // The popup asks for the live position so its save button records the same moment a hotkey would.
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    const video = getVideo();
    const id = YTP.videoIdFromUrl(location.href);
    if (!video || !id) return;
    if (msg?.type === 'ytp:state') {
      reply({ id, t: video.currentTime, rate: YTP.roundRate(video.playbackRate) });
    } else if (msg?.type === 'ytp:jump') {
      handle({ action: 'jump', slot: msg.slot }, video, id);
      reply({ ok: true });
    }
  });
})();
