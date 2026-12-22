/**
 * MC25-L-1 : inspection du paquet construit (`scripts/check-package.mjs`). Le test de configuration de L ne lit ni les
 * options de la commande de construction ni les crochets ; ce contrôle lit le paquet réel. Archive asar écrite ici au
 * format d'Electron (en-tête JSON, données à la suite), dossier dépaqueté factice.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inspectShippedPins, inspectUnpacked, listAsar, testFingerprints } from '../../scripts/check-package.mjs';
// @ts-expect-error Script de préparation hors ligne en JavaScript.
import { prepareSheetjs } from '../../scripts/sheetjs/prepare.mjs';
import { PINNED_FOLDERS, deliveredPins } from '../../scripts/empreintes-composants.mjs';

const root = join(__dirname, '..', '..');
const fixture = readFileSync(join(root, 'tests/fixtures/formats/tiers/libvisio/COPYING.MPL'));
const prints = testFingerprints(join(root, 'tests'));
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

type Tree = { [name: string]: Buffer | Tree | { unpacked: Buffer } };

/** Archive asar : `Pickle(uint32 taille d'en-tête)` puis `Pickle(chaîne JSON)`, puis les contenus dans l'ordre. */
function asar(tree: Tree): Buffer {
  const chunks: Buffer[] = [];
  let offset = 0;
  const node = (t: Tree): object => ({
    files: Object.fromEntries(
      Object.entries(t).map(([name, v]) => {
        // Fichier dépaqueté : seulement sa taille dans l'en-tête, son contenu sous `app.asar.unpacked`.
        if (!Buffer.isBuffer(v) && Buffer.isBuffer(v.unpacked)) return [name, { size: v.unpacked.length, unpacked: true }];
        if (!Buffer.isBuffer(v)) return [name, node(v as Tree)];
        const entry = { size: v.length, offset: String(offset) };
        chunks.push(v);
        offset += v.length;
        return [name, entry];
      }),
    ),
  });
  const json = Buffer.from(JSON.stringify(node(tree)), 'utf8');
  const padded = Math.ceil(json.length / 4) * 4;
  const header = Buffer.alloc(8 + padded);
  header.writeUInt32LE(4 + padded, 0);
  header.writeUInt32LE(json.length, 4);
  json.copy(header, 8);
  const size = Buffer.alloc(8);
  size.writeUInt32LE(4, 0);
  size.writeUInt32LE(header.length, 4);
  return Buffer.concat([size, header, ...chunks]);
}

const main = Buffer.from(`console.log(${JSON.stringify('x'.repeat(200))});\n`);
const pkg = Buffer.from(JSON.stringify({ name: 'project-os-desktop', version: '0.0.0', main: 'dist/main/main.js', padding: 'p'.repeat(80) }));

function unpacked(tree: Tree, loose: Record<string, Buffer> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'paquet-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'resources'), { recursive: true });
  writeFileSync(join(dir, 'resources', 'app.asar'), asar(tree));
  writeFileSync(join(dir, 'project-os'), Buffer.alloc(4096, 7));
  for (const [p, content] of Object.entries(loose)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), content);
  }
  return dir;
}

// Le CLI exige les composants préparés du build courant. Les inspections synchrones
// restent des fixtures minimales ; aucune exemption du contrôleur réel. Le composant SheetJS, obligatoire, est préparé
// ici depuis la source épinglée (hors ligne, empreintes vérifiées) : `npm run check` passe sur un clone sans construction.
const run = (dir: string) => {
  prepareSheetjs(join(dir, 'resources/sheetjs'));
  const one = join(root, 'build/one/linux-x64');
  if (!existsSync(join(dir, 'Project OS.exe')) && existsSync(one)) {
    cpSync(one, join(dir, 'resources/one/linux-x64'), { recursive: true });
  }
  // Avis de licence (EFC-13) : celui de la construction s'il existe (contenu comparé), sinon un texte quelconque.
  const notices = join(root, 'dist', 'THIRD_PARTY_NOTICES.txt');
  writeFileSync(join(dir, 'resources', 'THIRD_PARTY_NOTICES.txt'), existsSync(notices) ? readFileSync(notices) : 'avis');
  return spawnSync(process.execPath, [join(root, 'scripts/check-package.mjs'), dir], { encoding: 'utf8' });
};

describe('MC25-L-1 : inspection du paquet construit', () => {
  it('lit l’archive : chemins, tailles et contenus', () => {
    const dir = unpacked({ dist: { main: { 'main.js': main } }, 'package.json': pkg });
    const { root: top, files } = listAsar(join(dir, 'resources', 'app.asar'));
    expect(top).toEqual(['dist', 'package.json']);
    expect(files.map((f) => [f.path, f.size])).toEqual([
      ['dist/main/main.js', main.length],
      ['package.json', pkg.length],
    ]);
  });

  it('paquet propre : aucun constat, sortie 0', () => {
    const dir = unpacked({ dist: { main: { 'main.js': main } }, 'package.json': pkg }, { 'resources/app-update.yml': Buffer.from('provider: generic\n') });
    expect(inspectUnpacked(dir, prints)).toEqual([]);
    expect(run(dir).status).toBe(0);
  });

  it('fichier tiers d’essai hors de l’archive (option -c.extraFiles, crochet afterPack) : refusé, sortie 1', () => {
    const dir = unpacked({ dist: { main: { 'main.js': main } }, 'package.json': pkg }, { 'resources/tiers/LICENCE': fixture });
    expect(inspectUnpacked(dir, prints)).toEqual(['resources/tiers/LICENCE a le contenu de tests/fixtures/formats/tiers/libvisio/COPYING.MPL.']);
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('refusé');
  });

  it('fichier d’essai dans l’archive, même renommé sous dist/ : refusé', () => {
    const dir = unpacked({ dist: { main: { 'main.js': main }, 'doc.txt': fixture }, 'package.json': pkg });
    expect(inspectUnpacked(dir, prints)).toEqual(['app.asar : dist/doc.txt a le contenu de tests/fixtures/formats/tiers/libvisio/COPYING.MPL.']);
  });

  it('entrée inattendue à la racine de l’archive et carte de source : refusées', () => {
    const dir = unpacked({ dist: { main: { 'main.js': main, 'main.js.map': Buffer.from('{}') } }, 'package.json': pkg, tests: { 'a.txt': Buffer.from('a') } });
    expect(inspectUnpacked(dir, prints)).toEqual(['app.asar : entrée « tests » à la racine (seuls dist et package.json sont attendus).', 'app.asar : carte de source dist/main/main.js.map.']);
  });

  it('V-21 : Java et moteur livrés sans empreinte exacte dans l’archive : écart nommé', () => {
    const loose = { 'resources/java/bin/java': Buffer.from('java'), 'resources/engine/vad/silero_vad.onnx': Buffer.from('vad') };
    const reference = unpacked({}, loose);
    const pins = { folders: PINNED_FOLDERS, targets: { 'linux-x64': { java: deliveredPins(join(reference, 'resources/java'), PINNED_FOLDERS.java), engine: deliveredPins(join(reference, 'resources/engine'), PINNED_FOLDERS.engine) } } };
    const pack = (content: Buffer | null, extra: Record<string, Buffer> = {}) =>
      unpacked({ dist: { main: { 'main.js': main, ...(content ? { 'empreintes-composants.json': content } : {}) } }, 'package.json': pkg }, { ...loose, ...extra });
    const good = Buffer.from(JSON.stringify(pins));
    expect(inspectShippedPins(pack(good))).toEqual([]);
    expect(inspectShippedPins(pack(null))).toEqual(['app.asar : dist/main/empreintes-composants.json absent (écrit par scripts/build.mjs).']);
    expect(inspectShippedPins(pack(Buffer.from('{')))).toEqual(['app.asar : dist/main/empreintes-composants.json illisible.']);
    const changed = pack(good, { 'resources/java/bin/java': Buffer.from('autre') });
    expect(inspectShippedPins(changed)).toEqual(['resources/java/bin/java : contenu différent de l\'empreinte de empreintes-composants.json.']);
    expect(inspectShippedPins(unpacked({ dist: { main: { 'main.js': main } }, 'package.json': pkg }))).toEqual([]); // rien à contrôler
  });

  it('archive absente, illisible, vide ou tronquée : refus explicite (MC26-COORD-P-8)', () => {
    const dir = unpacked({ dist: { main: { 'main.js': main } }, 'package.json': pkg });
    const path = join(dir, 'resources', 'app.asar');
    truncateSync(path, readFileSync(path).length - 10);
    expect(inspectUnpacked(dir, prints)).toEqual(['app.asar : archive tronquée (données de package.json incomplètes).']);
    writeFileSync(path, asar({}));
    expect(inspectUnpacked(dir, prints)).toEqual(['app.asar : « dist » absent de la racine (paquet incomplet).', 'app.asar : « package.json » absent de la racine (paquet incomplet).']);
    writeFileSync(path, Buffer.from('pas une archive asar'));
    expect(inspectUnpacked(dir, prints)[0]).toMatch(/^app\.asar illisible : .*(illisible|tronquée)/);
    expect(run(dir).status).toBe(1);
    rmSync(path);
    expect(inspectUnpacked(dir, prints)[0]).toMatch(/app\.asar absent/);
    expect(run(dir).status).toBe(1);
  });

  it('fichier d’essai dépaqueté (app.asar.unpacked), autre entrée de racine, lien symbolique : refusés (MC26-COORD-P-4, P-5)', () => {
    const dir = unpacked({ dist: { main: { 'main.js': main }, 'natif.node': { unpacked: fixture } }, 'package.json': pkg, node_modules: { 'x.js': main } }, { 'resources/app.asar.unpacked/dist/natif.node': fixture });
    symlinkSync('/etc/hostname', join(dir, 'resources', 'lien'));
    expect(inspectUnpacked(dir, prints)).toEqual([
      'app.asar : entrée « node_modules » à la racine (seuls dist et package.json sont attendus).',
      'resources/app.asar.unpacked/dist/natif.node a le contenu de tests/fixtures/formats/tiers/libvisio/COPYING.MPL.',
      "resources/lien : lien symbolique (non suivi ; un paquet n'en contient pas).",
    ]);
  });

  it('les empreintes couvrent les fichiers tiers d’essai de R-44', () => {
    expect([...prints.values()]).toEqual(expect.arrayContaining(['tests/fixtures/formats/tiers/libvisio/COPYING.MPL', 'tests/fixtures/formats/tiers/libvisio/PROVENANCE.md']));
  });
});
