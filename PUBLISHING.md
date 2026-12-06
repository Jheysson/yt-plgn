# Publishing to the Chrome Web Store

The extension is complete enough to publish; these are the steps that need your Google account. Nothing here is automated from the repository, because the store dashboard needs the owner's credentials, a paid registration, and a manual review submission.

## 1. One-time setup

1. Register as a developer at <https://chrome.google.com/webstore/devconsole>. It costs **US$ 5 once** and requires 2-Step Verification on the account.
2. Accept the developer agreement. The account that pays is the one that owns the listing.

## 2. Build the upload package

```sh
./package.sh
```

That writes `dist/yt-practice-checkpoints-<version>.zip` containing only what the browser runs: the manifest, the two scripts, the popup, the icons and every locale. Design artboards, tests and the README stay out of the package.

## 3. Create the item

1. In the dashboard, **New item**, upload the zip.
2. Fill the **Store listing**:
   - **Name**: `YT Practice Checkpoints` (must match `__MSG_extName__`).
   - **Summary**: at most 132 characters. Draft: *Save checkpoints on any YouTube video and jump back to them with a shortcut, each at its own speed. Loop sections to practise.*
   - **Description**: what it does and how to use it. The popup already teaches the shortcuts; repeat them here, list the four actions (save, jump, loop start/end, stop) and say speeds are stored per checkpoint.
   - **Category**: Productivity. **Language**: English, and add the other five locales if you want translated listings.
   - **Screenshots**: 1 to 5 images at 1280×800 or 640×400. Show the popup over a real video and one toast on the player.
   - **128×128 icon**: taken from `icons/icon128.png`; the dashboard also asks for a smaller promotional tile only if you want a featured placement.

## 4. Privacy tab

The store refuses items with an empty privacy tab.

- **Single purpose**: *Save and replay user-defined moments of a YouTube video with per-moment playback speed, and loop a section.*
- **Permission justifications**:
  - `storage`: saves the checkpoints and preferences on the user's device.
  - `activeTab`: reads the current tab's URL to know which video the popup is editing.
  - Host match on `youtube.com`: the content script adds the shortcuts and the A-B loop on YouTube pages only.
- **Data usage**: check that the extension does **not** collect or transmit user data. It does not: everything stays in `chrome.storage.local`, there is no server, no analytics and no remote code.
- **Privacy policy URL**: not mandatory when no data leaves the device, but a one-page policy in the repository (GitHub Pages or a raw link) avoids review questions.

## 5. Distribution and review

1. **Visibility**: `Public` for everyone, or `Unlisted` if you want to share by direct link first.
2. **Regions**: all, unless you want to restrict them.
3. **Submit for review**. New items usually take from a few hours to a few days. Rejections come with a reason and a resubmission path.

## 6. Publishing an update

1. Change the code.
2. Bump `version` in `manifest.json`; the store rejects a repeated version.
3. `./package.sh`, then upload the new zip in the same item and submit.

## Before the first submission, decide

- Whether the listing is public or unlisted.
- Whether you want screenshots made from a design pass (the popup and the player toast are the two screens worth showing).
- Whether to add a privacy policy URL, which is cheap and removes a class of review questions.
