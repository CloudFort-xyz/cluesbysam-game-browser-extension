// Wraps the userscript in a minimal browser extension for testing: the script runs in an isolated
// sandbox with GM.getValue/setValue/deleteValue/listValues, like a userscript manager provides.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const USERSCRIPT = path.resolve(__dirname, '..', 'cluesbysam-snapshots.user.js');

const GM_SHIM = `
const __api = globalThis.browser?.storage ? globalThis.browser : globalThis.chrome;
globalThis.GM = {
  getValue: async (k, d) => { const r = await __api.storage.local.get('gm:' + k); return r['gm:' + k] ?? d; },
  setValue: (k, v) => __api.storage.local.set({ ['gm:' + k]: v }),
  deleteValue: (k) => __api.storage.local.remove('gm:' + k),
  listValues: async () => Object.keys(await __api.storage.local.get(null)).filter((k) => k.startsWith('gm:')).map((k) => k.slice(3)),
};`;

function buildHarness(dir, { firefox = false } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'gm-shim.js'), GM_SHIM);
  fs.copyFileSync(USERSCRIPT, path.join(dir, 'userscript.js'));
  const manifest = {
    manifest_version: 3,
    name: 'userscript test harness',
    version: '1.0',
    permissions: ['storage'],
    content_scripts: [{ matches: ['https://cluesbysam.com/*'], js: ['gm-shim.js', 'userscript.js'], run_at: 'document_idle' }],
  };
  if (firefox) {
    manifest.host_permissions = ['https://cluesbysam.com/*'];
    manifest.browser_specific_settings = { gecko: { id: 'cbsx-harness@test', data_collection_permissions: { required: ['none'] } } };
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  if (firefox) {
    const xpi = path.join(dir, '..', 'harness.xpi');
    fs.rmSync(xpi, { force: true });
    execFileSync('zip', ['-qr', xpi, '.'], { cwd: dir });
    return xpi;
  }
  return dir;
}

module.exports = { buildHarness, USERSCRIPT };
