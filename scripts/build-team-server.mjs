// Petit serveur d'équipe (D-541) : un seul fichier JavaScript, sans dépendance à installer, à part de l'application.
//
//   node scripts/build-team-server.mjs              build/serveur-equipe/   programme et Dockerfile, pour tout système qui a Node 22 ou plus
//   node scripts/build-team-server.mjs --windows    et release/Project-OS-Serveur-equipe-<version>-windows.zip : Node compris, avec son installation
//
// Node pour Windows est l'exécutable officiel de nodejs.org, non modifié (licence MIT, texte joint), fixé par son empreinte.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createBundleNet } from './bundle-net.mjs';
import { noticesText, shippedClosure } from './licences-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = join(root, 'resources', 'serveur-equipe');

export const SERVER_NODE = {
  version: '24.24.0',
  files: [
    { name: 'node.exe', url: 'https://nodejs.org/dist/v24.24.0/win-x64/node.exe', sha256: '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e' },
    { name: 'LICENCE-NODE.txt', url: 'https://raw.githubusercontent.com/nodejs/node/v24.24.0/LICENSE', sha256: '0d3371e921ea91519c5fb046f169eb2fb3ac3a9cee53d06a7e87604425dc491b' },
  ],
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Regroupe le programme dans `out`, avec les avis de licence de ce qu'il contient. */
export async function buildTeamServer(out) {
  mkdirSync(out, { recursive: true });
  const { metafile } = await build({
    absWorkingDir: root, entryPoints: ['src/team-server/main.ts'], outfile: join(out, 'serveur.js'),
    bundle: true, platform: 'node', format: 'cjs', target: 'node22', metafile: true, logLevel: 'warning',
  });
  const net = createBundleNet(new Map([...shippedClosure(root).values()].filter((e) => e.dir).map((e) => [e.dir, e])), { srcRoot: join(root, 'src') });
  net.checkMetafile({ inputs: Object.fromEntries(Object.entries(metafile.inputs).map(([path, info]) => [join(root, path), { imports: info.imports.map((i) => (i.external ? i : { ...i, path: join(root, i.path) })) }])) });
  if (net.problems.size > 0) throw new Error(`Paquets regroupés refusés :\n- ${[...net.problems].join('\n- ')}`);
  const [, ...notices] = noticesText(net.bundled.values()).split('\n\n').filter((part) => !part.startsWith('Electron et Chromium'));
  // La licence de Project OS d'abord : le petit serveur en fait partie (D-1252).
  writeFileSync(join(out, 'LICENCES.txt'), `${readFileSync(join(root, 'LICENSE'), 'utf8').trimEnd()}\n\n---\n\nPetit serveur d’équipe de Project OS : avis des composants tiers regroupés dans serveur.js\n\n${notices.join('\n\n')}`);
  copyFileSync(join(SOURCES, 'Dockerfile'), join(out, 'Dockerfile'));
  return out;
}

/** Télécharge un fichier. Le site d'origine peut être indisponible un instant (HTTP 5xx, coupure) : trois tentatives, pas davantage. */
async function downloaded(name, url) {
  for (let attempt = 1; ; attempt++) {
    let refusal;
    try {
      const response = await fetch(url);
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      refusal = new Error(`Téléchargement de ${name} refusé : HTTP ${response.status}`);
      if (response.status < 500) attempt = 3;
    } catch (cause) {
      refusal = new Error(`Téléchargement de ${name} interrompu`, { cause });
    }
    if (attempt >= 3) throw refusal;
    await new Promise((resolve) => setTimeout(resolve, attempt * 5_000));
  }
}

async function fetched({ name, url, sha256: expected }) {
  const cache = join(root, 'build', 'serveur-equipe-dl', SERVER_NODE.version);
  const path = join(cache, name);
  if (existsSync(path) && sha256(readFileSync(path)) === expected) return path;
  mkdirSync(cache, { recursive: true });
  const bytes = await downloaded(name, url);
  if (sha256(bytes) !== expected) throw new Error(`Empreinte de ${name} incorrecte : fichier refusé.`);
  writeFileSync(`${path}.partiel`, bytes);
  renameSync(`${path}.partiel`, path);
  return path;
}

/** Dossier d'installation pour Windows : le programme, Node, et les deux scripts. */
export async function buildForWindows(out) {
  await buildTeamServer(out);
  rmSync(join(out, 'Dockerfile'));
  for (const file of SERVER_NODE.files) copyFileSync(await fetched(file), join(out, file.name));
  for (const name of ['installer.ps1', 'desinstaller.ps1', 'LISEZ-MOI.txt']) {
    // PowerShell 5.1 et le Bloc-notes lisent l'UTF-8 seulement avec sa marque, et veulent des fins de ligne de Windows.
    writeFileSync(join(out, name), `\ufeff${readFileSync(join(SOURCES, name), 'utf8').replace(/\r?\n/g, '\r\n')}`);
  }
  return out;
}

/** L'écrivain de zip de l'application, regroupé à la volée : aucun outil de plus. */
async function zipFolder(folder, name, target) {
  const work = mkdtempSync(join(tmpdir(), 'pos-zip-'));
  try {
    await build({ absWorkingDir: root, entryPoints: ['src/backend/util/zip.ts'], outfile: join(work, 'zip.cjs'), bundle: true, platform: 'node', format: 'cjs', logLevel: 'warning' });
    const { default: { ZipWriter } } = await import(pathToFileURL(join(work, 'zip.cjs')).href);
    rmSync(target, { force: true });
    const zip = new ZipWriter(target);
    for (const file of readdirSync(folder).sort()) zip.add(`${name}/${file}`, readFileSync(join(folder, file)), new Date());
    zip.finish();
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const portable = join(root, 'build', 'serveur-equipe');
  rmSync(portable, { recursive: true, force: true });
  await buildTeamServer(portable);
  console.log(`Programme : ${portable}`);
  if (process.argv.includes('--windows')) {
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const windows = join(root, 'build', 'serveur-equipe-windows');
    rmSync(windows, { recursive: true, force: true });
    await buildForWindows(windows);
    const target = join(root, 'release', `Project-OS-Serveur-equipe-${version}-windows.zip`);
    mkdirSync(dirname(target), { recursive: true });
    await zipFolder(windows, 'Project-OS-Serveur-equipe', target);
    console.log(`Windows : ${target} (SHA-256 ${sha256(readFileSync(target))})`);
  }
}
