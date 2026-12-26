/**
 * Chantier L, lot FMT-0 — matrice des formats prouvée : déclarations cohérentes, preuves réelles, adaptateurs et
 * déclarations en correspondance, matrice commitée identique à la matrice produite, corpus reproductible, aucun format
 * de l'inventaire confirmé (FORMATS.md §3) retiré.
 *
 * Régénération (qui intègre) : `npm run formats:matrice` ;
 * corpus : `UPDATE_FORMATS_CORPUS=1 npx vitest run tests/unit/formats-matrix.test.ts`.
 */
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { ADAPTERS } from '../../src/backend/modules/documents/adapters';
import { FORMAT_DECLARATIONS } from '../../src/core/formats/declarations';
import { DOCUMENTS_FORMATS } from '../../src/core/formats/documents';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { buildMatrix, convertedTemplateExtensions, templateExtensions, cellLabel, cellShortLabel, declarationProblems, renderMatrixMarkdown, requiredProofs } from '../../src/core/formats/matrix';
import { FORMAT_OPERATIONS, proofTag, type FormatDeclaration, type FormatOperation, type InventoryFormat } from '../../src/core/formats/types';
import { buildCorpusFile, CORPUS, CORPUS_DIR, corpusContent } from '../fixtures/formats/corpus';
import { lecteurOnePret } from '../helpers/exigence-composants.mjs';

const ROOT = join(__dirname, '..', '..');
const MATRIX_FILE = join(ROOT, 'docs', 'formats', 'MATRICE.md');
const tmp = mkdtempSync(join(tmpdir(), 'formats-matrix-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** Un test exécuté (ou ignoré) par le processus de preuves, tel que le rapporteur l'écrit. */
interface ProofTest {
  file: string;
  name: string;
  state: string;
  fails: boolean;
  mode: string;
}

/**
 * Exécute les fichiers de preuve dans un processus Vitest séparé (rapporteur `tests/fixtures/formats/proof-reporter.mjs`)
 * et rend, par fichier, tous les tests collectés avec leur état.
 */
function runProofTests(files: string[], root = ROOT, extra: string[] = []): Map<string, ProofTest[]> {
  const out = join(tmp, `preuves-${Math.random().toString(36).slice(2)}.json`);
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITEST') && !k.startsWith('UPDATE_FORMATS_'))), FORMATS_PROOF_REPORT: out };
  const reporter = join(ROOT, 'tests', 'fixtures', 'formats', 'proof-reporter.mjs');
  const r = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', ...extra, ...files, `--reporter=${reporter}`], { cwd: root, env, encoding: 'utf8' });
  if (!existsSync(out)) throw new Error(`Exécution des preuves impossible : ${r.stderr ?? r.error}`);
  const tests = JSON.parse(readFileSync(out, 'utf8')) as ProofTest[];
  const byFile = new Map<string, ProofTest[]>();
  // Chemins comparés sous leur forme réelle : sous Windows, le dossier temporaire se nomme en forme courte (« RUNNER~1 »)
  // et Vitest rend la forme longue ; `relative` sortait alors du dossier et aucun essai n'était retrouvé (recette du 18/12).
  const real = (p: string) => (existsSync(p) ? realpathSync.native(p) : p);
  const base = real(root);
  for (const t of tests) {
    const rel = relative(base, real(t.file)).split(sep).join('/');
    if (!byFile.has(rel)) byFile.set(rel, []);
    byFile.get(rel)!.push(t);
  }
  return byFile;
}

/**
 * Seul un test PASSÉ prouve : une marque dans un test ignoré (`skip`, `skipIf`), « à faire » (`todo`), en échec, en mode
 * `fails` (réussi parce que son corps échoue, R1-L-4) ou non exécuté (`only` ailleurs) ne prouve rien. La marque doit figurer
 * dans le titre du test lui-même, pas dans celui d'un bloc `describe`. Les preuves sont donc des tests Vitest
 * (`tests/unit`, `tests/integration`).
 */
const hasRun = (t: ProofTest) => t.state === 'passed' && !t.fails && t.mode === 'run';

/**
 * Composants facultatifs dont une preuve peut manquer sans défaut de la recette (recette Windows hébergée du 2026-10-15 :
 * 4 marques sans preuve). Règle : une marque n'est « prouvée » que si un essai qui la porte a réellement tourné et réussi.
 * Une marque de cette table n'est écartée que si son composant est absent ici ET que tous ses essais ont été collectés puis
 * ignorés : signalée à part (essai ignoré avec motif), ni échec ni preuve. Un essai en échec, absent ou « à faire » reste un
 * échec. `FORMATS_PROOF_STRICT=1` supprime toute exception (poste de référence qui doit tout prouver).
 * - « non éprouvée sur cette plate-forme » : composant actif sur une seule plate-forme à cette révision (ONE : Linux x64).
 *   Le produit répond « plate-forme non prise en charge » ailleurs (`documents/one.ts`) et les essais réels
 *   s'ignorent d'eux-mêmes (`documents-one.test.ts`). Sur Linux x64 (US-025), ONE suit la règle d'Access : « non éprouvée
 *   sur ce poste » quand le lecteur n'est ni préparé (build/one/linux-x64) ni exigé (PROJECT_OS_REQUIRE_ONE=1) ;
 *   préparé ou exigé, la preuve reste exigée (`lecteurOnePret`, `tests/helpers/exigence-composants.mts`).
 * - « non éprouvée sur ce poste » : composant facultatif qui se prépare sur le poste (Access : `npm run prepare:access`, JDK 21 ; ODB : lecteur désigné par
 *   PROJECT_OS_ODB_TEST_RUNTIME, exigé par PROJECT_OS_REQUIRE_ODB=1, Linux x64 seulement, ailleurs écarté).
 *   Exigé dès qu'il est préparé (`component.json` dans PROJECT_OS_ACCESS_DIR, sinon build/access, là où le produit le cherche
 *   hors paquet) ou que PROJECT_OS_REQUIRE_ACCESS=1 (recette qui l'a préparé) ; sinon ses essais s'ignorent avec motif
 *   (`tests/integration/imports-access.test.ts`), sur toute plate-forme.
 */
const LINUX_X64_ONLY = () => process.platform !== 'linux' || process.arch !== 'x64';
const ACCESS_ABSENT_HERE = () => {
  if (process.env.PROJECT_OS_REQUIRE_ACCESS === '1') return false;
  const configured = process.env.PROJECT_OS_ACCESS_DIR;
  return !existsSync(join(configured ? resolve(ROOT, configured) : join(ROOT, 'build', 'access'), 'component.json'));
};
/**
 * ODB (décision du propriétaire D-267, réponse 4, comme pour Access) : écarté quand le lecteur de bases LibreOffice n'est pas
 * préparé (PROJECT_OS_ODB_TEST_RUNTIME absent, lu par `tests/fixtures/imports/odb/runtime.ts`) sauf si PROJECT_OS_REQUIRE_ODB=1
 * (recette qui l'a préparé) ; hors Linux x64, toujours écarté. Seuls les essais lisent ces variables, jamais le produit.
 */
const ODB_ABSENT_HERE = () => {
  if (LINUX_X64_ONLY()) return true;
  if (process.env.PROJECT_OS_REQUIRE_ODB === '1') return false;
  return !process.env.PROJECT_OS_ODB_TEST_RUNTIME;
};
type NotProvenHere = 'non éprouvée sur cette plate-forme' | 'non éprouvée sur ce poste';
interface OptionalComponentProof { component: string; absentHere: () => boolean; verdict: NotProvenHere }
const ONE_ABSENT_HERE = () => LINUX_X64_ONLY() || !lecteurOnePret();
const ONE_VERDICT: NotProvenHere = LINUX_X64_ONLY() ? 'non éprouvée sur cette plate-forme' : 'non éprouvée sur ce poste';
const ONE_COMPONENT = LINUX_X64_ONLY() ? 'lecteur OneNote, Linux x64 avec Bubblewrap' : 'lecteur OneNote non préparé : node scripts/one/build.mjs, Rust 1.90.0 et Bubblewrap';
const OPTIONAL_COMPONENT_PROOFS: Readonly<Record<string, OptionalComponentProof>> = {
  [proofTag('one', 'import')]: { component: ONE_COMPONENT, absentHere: ONE_ABSENT_HERE, verdict: ONE_VERDICT },
  [proofTag('one', 'preview')]: { component: ONE_COMPONENT, absentHere: ONE_ABSENT_HERE, verdict: ONE_VERDICT },
  [proofTag('odb', 'import')]: { component: 'lecteur de bases LibreOffice (.odb) non préparé, Debian 13 amd64', absentHere: ODB_ABSENT_HERE, verdict: 'non éprouvée sur ce poste' },
  [proofTag('accdb', 'import')]: { component: 'lecteur Access non préparé : npm run prepare:access, JDK 21', absentHere: ACCESS_ABSENT_HERE, verdict: 'non éprouvée sur ce poste' },
};

type ProofVerdict = 'prouvée' | NotProvenHere | 'manquante';

function judgeProof(tag: string, tests: readonly ProofTest[], exception = OPTIONAL_COMPONENT_PROOFS[tag], strict = process.env.FORMATS_PROOF_STRICT === '1'): ProofVerdict {
  const carrying = tests.filter((t) => t.name.includes(tag));
  if (carrying.some(hasRun)) return 'prouvée';
  const skippedHere = carrying.length > 0 && carrying.every((t) => t.state === 'skipped' && t.mode !== 'todo');
  return !strict && exception?.absentHere() && skippedHere ? exception.verdict : 'manquante';
}

/** Une seule exécution des fichiers de preuve par passage (plusieurs minutes), partagée par les essais qui la lisent. */
let proofRun: { tests: Map<string, ProofTest[]> } | { error: unknown } | undefined;
function proofVerdicts(): { file: string; tag: string; verdict: ProofVerdict }[] {
  const proofs = requiredProofs();
  proofRun ??= (() => { try { return { tests: runProofTests([...new Set(proofs.map((p) => p.file))]) }; } catch (error) { return { error }; } })();
  if ('error' in proofRun) throw proofRun.error;
  const tests = proofRun.tests;
  return proofs.map((p) => ({ ...p, verdict: judgeProof(p.tag, tests.get(p.file) ?? []) }));
}

describe('déclarations et preuves (formats:matrice)', () => {
  it('chaque couple format/module de l’inventaire est unique', () => {
    const pairs = FORMAT_INVENTORY.flatMap((format) => format.expected.map(({ module }) => `${format.key}/${module}`));
    const duplicates = pairs.filter((pair, index) => pairs.indexOf(pair) !== index);
    expect(duplicates).toEqual([]);
  });

  it('déclarations cohérentes avec l’inventaire : aucun doublon, aucun module inattendu, aucune case couverte sans preuve', () => {
    expect(declarationProblems()).toEqual([]);
  });

  it(
    'chaque case « couverte » est prouvée : les fichiers cités sont exécutés et la marque figure dans le titre d’un test réellement passé (ni ignoré, ni « à faire ») ; seules les cases d’un composant facultatif absent ici (autre plate-forme, ou Access ni préparé ni exigé) sont écartées, et signalées à part',
    () => {
      expect(requiredProofs().length).toBeGreaterThan(0);
      const missing = proofVerdicts().filter((p) => p.verdict === 'manquante').map(({ file, tag }) => ({ file, tag }));
      expect(missing).toEqual([]);
    },
    // Exécution des fichiers de preuve : plus de 10 min sur une part de la recette Windows (2026-12-16, run 49764895201).
    1_200_000,
  );

  it(
    'cases d’un composant facultatif absent de cette plate-forme : « non éprouvées sur cette plate-forme » (essai ignoré avec motif), jamais comptées comme prouvées',
    (context) => {
      const notProven = proofVerdicts().filter((p) => p.verdict === 'non éprouvée sur cette plate-forme').map((p) => `${p.tag} (${OPTIONAL_COMPONENT_PROOFS[p.tag]!.component})`);
      if (notProven.length === 0) return;
      const note = `Non éprouvé sur ${process.platform}-${process.arch} : composant facultatif d’une autre plate-forme, essais ignorés, aucune preuve — ${notProven.join(' ; ')}`;
      console.warn(`[formats] ${note}`);
      context.skip(note);
    },
    600_000,
  );

  it(
    'cases d’un composant facultatif non préparé sur ce poste (Access sans JDK 21) : « non éprouvées sur ce poste » (essai ignoré avec motif), jamais comptées comme prouvées',
    (context) => {
      const notProven = proofVerdicts().filter((p) => p.verdict === 'non éprouvée sur ce poste').map((p) => `${p.tag} (${OPTIONAL_COMPONENT_PROOFS[p.tag]!.component})`);
      if (notProven.length === 0) return;
      const note = `Non éprouvé sur ce poste : composant facultatif non préparé, essais ignorés, aucune preuve — ${notProven.join(' ; ')}`;
      console.warn(`[formats] ${note}`);
      context.skip(note);
    },
    600_000,
  );

  it('règle des preuves d’un composant facultatif : prouvée seulement si un essai a tourné et réussi ; l’absence n’est écartée que pour un composant absent ici dont tous les essais sont ignorés', () => {
    const test = (name: string, state: string, mode = 'run', fails = false): ProofTest => ({ file: 'f.test.ts', name, state, mode, fails });
    const absent = { component: 'composant', absentHere: () => true, verdict: 'non éprouvée sur cette plate-forme' as const };
    const present = { component: 'composant', absentHere: () => false, verdict: 'non éprouvée sur cette plate-forme' as const };
    const unprepared = { component: 'composant', absentHere: () => true, verdict: 'non éprouvée sur ce poste' as const };
    const prepared = { component: 'composant', absentHere: () => false, verdict: 'non éprouvée sur ce poste' as const };
    const tag = 'formats:x:import';
    // Un essai passé prouve, quelle que soit la plate-forme ou la préparation du poste.
    expect(judgeProof(tag, [test(`réel (${tag})`, 'passed')], absent)).toBe('prouvée');
    expect(judgeProof(tag, [test(`réel (${tag})`, 'passed')], present)).toBe('prouvée');
    expect(judgeProof(tag, [test(`réel (${tag})`, 'passed')], unprepared)).toBe('prouvée');
    // Composant absent ici : des essais ignorés (statiquement ou en cours d’essai) ne sont ni preuve ni échec, et le verdict dit pourquoi.
    expect(judgeProof(tag, [test(`ignoré (${tag})`, 'skipped', 'skip')], absent)).toBe('non éprouvée sur cette plate-forme');
    expect(judgeProof(tag, [test(`ignoré en cours d’essai (${tag})`, 'skipped', 'run')], absent)).toBe('non éprouvée sur cette plate-forme');
    expect(judgeProof(tag, [test(`ignoré en cours d’essai (${tag})`, 'skipped', 'run')], unprepared)).toBe('non éprouvée sur ce poste');
    // Composant présent (plate-forme du composant, ou composant préparé ou exigé sur ce poste) : une marque non prouvée est un échec.
    expect(judgeProof(tag, [test(`ignoré (${tag})`, 'skipped', 'skip')], present)).toBe('manquante');
    expect(judgeProof(tag, [test(`en échec (${tag})`, 'failed')], present)).toBe('manquante');
    expect(judgeProof(tag, [test(`ignoré en cours d’essai (${tag})`, 'skipped', 'run')], prepared)).toBe('manquante');
    // Un composant absent de la table est exigé partout.
    expect(judgeProof(tag, [test(`ignoré (${tag})`, 'skipped', 'skip')], undefined)).toBe('manquante');
    // L’exception ne couvre ni un essai en échec, ni un essai « à faire », ni une marque que plus aucun essai ne porte, ni un essai passé en mode `fails`.
    for (const away of [absent, unprepared]) {
      expect(judgeProof(tag, [test(`en échec (${tag})`, 'failed')], away)).toBe('manquante');
      expect(judgeProof(tag, [test(`à faire (${tag})`, 'skipped', 'todo')], away)).toBe('manquante');
      expect(judgeProof(tag, [test(`autre marque (formats:y:import)`, 'passed')], away)).toBe('manquante');
      expect(judgeProof(tag, [], away)).toBe('manquante');
      expect(judgeProof(tag, [test(`échec attendu (${tag})`, 'passed', 'run', true)], away)).toBe('manquante');
      // Un essai ignoré à côté d’un essai en échec n’est pas « non éprouvé » : l’échec reste visible.
      expect(judgeProof(tag, [test(`ignoré (${tag})`, 'skipped', 'skip'), test(`en échec (${tag})`, 'failed')], away)).toBe('manquante');
      // Poste de référence : plus aucune exception.
      expect(judgeProof(tag, [test(`ignoré (${tag})`, 'skipped', 'skip')], away, true)).toBe('manquante');
    }
  });

  it('les exceptions visent des marques réellement exigées ; ONE : hors Linux x64 écarté, sur Linux x64 écarté seulement s’il n’est ni préparé ni exigé ; Access et ODB : écartés seulement s’ils ne sont ni préparés ni exigés', () => {
    const required = new Set(requiredProofs().map((p) => p.tag));
    for (const tag of Object.keys(OPTIONAL_COMPONENT_PROOFS)) expect(required.has(tag), tag).toBe(true);
    const byVerdict = (verdict: NotProvenHere) => Object.keys(OPTIONAL_COMPONENT_PROOFS).filter((tag) => OPTIONAL_COMPONENT_PROOFS[tag]!.verdict === verdict).sort();
    const one = [proofTag('one', 'import'), proofTag('one', 'preview')];
    expect(byVerdict('non éprouvée sur cette plate-forme')).toEqual(LINUX_X64_ONLY() ? one.sort() : []);
    expect(byVerdict('non éprouvée sur ce poste')).toEqual([proofTag('accdb', 'import'), proofTag('odb', 'import'), ...(LINUX_X64_ONLY() ? [] : one)].sort());
    for (const tag of byVerdict('non éprouvée sur cette plate-forme')) expect(OPTIONAL_COMPONENT_PROOFS[tag]!.absentHere(), tag).toBe(LINUX_X64_ONLY());
    // ONE sur Linux x64 (US-025) : écarté seulement si le lecteur n'est ni préparé ni exigé.
    if (!LINUX_X64_ONLY()) {
      const vide = mkdtempSync(join(tmp, 'one-absent-'));
      try {
        vi.stubEnv('PROJECT_OS_REQUIRE_ONE', '');
        vi.stubEnv('PROJECT_OS_ONE_DIR', vide);
        expect(ONE_ABSENT_HERE()).toBe(true);
        writeFileSync(join(vide, 'manifest.json'), '{}'); writeFileSync(join(vide, 'project-os-one'), '');
        expect(ONE_ABSENT_HERE()).toBe(false);
      } finally { vi.unstubAllEnvs(); }
    }
    const access = OPTIONAL_COMPONENT_PROOFS[proofTag('accdb', 'import')]!;
    const empty = mkdtempSync(join(tmp, 'access-absent-')), ready = mkdtempSync(join(tmp, 'access-pret-'));
    writeFileSync(join(ready, 'component.json'), '{}');
    try {
      vi.stubEnv('PROJECT_OS_REQUIRE_ACCESS', '');
      vi.stubEnv('PROJECT_OS_ACCESS_DIR', empty);
      expect(access.absentHere()).toBe(true);
      vi.stubEnv('PROJECT_OS_ACCESS_DIR', ready);
      expect(access.absentHere()).toBe(false);
      vi.stubEnv('PROJECT_OS_ACCESS_DIR', empty);
      vi.stubEnv('PROJECT_OS_REQUIRE_ACCESS', '1');
      expect(access.absentHere()).toBe(false);
    } finally { vi.unstubAllEnvs(); }
  });

  it('ODB (D-267, réponse 4) : écarté seulement si le lecteur n’est pas désigné et la preuve non exigée ; hors Linux x64, toujours écarté', () => {
    const odb = OPTIONAL_COMPONENT_PROOFS[proofTag('odb', 'import')]!;
    try {
      vi.stubEnv('PROJECT_OS_REQUIRE_ODB', '');
      vi.stubEnv('PROJECT_OS_ODB_TEST_RUNTIME', '');
      expect(odb.absentHere()).toBe(true);
      vi.stubEnv('PROJECT_OS_ODB_TEST_RUNTIME', '/chemin/du/lecteur');
      expect(odb.absentHere()).toBe(LINUX_X64_ONLY());
      vi.stubEnv('PROJECT_OS_ODB_TEST_RUNTIME', '');
      vi.stubEnv('PROJECT_OS_REQUIRE_ODB', '1');
      expect(odb.absentHere()).toBe(LINUX_X64_ONLY());
      // Verdict : écarté signalé à part, « non éprouvée sur ce poste » ; strict : plus d'exception.
      const skipped: ProofTest[] = [{ file: 'f.test.ts', name: `ignoré (${proofTag('odb', 'import')})`, state: 'skipped', mode: 'skip', fails: false }];
      vi.stubEnv('PROJECT_OS_REQUIRE_ODB', '');
      expect(judgeProof(proofTag('odb', 'import'), skipped, odb, false)).toBe('non éprouvée sur ce poste');
      expect(judgeProof(proofTag('odb', 'import'), skipped, odb, true)).toBe('manquante');
      vi.stubEnv('PROJECT_OS_REQUIRE_ODB', '1');
      if (!LINUX_X64_ONLY()) expect(judgeProof(proofTag('odb', 'import'), skipped, odb, false)).toBe('manquante');
    } finally { vi.unstubAllEnvs(); }
  });

  it(
    'contrôle des preuves : une marque dans un test ignoré, « à faire », en échec, en mode `fails` ou dans un titre de bloc ne compte pas',
    () => {
      const dir = mkdtempSync(join(tmp, 'neg-'));
      writeFileSync(join(dir, 'vitest.config.mjs'), "export default { test: { include: ['**/*.test.ts'] } };\n");
      writeFileSync(
        join(dir, 'preuve.test.ts'),
        [
          "import { beforeEach, describe, expect, it } from 'vitest';",
          "it.skip('ignoré (formats:x:preview)', () => {});",
          "it.skipIf(true)('ignoré sous condition (formats:x:preview)', () => {});",
          "it.todo('à faire (formats:x:generate)');",
          "it('en échec (formats:x:generate)', () => { expect(1).toBe(2); });",
          "describe('bloc (formats:x:export)', () => { it('sans marque', () => {}); });",
          "it.fails('échec attendu (formats:x:export)', () => { expect(1).toBe(2); });",
          "it('réel (formats:x:import)', () => {});",
          // Composant d'une autre plate-forme : essais collectés puis ignorés d'eux-mêmes (cas de documents-one et imports-odb).
          "describe.skipIf(true)('composant absent', () => { it('ignoré par la plate-forme (formats:x:platform)', () => {}); });",
          // Composant non préparé sur le poste : chaque essai s'ignore avec motif depuis son `beforeEach` (cas d'imports-access).
          "describe('composant non préparé', () => { beforeEach((c) => c.skip('non préparé')); it('ignoré par le poste (formats:x:station)', () => {}); });",
        ].join('\n'),
      );
      const records = runProofTests(['preuve.test.ts'], dir, ['--config', join(dir, 'vitest.config.mjs')]).get('preuve.test.ts') ?? [];
      const passed = records.filter(hasRun).map((t) => t.name);
      const counts = (tag: string) => passed.some((t) => t.includes(tag));
      expect(counts('formats:x:import')).toBe(true);
      expect(counts('formats:x:preview')).toBe(false);
      expect(counts('formats:x:generate')).toBe(false);
      expect(counts('formats:x:export')).toBe(false);
      // Les essais ignorés par la plate-forme sont vus comme tels, pas comme absents : l'exception ne vaut que pour un composant déclaré lié à une autre plate-forme.
      expect(counts('formats:x:platform')).toBe(false);
      const away = { component: 'composant', absentHere: () => true, verdict: 'non éprouvée sur cette plate-forme' as const };
      expect(judgeProof('formats:x:platform', records, away)).toBe('non éprouvée sur cette plate-forme');
      expect(judgeProof('formats:x:platform', records, undefined)).toBe('manquante');
      expect(judgeProof('formats:x:preview', records, away)).toBe('non éprouvée sur cette plate-forme');
      expect(judgeProof('formats:x:generate', records, away)).toBe('manquante');
      expect(judgeProof('formats:x:export', records, away)).toBe('manquante');
      // Composant non préparé sur le poste : essais ignorés en cours d'essai par leur `beforeEach` (cas d'imports-access).
      expect(counts('formats:x:station')).toBe(false);
      const unprepared = { component: 'composant', absentHere: () => true, verdict: 'non éprouvée sur ce poste' as const };
      expect(judgeProof('formats:x:station', records, unprepared)).toBe('non éprouvée sur ce poste');
      expect(judgeProof('formats:x:station', records, { ...unprepared, absentHere: () => false })).toBe('manquante');
    },
    120_000,
  );

  it('chaque adaptateur déclare ses formats ; toute déclaration du module Documents a son adaptateur (et ses extensions)', () => {
    const fromAdapters = ADAPTERS.flatMap((a) => a.declarations);
    expect(new Set(fromAdapters)).toEqual(new Set(DOCUMENTS_FORMATS));
    expect(fromAdapters).toHaveLength(DOCUMENTS_FORMATS.length);
    for (const a of ADAPTERS) {
      const declared = a.declarations.flatMap((d) => FORMAT_INVENTORY.find((f) => f.key === d.format)!.extensions).sort();
      expect(declared).toEqual([...a.extensions].sort());
    }
    // La liste agrégée contient les déclarations du module Documents.
    for (const d of DOCUMENTS_FORMATS) expect(FORMAT_DECLARATIONS).toContain(d);
  });

  it('PUB reste une pièce lisible et ne devient pas un modèle ; DOC et XLSB restent des modèles convertis', () => {
    const pub = FORMAT_DECLARATIONS.find((d) => d.module === 'documents' && d.format === 'pub');
    expect(pub?.operations.import?.state).toBe('covered');
    expect(pub?.operations.preview?.state).toBe('covered');
    expect(convertedTemplateExtensions()).not.toContain('.pub');
    expect(templateExtensions()).not.toContain('.pub');
    expect(convertedTemplateExtensions()).toEqual(expect.arrayContaining(['.doc', '.xlsb']));
  });

  it('aucune réduction silencieuse : chaque extension de FORMATS.md §3 figure à l’inventaire et dans la matrice', () => {
    const design = readFileSync(join(ROOT, 'docs', 'conception', 'FORMATS.md'), 'utf8');
    const section = design.slice(design.indexOf('## 3.'), design.indexOf('## 4.'));
    const extensions = [...new Set([...section.matchAll(/`(\.[a-z0-9]+)`/g)].map((m) => m[1]!))];
    expect(extensions.length).toBeGreaterThan(40);
    const known = new Set(FORMAT_INVENTORY.flatMap((f) => f.extensions));
    expect(extensions.filter((e) => !known.has(e))).toEqual([]);
    const rows = buildMatrix();
    for (const f of FORMAT_INVENTORY) expect(rows.some((r) => r.format.key === f.key)).toBe(true);
  });
});

describe('calcul de la matrice (formats:matrice)', () => {
  const inv: InventoryFormat[] = [
    {
      key: 'x',
      extensions: ['.x'],
      label: 'X',
      family: 'text',
      origin: 'essai',
      lot: 'FMT-0',
      expected: [
        { module: 'documents', targets: { import: 3, preview: 2, generate: 3, export: null } },
        { module: 'connectors', targets: { import: 2 } },
      ],
    },
  ];

  it('couvert seulement avec preuve ; « couvert » sans preuve affiché « non testé » ; cible sans déclaration « à faire » ; module muet « non déclaré »', () => {
    const decl: FormatDeclaration[] = [
      {
        format: 'x',
        module: 'documents',
        operations: {
          import: { state: 'covered', fidelity: 3, proofs: ['tests/unit/a.test.ts'], detail: 'ok' },
          preview: { state: 'covered', fidelity: 1, proofs: [], detail: 'sans preuve' },
        },
      },
    ];
    const [docs, conn] = buildMatrix(inv, decl);
    expect(cellLabel(docs!.cells.import)).toBe('couvert F3');
    expect(cellLabel(docs!.cells.preview)).toBe('non testé (F1 visé)');
    expect(cellLabel(docs!.cells.generate)).toBe('à faire (cible F3)');
    expect(cellLabel(docs!.cells.export)).toBe('sans objet');
    // Libellés courts de l'écran (demande U-4) : aucun code de fidélité.
    expect(cellShortLabel(docs!.cells.import)).toBe('pris en charge');
    expect(cellShortLabel(docs!.cells.preview)).toBe('non testé');
    expect(cellShortLabel(docs!.cells.generate)).toBe('à faire');
    expect(cellShortLabel(docs!.cells.export)).toBe('sans objet');
    expect(cellShortLabel({ ...docs!.cells.import, converter: true })).toBe('pris en charge avec convertisseur');
    for (const r of buildMatrix()) for (const op of FORMAT_OPERATIONS) expect(cellShortLabel(r.cells[op])).not.toMatch(/F\d/u);
    expect(cellLabel(conn!.cells.import)).toBe('non déclaré par son module (cible F2)');
    expect(declarationProblems(inv, decl)).toEqual(['x/documents : preview couvert sans preuve']);
  });

  it('incohérences signalées : format inconnu, module inattendu, opération sans objet, preuve hors des tests', () => {
    const decl: FormatDeclaration[] = [
      { format: 'inconnu', module: 'documents', operations: {} },
      { format: 'x', module: 'audit', operations: {} },
      { format: 'x', module: 'documents', operations: { export: { state: 'covered', fidelity: 3, proofs: ['src/x.ts'], detail: '' } } },
    ];
    expect(declarationProblems(inv, decl)).toEqual([
      'inconnu/documents : format absent de l’inventaire',
      'x/audit : module non attendu pour ce format (ajoutez-le à l’inventaire par une demande au chantier L)',
      'x/documents : export déclaré alors que l’inventaire le dit sans objet',
      'x/documents : export : preuve hors des tests Vitest (src/x.ts)',
    ]);
  });

  it('état réel : DOCX, DOTX, ODT, OTT couverts ; import, journal (EC-45) et connecteurs (M) branchés ; plus aucune ligne « non déclaré »', () => {
    const rows = buildMatrix();
    for (const key of ['docx', 'dotx', 'odt', 'ott']) {
      const row = rows.find((r) => r.format.key === key && r.module === 'documents')!;
      expect(FORMAT_OPERATIONS.slice(0, 4).map((op) => cellLabel(row.cells[op]))).toEqual(['couvert F3', 'couvert F1', 'couvert F3', 'couvert F3']);
    }
    const cell = (format: string, module: string, op: FormatOperation) => rows.find((r) => r.format.key === format && r.module === module)!.cells[op];
    expect(cellLabel(cell('csv', 'imports', 'import'))).toBe('couvert F2');
    expect(cellLabel(cell('csv', 'audit', 'export'))).toBe('couvert F2');
    // Lot R6 (chantier R) branché par L (LIV-20260930-2210-L) : contacts et planification importés, avec aperçu.
    expect(cellLabel(cell('mpp', 'imports', 'import'))).toBe('partiel F2 — MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21)');
    expect(cellShortLabel(cell('mpp', 'imports', 'preview'))).toBe('partiellement pris en charge');
    expect(cellLabel(cell('vcf', 'imports', 'import'))).toBe('couvert F2');
    expect(cellLabel(cell('vcf', 'imports', 'preview'))).toBe('couvert F1');
    expect(cellLabel(cell('xlsx', 'connectors', 'export'))).toBe('couvert F2');
    expect(cellLabel(cell('ics', 'connectors', 'export'))).toBe('couvert F2');
    expect(rows.filter((r) => FORMAT_OPERATIONS.some((op) => r.cells[op].state === 'undeclared'))).toEqual([]);
    expect(proofTag('odt', 'generate')).toBe('formats:odt:generate');
  });
});

describe('matrice commitée et corpus reproductible (formats:matrice)', () => {
  it('textes visibles de l’écran sans identifiant technique (demande U-4, MC73-L-3) : noms et notes ; précisions techniques à part', () => {
    // Codes de lot, d'écart, de décision ou de revue (« FMT-4 », « EC-31 », « R-44 », « MC73-L-2 »), niveau de fidélité (« F1 » à « F3 », MC74-L-2), chantier, chemin du dépôt.
    const technical = /\b[A-Z]{1,4}\d*-\d|\bF[1-3]\b|chantier [A-Z]\b|`|docs\//u;
    for (const f of FORMAT_INVENTORY) {
      expect(f.label, f.key).not.toMatch(technical);
      if (f.note) expect(f.note, f.key).not.toMatch(technical);
    }
    // Les précisions retirées des notes restent dites, dans « Détails techniques » et la matrice (MC73-L-2).
    expect(FORMAT_INVENTORY.find((f) => f.key === 'one')!.technicalNote).toContain('R-44');
    expect(renderMatrixMarkdown()).toContain('R-44, `docs/formats/ECHANTILLONS_TIERS.md`');
  });

  it('docs/formats/MATRICE.md est identique à la matrice produite par les déclarations', () => {
    const produced = renderMatrixMarkdown();
    if (process.env.UPDATE_FORMATS_MATRIX === '1') writeFileSync(MATRIX_FILE, produced);
    expect(existsSync(MATRIX_FILE)).toBe(true);
    expect(readFileSync(MATRIX_FILE, 'utf8')).toBe(produced);
  });

  it('chaque fichier du corpus commité a le contenu que produit le script de génération', () => {
    for (const f of CORPUS) {
      const committed = join(CORPUS_DIR, f.file);
      if (process.env.UPDATE_FORMATS_CORPUS === '1') {
        rmSync(committed, { force: true });
        buildCorpusFile(f, committed);
      }
      const fresh = buildCorpusFile(f, join(tmp, f.file));
      expect(existsSync(committed), f.file).toBe(true);
      expect(corpusContent(committed), f.file).toBe(corpusContent(fresh));
    }
    // Chaque format couvert du module Documents a au moins un fichier exploitable dans le corpus.
    for (const d of DOCUMENTS_FORMATS) expect(CORPUS.some((f) => f.format === d.format && f.kind === 'valid'), d.format).toBe(true);
  });
});
