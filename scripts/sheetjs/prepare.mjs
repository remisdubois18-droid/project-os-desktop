// Offline preparation from the unmodified, pinned official Git source subset.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const expected = {
  'xlsx.mjs': '1a0fb062ee9781b13f6687371b202aaefc53b6ce55b530c027e01f9c087b77db',
  LICENSE: '4d2a38ac35cda06a555c84074a819d413339cd3691b822cae50f8f322fe01f64',
  'package.json': 'bb9458277a69b41a304a89e45f19173ac0d23f2fc296091db49dba3c8b61c546',
  'README.md': '97161c0a7368fd50782c9c38ae25641e9880d9799e4095861580ce7b8359d91b',
  'CHANGELOG.md': '897b88e9889d75dc6a56b167a9457e71447cc8eabbed2513abef8015db66cccf',
};
export function prepareSheetjs(target) {
  const source = join(here, 'vendor', 'xlsx-0.20.3');
  for (const [name, expectedHash] of Object.entries(expected)) if (sha256(readFileSync(join(source, name))) !== expectedHash) throw new Error(`Source officielle SheetJS altérée : ${name}`);
  const pkg = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
  if (pkg.version !== '0.20.3' || pkg.license !== 'Apache-2.0' || Object.keys(pkg.dependencies).length) throw new Error('Identité SheetJS invalide');
  const engine = readFileSync(join(source, 'xlsx.mjs')), worker = readFileSync(join(here, 'worker.mjs'));
  // Deliberately reviewed with the literal pinned in documents/xlsb.ts. No self-attested replacement.
  if (sha256(worker) !== '34a684ae4bdb02211595f4e78be07ae1d68092a8443303521b05cdc3b0ded92b') throw new Error('Passerelle XLSB modifiée sans mise à jour revue de son identité');
  mkdirSync(target, { recursive: true });
  const component = { protocol: 1, version: '0.20.3', license: 'Apache-2.0', engineSha256: expected['xlsx.mjs'], workerSha256: sha256(worker) };
  const provenance = { repository: 'https://git.sheetjs.com/sheetjs/sheetjs.git', tag: 'v0.20.3', tagObject: 'f30a4dfd4c994f2c1ce57f6cb0281917bca76e7f', commit: '8a7cfd47bde8258c0d91df6a737bf0136699cdf8', tagSigned: false, acquisition: 'Official HTTPS Git through the normal proxy/TLS. GitHub official README points to this source.', files: expected, runtimeDependencies: {} };
  for (const [name, bytes] of Object.entries({ 'xlsx.mjs': engine, 'worker.mjs': worker, 'LICENSE': readFileSync(join(source, 'LICENSE')), 'component.json': JSON.stringify(component, null, 2) + '\n', 'provenance.json': JSON.stringify(provenance, null, 2) + '\n', 'THIRD_PARTY_NOTICES.txt': 'SheetJS Community Edition 0.20.3\nCopyright (C) 2012-present SheetJS LLC\nApache License, Version 2.0: see LICENSE.\nOfficial source: https://git.sheetjs.com/sheetjs/sheetjs\nPinned commit: 8a7cfd47bde8258c0d91df6a737bf0136699cdf8\nThe xlsx.mjs distribution (including SheetJS SSF, CFB and CRC routines) is unmodified.\nNo upstream root NOTICE file is present in this tag.\nworker.mjs is Project OS application code, not a modification of SheetJS.\n' })) writeFileSync(join(target, name), bytes);
  return component;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = resolve(process.argv[2] ?? 'build/sheetjs');
  console.log(JSON.stringify({ target, ...prepareSheetjs(target) }));
}
