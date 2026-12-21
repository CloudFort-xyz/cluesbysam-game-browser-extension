# Clues by Sam – Snapshots & Extra Marks (userscript)

A userscript for [cluesbysam.com](https://cluesbysam.com). It runs in Tampermonkey (and in Violentmonkey and Greasemonkey) on Firefox, Chrome, Edge, Brave and Opera.

![The script on the real game: a ★ speculation start on Evie, blue ↙ pair marks, and the snapshot panel](screenshot.png)

- **Board snapshots.** One click saves the whole board: who is innocent or criminal, the game's own top and bottom corner tags, and this script's marks. Snapshots are kept per puzzle, so they survive a reload.
- **Restore.** Puts the snapshot's marks back, including the game's own corner tags. It replays the press-and-hold gesture, so you can watch the tags change (about 0.4 s each). **↶ Undo** goes back to how the board was before you restored.
- **A third corner, bottom-left, with 16 colours.** Use it for pairs and connections, so they no longer clutter the top-right corner. In the game's left-handed mode this corner moves to bottom-right.
- **★ Speculation start.** Marks the card a speculation started from, in the same colour as your top-right tags. The card gets a dashed ring and a star. By default a snapshot is taken automatically as the star is placed, star included, named for example “★ orange starts · Evie”. If the speculation fails, restore that snapshot to get back to where it started.

## Install

1. Install Tampermonkey for your browser (from addons.mozilla.org, the Chrome Web Store or the Edge Add-ons store).
2. **Chrome, Edge, Brave, Opera only:** these browsers make you allow userscripts once. Open the extensions page (`chrome://extensions`, `edge://extensions`, …), click **Details** on Tampermonkey and turn on **Allow User Scripts**. On browsers older than Chrome 138, turn on **Developer mode** (top right of the extensions page) instead. Firefox needs neither.
3. Open the Tampermonkey dashboard, click the **+** tab (new script), replace everything in the editor with the contents of `cluesbysam-snapshots.user.js`, and save with **Ctrl+S** (or **File → Save**).
4. Reload cluesbysam.com. The **📸 Board snapshots** panel appears at the bottom right.

To update later, paste the new version over the old one in the same script. Your snapshots stay, because they are stored with the script. If you delete the script, they are deleted too.

## Use

| Action | How |
|---|---|
| Open the card menu | **Alt+click** a card (Option+click on a Mac) |
| Bottom-left mark | Card menu → pick one of the 16 colours (the crossed swatch removes it) |
| ★ Speculation start | Card menu → pick a colour. The first row is the game's six tag colours, the next rows the 16 extra ones. Click the same colour again to remove it. A card can hold several stars. |
| Snapshot | **📸 Snapshot** in the panel, or **Alt+S** |
| Look at a snapshot | Click its thumbnail or **View**. Hover a cell for the details, including the clue. |
| Rename | Click the snapshot's name and type |
| Restore / Delete | Buttons on each snapshot. Delete asks for a second click. |
| Clear ↙ / Clear ★ | Removes every extra-corner mark or every star (asks for a second click) |
| Move / collapse the panel | Drag its title bar / the **–** button |

Right-click keeps working the way the game uses it: it sets a card's top-right tag. In ⚙ settings you can make right-click open this menu instead (Shift+right-click then gives the browser menu). The other settings turn off the automatic snapshot when a ★ is placed, and choose whether Restore also sets the game's own tags.

## Notes

- Everything is stored by your userscript manager in your browser. Nothing is sent anywhere. The script runs only on cluesbysam.com.
- A puzzle is recognised by its people and professions, so a daily puzzle and the same puzzle opened from the archive share snapshots.
- Snapshots record only what is revealed. They never read a hidden answer.
- If your desktop uses Alt+drag to move windows (some Linux setups), Alt+click may be taken by the window manager. Use the right-click setting instead.
- If the game changes how its corner picker works, Restore lists the tags it could not set so you can set them by hand. Everything else keeps working.

## Tests

`test/mock-game.html` is a stand-in for the game page with the same class names and the same press-and-hold and right-click behaviour. `test/harness.js` wraps the userscript in a small test extension that provides `GM.getValue` and the other storage functions, the way a userscript manager does. The scripts:

- `node test/run-test.js` runs the stand-in in Chromium with Playwright. It also checks the localStorage fallback, by running the script straight in the page with no `GM` functions.
- `node test/run-firefox-test.js` runs the stand-in in Firefox with Selenium and geckodriver.
- `node test/run-real-site.js` runs on the real cluesbysam.com in Chromium. It sets and restores corner tags but never reveals a card.
