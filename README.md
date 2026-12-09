# YT Practice Checkpoints

Chrome extension for learning an instrument with YouTube tutorials. Stop dragging the progress bar back to 03:44 over and over: save checkpoints, jump to them with a hotkey, and get the playback speed you practice at, automatically.

## Features

- **Save on the fly**: while the video plays, `Alt+Shift+1` (`Option+Shift+1` on macOS) saves the current moment and speed into slot 1. No typing needed.
- **Hotkey jump**: `Alt+1` jumps back to checkpoint 1 and switches to its speed.
- **9 checkpoints per video**, each with its own time, speed and name. Stored per video in `chrome.storage.local`.
- **A-B loop**: `Alt+A` sets the start, `Alt+B` sets the end and starts looping, `Alt+0` stops it.
- **Pre-roll**: optionally start a few seconds before the checkpoint so you can count in.
- **Popup** with a quick how-to, and an editor for names, times (`3:44`, `03:44.5`, `1:02:03`) and speeds of the current video.
- **Move a checkpoint to another key**: hover a row and its number becomes a drag handle; drag it up or down and the other rows slide out of the way (`↑`/`↓` on the focused handle do the same). Dropping renumbers `Alt+1…N` in the new order, so a checkpoint never lands on an empty key, and a click on the handle still jumps.
- **English and Spanish**: follows the browser language automatically (`chrome.i18n`).

| Shortcut | Action |
| --- | --- |
| `Alt+Shift+1…9` | Save current moment and speed |
| `Alt+1…9` | Jump to checkpoint at its speed |
| `Alt+A` / `Alt+B` | Set loop start / end |
| `Alt+0` | Stop loop |

The modifier can be set to *None* in the popup to use plain `1…9`. This overrides YouTube's built-in "jump to 10%…90%" keys.

### About playback speed and YouTube Premium

No Premium needed. The extension sets `playbackRate` on the HTML5 `<video>` element directly, so any speed between 0.0625x and 16x works (e.g. `0.65`). Pitch is preserved by the browser, so slow audio does not sound lower.

## Install (development)

1. Clone this repo.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the repo folder.
4. Open a YouTube video and press `Alt+Shift+1` to save your first checkpoint.

Requires Chrome 126+.

## Development

No build step, plain JavaScript (Manifest V3).

- `lib.js`: pure helpers (URL parsing, time format, hotkey mapping), shared by content script and popup.
- `content.js`: hotkeys, loop and on-player toasts on youtube.com.
- `popup.html` / `popup.js`: how-to, checkpoint editor and settings.
- `_locales/<lang>/messages.json`: UI strings. To add a language, copy `en` and translate; `node test.js` checks that every locale has the same keys.

Run the tests:

```sh
node test.js
```

Build the Chrome Web Store upload (runtime files only, versioned from the manifest):

```sh
./package.sh
```

See `PUBLISHING.md` for the store steps, listing copy and the privacy tab.

## Roadmap ideas

- **Speed ramp**: raise the speed every N loops (60% → 70% → … → 100%), like practicing with a metronome.
- **Loop per checkpoint**: give a checkpoint an end time so jumping to it also loops the section.
- **Mirror video**: flip horizontally to see the teacher's hands as your own.
- **Fine nudges**: shortcuts to step speed by ±5% and time by ±1 s.
- **Export / import** checkpoints as JSON to share practice setups.
- **Pitch shift / transpose** via Web Audio.
- Firefox support.
