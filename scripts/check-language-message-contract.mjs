// Explicit integration gate; ordinary Engine/Designer tests remain standalone.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { canonicalJson, validateUi } from '../../planx-engine/web/src/i18n/pack-validation.ts';

const engine = fileURLToPath(new URL('../../planx-engine/', import.meta.url));
const cases = JSON.parse(readFileSync(new URL('../testdata/language-message-contract.json', import.meta.url), 'utf8'));
const directory = mkdtempSync(join(tmpdir(), 'planx-message-contract-'));
const binary = join(directory, 'language-pack');
const manifest = join(directory, 'manifest.json');
const candidate = join(directory, 'candidate.json');
const invoke = (command, args) => spawnSync(command, args, {
  cwd: engine, encoding: 'utf8', timeout: 60000, maxBuffer: 1024 * 1024,
  env: { ...process.env, GOTOOLCHAIN: 'local' },
});
function requireExit(result, expected, label) {
  assert.ifError(result.error);
  assert.equal(result.signal, null, label);
  assert.equal(result.status, expected, `${label}: ${result.stderr}`);
  if (expected === 1) assert.match(result.stderr, /invalid language package/, label);
}
try {
  const build = invoke('go', ['build', '-mod=readonly', '-o', binary, './cmd/language-pack']);
  requireExit(build, 0, 'Go CLI build');
  for (const example of cases) {
    const messages = value => typeof value === 'string' ? { 'actions.save': value } : value;
    const english = { common: messages(example.source), workbench: {}, admin: {}, editor: {} };
    const translated = { ...english, common: messages(example.text) };
    let accepted = true;
    try { validateUi(english, translated, 'zh-Hans'); } catch { accepted = false; }
    assert.equal(accepted, example.valid, `TypeScript: ${example.name}`);
    const ui = createHash('sha256').update(canonicalJson(english)).digest('hex');
    writeFileSync(manifest, JSON.stringify({ sourceRevision: { ui }, ui: english }));
    const exported = invoke(binary, ['export', '-manifest', manifest, '-output', directory,
      '-license', join(engine, 'LICENSE')]);
    requireExit(exported, example.validSource === false ? 1 : 0, `Go English baseline: ${example.name}`);
    if (example.validSource === false) {
      assert.equal(example.valid, false);
      console.log(`reject: ${example.name} (English baseline)`);
      continue;
    }
    const pack = JSON.parse(readFileSync(join(directory, 'en.json'), 'utf8'));
    pack.locale = 'zh-Hans'; pack.name = '简体中文'; pack.ui = translated;
    writeFileSync(candidate, JSON.stringify(pack));
    const checked = invoke(binary, ['check', '-manifest', manifest, '-file', candidate]);
    requireExit(checked, example.valid ? 0 : 1, `Go: ${example.name}`);
    console.log(`${example.valid ? 'accept' : 'reject'}: ${example.name}`);
  }
  console.log(`${cases.length} message examples agree across Go and TypeScript`);
} finally { rmSync(directory, { recursive: true, force: true }); }
