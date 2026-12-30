/**
 * SEC-H-3 : garde des extraResources de `scripts/check-package.mjs` (`inspectExtraResources`, intégrée à
 * `inspectUnpacked`). Sans elle, `dist:win` acceptait un installateur dégradé : runtime sherpa-onnx absent
 * (avertissement non bloquant d'electron-builder) ou reliquats de `build/engine/dl/` (archive brute et WAV de
 * test, ~640 Mio). Dossiers dépaquetés factices : exécutable `.exe` à la racine = paquet Windows, nom en
 * `*-unpacked` = paquet réel (moteur exigé) ; les autres noms restent des dossiers d'essai (moteur contrôlé
 * seulement s'il est présent, pour garder les usages ad hoc du script).
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { componentsList, declaredPaths, nativeNotices, type CycloneDxList } from '../../scripts/composants-livres.mjs';
import { EXPECTED_FUSES, RECETTE_FUSES, inspectComponentsList, inspectExtraResources, inspectFuses, inspectJavaComponent, inspectKoffiComponent, inspectMppComponent, MPP_LIBRARY_HASHES, inspectSherpaLibrary, inspectSqliteComponent, inspectUnpacked, isRecetteBuild, PRODUCT_LICENCE, testFingerprints } from '../../scripts/check-package.mjs';
// @ts-expect-error Script de préparation hors ligne en JavaScript.
import { prepareSheetjs } from '../../scripts/sheetjs/prepare.mjs';
import { PINNED_FOLDERS, PINS_FILE, deliveredPins } from '../../scripts/empreintes-composants.mjs';
import { MPP_LIBRARY_HASHES as SRC_MPP_HASHES } from '../../src/backend/modules/imports/mpp';

const root = join(__dirname, '..', '..');
const prints = testFingerprints(join(root, 'tests'));
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Liste des composants telle que la construction l'écrit (EFC-06), sans paquet regroupé : seuls les emplacements comptent ici. */
const shippedList = (): CycloneDxList => componentsList({ version: '0.0.0', stamp: { commit: 'essai', dirty: false, builtAt: '2026-12-22T00:00:00Z' }, bundled: [] });

/** Archive asar minimale au format d'Electron (comme dans check-package.test.ts : racine dist/ + package.json), avec le relevé d'empreintes. */
function asar(pins: Buffer): Buffer {
  const json = Buffer.from(JSON.stringify({ files: { dist: { files: { 'main.js': { size: 4, offset: '0' }, main: { files: { [PINS_FILE]: { size: pins.length, offset: '8' } } } } }, 'package.json': { size: 4, offset: '4' } } }), 'utf8');
  const padded = Math.ceil(json.length / 4) * 4;
  const header = Buffer.alloc(8 + padded);
  header.writeUInt32LE(4 + padded, 0);
  header.writeUInt32LE(json.length, 4);
  json.copy(header, 8);
  const size = Buffer.alloc(8);
  size.writeUInt32LE(4, 0);
  size.writeUInt32LE(header.length, 4);
  return Buffer.concat([size, header, Buffer.alloc(8, 1), pins]);
}

type Opts = { win?: boolean; engine?: boolean; real?: boolean; sqlite?: boolean; components?: boolean; extra?: Record<string, Buffer> };

/** Lecteur Access préparé ici (`npm run prepare:composants`) : exigé dans un paquet Windows (D-341). */
const preparedAccess = join(root, 'build', 'access');
/**
 * Sans lecteur Access préparé sur ce poste, un paquet Windows factice ne peut pas le contenir (moteur à empreinte figée) :
 * seul ce constat est alors retiré de la liste comparée ; l'essai « D-341 » plus bas le prouve à part, et la CI le
 * prépare (`scripts/ci/preparer-linux.sh`).
 */
const ACCESS_ABSENT = 'access : composant absent.';
const preparedMpp = join(root, 'build', 'mpp');
const MPP_ABSENT = 'mpp : lecteur .mpp absent du paquet Windows (npm run prepare:mpp, D-341).';
/** Bibliothèque sherpa-onnx sans synthèse de la parole (`node scripts/fetch-local-stt.mjs`) : exigée dans un paquet Windows. */
const preparedSherpa = join(root, 'build', 'engine-windows', 'sherpa-onnx-c-api.dll');
const SHERPA_DLL = 'node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll';
const SHERPA_ABSENT = `resources/engine/${SHERPA_DLL} : bibliothèque absente (node scripts/fetch-local-stt.mjs).`;
const sansAccessNonPrepare = (problems: string[]) => problems.filter((p) => (p !== ACCESS_ABSENT || existsSync(preparedAccess)) && (p !== MPP_ABSENT || existsSync(preparedMpp)) && (p !== SHERPA_ABSENT || existsSync(preparedSherpa)));
/** Copie du lecteur .mpp préparé telle qu'electron-builder la fait (filtre de `electron-builder.yml`, D-341). */
function copyMpp(target: string): void {
  for (const rel of ['project-os-mpp.jar', 'component.json', 'sources/mpxj-16.11.0-sources.jar', 'src/ProjectOsMpp.java', 'LICENSE-LGPL-2.1.txt', 'LICENSE-APACHE-2.0-POI.txt', 'NOTICE-POI.txt', 'THIRD_PARTY_NOTICES.txt', ...Object.keys(MPP_LIBRARY_HASHES).map((f) => `lib/${f}`)]) {
    mkdirSync(join(target, rel, '..'), { recursive: true });
    cpSync(join(preparedMpp, rel), join(target, rel));
  }
  cpSync(join(root, 'resources/mpp/REMPLACER-MPXJ.txt'), join(target, 'REMPLACER-MPXJ.txt'));
}

/**
 * Dossier dépaqueté factice : resources/app.asar (+ `Project OS.exe` si `win`, ce qui marque un paquet Windows)
 * + contenu de `resources/engine`. `real` suffixe le nom par `-unpacked` (comme `release/*-unpacked`, pour lequel
 * le moteur est exigé).
 */
/**
 * Exécutable factice portant un fil de fusibles V1 (sentinelle d'Electron) : un caractère par position, « 1 » actif,
 * « 0 » coupé. Valeur par défaut : le fil exigé par la décision 3B (RunAsNode et inspection actifs, NODE_OPTIONS
 * coupé, chargement depuis l'archive seulement).
 */
const fused = (states = '000011001') =>
  Buffer.concat([Buffer.alloc(64, 7), Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX', 'latin1'), Buffer.from([1, states.length]), Buffer.from(states, 'latin1'), Buffer.alloc(16, 7)]);

function unpacked(opts: Opts = {}): string {
  // Dossier privé au nom imprévisible (`mkdtemp`) ; le dossier du paquet y garde le nom lu par le contrôle.
  const parent = mkdtempSync(join(tmpdir(), 'paquet-'));
  dirs.push(parent);
  const dir = join(parent, `paquet${opts.real ? '-unpacked' : ''}`);
  mkdirSync(join(dir, 'resources'), { recursive: true });
  if (opts.win) writeFileSync(join(dir, 'Project OS.exe'), opts.real ? fused() : Buffer.alloc(64, 7));
  else if (opts.real) writeFileSync(join(dir, 'project-os'), fused());
  // Module SQLite chiffrant (D-315) : exigé dans un paquet réel ou Windows, copié du paquet npm installé.
  if (opts.sqlite !== false && (opts.win || opts.real)) {
    const name = opts.win ? 'win32-x64.node' : 'linux-x64.node';
    mkdirSync(join(dir, 'resources', 'sqlite'), { recursive: true });
    cpSync(join(root, 'node_modules/better-sqlite3-multiple-ciphers/prebuilds', name), join(dir, 'resources', 'sqlite', name));
  }
  // Licence de Project OS (D-1252), copie de LICENSE comme le fait la construction.
  if (opts.components !== false && (opts.win || opts.real)) cpSync(join(root, 'LICENSE'), join(dir, 'resources', PRODUCT_LICENCE));
  // Identification de Windows (D-749) : comparée au paquet npm seulement quand il est installé (Windows).
  if (opts.win) {
    const source = join(root, 'node_modules/@koromix/koffi-win32-x64/win32_x64/koffi.node');
    mkdirSync(join(dir, 'resources', 'koffi'), { recursive: true });
    writeFileSync(join(dir, 'resources', 'koffi', 'win32-x64.node'), existsSync(source) ? readFileSync(source) : 'koffi');
  }
  // Composants de formats d'un paquet Windows (D-341) : runtime Java factice conforme, lecteur Access s'il est préparé.
  if (opts.win && opts.components !== false) {
    const java = join(dir, 'resources', 'java');
    for (const [p, content] of Object.entries({
      'bin/java.exe': 'exe',
      'bin/server/jvm.dll': 'jvm',
      'lib/modules': 'modules',
      'legal/java.base/LICENSE': 'GPLv2 + Classpath',
      release: 'JAVA_VERSION="21.0.13"\nMODULES="java.base java.datatransfer java.xml java.prefs java.desktop java.logging java.scripting java.transaction.xa java.sql jdk.charsets jdk.unsupported"\n',
      'component.json': JSON.stringify({ protocol: 1, version: '21.0.13+9', target: 'win32-x64', license: 'GPL-2.0-only WITH Classpath-exception-2.0' }),
    })) {
      mkdirSync(join(java, p, '..'), { recursive: true });
      writeFileSync(join(java, p), content);
    }
    if (existsSync(preparedAccess)) cpSync(preparedAccess, join(dir, 'resources', 'access'), { recursive: true });
    if (existsSync(preparedMpp)) copyMpp(join(dir, 'resources', 'mpp'));
    // Avis des logiciels libres (D-361), copié tel quel du dépôt comme le fait electron-builder.
    cpSync(join(root, 'resources/LOGICIELS-LIBRES.txt'), join(dir, 'resources', 'LOGICIELS-LIBRES.txt'));
    // Dictionnaires, avis de licence et liste des composants (EFC-06, EFC-13) : ceux de la construction si elle est là.
    cpSync(join(root, 'resources/dictionaries'), join(dir, 'resources', 'dictionaries'), { recursive: true });
    for (const [name, content] of [
      ['THIRD_PARTY_NOTICES.txt', () => nativeNotices()],
      ['composants.cdx.json', () => JSON.stringify(shippedList())],
    ] as const) {
      const built = join(root, 'dist', name);
      if (existsSync(built)) cpSync(built, join(dir, 'resources', name));
      else writeFileSync(join(dir, 'resources', name), content());
    }
  }
  if (opts.engine !== false) {
    const engine: Record<string, Buffer> = {
      'vad/silero_vad.onnx': Buffer.from('vad'),
      'voices/pyannote-segmentation-3-0.int8.onnx': Buffer.from('tours'),
      'voices/wespeaker-voxceleb-resnet34-lm.onnx': Buffer.from('voix'),
      'stt-worker.js': Buffer.from('worker'),
      'THIRD_PARTY_NOTICES.txt': Buffer.from('avis'),
      ...(opts.win
        ? {
            'node_modules/sherpa-onnx-win-x64/sherpa-onnx.node': Buffer.from('addon'),
            'node_modules/sherpa-onnx-node/sherpa-onnx.js': Buffer.from('liaison'),
            ...(existsSync(preparedSherpa) ? { [SHERPA_DLL]: readFileSync(preparedSherpa) } : {}),
          }
        : {}),
      ...opts.extra,
    };
    for (const [p, content] of Object.entries(engine)) {
      const f = join(dir, 'resources', 'engine', p);
      mkdirSync(join(f, '..'), { recursive: true });
      writeFileSync(f, content);
    }
  }
  // Java et moteur : empreintes des fichiers posés ci-dessus, comme la construction les relève (V-21).
  const pins = Object.fromEntries((['java', 'engine'] as const).map((n) => [n, existsSync(join(dir, 'resources', n)) ? deliveredPins(join(dir, 'resources', n), PINNED_FOLDERS[n]) : null]));
  writeFileSync(join(dir, 'resources', 'app.asar'), asar(Buffer.from(JSON.stringify({ folders: PINNED_FOLDERS, targets: { [opts.win ? 'win32-x64' : 'linux-x64']: pins } }))));
  return dir;
}

// Le CLI exige les composants préparés du build courant. Les inspections synchrones
// restent des fixtures minimales ; aucune exemption du contrôleur réel.
const run = (dir: string) => {
  // Composant SheetJS obligatoire : préparé ici depuis la source épinglée (clone sans construction compris).
  prepareSheetjs(join(dir, 'resources/sheetjs'));
  // Le composant préparé de la cible du paquet (Windows si l'exécutable est présent) doit y figurer s'il est préparé ici.
  const target = existsSync(join(dir, 'Project OS.exe')) ? 'win32-x64' : 'linux-x64';
  const one = join(root, 'build/one', target);
  if (existsSync(one)) {
    cpSync(one, join(dir, 'resources/one', target), { recursive: true });
  }
  return spawnSync(process.execPath, [join(root, 'scripts/check-package.mjs'), dir], { encoding: 'utf8' });
};

describe('SEC-H-3 : garde des extraResources (resources/engine)', () => {
  it('paquet Windows complet : moteur, VAD, worker et runtime sherpa-onnx acceptés, sortie 0', () => {
    const dir = unpacked({ win: true, real: true });
    expect(inspectExtraResources(dir, { win: true, required: true })).toEqual([]);
    expect(sansAccessNonPrepare(inspectUnpacked(dir, prints))).toEqual([]);
    // Contrôle complet (CLI) : exige aussi le lecteur OneNote WebAssembly préparé (D-341), copié par `run`.
    if (existsSync(preparedAccess) && existsSync(preparedMpp) && existsSync(preparedSherpa) && existsSync(join(root, 'build/one/win32-x64'))) expect(run(dir).status).toBe(0);
  });

  it('paquet Windows sans runtime sherpa-onnx : refusé (addon .node et module JS exigés), sortie 1', () => {
    const dir = unpacked({ win: true, real: true });
    rmSync(join(dir, 'resources', 'engine', 'node_modules'), { recursive: true, force: true });
    const problems = sansAccessNonPrepare(inspectUnpacked(dir, prints));
    expect(problems).toEqual([
      'resources/engine/node_modules/sherpa-onnx-win-x64/sherpa-onnx.node : fichier absent ou vide (produit par fetch-local-stt / la construction, embarqué par extraResources).',
      "resources/engine/node_modules/sherpa-onnx-node : module JavaScript sherpa-onnx absent ou vide (liaison de l'addon natif non embarquée).",
      ...(existsSync(preparedSherpa) ? [SHERPA_ABSENT] : []),
    ]);
    const r = run(dir);
    expect(r.status).toBe(1);
    // Le contrôle complet (CLI) n'inspecte le reste du paquet qu'après un inventaire des formats valide : sans lecteur
    // OneNote WebAssembly préparé ici (D-341), il refuse d'abord pour ce motif (D-349).
    // Composants préparés ailleurs (Access, .mpp ; D-341) : un composant non préparé ici est refusé à son tour,
    // avec son propre motif, avant l'inspection du moteur de transcription.
    const absent = ([[preparedAccess, ACCESS_ABSENT], [preparedMpp, MPP_ABSENT]] as const).filter(([d]) => !existsSync(d)).map(([, m]) => m);
    if (!existsSync(join(root, 'build/one/win32-x64'))) expect(r.stderr).toContain('ONE : lecteur OneNote absent du paquet Windows');
    else if (absent.length === 0) expect(r.stderr).toContain('sherpa-onnx');
    else expect(absent.some((m) => r.stderr.includes(m)), r.stderr).toBe(true);
  });

  it('reliquats de téléchargement : dossier dl/, archive tar.bz2 et WAV de test refusés, sortie 1', () => {
    const dir = unpacked({
      win: true,
      real: true,
      extra: {
        'dl/sherpa-onnx-whisper-small.tar.bz2': Buffer.from('archive brute'),
        'dl/echantillon.wav': Buffer.from('wav de test'),
        'autre.tar.bz2': Buffer.from('archive brute'),
      },
    });
    // `dl/` est signalé avant la boucle de fichiers (un dossier vide serait déjà refusé) ; les fichiers suivent
    // ensuite l'ordre de `walk` (noms triés : autre.tar.bz2, puis le contenu de dl/).
    const problems = sansAccessNonPrepare(inspectUnpacked(dir, prints));
    expect(problems).toEqual([
      'resources/engine/dl/ : dossier de téléchargement brut livré (reliquat à supprimer de build/engine avant la construction).',
      "resources/engine/autre.tar.bz2 : archive ou téléchargement brut (n'appartient pas au paquet).",
      "resources/engine/dl/echantillon.wav : fichier média d'essai (n'appartient pas au paquet).",
      "resources/engine/dl/sherpa-onnx-whisper-small.tar.bz2 : archive ou téléchargement brut (n'appartient pas au paquet).",
    ]);
    expect(run(dir).status).toBe(1);
  });

  it('resources/engine absent : refusé pour un paquet réel (-unpacked ou .exe), ignoré pour un dossier d’essai', () => {
    const linux = unpacked({ engine: false, real: true });
    expect(inspectUnpacked(linux, prints)).toEqual([
      'resources/engine : dossier absent — moteur de transcription local non embarqué (VAD, worker attendus des extraResources).',
    ]);
    const win = unpacked({ engine: false, win: true });
    expect(inspectUnpacked(win, prints)[0]).toContain('runtime sherpa-onnx');
    // Dossier d'essai (ni -unpacked ni .exe), comme les utilisations ad hoc du script : le moteur n'est pas exigé.
    const essai = unpacked({ engine: false });
    expect(inspectUnpacked(essai, prints)).toEqual([]);
  });

  it('fichier attendu présent mais vide ou manquant : refusé (VAD tronqué, worker non copié)', () => {
    const dir = unpacked({ win: true, real: true });
    rmSync(join(dir, 'resources', 'engine', 'stt-worker.js'));
    writeFileSync(join(dir, 'resources', 'engine', 'vad', 'silero_vad.onnx'), Buffer.alloc(0));
    expect(sansAccessNonPrepare(inspectUnpacked(dir, prints))).toEqual([
      'resources/engine/vad/silero_vad.onnx : fichier absent ou vide (produit par fetch-local-stt / la construction, embarqué par extraResources).',
      'resources/engine/stt-worker.js : fichier absent ou vide (produit par fetch-local-stt / la construction, embarqué par extraResources).',
    ]);
  });

  it('D-334 : installateur complet : modèle exigé, empreintes contrôlées, rien d’autre sous models/', () => {
    const missing = unpacked({ win: true, real: true });
    expect(inspectExtraResources(missing, { win: true, required: true, model: 'required' })).toEqual([
      'resources/engine/models/whisper-small/small-encoder.int8.onnx : fichier du modèle absent (installateur complet).',
      'resources/engine/models/whisper-small/small-decoder.int8.onnx : fichier du modèle absent (installateur complet).',
      'resources/engine/models/whisper-small/small-tokens.txt : fichier du modèle absent (installateur complet).',
    ]);
    const wrong = unpacked({ win: true, real: true, extra: { 'models/whisper-small/small-tokens.txt': Buffer.from('jetons'), 'models/autre.bin': Buffer.from('x') } });
    expect(inspectExtraResources(wrong, { win: true, required: true, model: 'required' })).toEqual([
      'resources/engine/models/whisper-small/small-encoder.int8.onnx : fichier du modèle absent (installateur complet).',
      'resources/engine/models/whisper-small/small-decoder.int8.onnx : fichier du modèle absent (installateur complet).',
      'resources/engine/models/whisper-small/small-tokens.txt : taille ou empreinte différente du modèle attendu.',
      'resources/engine/models/autre.bin : fichier inattendu sous models/ (installateur complet).',
    ]);
  });

  it('D-334 : modèle livré dans l’installateur allégé refusé (il se télécharge au premier usage)', () => {
    const dir = unpacked({ win: true, real: true, extra: { 'models/whisper-small/small-tokens.txt': Buffer.from('jetons') } });
    expect(inspectExtraResources(dir, { win: true, required: true })).toEqual([
      'resources/engine/models/ : modèle de transcription livré dans l’installateur (D-334 : il est téléchargé au premier usage ou copié depuis un dossier ; filtre « !models/** » d’electron-builder.yml).',
    ]);
  });

  it('borne de taille des extraResources : dépassement refusé (seuil injectable pour l’essai)', () => {
    const dir = unpacked({ win: true, real: true, extra: { 'volumineux.bin': Buffer.alloc(2048, 1) } });
    const problems = inspectExtraResources(dir, { win: true, required: true, max: 1024 });
    expect(problems).toEqual([expect.stringMatching(/^resources\/engine : \d+ octets au-delà de la borne de 1024 \(contenu attendu ≈ 52 Mio, sans modèle\) — reliquats ou contenu superflu\.$/)]);
    expect(inspectExtraResources(dir, { win: true, required: true })).toEqual([]);
  });

  it('V-21 : fichier du moteur qui n’a pas l’empreinte relevée à la construction : paquet refusé par la commande', () => {
    const dir = unpacked({ real: true });
    const notices = join(root, 'dist', 'THIRD_PARTY_NOTICES.txt');
    writeFileSync(join(dir, 'resources', 'THIRD_PARTY_NOTICES.txt'), existsSync(notices) ? readFileSync(notices) : nativeNotices());
    expect(run(dir).stderr).toBe('');
    writeFileSync(join(dir, 'resources/engine/vad/silero_vad.onnx'), 'autre');
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('resources/engine/vad/silero_vad.onnx : contenu différent');
  });

  it('paquet inattendu sous engine/node_modules : refusé (seuls les deux sherpa-onnx sont embarqués)', () => {
    const dir = unpacked({ win: true, real: true, extra: { 'node_modules/autre/index.js': Buffer.from('x') } });
    expect(sansAccessNonPrepare(inspectUnpacked(dir, prints))).toEqual([
      'resources/engine/node_modules/autre : paquet inattendu (seuls sherpa-onnx-node et sherpa-onnx-win-x64 sont embarqués).',
    ]);
  });
});

describe('D-341 : composants de formats exigés dans un paquet Windows (Java livré, lecteur Access)', () => {
  it('sans runtime Java ni lecteur Access : refusé et nommé ; un paquet Linux d’essai ne les exige pas', () => {
    const win = unpacked({ win: true, real: true, components: false });
    const problems = inspectUnpacked(win, prints);
    expect(problems).toContain(ACCESS_ABSENT);
    expect(problems).toContain(MPP_ABSENT);
    expect(problems).toContainEqual(expect.stringContaining('resources/java : runtime Java absent'));
    expect(run(win).status).toBe(1);
    // Paquet Windows complet sauf le lecteur OneNote (non copié) : refusé et nommé.
    const sansOne = unpacked({ win: true, real: true });
    prepareSheetjs(join(sansOne, 'resources/sheetjs'));
    const r = spawnSync(process.execPath, [join(root, 'scripts/check-package.mjs'), sansOne], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/lecteur OneNote absent du paquet Windows|ONE : composant préparé absent du paquet/);
    expect(inspectUnpacked(unpacked({ real: true }), prints).filter((p) => p.startsWith('access') || p.startsWith('mpp') || p.startsWith('resources/java'))).toEqual([]);
  });

  it('lecteur .mpp : empreintes du contrôle du paquet identiques à celles du lecteur', () => {
    expect(MPP_LIBRARY_HASHES).toEqual(SRC_MPP_HASHES);
  });

  it('lecteur .mpp : bibliothèque altérée, entrée en trop ou notice de remplacement absente refusées', (ctx) => {
    // EFC-04 : sans composant préparé, l'essai est dit ignoré (motif au journal), jamais réussi à vide ; exigé, il échoue.
    if (!existsSync(preparedMpp)) {
      if (process.env.PROJECT_OS_REQUIRE_MPP === '1') throw new Error('PROJECT_OS_REQUIRE_MPP=1 : composant .mpp absent de build/mpp (npm run prepare:mpp).');
      return ctx.skip('Composant .mpp absent de build/mpp (npm run prepare:mpp) : contrôle du paquet .mpp non exercé.');
    }
    const dir = mkdtempSync(join(tmpdir(), 'mpp-paquet-'));
    dirs.push(dir);
    copyMpp(dir);
    expect(inspectMppComponent(dir, true)).toEqual([]);
    writeFileSync(join(dir, 'lib', 'poi-5.5.1.jar'), 'autre');
    writeFileSync(join(dir, 'build.gradle'), 'x');
    rmSync(join(dir, 'REMPLACER-MPXJ.txt'));
    expect(inspectMppComponent(dir, true)).toEqual(expect.arrayContaining([
      'mpp/build.gradle : entrée inattendue.',
      'mpp/REMPLACER-MPXJ.txt : fichier ordinaire absent.',
    ]));
    rmSync(join(dir, 'build.gradle'));
    cpSync(join(root, 'resources/mpp/REMPLACER-MPXJ.txt'), join(dir, 'REMPLACER-MPXJ.txt'));
    expect(inspectMppComponent(dir, true)).toEqual(['mpp/lib/poi-5.5.1.jar : empreinte incorrecte.']);
    // Textes de licence et source de MPXJ figés : un autre contenu (fichier d'essai glissé à leur place) est refusé.
    cpSync(join(preparedMpp, 'lib', 'poi-5.5.1.jar'), join(dir, 'lib', 'poi-5.5.1.jar'));
    cpSync(join(root, 'tests/fixtures/formats/tiers/apache-poi/LICENSE'), join(dir, 'NOTICE-POI.txt'));
    writeFileSync(join(dir, 'sources', 'mpxj-16.11.0-sources.jar'), 'pas la source');
    expect(inspectMppComponent(dir, true)).toEqual(['mpp/NOTICE-POI.txt : empreinte incorrecte.', 'mpp/sources/mpxj-16.11.0-sources.jar : empreinte incorrecte.']);
  });

  it('sherpa-onnx sous Windows : seule la construction sans synthèse de la parole (sans eSpeak NG) est acceptée', () => {
    const engine = join(unpacked({ win: true, real: true }), 'resources', 'engine');
    const dll = join(engine, SHERPA_DLL);
    rmSync(dll, { force: true });
    expect(inspectSherpaLibrary(engine)).toEqual([SHERPA_ABSENT]);
    const npm = join(root, 'node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll');
    if (existsSync(npm)) cpSync(npm, dll);
    else writeFileSync(dll, 'autre construction');
    expect(inspectSherpaLibrary(engine)).toEqual([`resources/engine/${SHERPA_DLL} : la construction officielle sans synthèse de la parole est attendue (SHERPA_WINDOWS de scripts/fetch-local-stt.mjs).`]);
    if (existsSync(preparedSherpa)) {
      cpSync(preparedSherpa, dll);
      expect(inspectSherpaLibrary(engine)).toEqual([]);
    }
  });

  it('runtime Java : outil de développement, manifeste d’une autre cible ou lien symbolique refusés', () => {
    const dir = unpacked({ win: true, real: true });
    const java = join(dir, 'resources', 'java');
    mkdirSync(join(java, 'jmods'));
    writeFileSync(join(java, 'component.json'), JSON.stringify({ protocol: 1, version: '21.0.13+9', target: 'linux-x64', license: 'GPL-2.0-only WITH Classpath-exception-2.0' }));
    writeFileSync(join(java, 'release'), 'JAVA_VERSION="21.0.13"\nMODULES="java.base jdk.compiler"\n');
    rmSync(join(java, 'bin', 'server', 'jvm.dll'));
    const problems = inspectUnpacked(dir, prints);
    expect(problems).toEqual(expect.arrayContaining([
      'resources/java/jmods : entrée de développement inattendue.',
      'resources/java/component.json : identité du runtime invalide.',
      'resources/java/release : version ou modules inattendus.',
      'resources/java/bin/server/jvm.dll : absent (runtime incomplet).',
    ]));
  });

  it('runtime Java réellement préparé (build/java) : conforme, module manquant refusé', () => {
    for (const [target, win] of [['win32-x64', true], ['linux-x64', false]] as const) {
      const prepared = join(root, 'build', 'java', target);
      if (!existsSync(prepared)) {
        // Java annoncé préparé (PROJECT_OS_REQUIRE_JAVA) : le runtime de ce système doit être là, sinon rien n'est contrôlé.
        expect(process.env.PROJECT_OS_REQUIRE_JAVA === '1' && target === `${process.platform}-${process.arch}`, prepared).toBe(false);
        continue;
      }
      expect(inspectJavaComponent(prepared, { win, required: true })).toEqual([]);
    }
    const dir = unpacked({ win: true, real: true });
    writeFileSync(join(dir, 'resources', 'java', 'release'), 'JAVA_VERSION="21.0.13"\nMODULES="java.base java.sql"\n');
    expect(inspectJavaComponent(join(dir, 'resources', 'java'), { win: true, required: true })).toContain('resources/java/release : version ou modules inattendus.');
  });
});

describe('décision 3B (2026-10-15) et audit SEC-02 (2026-12-11) : fusibles Electron du paquet', () => {
  it('fil conforme : aucun constat ; RunAsNode, NODE_OPTIONS ou débogueur actifs, intégrité ou archive non exigées : refusés et nommés', () => {
    const dir = unpacked({ win: true, real: true });
    expect(inspectFuses(dir, true, EXPECTED_FUSES)).toEqual([]);
    const cases: [string, string][] = [
      ['001011001', 'EnableNodeOptionsEnvironmentVariable'],
      ['100011001', 'RunAsNode'],
      ['000111001', 'EnableNodeCliInspectArguments'],
      ['000001001', 'EnableEmbeddedAsarIntegrityValidation'],
      ['000010001', 'OnlyLoadAppFromAsar'],
      ['000011011', 'GrantFileProtocolExtraPrivileges'],
    ];
    for (const [states, name] of cases) {
      writeFileSync(join(dir, 'Project OS.exe'), fused(states));
      const problems = inspectFuses(dir, true, EXPECTED_FUSES);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(name);
    }
  });

  it('paquet de recette (POS_DIST_RECETTE=1) : seul le débogueur de Node y est actif, RunAsNode reste refusé', () => {
    expect(isRecetteBuild({ POS_DIST_RECETTE: '1' })).toBe(true);
    expect(isRecetteBuild({})).toBe(false);
    const dir = unpacked({ win: true, real: true });
    writeFileSync(join(dir, 'Project OS.exe'), fused('000111001'));
    expect(inspectFuses(dir, true, RECETTE_FUSES)).toEqual([]);
    writeFileSync(join(dir, 'Project OS.exe'), fused('100111001'));
    expect(inspectFuses(dir, true, RECETTE_FUSES)).toEqual([expect.stringContaining('RunAsNode')]);
    writeFileSync(join(dir, 'Project OS.exe'), fused('000011001'));
    expect(inspectFuses(dir, true, RECETTE_FUSES)).toEqual([expect.stringContaining('EnableNodeCliInspectArguments')]);
  });

  it('paquet réel : exécutable ou fil absents refusés ; dossier d’essai sans fil : non contrôlé', () => {
    const real = unpacked({ real: true });
    writeFileSync(join(real, 'project-os'), Buffer.alloc(4096, 7));
    expect(inspectFuses(real, true)).toEqual(['Fusibles : fil de fusibles introuvable dans l’exécutable (Electron 12 ou plus attendu).']);
    rmSync(join(real, 'project-os'));
    expect(inspectFuses(real, true)).toEqual(['Fusibles : exécutable de l’application introuvable dans le paquet.']);
    const essai = unpacked({ win: true });
    expect(inspectFuses(essai)).toEqual([]);
  });

  it('D-315 : module SQLite chiffrant exigé, seul et identique à celui du paquet npm installé', () => {
    const win = unpacked({ win: true, real: true });
    expect(inspectSqliteComponent(join(win, 'resources', 'sqlite'), 'win32-x64.node', true)).toEqual([]);
    writeFileSync(join(win, 'resources', 'sqlite', 'linux-x64.node'), Buffer.alloc(128, 1));
    expect(inspectSqliteComponent(join(win, 'resources', 'sqlite'), 'win32-x64.node', true)).toEqual([expect.stringContaining('linux-x64.node : fichier inattendu')]);
    writeFileSync(join(win, 'resources', 'sqlite', 'win32-x64.node'), Buffer.alloc(128, 2));
    expect(inspectSqliteComponent(join(win, 'resources', 'sqlite'), 'win32-x64.node', true)).toContainEqual(expect.stringContaining('contenu différent'));
    const sans = unpacked({ real: true, sqlite: false });
    expect(inspectUnpacked(sans, prints)).toContainEqual(expect.stringContaining('resources/sqlite : dossier absent'));
    const essai = unpacked({ sqlite: false });
    expect(inspectSqliteComponent(join(essai, 'resources', 'sqlite'), 'linux-x64.node', false)).toEqual([]);
  });

  it('D-749 : module koffi exigé dans un paquet Windows, seul, et refusé ailleurs', () => {
    const koffi = join(unpacked({ win: true, real: true }), 'resources', 'koffi');
    expect(inspectKoffiComponent(koffi, true)).toEqual([]);
    expect(inspectKoffiComponent(koffi, false)).toEqual([expect.stringContaining('inattendu hors d’un paquet Windows')]);
    writeFileSync(join(koffi, 'autre.node'), 'x');
    expect(inspectKoffiComponent(koffi, true)).toEqual([expect.stringContaining('autre.node : fichier inattendu')]);
    rmSync(join(koffi, 'win32-x64.node'));
    expect(inspectKoffiComponent(koffi, true)).toContainEqual(expect.stringContaining('module absent'));
    expect(inspectKoffiComponent(join(koffi, 'rien'), true)).toEqual([expect.stringContaining('dossier absent')]);
    expect(inspectKoffiComponent(join(koffi, 'rien'), false)).toEqual([]);
  });

  it('electron-builder.yml déclare exactement les fusibles contrôlés', async () => {
    const { getConfig } = await import('app-builder-lib/out/util/config/config');
    const config = (await getConfig(root, null, null)) as unknown as { electronFuses?: Record<string, boolean> };
    expect(config.electronFuses).toEqual({ runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, enableEmbeddedAsarIntegrityValidation: true, onlyLoadAppFromAsar: true, grantFileProtocolExtraPrivileges: false });
  });
});

describe('EFC-06, EFC-13 : avis de licence et liste des composants livrés dans le paquet', () => {
  /** Paquet Windows factice réduit à ce que la liste donnée déclare, et `dist/` factice au même contenu. */
  const shipped = (list: CycloneDxList) => {
    const dir = mkdtempSync(join(tmpdir(), 'composants-paquet-'));
    const built = mkdtempSync(join(tmpdir(), 'composants-dist-'));
    dirs.push(dir, built);
    writeFileSync(join(dir, 'Project OS.exe'), 'exe');
    for (const p of declaredPaths(list)) {
      mkdirSync(join(dir, p, '..'), { recursive: true });
      if (/\.\w+$/.test(p)) writeFileSync(join(dir, p), 'binaire');
      else {
        mkdirSync(join(dir, p), { recursive: true });
        writeFileSync(join(dir, p, 'fichier.bin'), 'binaire');
      }
    }
      for (const [name, content] of [['THIRD_PARTY_NOTICES.txt', 'avis'], ['composants.cdx.json', JSON.stringify(list)]] as const) {
      writeFileSync(join(dir, 'resources', name), content);
      writeFileSync(join(built, name), content);
    }
    return { dir, built };
  };

  it('accepte un paquet dont chaque fichier appartient à un composant déclaré ou à Project OS', () => {
    const { dir, built } = shipped(shippedList());
    expect(inspectComponentsList(dir, built)).toEqual([]);
  });

  it('refuse un fichier livré hors de la liste, et un composant déclaré qui n’est pas livré', () => {
    const { dir, built } = shipped(shippedList());
    writeFileSync(join(dir, 'resources', 'elevate.exe'), 'binaire');
    rmSync(join(dir, 'resources', 'access', 'jackcess-5.0.3.jar'));
    expect(inspectComponentsList(dir, built)).toEqual([
      'composants.cdx.json : resources/access/jackcess-5.0.3.jar déclaré mais absent du paquet.',
      'resources/elevate.exe : fichier livré sans composant dans composants.cdx.json (scripts/composants-livres.mjs).',
    ]);
  });

  it('refuse un avis ou une liste absents, d’une autre construction, ou une liste invalide', () => {
    const missing = shipped(shippedList());
    rmSync(join(missing.dir, 'resources', 'THIRD_PARTY_NOTICES.txt'));
    writeFileSync(join(missing.built, 'composants.cdx.json'), '{}');
    expect(inspectComponentsList(missing.dir, missing.built)).toEqual([
      'resources/THIRD_PARTY_NOTICES.txt : absent du paquet (écrit par scripts/build.mjs).',
      'resources/composants.cdx.json : contenu différent de dist/composants.cdx.json (paquet d\'une autre construction).',
    ]);
    const invalid = shipped({ ...shippedList(), specVersion: '1.2' });
    expect(inspectComponentsList(invalid.dir, invalid.built)).toEqual(['composants.cdx.json : liste CycloneDX 1.6 invalide.']);
  });

  it('hors Windows, seuls les avis de licence sont exigés', () => {
    const { dir, built } = shipped(shippedList());
    rmSync(join(dir, 'Project OS.exe'));
    rmSync(join(dir, 'resources', 'composants.cdx.json'));
    expect(inspectComponentsList(dir, built)).toEqual([]);
  });
});
