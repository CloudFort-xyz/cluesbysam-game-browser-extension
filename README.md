# Clues by Sam – Snapshots & Extra Marks (userscript)

A userscript for [cluesbysam.com](https://cluesbysam.com). It runs in Tampermonkey (and in Violentmonkey and Greasemonkey) on Firefox, Chrome, Edge, Brave and Opera.

![The script on the real game: orange markers top-right, purple ones bottom-left, a ★ on the card the speculation started from, and the snapshot panel](screenshot.png)

- **Your own markers on every corner.** Press and hold a corner of a card, move up or down to a colour, let go. The picker looks like the game's own. These are the script's markers: the game's own tags are not used. There are ten colours: yellow, red, green, orange, magenta, cyan, dark blue, pink, purple and brown.
- **★ Speculation starter.** Hold the top-left corner to put a ★ on the card a speculation started from. It takes the colour of the first marker on that card. Hold it a second time to take a snapshot, named for example “★ orange starts · Evie”. If the speculation fails, restore that snapshot.
- **Board snapshots.** A snapshot saves the whole board: who is innocent or criminal, every marker and every ★. Snapshots are kept per puzzle, so they survive a reload.
- **Restore.** Puts a snapshot's markers back. **↶ Undo** goes back to how the board was before you restored.

In the game's left-handed mode everything mirrors: the ★ goes top-right.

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
| Colour a corner | **Press and hold** the top-right, bottom-right or bottom-left quarter of a card, move up or down to a colour and let go. The picker starts at the last colour you used, so hold and let go repeats it. Move well to the side of the card, or press Esc, to cancel. |
| Clear a corner | Hold it and let go on the empty swatch at the top |
| ★ Speculation starter | **Hold the top-left** quarter |
| Snapshot of a speculation start | **Hold the top-left again** on a card with a ★ |
| Remove one ★, or clear one card | **Alt+click** the card (Option+click on a Mac) for the full menu |
| Snapshot at any time | **📸 Snapshot** in the panel, or **Alt+S** |
| Look at a snapshot | Click its thumbnail or **View**. Hover a cell for the details, including the clue. |
| Rename | Click the snapshot's name and type |
| Restore / Delete | Buttons on each snapshot. Delete asks for a second click. |
| Clear one corner on every card | The four small **Clear** buttons under the board, laid out like the corners of a card: ★, top-right, bottom-left, bottom-right. They replace the game's **Clear tags** button and clear the script's markers and the game's tags. **↶ Undo** appears in the panel. |
| Move / collapse the panel | Drag its title bar / the **–** button |

A short click still opens the card, as always.

## Notes

- Everything is stored by your userscript manager in your browser. Nothing is sent anywhere. The script runs only on cluesbysam.com.
- A puzzle is recognised by its people and professions, so a daily puzzle and the same puzzle opened from the archive share snapshots.
- The ★ is white while its card has no marker. It then takes the colour of the first marker you put there, and follows it if you change that marker's colour.
- The game's own tags can still be set with the game's right-click, or a short click right on the top-right corner. Marking that corner with the script takes the game's tag off; tagging it in the game replaces the script's marker. Snapshots include the game's tags, and Restore puts them back by replaying the game's gesture (about 0.4 s each; you can turn this off in ⚙ settings).
- Revealing a card clears its two tag-side markers, as the game does with its own tags. If you turned that off in the game's settings, the script keeps them too. The third corner and the ★ stay.
- Snapshots record only what is revealed. They never read a hidden answer.
- If your desktop uses Alt+drag to move windows (some Linux setups), Alt+click may be taken by the window manager. Holding corners works regardless.
- If the game changes how its corner picker works, Restore lists the tags it could not set so you can set them by hand. Everything else keeps working.

## Tests

`test/mock-game.html` is a stand-in for the game page with the same class names and the same press-and-hold and right-click behaviour. `test/harness.js` wraps the userscript in a small test extension that provides `GM.getValue` and the other storage functions, the way a userscript manager does. The scripts:

- `node test/run-test.js` runs the stand-in in Chromium with Playwright. It also checks the localStorage fallback, by running the script straight in the page with no `GM` functions.
- `node test/run-firefox-test.js` runs the stand-in in Firefox with Selenium and geckodriver.
- `node test/run-real-site.js` runs on the real cluesbysam.com in Chromium. It never reveals a card.
