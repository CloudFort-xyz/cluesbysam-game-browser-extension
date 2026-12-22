// ==UserScript==
// @name         Clues by Sam – Snapshots & Extra Marks
// @namespace    cbs-snapshots-userscript
// @version      1.3.3
// @description  Press and hold a corner of a card to colour it with the script's own markers, hold the top-left corner to ★ the card a speculation started from, and save and restore snapshots of the whole board.
// @homepageURL  https://github.com/CloudFort-xyz/cluesbysam-game-browser-extension
// @updateURL    https://raw.githubusercontent.com/CloudFort-xyz/cluesbysam-game-browser-extension/main/cluesbysam-snapshots.user.js
// @downloadURL  https://raw.githubusercontent.com/CloudFort-xyz/cluesbysam-game-browser-extension/main/cluesbysam-snapshots.user.js
// @match        https://cluesbysam.com/*
// @match        https://www.cluesbysam.com/*
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.listValues
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @run-at       document-idle
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  if (window.__cbsxLoaded || document.documentElement.dataset.cbsxLoaded) return;
  window.__cbsxLoaded = true;
  document.documentElement.dataset.cbsxLoaded = '1';

  // ------------------------------------------------------------------ styles
  const CSS = `
/* Clues by Sam – Snapshots & Extra Marks. Every class is prefixed cbsx- */

#grid .card-container { position: relative; }

/* ---------- overlay on live cards ---------- */
.cbsx-ov {
  position: absolute;
  pointer-events: none;
  overflow: hidden;
  z-index: 11;
}
/* Same size as the game's own tags: a 40px square turned 45deg, 23px past the corner = 22px sides. */
.cbsx-corner {
  position: absolute;
  width: 22px;
  height: 22px;
  background-color: var(--c);
}
.cbsx-c-top { top: 0; right: 0; clip-path: polygon(0 0, 100% 0, 100% 100%); }
.cbsx-c-bottom { bottom: 0; right: 0; clip-path: polygon(100% 0, 100% 100%, 0 100%); }
.cbsx-c-free { bottom: 0; left: 0; clip-path: polygon(0 0, 0 100%, 100% 100%); }
:root.left-handed .cbsx-c-top { right: auto; left: 0; clip-path: polygon(0 0, 100% 0, 0 100%); }
:root.left-handed .cbsx-c-bottom { right: auto; left: 0; clip-path: polygon(0 0, 0 100%, 100% 100%); }
:root.left-handed .cbsx-c-free { left: auto; right: 0; clip-path: polygon(100% 0, 100% 100%, 0 100%); }
/* In the top-left corner, under the coordinate. */
.cbsx-star {
  position: absolute;
  top: 11px;
  left: 3px;
  font: 19px/1 system-ui, sans-serif;
  color: var(--c);
  text-shadow: 0 0 2px #000, 0 0 1px #000;
}
:root.left-handed .cbsx-star { left: auto; right: 3px; }

/* ---------- press-and-hold colour picker: same look and measures as the game's own ---------- */
.cbsx-pick {
  position: fixed;
  z-index: 2147483600;
  pointer-events: none;
  box-sizing: border-box;
  width: 34px;
  padding: 6px;
  display: grid;
  gap: 4px;
  background: var(--color-picker-bg, #333238);
  border: 1px solid var(--color-picker-border, #fff);
  border-radius: 4px;
}
.cbsx-pick i {
  position: relative;
  display: block;
  width: 20px;
  height: 13px;
  border-radius: 2px;
  outline: 1px solid #e8e8e8;
  background-color: var(--c);
}
.cbsx-pick i.cbsx-on { outline: 2px solid #fff; }
.cbsx-pick i.cbsx-on::before {
  content: "";
  position: absolute;
  top: -1px;
  left: -13px;
  width: 15px;
  height: 15px;
  background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='15' height='15'><path d='M2 2 13 7.5 2 13Z' stroke='%23fff' stroke-width='2'/></svg>");
}
.cbsx-pick.cbsx-right i.cbsx-on::before { left: auto; right: -13px; transform: scaleX(-1); }
body.cbsx-holding, body.cbsx-holding * { user-select: none !important; -webkit-user-select: none !important; }

/* ---------- Clear buttons under the board, in the place of the game's own ---------- */
[data-cbsxhide] { display: none !important; }
.cbsx-clear {
  flex: none;
  width: 110px;
  height: 43px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px 4px;
}
.cbsx-clear.cbsx-clear button {
  position: relative;
  overflow: hidden;
  width: auto;
  min-width: 0;
  height: 20px;
  min-height: 0;
  margin: 0;
  padding: 0;
  border-width: 1px;
  font-size: 11px;
  line-height: 1;
}
.cbsx-clear button::before {
  content: "";
  position: absolute;
  width: 11px;
  height: 11px;
  background: currentColor;
  opacity: .75;
}
.cbsx-clear [data-w="star"]::before { content: "★"; top: 0; left: 2px; background: none; font-size: 11px; }
.cbsx-clear [data-w="top"]::before { top: 0; right: 0; clip-path: polygon(0 0, 100% 0, 100% 100%); }
.cbsx-clear [data-w="bottom"]::before { bottom: 0; right: 0; clip-path: polygon(100% 0, 100% 100%, 0 100%); }
.cbsx-clear [data-w="free"]::before { bottom: 0; left: 0; clip-path: polygon(0 0, 0 100%, 100% 100%); }
:root.left-handed .cbsx-clear [data-w="star"]::before { left: auto; right: 2px; }
:root.left-handed .cbsx-clear [data-w="top"]::before { right: auto; left: 0; clip-path: polygon(0 0, 100% 0, 0 100%); }
:root.left-handed .cbsx-clear [data-w="bottom"]::before { right: auto; left: 0; clip-path: polygon(0 0, 0 100%, 100% 100%); }
:root.left-handed .cbsx-clear [data-w="free"]::before { left: auto; right: 0; clip-path: polygon(100% 0, 100% 100%, 0 100%); }

/* ---------- shared UI ---------- */
.cbsx-ui {
  font: 13px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: #ececf1;
  box-sizing: border-box;
}
.cbsx-ui *, .cbsx-ui *::before, .cbsx-ui *::after { box-sizing: border-box; }
.cbsx-ui button {
  font: inherit;
  color: inherit;
  background: #3a3a46;
  border: 1px solid #4c4c5a;
  border-radius: 7px;
  padding: 3px 9px;
  cursor: pointer;
  margin: 0;
  min-height: 0;
  line-height: 1.3;
}
.cbsx-ui button:hover:not(:disabled) { background: #4a4a58; }
.cbsx-ui button:disabled { opacity: .45; cursor: default; }
.cbsx-ui .cbsx-primary { background: #2f6fde; border-color: #3d7cf0; color: #fff; }
.cbsx-ui .cbsx-primary:hover:not(:disabled) { background: #3d7cf0; }

/* ---------- card menu ---------- */
.cbsx-menu {
  position: fixed;
  z-index: 2147483600;
  width: max-content;
  padding: 10px 12px 12px;
  background: #24242c;
  border: 1px solid #4c4c5a;
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(0,0,0,.5);
}
.cbsx-mh { display: flex; align-items: baseline; gap: 8px; margin-bottom: 6px; }
.cbsx-mh b { font-size: 15px; }
.cbsx-mh span { color: #a9a9b8; font-size: 12px; }
.cbsx-mgrid { display: grid; grid-template-columns: auto auto; column-gap: 32px; row-gap: 14px; align-items: start; }
.cbsx-ml { margin: 0 0 6px; font-weight: 600; white-space: nowrap; }
.cbsx-mhint { margin: -5px 0 6px; font-size: 11px; color: #9a9aaa; }
.cbsx-sw { display: grid; grid-template-columns: repeat(5, 24px); gap: 8px; }
.cbsx-ui .cbsx-swatch {
  display: block;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  background: var(--c);
  border: 2px solid rgba(255,255,255,.12);
}
.cbsx-ui .cbsx-swatch:hover:not(:disabled) { background: var(--c); transform: scale(1.12); }
.cbsx-ui .cbsx-swatch.cbsx-on { border-color: #fff; box-shadow: 0 0 0 2px #24242c, 0 0 0 4px #fff; }
.cbsx-ui .cbsx-swatch.cbsx-starsw, .cbsx-ui .cbsx-swatch.cbsx-starsw:hover:not(:disabled) { background: #2d2d36; color: var(--c); font-size: 15px; line-height: 1; }
.cbsx-ui .cbsx-swatch.cbsx-none {
  background: linear-gradient(135deg, transparent 45%, #e05555 45%, #e05555 55%, transparent 55%), #2d2d36;
}
.cbsx-mf { display: flex; justify-content: space-between; gap: 6px; margin-top: 14px; }

/* ---------- panel ---------- */
.cbsx-panel {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483500;
  width: 318px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  background: #24242c;
  border: 1px solid #4c4c5a;
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(0,0,0,.45);
  overflow: hidden;
}
.cbsx-panel[hidden] { display: none; }
.cbsx-ph {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 6px 12px;
  background: #2d2d37;
  cursor: move;
  user-select: none;
  touch-action: none;
}
.cbsx-title { flex: 1; font-weight: 700; }
.cbsx-ph button { padding: 0 8px; }
.cbsx-pb { padding: 8px 10px 10px; overflow-y: auto; }
.cbsx-collapsed .cbsx-pb { display: none; }
.cbsx-row { display: flex; gap: 6px; align-items: center; }
.cbsx-row + .cbsx-row { margin-top: 6px; }
.cbsx-row[hidden] { display: none; }
.cbsx-row > span { color: #a9a9b8; font-size: 12px; }
.cbsx-row .cbsx-primary { flex: 1; }
.cbsx-status {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  background: #33334a;
  font-size: 12px;
}
.cbsx-status[hidden] { display: none; }
.cbsx-status span { flex: 1; }
.cbsx-status button { padding: 1px 7px; }
.cbsx-settings { margin-top: 8px; display: grid; gap: 5px; font-size: 12px; }
.cbsx-settings[hidden] { display: none; }
.cbsx-settings label { display: flex; gap: 6px; align-items: flex-start; cursor: pointer; }
.cbsx-settings input { margin: 2px 0 0; }
.cbsx-list { margin-top: 8px; display: grid; gap: 8px; }
.cbsx-empty-list { color: #9a9aaa; font-size: 12px; padding: 6px 0; }
.cbsx-item {
  display: flex;
  gap: 8px;
  padding: 6px;
  background: #2c2c36;
  border: 1px solid #3a3a46;
  border-radius: 9px;
}
.cbsx-item.cbsx-auto { border-style: dashed; }
.cbsx-thumb { cursor: zoom-in; flex: none; }
.cbsx-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cbsx-ui .cbsx-name-in {
  font: inherit;
  font-weight: 600;
  color: inherit;
  width: 100%;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 5px;
  padding: 1px 4px;
  margin: 0;
}
.cbsx-ui .cbsx-name-in:hover, .cbsx-ui .cbsx-name-in:focus { border-color: #555566; background: #1f1f26; outline: none; }
.cbsx-sub { font-size: 11px; color: #a9a9b8; padding-left: 4px; }
.cbsx-g { color: #6fdc8c; }
.cbsx-r { color: #ff7b7b; }
.cbsx-btns { display: flex; gap: 4px; margin-top: auto; }
.cbsx-btns button { padding: 1px 7px; font-size: 12px; }
.cbsx-help { margin-top: 8px; font-size: 11px; color: #8d8d9c; }

/* ---------- mini board ---------- */
.cbsx-mini {
  --cell-w: 30px;
  --cell-h: 22px;
  display: grid;
  grid-template-columns: repeat(var(--cols), var(--cell-w));
  grid-auto-rows: var(--cell-h);
  gap: 2px;
}
.cbsx-cell {
  position: relative;
  overflow: hidden;
  border-radius: 3px;
  background: var(--background-unknown, #3b3b46);
  border: 1px solid rgba(255,255,255,.08);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  color: #e9e9ee;
}
.cbsx-cell.cbsx-empty { background: transparent; border-color: transparent; }
.cbsx-cell.cbsx-innocent { background: #2c6b45; border-color: #3f8a5c; }
.cbsx-cell.cbsx-criminal { background: #7c2638; border-color: #a03850; }
.cbsx-name {
  font-size: 8px;
  font-weight: 700;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  padding: 0 2px;
}
.cbsx-tri {
  position: absolute;
  width: 9px;
  height: 9px;
  background: var(--c);
}
.cbsx-tri.cbsx-t0 { top: 0; right: 0; clip-path: polygon(0 0, 100% 0, 100% 100%); }
.cbsx-tri.cbsx-t1 { bottom: 0; right: 0; clip-path: polygon(100% 0, 100% 100%, 0 100%); }
.cbsx-tri.cbsx-tx { bottom: 0; left: 0; clip-path: polygon(0 0, 0 100%, 100% 100%); }
:root.left-handed .cbsx-tri.cbsx-t0 { right: auto; left: 0; clip-path: polygon(0 0, 100% 0, 0 100%); }
:root.left-handed .cbsx-tri.cbsx-t1 { right: auto; left: 0; clip-path: polygon(0 0, 0 100%, 100% 100%); }
:root.left-handed .cbsx-tri.cbsx-tx { left: auto; right: 0; clip-path: polygon(100% 0, 100% 100%, 0 100%); }
.cbsx-mstar {
  position: absolute;
  top: 0;
  left: 1px;
  font-size: 9px;
  line-height: 1;
  color: var(--c);
  text-shadow: 0 0 1px #000, 0 0 1px #000;
}
:root.left-handed .cbsx-mstar { left: auto; right: 1px; }

/* large version in the viewer */
.cbsx-mini.cbsx-large { --cell-w: 116px; --cell-h: 112px; gap: 6px; }
.cbsx-large .cbsx-cell { border-radius: 8px; justify-content: flex-start; padding-top: 16px; }
.cbsx-large .cbsx-name { font-size: 15px; }
.cbsx-large .cbsx-coord { position: absolute; top: 3px; left: 6px; font-size: 10px; color: #b3b3c2; }
.cbsx-large .cbsx-face { font-size: 18px; line-height: 1.1; }
.cbsx-large .cbsx-prof { font-size: 11px; color: #d2d2dc; }
.cbsx-large .cbsx-hint {
  font-size: 9.5px;
  line-height: 1.15;
  padding: 2px 6px 0;
  color: #f0f0f4;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
}
.cbsx-large .cbsx-tri { width: 26px; height: 26px; }
.cbsx-large .cbsx-mstar { font-size: 18px; left: 5px; top: 15px; }
:root.left-handed .cbsx-large .cbsx-mstar { left: auto; right: 5px; }

/* ---------- viewer modal ---------- */
.cbsx-modal {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  background: rgba(10,10,14,.72);
  display: flex;
  align-items: center;
  justify-content: center;
}
.cbsx-mbox {
  background: #24242c;
  border: 1px solid #4c4c5a;
  border-radius: 14px;
  padding: 14px;
  max-height: 96vh;
  overflow: auto;
  box-shadow: 0 16px 50px rgba(0,0,0,.6);
}
.cbsx-mtitle { display: flex; flex-direction: column; margin-bottom: 10px; }
.cbsx-mtitle b { font-size: 16px; }
.cbsx-mtitle span { color: #a9a9b8; font-size: 12px; }
.cbsx-mbtns { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
@media (max-height: 760px) {
  .cbsx-mini.cbsx-large { --cell-w: 100px; --cell-h: 92px; }
  .cbsx-large .cbsx-hint { -webkit-line-clamp: 3; }
}
`;
  const styleEl = document.createElement('style');
  styleEl.id = 'cbsx-style';
  styleEl.textContent = CSS;
  (document.head || document.documentElement).appendChild(styleEl);

  // ------------------------------------------------------------------ storage
  // Userscript manager storage (GM.* or GM_*), or the site's localStorage when neither is granted.
  const gm4 = typeof GM !== 'undefined' && GM && typeof GM.getValue === 'function';
  const gm3 = typeof GM_getValue === 'function';
  const LS = 'cbsx:';
  const store = {
    async get(k) {
      try {
        if (gm4) return await GM.getValue(k);
        if (gm3) return GM_getValue(k);
        const raw = localStorage.getItem(LS + k);
        return raw == null ? undefined : JSON.parse(raw);
      } catch (e) {
        console.warn('[CbS Snapshots] storage read failed', e);
        return undefined;
      }
    },
    async set(k, v) {
      try {
        // Stored as plain JSON-compatible data so every manager can keep it.
        const plain = JSON.parse(JSON.stringify(v));
        if (gm4) await GM.setValue(k, plain);
        else if (gm3) GM_setValue(k, plain);
        else localStorage.setItem(LS + k, JSON.stringify(plain));
      } catch (e) {
        console.warn('[CbS Snapshots] storage write failed', e);
      }
    },
    async keys() {
      try {
        if (gm4 && typeof GM.listValues === 'function') return await GM.listValues();
        if (gm3 && typeof GM_listValues === 'function') return GM_listValues();
        return Object.keys(localStorage).filter((k) => k.startsWith(LS)).map((k) => k.slice(LS.length));
      } catch {
        return [];
      }
    },
    async remove(k) {
      try {
        if (gm4 && typeof GM.deleteValue === 'function') await GM.deleteValue(k);
        else if (gm3 && typeof GM_deleteValue === 'function') GM_deleteValue(k);
        else localStorage.removeItem(LS + k);
      } catch {}
    },
  };
  const PUZZLE_PREFIX = 'p:';
  const SETTINGS_KEY = 'settings';
  const MAX_PUZZLES = 120;

  // ------------------------------------------------------------------ colours
  // Colour keys: "t1".."t6" are the game's own tag colours, "x0".."x15" are ours.
  const TAG_FALLBACK = [null, '#f7d81c', '#ff3b30', '#32d74b', '#ff9500', '#ff2bd6', '#2fd8ff'];
  const TAG_NAMES = ['none', 'yellow', 'red', 'green', 'orange', 'magenta', 'cyan'];
  const EXTRA = [
    ['#ffe14d', 'yellow'],
    ['#ff9f1a', 'orange'],
    ['#ff4040', 'red'],
    ['#ff8fc7', 'pink'],
    ['#e040fb', 'magenta'],
    ['#9c6bff', 'purple'],
    ['#3f6fff', 'blue'],
    ['#6ccfff', 'sky'],
    ['#22e5e5', 'cyan'],
    ['#0fa898', 'teal'],
    ['#3ddc5a', 'green'],
    ['#c6f432', 'lime'],
    ['#a0703c', 'brown'],
    ['#e8d3a8', 'beige'],
    ['#f5f5f5', 'white'],
    ['#8a909a', 'gray'],
    ['#1a28ff', 'dark blue'],
  ];
  // What the corners offer. The first six look like the game's own tag colours. The other EXTRA
  // colours stay defined so that marks made with older versions still show.
  const GAME_COLOURS = ['t1', 't2', 't3', 't4', 't5', 't6'];
  const CORNER_PALETTE = [...GAME_COLOURS, 'x16', 'x3', 'x5', 'x12'];
  const NO_COLOUR = '#f5f5f5'; // a ★ on a card that has no marker yet
  const colorCss = (k) => {
    if (!k) return 'transparent';
    const n = Number(k.slice(1));
    return k[0] === 't' ? `var(--tag-color-${n}, ${TAG_FALLBACK[n]})` : EXTRA[n]?.[0] || '#fff';
  };
  const colorName = (k) => (!k ? 'none' : k[0] === 't' ? TAG_NAMES[Number(k.slice(1))] : EXTRA[Number(k.slice(1))]?.[1]);

  // ------------------------------------------------------------------ helpers
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const clone = (o) => JSON.parse(JSON.stringify(o ?? null));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const leftHanded = () => document.documentElement.classList.contains('left-handed');
  // Corners: "top" and "bottom" are the game's two tag corners, "free" is the one the game leaves empty.
  const CORNERS = ['top', 'bottom', 'free'];
  const cornerName = (w) =>
    leftHanded() ? { top: 'top-left', bottom: 'bottom-left', free: 'bottom-right' }[w] : { top: 'top-right', bottom: 'bottom-right', free: 'bottom-left' }[w];
  const cornerArrow = (w) => (leftHanded() ? { top: '↖', bottom: '↙', free: '↘' }[w] : { top: '↗', bottom: '↘', free: '↙' }[w]);
  const tagIdx = { top: 0, bottom: 1 };
  // The colour shown in a corner: the script's own colour there, else the game's tag.
  const effective = (card, corners, w) =>
    corners?.[w] || (w !== 'free' && card.tags[tagIdx[w]] ? 't' + card.tags[tagIdx[w]] : null);
  // Corners of a snapshot or stored puzzle; older versions kept only the free corner, as "marks".
  const cornersOf = (o) => {
    if (o?.corners) return clone(o.corners);
    const out = {};
    for (const [coord, k] of Object.entries(o?.marks || {})) out[coord] = { free: k };
    return out;
  };
  // Stars of a snapshot or stored puzzle, as {coord: {k, w, fixed}}: k is the star's colour (null
  // until the card has a marker), w the corner it follows. Older versions kept a chosen colour: [k].
  const originsOf = (o) => {
    const out = {};
    for (const [coord, v] of Object.entries(clone(o?.origins) || {}))
      if (!Array.isArray(v)) out[coord] = v;
      else if (v.length) out[coord] = { k: v[0], w: null, fixed: true };
    return out;
  };
  const starCss = (o) => (o.k ? colorCss(o.k) : NO_COLOUR);
  const hash = (s) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(36);
  };
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const isOurs = (n) => n instanceof Element && !!n.closest('[data-cbsx]');

  // ------------------------------------------------------------------ reading the board
  const TAG_RE = /--tag-color:\s*var\(--tag-color-(\d+)\)/;
  const tagIndex = (el) => {
    const m = el ? TAG_RE.exec(el.getAttribute('style') || '') : null;
    return m ? Number(m[1]) : 0;
  };

  function readBoard() {
    const grid = document.getElementById('grid');
    if (!grid) return null;
    let els = [...grid.querySelectorAll('.card-container > .card')];
    if (!els.length) els = [...grid.querySelectorAll('.card')];
    if (!els.length) return null;
    const cards = els.map((el, idx) => {
      const text = (sel) => (el.querySelector(sel)?.textContent || '').trim();
      let coord = text('.coord');
      if (!/^[A-Z]\d+$/.test(coord)) coord = String.fromCharCode(65 + (idx % 4)) + (Math.floor(idx / 4) + 1);
      const flipped = el.classList.contains('flipped');
      let status = null;
      if (flipped) {
        if (el.classList.contains('criminal') || el.querySelector('.card-back.criminal')) status = 'criminal';
        else if (el.classList.contains('innocent') || el.querySelector('.card-back.innocent')) status = 'innocent';
      }
      const tagEls = el.querySelectorAll('.tag');
      return {
        el,
        container: el.closest('.card-container') || el.parentElement,
        coord,
        name: cap(text('h3.name') || text('.name')),
        profession: text('.profession'),
        face: text('.face'),
        status,
        tags: [tagIndex(tagEls[0]), tagIndex(tagEls[1])],
        hint: flipped ? text('.hint:not(.flavour)') || text('.hint') : '',
      };
    });
    if (!cards.some((c) => c.name)) return null; // not rendered yet
    const cols = Math.max(...cards.map((c) => c.coord.charCodeAt(0) - 64));
    const rows = Math.max(...cards.map((c) => Number(c.coord.slice(1))));
    return {
      grid,
      cards,
      cols,
      rows,
      // Same people in the same seats = same puzzle, whatever URL it came from.
      key: hash(cards.map((c) => `${c.coord}:${c.name}/${c.profession}`).join('|')),
    };
  }

  // ------------------------------------------------------------------ state
  let board = null;
  let key = null;
  let loadingKey = null;
  // data: { corners: {coord: {top, bottom, free, order}}, origins: {coord: {k, w, fixed}}, snapshots: [], updatedAt }
  // corners hold the script's own markers, order the sequence they were placed in (for the ★ colour).
  let data = null;
  let seen = {}; // coord -> { tags, flipped } as last read, to notice the game's own changes
  let settings = { lastColour: 't1', restoreTags: true, collapsed: false, pos: null };
  let restoring = null; // { stop: boolean }
  let undoSnap = null;
  let panelEl = null;
  let menuEl = null;
  let modalEl = null;
  let showSettings = false;

  const save = () => {
    if (!data || !key) return;
    data.updatedAt = Date.now();
    store.set(PUZZLE_PREFIX + key, data);
  };
  const saveSettings = () => store.set(SETTINGS_KEY, settings);

  async function loadData(k) {
    loadingKey = k;
    const stored = await store.get(PUZZLE_PREFIX + k);
    if (loadingKey !== k) return;
    data = Object.assign({ origins: {}, snapshots: [] }, stored || {});
    data.corners = cornersOf(data);
    data.origins = originsOf(data);
    delete data.marks;
    undoSnap = null;
    seen = {};
    reconcile();
    renderOverlays();
    renderPanel();
    prune(k);
  }

  async function prune(current) {
    const keys = (await store.keys()).filter((k) => k.startsWith(PUZZLE_PREFIX) && k !== PUZZLE_PREFIX + current);
    if (keys.length < MAX_PUZZLES) return;
    const dated = await Promise.all(keys.map(async (k) => [k, (await store.get(k))?.updatedAt || 0]));
    dated.sort((a, b) => b[1] - a[1]);
    for (const [k] of dated.slice(MAX_PUZZLES - 1)) await store.remove(k);
  }

  // ------------------------------------------------------------------ sync loop
  let syncQueued = false;
  function queueSync() {
    if (syncQueued) return;
    syncQueued = true;
    setTimeout(() => {
      syncQueued = false;
      sync();
    }, 60);
  }

  function sync() {
    board = readBoard();
    if (!board) {
      if (panelEl) panelEl.hidden = true;
      return;
    }
    ensurePanel();
    panelEl.hidden = false;
    if (board.key !== key) {
      key = board.key;
      data = null;
      closeMenu();
      closeModal();
      loadData(key);
      return;
    }
    if (data) {
      reconcile();
      renderOverlays();
    }
  }

  // Keep the script's colours on the game's corners in step with the game:
  // - tagging a corner in the game itself (its right-click or corner click) replaces the script's colour there;
  // - revealing a card clears its game corners, as the game does with its own tags unless its
  //   "clear tags" preference is off.
  const gameClearsOnReveal = () => {
    try {
      return JSON.parse(localStorage.getItem('preferences') || '{}').autoClearTags !== false;
    } catch {
      return true;
    }
  };
  function reconcile() {
    if (!board || !data) return;
    let changed = false;
    for (const c of board.cards) {
      const prev = seen[c.coord];
      seen[c.coord] = { tags: [...c.tags], flipped: !!c.status };
      if (!prev || restoring) continue;
      const revealed = !prev.flipped && !!c.status;
      const star = data.origins[c.coord];
      if (revealed && star?.k && !star.fixed) {
        star.fixed = true; // the card's markers go now; the star keeps its colour
        changed = true;
      }
      const corners = data.corners[c.coord];
      if (!corners) continue;
      for (const w of ['top', 'bottom']) {
        const now = c.tags[tagIdx[w]];
        if (corners[w] && now && !pendingTags.has(c.coord + ':' + w) && now !== prev.tags[tagIdx[w]]) {
          delete corners[w];
          changed = true;
        }
      }
      if (revealed && (corners.top || corners.bottom) && gameClearsOnReveal()) {
        delete corners.top;
        delete corners.bottom;
        changed = true;
      }
    }
    if (changed) {
      tidyCorners();
      save();
    }
  }
  const tidyCorners = () => {
    for (const [coord, v] of Object.entries(data.corners)) if (!v || !CORNERS.some((w) => v[w])) delete data.corners[coord];
  };

  // ------------------------------------------------------------------ overlays on the live board
  function renderOverlays() {
    if (!board || !data) return;
    renderClearButtons();
    const lh = leftHanded();
    for (const c of board.cards) {
      const host = c.container;
      if (!host) continue;
      let ov = host.querySelector(':scope > .cbsx-ov');
      let corners = data.corners[c.coord] || {};
      if (press?.el && press.k != null && press.card.coord === c.coord) corners = { ...corners, [press.corner]: press.k };
      const shown = CORNERS.filter((w) => corners[w]);
      const star = data.origins[c.coord];
      if (!shown.length && !star) {
        ov?.remove();
        continue;
      }
      if (!ov) {
        ov = document.createElement('div');
        ov.className = 'cbsx-ov';
        ov.dataset.cbsx = '';
        host.appendChild(ov);
      }
      // The card's inner (padding) box, where the game draws its tags.
      const geo =
        c.el.offsetParent === host
          ? [c.el.offsetLeft + c.el.clientLeft, c.el.offsetTop + c.el.clientTop, c.el.clientWidth, c.el.clientHeight]
          : [0, 0, host.clientWidth, host.clientHeight];
      const radius = Math.max(0, (parseFloat(getComputedStyle(c.el).borderTopLeftRadius) || 8) - c.el.clientLeft) + 'px';
      const sig = [geo.join(','), radius, JSON.stringify(corners), star ? starCss(star) : '', lh].join(';');
      if (ov.dataset.sig === sig) continue;
      ov.dataset.sig = sig;
      Object.assign(ov.style, {
        left: geo[0] + 'px',
        top: geo[1] + 'px',
        width: geo[2] + 'px',
        height: geo[3] + 'px',
        borderRadius: radius,
      });
      ov.innerHTML =
        shown.map((w) => `<div class="cbsx-corner cbsx-c-${w}" style="${cornerStyle(corners[w])}"></div>`).join('') +
        (star ? `<div class="cbsx-star" style="--c:${starCss(star)}">★</div>` : '');
    }
  }

  // Game colours also get the game's accessibility pattern, when the chosen theme has one.
  const cornerStyle = (k) => {
    const n = k[0] === 't' ? k.slice(1) : null;
    return `--c:${colorCss(k)}` + (n ? `;background-image:var(--tag-pattern-${n});background-size:var(--tag-pattern-size-${n})` : '');
  };

  // ------------------------------------------------------------------ snapshots
  function makeSnapshot(name, auto) {
    const b = readBoard() || board;
    return {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name,
      auto: !!auto,
      at: Date.now(),
      cols: b.cols,
      rows: b.rows,
      cards: b.cards.map((c) => ({
        coord: c.coord,
        name: c.name,
        profession: c.profession,
        face: c.face,
        status: c.status,
        tags: [...c.tags],
        hint: c.hint,
      })),
      corners: clone(data.corners),
      origins: clone(data.origins),
    };
  }

  function takeSnapshot(name, auto) {
    if (!data || !board) return null;
    const known = board.cards.filter((c) => c.status).length;
    const snap = makeSnapshot(name || `Snapshot ${data.snapshots.length + 1} · ${known} known`, auto);
    data.snapshots.unshift(snap);
    save();
    renderPanel();
    flash(`Saved “${snap.name}”`);
    return snap;
  }

  const stats = (s) => ({
    innocent: s.cards.filter((c) => c.status === 'innocent').length,
    criminal: s.cards.filter((c) => c.status === 'criminal').length,
    corners: (() => {
      const corners = cornersOf(s);
      return s.cards.reduce((n, c) => n + CORNERS.filter((w) => effective(c, corners[c.coord], w)).length, 0);
    })(),
    origins: Object.keys(originsOf(s)).length,
  });

  // ---- setting the game's own corner tags
  // Replays the player's gesture: press and hold on the top or bottom half of the card (the game
  // opens its colour picker after 250 ms), move 35 px per colour, release. The events reuse the real
  // mouse's pointer id, so the game's setPointerCapture call works without touching page code.
  const HOLD_MS = 300;
  const STEP_PX = 35;
  let mousePointerId = null;
  const notePointer = (e) => {
    if (e.isTrusted && e.pointerType === 'mouse') mousePointerId = e.pointerId;
  };
  window.addEventListener('pointerdown', notePointer, true);
  window.addEventListener('pointermove', notePointer, true);
  const mouseId = () => mousePointerId ?? (/firefox/i.test(navigator.userAgent) ? 0 : 1);

  async function setGameTag(coord, corner, color) {
    const card = readBoard()?.cards.find((c) => c.coord === coord)?.el;
    if (!card) return false;
    const r = card.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height * (corner === 0 ? 0.25 : 0.75);
    const id = mouseId();
    const ev = (type, cy, buttons) =>
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: id,
        pointerType: 'mouse',
        isPrimary: true,
        button: type === 'pointermove' ? -1 : 0,
        buttons,
        clientX: x,
        clientY: cy,
      });
    const findPicker = () =>
      card.parentElement?.querySelector(".color-picker input[type='range']") || document.querySelector(".color-picker input[type='range']");
    let released = false;
    try {
      card.dispatchEvent(ev('pointerdown', y, 1));
      let picker = null;
      for (let i = 0; i < 16 && !picker; i++) {
        await sleep(i === 0 ? HOLD_MS : 25);
        picker = findPicker();
      }
      if (!picker) return false;
      const targetY = y + (color - Number(picker.value || 0)) * STEP_PX;
      card.dispatchEvent(ev('pointermove', targetY, 1));
      await sleep(30);
      window.dispatchEvent(ev('pointerup', targetY, 0));
      released = true;
      return true;
    } finally {
      if (!released) window.dispatchEvent(ev('pointercancel', y, 0));
    }
  }

  const tagDiffs = (snap) => {
    const want = Object.fromEntries(snap.cards.map((c) => [c.coord, c.tags]));
    const out = [];
    for (const c of readBoard()?.cards || []) {
      const w = want[c.coord];
      if (!w) continue;
      for (const corner of [0, 1]) if ((c.tags[corner] || 0) !== (w[corner] || 0)) out.push({ coord: c.coord, corner, color: w[corner] || 0 });
    }
    return out;
  };

  async function restoreSnapshot(snap, { isUndo = false } = {}) {
    if (restoring || !data) return;
    await gestures;
    if (!isUndo) undoSnap = makeSnapshot('Before restore', true);
    data.corners = cornersOf(snap);
    data.origins = originsOf(snap);
    save();
    renderOverlays();
    closeModal();

    let failed = [];
    if (settings.restoreTags) {
      restoring = { stop: false };
      renderPanel();
      for (let pass = 0; pass < 2 && !restoring.stop; pass++) {
        const todo = tagDiffs(snap);
        if (!todo.length) break;
        for (let i = 0; i < todo.length && !restoring.stop; i++) {
          setStatus(`Setting the game's corner tags… ${i + 1}/${todo.length}`, false, [{ act: 'stop', label: 'Stop' }]);
          await setGameTag(todo[i].coord, todo[i].corner, todo[i].color);
          await sleep(80);
        }
      }
      const stopped = restoring.stop;
      restoring = null;
      seen = {};
      board = readBoard() || board;
      reconcile();
      failed = tagDiffs(snap);
      if (stopped) {
        setStatus('Stopped. Some of the game\u2019s corner tags were not restored.', true, undoAction(isUndo));
        renderPanel();
        return;
      }
    }
    renderPanel();
    if (failed.length) {
      const list = failed.map((f) => `${f.coord} ${f.corner ? 'bottom' : 'top'} → ${TAG_NAMES[f.color]}`).join(', ');
      setStatus(`Restored, except these game corners (set them by hand): ${list}`, true, undoAction(isUndo));
    } else {
      setStatus(isUndo ? 'Undone.' : `Restored “${snap.name}”.`, true, undoAction(isUndo));
    }
  }
  const undoAction = (isUndo) => (!isUndo && undoSnap ? [{ act: 'undo', label: '↶ Undo' }] : []);

  // ------------------------------------------------------------------ mini board (snapshot view)
  function boardHTML(snap, large) {
    const byCoord = Object.fromEntries(snap.cards.map((c) => [c.coord, c]));
    const allCorners = cornersOf(snap);
    const stars = originsOf(snap);
    let cells = '';
    for (let r = 1; r <= snap.rows; r++) {
      for (let ci = 0; ci < snap.cols; ci++) {
        const coord = String.fromCharCode(65 + ci) + r;
        const c = byCoord[coord];
        if (!c) {
          cells += '<div class="cbsx-cell cbsx-empty"></div>';
          continue;
        }
        const corners = allCorners[coord];
        const [top, bottom, free] = CORNERS.map((w) => effective(c, corners, w));
        const star = stars[coord];
        const tip = [
          `${coord} ${c.name} (${c.profession})`,
          c.status ? c.status : 'unknown',
          top ? `${cornerName('top')}: ${colorName(top)}` : '',
          bottom ? `${cornerName('bottom')}: ${colorName(bottom)}` : '',
          free ? `${cornerName('free')}: ${colorName(free)}` : '',
          star ? `★ speculation start${star.k ? ': ' + colorName(star.k) : ''}` : '',
          c.hint ? `“${c.hint}”` : '',
        ]
          .filter(Boolean)
          .join('\n');
        cells +=
          `<div class="cbsx-cell${c.status ? ' cbsx-' + c.status : ''}" title="${esc(tip)}">` +
          (large ? `<span class="cbsx-coord">${coord}</span><span class="cbsx-face">${esc(c.face)}</span>` : '') +
          `<span class="cbsx-name">${esc(c.name)}</span>` +
          (large ? `<span class="cbsx-prof">${esc(c.profession)}</span>` : '') +
          (large && c.hint ? `<span class="cbsx-hint">${esc(c.hint)}</span>` : '') +
          (top ? `<i class="cbsx-tri cbsx-t0" style="--c:${colorCss(top)}"></i>` : '') +
          (bottom ? `<i class="cbsx-tri cbsx-t1" style="--c:${colorCss(bottom)}"></i>` : '') +
          (free ? `<i class="cbsx-tri cbsx-tx" style="--c:${colorCss(free)}"></i>` : '') +
          (star ? `<i class="cbsx-mstar" style="--c:${starCss(star)}">★</i>` : '') +
          '</div>';
      }
    }
    return `<div class="cbsx-mini${large ? ' cbsx-large' : ''}" style="--cols:${snap.cols}">${cells}</div>`;
  }

  // ------------------------------------------------------------------ card menu
  const swatch = (attrs, k, on) =>
    `<button class="cbsx-swatch${on ? ' cbsx-on' : ''}${k ? '' : ' cbsx-none'}" ${attrs} data-k="${k}" title="${esc(
      colorName(k),
    )}" style="--c:${colorCss(k)}"></button>`;

  function openMenu(card, x, y) {
    closeMenu();
    if (!data) return;
    if (restoring) {
      flash('Wait until the restore has finished');
      return;
    }
    const corners = data.corners[card.coord] || {};
    const star = data.origins[card.coord];
    const cornerSection = (w) => {
      const cur = effective(card, corners, w) || '';
      return `<div class="cbsx-msec" data-sec="${w}">
          <div class="cbsx-ml">${cornerArrow(w)} ${cornerName(w)} corner</div>
          <div class="cbsx-sw">${['', ...CORNER_PALETTE].map((k) => swatch(`data-act="corner" data-w="${w}"`, k, k === cur)).join('')}</div>
        </div>`;
    };
    const starSection = `<div class="cbsx-msec" data-sec="star">
        <div class="cbsx-ml">★ Speculation starter</div>
        <div class="cbsx-mhint">in the colour of the first marker</div>
        <div class="cbsx-sw">${swatch('data-act="origin"', '', !star)}<button class="cbsx-swatch cbsx-starsw${star ? ' cbsx-on' : ''}" data-act="origin" data-k="star" title="star" style="--c:${starCss(star || { k: firstMarker(card)?.k })}">★</button></div>
      </div>`;
    // Each section sits where its corner is on the card.
    const cells = leftHanded()
      ? [cornerSection('top'), starSection, cornerSection('bottom'), cornerSection('free')]
      : [starSection, cornerSection('top'), cornerSection('free'), cornerSection('bottom')];
    menuEl = document.createElement('div');
    menuEl.className = 'cbsx-menu cbsx-ui';
    menuEl.dataset.cbsx = '';
    menuEl.dataset.coord = card.coord;
    menuEl.innerHTML = `
      <div class="cbsx-mh"><b>${esc(card.name || card.coord)}</b><span>${esc(card.profession)} · ${card.coord}</span></div>
      <div class="cbsx-mgrid">${cells.join('')}</div>
      <div class="cbsx-mf"><button data-act="clear-card">Clear this card</button><button data-act="snap">📸 Snapshot</button></div>`;
    document.body.appendChild(menuEl);
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.max(4, Math.min(x + 6, innerWidth - r.width - 4)) + 'px';
    menuEl.style.top = Math.max(4, Math.min(y + 6, innerHeight - r.height - 4)) + 'px';
    menuEl.addEventListener('click', onMenuClick);
  }

  function closeMenu() {
    menuEl?.remove();
    menuEl = null;
  }

  // Changes to the game's own tags run one at a time, each replaying the hold-and-drag gesture.
  let gestures = Promise.resolve();
  const pendingTags = new Set(); // "A1:top" while the script is changing that tag
  const queueGameTag = (coord, w, n) => {
    const id = coord + ':' + w;
    pendingTags.add(id);
    gestures = gestures
      .then(async () => {
        // A press by the player can cut the gesture short, so look at the result and try again.
        for (let i = 0; i < 4; i++) {
          const card = readBoard()?.cards.find((c) => c.coord === coord);
          if (!card || card.tags[tagIdx[w]] === n) return;
          await setGameTag(coord, tagIdx[w], n);
          await sleep(80);
        }
        setStatus(`Could not clear the game's own ${cornerName(w)} tag on ${coord}; clear it by hand.`, true);
      })
      .catch(() => {})
      .then(() => {
        const now = readBoard()?.cards.find((c) => c.coord === coord);
        if (now && seen[coord]) seen[coord].tags = [...now.tags];
        pendingTags.delete(id);
      });
  };

  // Puts colour k (or nothing) in corner w of a card, as the script's own marker. A tag the game has
  // on that corner is taken off, so the two never overlap.
  function setCorner(card, w, k) {
    const corners = (data.corners[card.coord] ||= {});
    const order = (corners.order || []).filter((o) => o !== w && corners[o]);
    if (k) {
      corners.order = corners[w] && corners.order ? corners.order : [...order, w];
      corners[w] = k;
      settings.lastColour = k;
      saveSettings();
    } else {
      delete corners[w];
      corners.order = order;
    }
    if (w !== 'free' && card.tags[tagIdx[w]]) queueGameTag(card.coord, w, 0);
    tidyCorners();
    settleStar(card, w);
  }

  // The marker placed first on a card, as {w, k}. skip: a corner whose game tag is on its way out.
  function firstMarker(card, skip) {
    const corners = data.corners[card.coord] || {};
    const w = (corners.order || []).find((o) => corners[o]) || CORNERS.find((o) => corners[o]);
    if (w) return { w, k: corners[w] };
    const g = ['top', 'bottom'].find((o) => o !== skip && card.tags[tagIdx[o]]);
    return g ? { w: g, k: 't' + card.tags[tagIdx[g]] } : null;
  }

  // Keeps a card's ★ in the colour of the marker it follows, or finds it the first marker to follow.
  // With no marker left it keeps the colour it had.
  function settleStar(card, changedCorner) {
    const star = data.origins[card.coord];
    if (!star || star.fixed) return;
    const own = star.w && data.corners[card.coord]?.[star.w];
    const m = own ? { w: star.w, k: own } : firstMarker(card, changedCorner);
    star.w = m?.w || null;
    if (m) star.k = m.k;
  }

  function placeStar(card) {
    data.origins[card.coord] = { k: null, w: null };
    settleStar(card);
  }

  function onMenuClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || !data) return;
    const coord = menuEl.dataset.coord;
    const card = board?.cards.find((c) => c.coord === coord);
    if (!card) return;
    const k = btn.dataset.k;
    switch (btn.dataset.act) {
      case 'corner':
        setCorner(card, btn.dataset.w, k);
        break;
      case 'origin':
        if (!k) delete data.origins[coord];
        else if (!data.origins[coord]) placeStar(card);
        break;
      case 'clear-card':
        delete data.origins[coord];
        for (const w of CORNERS) setCorner(card, w, '');
        break;
      case 'snap':
        takeSnapshot();
        break;
      default:
        return;
    }
    save();
    renderOverlays();
    renderPanel();
    closeMenu();
  }

  // ------------------------------------------------------------------ clearing a corner on every card
  // The game shows one "Clear tags" button, or two in .clear-buttons once a bottom tag is set.
  const gameClear = () =>
    document.querySelector('.clear-buttons') ||
    [...document.querySelectorAll('.bottom button, .row button')].find((b) => !isOurs(b) && /^clear tags$/i.test(b.textContent.trim())) ||
    null;
  // Order on screen, like the corners of a card.
  const cornerOrder = () => (leftHanded() ? ['top', 'star', 'bottom', 'free'] : ['star', 'top', 'free', 'bottom']);
  const placeName = (w) => (w === 'star' ? '★' : `${cornerName(w)} corner`);

  let clearEl = null;
  function renderClearButtons() {
    const game = gameClear();
    if (!game) {
      clearEl?.remove();
      clearEl = null;
    } else {
      game.dataset.cbsxhide = '';
      if (!clearEl) {
        clearEl = document.createElement('div');
        clearEl.className = 'cbsx-clear';
        clearEl.dataset.cbsx = '';
        clearEl.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (b && !b.disabled) clearEverywhere(b.dataset.w);
        });
      }
      if (clearEl.nextSibling !== game) game.before(clearEl);
      const used = (w) => (w === 'star' ? Object.keys(data.origins).length > 0 : board.cards.some((c) => effective(c, data.corners[c.coord], w)));
      const html = cornerOrder()
        .map((w) => `<button type="button" data-w="${w}" title="Clear the ${placeName(w)} of every card"${used(w) ? '' : ' disabled'}>Clear</button>`)
        .join('');
      if (clearEl.dataset.html !== html) {
        clearEl.dataset.html = html;
        clearEl.innerHTML = html;
      }
    }
    // The panel has the same buttons only when there is no place for them under the board.
    const row = panelEl?.querySelector('.cbsx-clears');
    if (row) row.hidden = !!clearEl;
  }

  // Clears a corner (or the ★) of every card: the script's markers and the game's tags.
  function clearEverywhere(w) {
    if (!data) return;
    if (restoring) {
      flash('Wait until the restore has finished');
      return;
    }
    board = readBoard() || board;
    undoSnap = makeSnapshot('Before clearing', true);
    if (w === 'star') data.origins = {};
    else {
      for (const v of Object.values(data.corners)) delete v[w];
      tidyCorners();
      const tagged = w === 'free' ? [] : board.cards.filter((c) => c.tags[tagIdx[w]]);
      if (tagged.length) {
        // The single button clears both corners, but is only there when no bottom tag is set.
        const game = gameClear();
        const btn = game?.matches('button') ? game : game?.querySelectorAll('button')[tagIdx[w]];
        if (btn && !btn.disabled) btn.click();
        else for (const c of tagged) queueGameTag(c.coord, w, 0);
      }
    }
    save();
    renderOverlays();
    renderPanel();
    setStatus(`Cleared the ${placeName(w)} of every card.`, true, undoAction(false));
  }

  // ------------------------------------------------------------------ floating panel
  function ensurePanel() {
    if (panelEl?.isConnected) return;
    panelEl = document.createElement('div');
    panelEl.className = 'cbsx-panel cbsx-ui';
    panelEl.dataset.cbsx = '';
    panelEl.innerHTML = `
      <div class="cbsx-ph" title="Drag to move">
        <span class="cbsx-title">📸 Board snapshots</span>
        <button data-act="settings" title="Settings">⚙</button>
        <button data-act="collapse" class="cbsx-collapse" title="Collapse">–</button>
      </div>
      <div class="cbsx-pb">
        <div class="cbsx-row">
          <button data-act="snap" class="cbsx-primary" title="Alt+S">📸 Snapshot</button>
        </div>
        <div class="cbsx-row cbsx-clears"></div>
        <div class="cbsx-status" hidden></div>
        <div class="cbsx-settings" hidden>
          <label><input type="checkbox" data-set="restoreTags"> Restore also puts back tags made with the game itself</label>
        </div>
        <div class="cbsx-list"></div>
        <div class="cbsx-help"><b>Hold a corner</b> of a card to colour it: move up or down to a colour and let go. <b>Hold the ★ corner</b> to mark a speculation starter; hold it again for a snapshot. <b>Alt+click</b> a card for the full menu.</div>
      </div>`;
    document.body.appendChild(panelEl);
    panelEl.addEventListener('click', onPanelClick);
    panelEl.addEventListener('change', onPanelChange);
    panelEl.querySelector('.cbsx-ph').addEventListener('pointerdown', startDrag);
    applyPanelPos();
    renderPanel();
  }

  function renderPanel() {
    if (!panelEl) return;
    panelEl.classList.toggle('cbsx-collapsed', !!settings.collapsed);
    panelEl.querySelector('.cbsx-collapse').textContent = settings.collapsed ? '+' : '–';
    panelEl.querySelector('.cbsx-clears').innerHTML =
      '<span>Clear all</span>' +
      cornerOrder()
        .map((w) =>
          w === 'star'
            ? '<button data-act="clear-marks" data-w="star" title="Remove the ★ from every card">★</button>'
            : `<button data-act="clear-marks" data-w="${w}" title="Clear the ${cornerName(w)} corner of every card">${cornerArrow(w)}</button>`,
        )
        .join('');
    panelEl.querySelector('.cbsx-clears').hidden = !!clearEl;
    panelEl.querySelector('.cbsx-settings').hidden = !showSettings;
    for (const box of panelEl.querySelectorAll('[data-set]')) box.checked = !!settings[box.dataset.set];
    for (const b of panelEl.querySelectorAll('.cbsx-row button')) b.disabled = !data || !!restoring;
    const list = panelEl.querySelector('.cbsx-list');
    if (!data) {
      list.innerHTML = '<div class="cbsx-empty-list">Loading…</div>';
      return;
    }
    if (!data.snapshots.length) {
      list.innerHTML = '<div class="cbsx-empty-list">No snapshots yet for this puzzle.</div>';
      return;
    }
    const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    list.innerHTML = data.snapshots
      .map((s) => {
        const st = stats(s);
        return `<div class="cbsx-item${s.auto ? ' cbsx-auto' : ''}" data-id="${s.id}">
          <div class="cbsx-thumb" data-act="view" title="Click to enlarge">${boardHTML(s, false)}</div>
          <div class="cbsx-meta">
            <input class="cbsx-name-in" data-rename value="${esc(s.name)}" spellcheck="false">
            <div class="cbsx-sub">${time(s.at)} · <span class="cbsx-g">${st.innocent} innocent</span> · <span class="cbsx-r">${st.criminal} criminal</span><br>${st.corners} corner marks · ${st.origins} ★</div>
            <div class="cbsx-btns">
              <button data-act="restore"${restoring ? ' disabled' : ''}>Restore</button>
              <button data-act="view">View</button>
              <button data-act="delete">Delete</button>
            </div>
          </div>
        </div>`;
      })
      .join('');
  }

  let statusTimer = null;
  function setStatus(text, sticky, actions = []) {
    if (!panelEl) return;
    const el = panelEl.querySelector('.cbsx-status');
    clearTimeout(statusTimer);
    el.hidden = false;
    el.innerHTML = `<span>${esc(text)}</span>${actions.map((a) => `<button data-act="${a.act}">${esc(a.label)}</button>`).join('')}${
      sticky ? '<button data-act="dismiss" title="Dismiss">✕</button>' : ''
    }`;
    if (!sticky && !actions.length) statusTimer = setTimeout(() => (el.hidden = true), 2500);
  }
  const flash = (text) => setStatus(text, false);

  const armed = new WeakMap();
  function confirmClick(btn, label) {
    const t = armed.get(btn);
    if (t && Date.now() - t < 3000) return true;
    armed.set(btn, Date.now());
    const old = btn.textContent;
    btn.textContent = label;
    setTimeout(() => {
      if (btn.isConnected && btn.textContent === label) btn.textContent = old;
    }, 3000);
    return false;
  }

  function onPanelClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const item = btn.closest('.cbsx-item');
    const snap = item && data?.snapshots.find((s) => s.id === item.dataset.id);
    switch (btn.dataset.act) {
      case 'collapse':
        settings.collapsed = !settings.collapsed;
        saveSettings();
        renderPanel();
        clampPanel();
        break;
      case 'settings':
        showSettings = !showSettings;
        renderPanel();
        break;
      case 'snap':
        takeSnapshot();
        break;
      case 'clear-marks':
        clearEverywhere(btn.dataset.w);
        break;
      case 'restore':
        if (snap) restoreSnapshot(snap);
        break;
      case 'view':
        if (snap) openModal(snap);
        break;
      case 'delete':
        if (!snap || !confirmClick(btn, 'Sure?')) return;
        data.snapshots = data.snapshots.filter((s) => s !== snap);
        save();
        renderPanel();
        break;
      case 'stop':
        if (restoring) restoring.stop = true;
        break;
      case 'undo':
        if (undoSnap) {
          const u = undoSnap;
          undoSnap = null;
          restoreSnapshot(u, { isUndo: true });
        }
        break;
      case 'dismiss':
        panelEl.querySelector('.cbsx-status').hidden = true;
        break;
    }
  }

  function onPanelChange(e) {
    const t = e.target;
    if (t.dataset.set) {
      settings[t.dataset.set] = t.checked;
      saveSettings();
    } else if (t.hasAttribute('data-rename')) {
      const snap = data?.snapshots.find((s) => s.id === t.closest('.cbsx-item')?.dataset.id);
      if (snap) {
        snap.name = t.value.trim() || snap.name;
        save();
      }
    }
  }

  // ---- dragging / position
  function applyPanelPos() {
    if (!panelEl) return;
    if (settings.pos) {
      panelEl.style.left = settings.pos.x + 'px';
      panelEl.style.top = settings.pos.y + 'px';
      panelEl.style.right = panelEl.style.bottom = 'auto';
      clampPanel();
    }
  }
  function clampPanel() {
    if (!panelEl || !settings.pos) return;
    const r = panelEl.getBoundingClientRect();
    const x = Math.max(0, Math.min(settings.pos.x, innerWidth - r.width));
    const y = Math.max(0, Math.min(settings.pos.y, innerHeight - 40));
    panelEl.style.left = x + 'px';
    panelEl.style.top = y + 'px';
  }
  function startDrag(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    const r = panelEl.getBoundingClientRect();
    const ox = e.clientX - r.left;
    const oy = e.clientY - r.top;
    const head = e.currentTarget;
    head.setPointerCapture?.(e.pointerId);
    const move = (ev) => {
      settings.pos = { x: ev.clientX - ox, y: ev.clientY - oy };
      panelEl.style.right = panelEl.style.bottom = 'auto';
      panelEl.style.left = settings.pos.x + 'px';
      panelEl.style.top = settings.pos.y + 'px';
    };
    const up = () => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
      clampPanel();
      saveSettings();
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
    e.preventDefault();
  }

  // ------------------------------------------------------------------ enlarged view
  function openModal(snap) {
    closeModal();
    const st = stats(snap);
    modalEl = document.createElement('div');
    modalEl.className = 'cbsx-modal cbsx-ui';
    modalEl.dataset.cbsx = '';
    modalEl.innerHTML = `<div class="cbsx-mbox">
        <div class="cbsx-mtitle"><b>${esc(snap.name)}</b><span>${new Date(snap.at).toLocaleString()} · ${st.innocent} innocent · ${
          st.criminal
        } criminal</span></div>
        ${boardHTML(snap, true)}
        <div class="cbsx-mbtns"><button data-act="restore" class="cbsx-primary"${restoring ? ' disabled' : ''}>Restore this snapshot</button><button data-act="close">Close</button></div>
      </div>`;
    document.body.appendChild(modalEl);
    modalEl.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'restore') restoreSnapshot(snap);
      else if (act === 'close' || e.target === modalEl) closeModal();
    });
  }
  function closeModal() {
    modalEl?.remove();
    modalEl = null;
  }

  // ------------------------------------------------------------------ input handling
  function cardFromEvent(e) {
    if (!board || !(e.target instanceof Element) || isOurs(e.target)) return null;
    if (!board.grid.contains(e.target)) return null;
    return board.cards.find((c) => c.container?.contains(e.target)) || null;
  }
  const isTrigger = (e) => e.button === 0 && e.altKey;

  // ---- press and hold on a corner
  // A short press goes to the game as usual. Just before the game's own hold (250 ms) would open its
  // tag picker, the script cancels that gesture and takes over the press with its own picker.
  const TAKE_OVER_MS = 200;
  let press = null; // { id, card, corner, timer, held, x, y, moved, k, el, touch }
  let swallowClickUntil = 0;

  // Which corner a point on the card belongs to: the card is split into four quarters.
  function cornerAt(card, x, y) {
    const b = card.el.getBoundingClientRect();
    const tagSide = x > b.left + b.width / 2 !== leftHanded();
    const upper = y < b.top + b.height / 2;
    return upper ? (tagSide ? 'top' : 'star') : tagSide ? 'bottom' : 'free';
  }

  function startPress(e, card) {
    endPress();
    press = { id: e.pointerId, card, corner: cornerAt(card, e.clientX, e.clientY), x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
    press.timer = setTimeout(takeOver, TAKE_OVER_MS);
  }

  function takeOver() {
    const p = press;
    if (!p) return;
    p.held = true;
    window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: p.id, pointerType: p.touch ? 'touch' : 'mouse' }));
    try {
      p.card.el.setPointerCapture(p.id); // the game let go of it; keeps the drag ours outside the window
    } catch {}
    document.body.classList.add('cbsx-holding');
    if (restoring) flash('Wait until the restore has finished');
    else if (p.corner === 'star') holdStar(p.card);
    else openPicker(p);
  }

  // First hold: place the ★. Hold again: snapshot of the board as it is now, star included.
  function holdStar(card) {
    const star = data.origins[card.coord];
    const who = card.name || card.coord;
    if (star) {
      takeSnapshot(`★ ${star.k ? colorName(star.k) + ' ' : ''}starts · ${who}`, true);
      return;
    }
    placeStar(card);
    save();
    renderOverlays();
    flash(`★ on ${who}. Hold it again for a snapshot.`);
  }

  // A strip like the game's, on the side of the card away from the held corner. It is level with the
  // pointer at the colour used last, so hold and let go repeats it; up and down choose another.
  function openPicker(p) {
    p.k = CORNER_PALETTE.includes(settings.lastColour) ? settings.lastColour : CORNER_PALETTE[0];
    p.box = p.card.el.getBoundingClientRect();
    const right = p.x < p.box.left + p.box.width / 2;
    p.el = document.createElement('div');
    p.el.className = 'cbsx-pick' + (right ? ' cbsx-right' : '');
    p.el.dataset.cbsx = '';
    p.el.innerHTML = ['', ...CORNER_PALETTE].map((k) => `<i data-k="${k}" style="${k ? cornerStyle(k) : ''}"></i>`).join('');
    document.body.appendChild(p.el);
    const { width, height } = p.el.getBoundingClientRect();
    const on = p.el.querySelector(`[data-k="${p.k}"]`);
    const mid = on.offsetTop + on.offsetHeight / 2;
    const x = right ? p.box.right + 3 - width : p.box.left - 3;
    const top = Math.max(4, Math.min(p.y - mid, innerHeight - height - 4));
    p.el.style.left = Math.max(4, Math.min(x, innerWidth - width - 4)) + 'px';
    p.el.style.top = top + 'px';
    p.shift = top + mid - p.y; // not 0 when the strip had to stay inside the window
    showPick(p);
  }
  function showPick(p) {
    for (const b of p.el.children) b.classList.toggle('cbsx-on', b.dataset.k === p.k);
    renderOverlays(); // previews the colour in the corner
  }
  function movePick(p, x, y) {
    if (!p.moved && Math.hypot(x - p.x, y - p.y) < 8) return;
    p.moved = true;
    const strip = p.el.getBoundingClientRect();
    // Well to the side of the card: nothing is chosen, and letting go cancels.
    if (x < Math.min(p.box.left, strip.left) - 40 || x > Math.max(p.box.right, strip.right) + 40) p.k = null;
    else {
      const at = x >= strip.left && x <= strip.right ? y : y + p.shift;
      const dist = (b) => {
        const r = b.getBoundingClientRect();
        return Math.abs(at - (r.top + r.height / 2));
      };
      p.k = [...p.el.children].reduce((a, b) => (dist(b) < dist(a) ? b : a)).dataset.k;
    }
    showPick(p);
  }

  function endPress(commit) {
    const p = press;
    if (!p) return;
    press = null;
    clearTimeout(p.timer);
    p.el?.remove();
    document.body.classList.remove('cbsx-holding');
    if (p.el) renderOverlays(); // ends the preview
    if (!commit || !p.el || p.k == null || !data) return;
    board = readBoard() || board;
    const card = board.cards.find((c) => c.coord === p.card.coord);
    if (!card) return;
    setCorner(card, p.corner, p.k);
    save();
    renderOverlays();
    renderPanel();
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      if (!e.isTrusted || !press?.held || e.pointerId !== press.id) return;
      e.stopPropagation();
      if (!press.touch && !e.buttons) endPress(); // released where the page could not see it
      else if (press.el) movePick(press, e.clientX, e.clientY);
    },
    true,
  );
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(
      type,
      (e) => {
        if (!e.isTrusted || !press || e.pointerId !== press.id) return;
        if (press.held) {
          e.stopPropagation();
          swallowClickUntil = Date.now() + 400; // the click that follows must not open the card
          if (press.el && type === 'pointerup') movePick(press, e.clientX, e.clientY);
        }
        endPress(type === 'pointerup');
      },
      true,
    );
  }
  window.addEventListener('blur', () => endPress());
  window.addEventListener('touchmove', (e) => press?.held && e.cancelable && e.preventDefault(), { capture: true, passive: false });

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (menuEl && !menuEl.contains(e.target)) closeMenu();
      if (!e.isTrusted) return; // the script's own replay of the game's gesture
      swallowClickUntil = 0;
      if (press && e.pointerId !== press.id) endPress(); // a second finger
      if (e.button !== 0) return;
      board = readBoard() || board;
      const card = cardFromEvent(e);
      if (!card) return;
      if (!isTrigger(e)) {
        if (data && board.key === key && e.isPrimary && !e.ctrlKey) startPress(e, card);
        return;
      }
      // Keep the game from starting its own press-and-hold gesture.
      e.stopPropagation();
      e.preventDefault();
      openMenu(card, e.clientX, e.clientY);
    },
    true,
  );
  for (const type of ['mousedown', 'pointerup', 'mouseup', 'click']) {
    window.addEventListener(
      type,
      (e) => {
        if ((isTrigger(e) && cardFromEvent(e)) || (type === 'click' && e.isTrusted && Date.now() < swallowClickUntil)) {
          if (type === 'click') swallowClickUntil = 0;
          e.stopPropagation();
          e.preventDefault();
        }
      },
      true,
    );
  }
  window.addEventListener(
    'contextmenu',
    (e) => {
      // Touch screens turn a long press into a right-click, which would set the game's tag.
      if (press?.touch || (e.pointerType === 'touch' && Date.now() < swallowClickUntil)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        if (menuEl || modalEl || press?.held) {
          if (press?.held) swallowClickUntil = Date.now() + 60000; // until the button is let go
          endPress();
          closeMenu();
          closeModal();
          e.stopPropagation();
        }
        return;
      }
      const typing = e.target instanceof Element && e.target.closest('input, textarea, [contenteditable=""], [contenteditable="true"]');
      if (e.code === 'KeyS' && e.altKey && !e.ctrlKey && !e.metaKey && !typing && board && data) {
        e.preventDefault();
        e.stopPropagation();
        takeSnapshot();
      }
    },
    true,
  );
  window.addEventListener('resize', () => {
    closeMenu();
    clampPanel();
    queueSync();
  });
  window.addEventListener('scroll', closeMenu, true);

  // Watch the game re-render; ignore changes we made ourselves.
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (isOurs(m.target)) continue;
      if (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every(isOurs)) continue;
      queueSync();
      return;
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });

  // ------------------------------------------------------------------ start
  store.get(SETTINGS_KEY).then((s) => {
    for (const k of Object.keys(settings)) if (s && k in s) settings[k] = s[k];
    applyPanelPos();
    renderPanel();
    sync();
  });
  sync();
})();
