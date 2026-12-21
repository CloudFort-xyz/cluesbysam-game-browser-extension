# Clues by Sam – Snapshots & Extra Marks (userscript)

A userscript for [cluesbysam.com](https://cluesbysam.com). It runs in Tampermonkey (and in Violentmonkey and Greasemonkey) on Firefox, Chrome, Edge, Brave and Opera.

![The script on the real game: the card menu with its four corner sections, a ★ speculation starter on Eric, the script's own corner colours and the snapshot panel](screenshot.png)

- **Board snapshots.** One click saves the whole board: who is innocent or criminal, every corner colour (the game's own tags and the script's), and the ★ speculation starters. Snapshots are kept per puzzle, so they survive a reload.
- **Restore.** Puts the snapshot's marks back, including the game's own corner tags. It replays the press-and-hold gesture, so you can watch the tags change (about 0.4 s each). **↶ Undo** goes back to how the board was before you restored.
- **All three corners from one menu, with 13 colours.** Top-right and bottom-right are the game's own tag corners; bottom-left is a third corner for pairs and connections. Each offers the game's six colours plus dark blue, pink, purple, blue, teal, brown and beige. In the game's left-handed mode the corners mirror (top-left, bottom-left, and bottom-right for the third one).
- **★ Speculation starter.** Marks the card a speculation started from, in the same colour as your speculation tags. The card gets a dashed ring and a star. By default a snapshot is taken automatically as the star is placed, star included, named for example “★ orange starts · Evie”. If the speculation fails, restore that snapshot to get back to where it started.

## Install

1. Install Tampermonkey for your browser (from addons.mozilla.org, the Chrome Web Store or the Edge Add-ons store).
2. **Chrome, Edge, Brave, Opera only:** these browsers make you allow userscripts once. Open the extensions page (`chrome://extensions`, `edge://extensions`, …), click **Details** on Tampermonkey and turn on **Allow User Scripts**. On browsers older than Chrome 138, turn on **Developer mode** (top right of the extensions page) instead. Firefox needs neither.
3. Open this link: <https://raw.githubusercontent.com/CloudFort-xyz/cluesbysam-game-browser-extension/main/cluesbysam-snapshots.user.js>. Tampermonkey shows its install page; click **Install** (or **Update**, if you already have an older copy of the script).
4. Reload cluesbysam.com. The **📸 Board snapshots** panel appears at the bottom right.

### Updates

Installed from that link, the script updates itself: Tampermonkey checks the link once a day and installs a newer version when the version number in the script has gone up. To check right away, open the Tampermonkey menu and click **Check for userscript updates**. To check more often, open the dashboard, go to **Settings**, set **Config mode** to *Advanced*, and under **Script Update** change **Check Interval** (for example to *Every 6 hours*).

Your snapshots stay through updates, because they are stored with the script. If you delete the script, they are deleted too.

## Use

| Action | How |
|---|---|
| Open the card menu | **Alt+click** a card (Option+click on a Mac) |
| Colour a corner | Card menu → pick a colour in that corner's section (the crossed swatch clears it). Each section sits where its corner is on the card. |
| ★ Speculation starter | Card menu → pick a colour in the ★ section. One star per card: another colour replaces it, the same colour again removes it. |
| Clear one card | Card menu → **Clear this card** (all three corners and the ★) |
| Snapshot | **📸 Snapshot** in the panel, or **Alt+S** |
| Look at a snapshot | Click its thumbnail or **View**. Hover a cell for the details, including the clue. |
| Rename | Click the snapshot's name and type |
| Restore / Delete | Buttons on each snapshot. Delete asks for a second click. |
| Clear corners / Clear ★ | Removes all of the script's corner colours, or every star (asks for a second click). The game's own tags stay; its **Clear** buttons handle those. |
| Move / collapse the panel | Drag its title bar / the **–** button |

Right-click keeps working the way the game uses it: it sets a card's top-right tag. In ⚙ settings you can make right-click open this menu instead (Shift+right-click then gives the browser menu). The other settings turn off the automatic snapshot when a ★ is placed, and choose whether Restore also sets the game's own tags.

## Notes

- Everything is stored by your userscript manager in your browser. Nothing is sent anywhere. The script runs only on cluesbysam.com.
- A puzzle is recognised by its people and professions, so a daily puzzle and the same puzzle opened from the archive share snapshots.
- How the game's corners work with the extra colours: picking one of the game's six colours sets the game's own tag, exactly as if you had tagged it in the game. Picking one of the seven extra colours clears the game's tag there and the script draws the corner itself, at the same size. If you then tag that corner in the game (right-click, or press and hold), the game's colour replaces the script's. The game's **Clear** buttons and revealing a card clear the extra colours on those corners too, just as they clear the game's tags.
- Snapshots record only what is revealed. They never read a hidden answer.
- If your desktop uses Alt+drag to move windows (some Linux setups), Alt+click may be taken by the window manager. Use the right-click setting instead.
- If the game changes how its corner picker works, Restore lists the tags it could not set so you can set them by hand. Everything else keeps working.

## Tests

`test/mock-game.html` is a stand-in for the game page with the same class names and the same press-and-hold and right-click behaviour. `test/harness.js` wraps the userscript in a small test extension that provides `GM.getValue` and the other storage functions, the way a userscript manager does. The scripts:

- `node test/run-test.js` runs the stand-in in Chromium with Playwright. It also checks the localStorage fallback, by running the script straight in the page with no `GM` functions.
- `node test/run-firefox-test.js` runs the stand-in in Firefox with Selenium and geckodriver.
- `node test/run-real-site.js` runs on the real cluesbysam.com in Chromium. It sets and restores corner tags but never reveals a card.
