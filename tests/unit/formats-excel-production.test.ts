/**
 * Recette Excel/XLSB (FMT.recette-excel-vm) : production RÉELLE des cas par l'export XLSB du produit
 * (`scripts/qualification/formats/prepare-excel-cases.ts`), publication des fichiers obtenus, et commande
 * `prepare-excel.mjs` de bout en bout dans une copie jetable et validée du dépôt. Sous Linux (et sous `node`) seulement
 * pour ce qui est vérifié ici : rien n'y ouvre Excel ; la relecture se fait par le même SheetJS que l'export, ce qui
 * éprouve l'oracle écrit à la main contre les octets réels, PAS la lecture par Excel.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CASES, decodeEvidence, digest, expectedWorkbook, readEvidence, validateManifest, type ExpectedCell, type ExpectedWorkbook } from '../../scripts/qualification/formats/excel-contract.mjs';
import { publishPreparedCases } from '../../scripts/qualification/formats/export-publication.mjs';
import { run as preflight } from '../../scripts/qualification/formats/verify-excel.mjs';
import { produce, removeTreeSync, type PreparedManifest } from '../../scripts/qualification/formats/prepare-excel-cases';
// @ts-expect-error Script de préparation hors ligne en JavaScript.
import { prepareSheetjs } from '../../scripts/sheetjs/prepare.mjs';

const WIN = process.platform === 'win32';
const repo = resolve('.');
const root = mkdtempSync(join(tmpdir(), 'pos-excel-production-'));
const component = join(root, 'component'), stage = join(root, 'cases');
let manifest: PreparedManifest;

beforeAll(async () => {
  prepareSheetjs(component); mkdirSync(stage, { mode: 0o700 });
  manifest = await produce(repo, stage, component, root, 'a'.repeat(40));
}, 120_000);
afterAll(() => { removeTreeSync(root); });

interface SheetjsCell { t: string; v: unknown; f?: string; z?: string }
interface SheetjsBook {
  SheetNames: string[];
  Sheets: Record<string, Record<string, unknown>>;
  Workbook: { Sheets: { Hidden: number }[]; WBProps: { date1904: boolean } };
}
interface SheetjsEngine {
  read: (bytes: Buffer, options: Record<string, unknown>) => SheetjsBook;
  utils: { encode_range: (range: unknown) => string };
}
const engine = async () => (await import(pathToFileURL(resolve('scripts/sheetjs/vendor/xlsx-0.20.3/xlsx.mjs')).href)) as SheetjsEngine;

/** Classeur relu par SheetJS, mis au format de l'observation (mêmes cellules que l'oracle). */
async function readBack(bytes: Buffer): Promise<ExpectedWorkbook> {
  const xlsx = await engine(), book = xlsx.read(bytes, { type: 'buffer', cellNF: true, cellStyles: true });
  const kinds: Record<string, ExpectedCell['kind']> = { s: 'text', n: 'number', b: 'boolean' };
  return { date1904: book.Workbook.WBProps.date1904, sheets: book.SheetNames.map((name, index) => {
    const sheet = book.Sheets[name]!, expected = expectedWorkbook('xlsb-1900').sheets[index]!;
    return { name, visibility: (['visible', 'hidden', 'veryHidden'] as const)[book.Workbook.Sheets[index]!.Hidden]!,
      usedRange: sheet['!ref'] as string, merges: ((sheet['!merges'] ?? []) as unknown[]).map(range => xlsx.utils.encode_range(range)),
      cells: expected.cells.map(({ address }) => {
        const cell = sheet[address] as SheetjsCell | undefined;
        if (cell === undefined) return { address, kind: 'blank' as const, value: null, hasFormula: false, numberFormat: 'General' };
        return { address, kind: kinds[cell.t] ?? ('inconnu' as ExpectedCell['kind']), value: cell.v as ExpectedCell['value'], hasFormula: cell.f !== undefined, numberFormat: cell.z ?? 'General' };
      }) };
  }) };
}

describe('production réelle des cas (export XLSB du produit)', () => {
  it('trois XLSB réels, manifeste valide, fichiers en lecture seule', () => {
    expect(validateManifest(manifest)).toBe(manifest);
    expect(readdirSync(stage).sort()).toEqual(CASES.map(c => `${c.id}.xlsb`).sort());
    for (const item of manifest.cases) {
      const bytes = readFileSync(join(stage, item.file));
      expect(bytes.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4]))).toBe(true);
      expect({ sha256: digest(bytes), bytes: bytes.length }).toEqual({ sha256: item.sha256, bytes: item.bytes });
      if (!WIN) expect(statSync(join(stage, item.file)).mode & 0o777).toBe(0o400);
    }
    // Les dossiers de travail de l'export sont retirés par le produit lui-même.
    expect(readdirSync(root).sort()).toEqual(['cases', 'component']);
  });
  it.each(CASES.map(c => c.id))('l’oracle écrit à la main concorde avec la relecture SheetJS du XLSB réel : %s', async id => {
    const item = manifest.cases.find(c => c.id === id)!;
    expect(await readBack(readFileSync(join(stage, item.file)))).toEqual(expectedWorkbook(id));
  });
  it('le cas XLTX donne exactement les octets du cas XLSX aux dates 1900 : aucune observation Excel distincte', () => {
    const [xlsb, , xltx] = manifest.cases;
    expect(xltx!.sha256).toBe(xlsb!.sha256);
    expect(xltx!.sourceSha256).not.toBe(xlsb!.sourceSha256); // Sources différentes (type de contenu « modèle »).
  });
  it('les cas réels se publient et passent le contrôle préalable', () => {
    const out = join(root, 'publication');
    const { manifestSha256 } = publishPreparedCases(stage, out, manifest);
    const r = preflight(['--prepared', out, '--manifest-sha', manifestSha256]);
    expect(r.code).toBe(0); expect(r.report.status).toBe('INPUTS_MATCH_MANIFEST');
    expect(decodeEvidence(readEvidence(join(out, 'manifest.json'), 16384))).toEqual(manifest);
  });
});

const gitOk = spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t.t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t.t' } }).trim();

// Copie jetable validée (src, scripts, package*.json) : la commande exige un dépôt propre au commit demandé, ce que n'est
// pas l'arbre de travail d'un développeur. `node_modules` y est relié (jonction sous Windows), hors des chemins attestés.
describe.skipIf(!gitOk)('commande prepare-excel.mjs de bout en bout', { timeout: 180_000 }, () => {
  let base = '', copy = '', temp = '', head = '';
  beforeAll(() => {
    base = mkdtempSync(join(tmpdir(), 'pos-excel-commande-')); copy = join(base, 'depot'); temp = join(base, 'tmp');
    mkdirSync(copy); mkdirSync(temp);
    // Fichiers suivis et nouveaux de l'arbre de travail, sans les ignorés (produits de construction éventuels).
    const files = git(repo, 'ls-files', '-z', '-co', '--exclude-standard', '--', 'src', 'scripts', 'package.json', 'package-lock.json')
      .split('\0').filter(file => file !== '' && existsSync(join(repo, file)));
    for (const file of files) { mkdirSync(dirname(join(copy, file)), { recursive: true }); copyFileSync(join(repo, file), join(copy, file)); }
    symlinkSync(join(repo, 'node_modules'), join(copy, 'node_modules'), 'junction');
    git(copy, 'init', '-q'); git(copy, 'add', 'src', 'scripts', 'package.json', 'package-lock.json'); git(copy, 'commit', '-qm', 'copie');
    head = git(copy, 'rev-parse', 'HEAD');
  }, 120_000);
  afterAll(() => { if (base) removeTreeSync(base); });
  const prepare = (out: string, sha = head) => spawnSync(process.execPath, [join(copy, 'scripts/qualification/formats/prepare-excel.mjs'), '--out', out, '--source-sha', sha],
    { encoding: 'utf8', timeout: 150_000, env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp } });

  it('publie trois XLSB et le manifeste, retire son dossier temporaire, sortie déterministe', () => {
    const first = prepare(join(base, 'sortie-1'));
    expect(first.stderr).toBe(''); expect(first.status).toBe(0);
    const report = JSON.parse(first.stdout) as Record<string, unknown>;
    expect(report).toMatchObject({ status: 'SYNTHETIC_INPUTS_PREPARED', sourceSha: head, cases: 3, excelExecuted: false, productWindowsQualified: false });
    expect(readdirSync(join(base, 'sortie-1')).sort()).toEqual(['manifest.json', 'xlsb-1900.xlsb', 'xlsb-1904.xlsb', 'xltx-1900.xlsb']);
    expect(digest(readFileSync(join(base, 'sortie-1', 'manifest.json')))).toBe(report.manifestSha256);
    expect(readdirSync(temp)).toEqual([]); // Dossier de préparation retiré (removeTreeSync), rien d'autre laissé.
    const check = preflight(['--prepared', join(base, 'sortie-1'), '--manifest-sha', report.manifestSha256 as string]);
    expect(check.code).toBe(0);
    // Mêmes sources, même commit : mêmes octets et même manifeste.
    const second = prepare(join(base, 'sortie-2'));
    expect(second.status).toBe(0); expect((JSON.parse(second.stdout) as Record<string, unknown>).manifestSha256).toBe(report.manifestSha256);
  });
  it('refuse un autre commit, une destination existante ou un fichier ignoré parmi les sources, sans rien écrire', () => {
    const other = prepare(join(base, 'refus-1'), 'f'.repeat(40));
    expect(other.status).toBe(3); expect(other.stderr).toBe('FORMAT_SYNTHETIC_PREPARATION_FAILED\n'); expect(other.stdout).toBe('');
    mkdirSync(join(base, 'existante')); writeFileSync(join(base, 'existante', 'garder'), 'x');
    expect(prepare(join(base, 'existante')).status).toBe(3);
    expect(readdirSync(join(base, 'existante'))).toEqual(['garder']);
    writeFileSync(join(copy, '.gitignore'), '*.log\n'); git(copy, 'add', '.gitignore'); git(copy, 'commit', '-qm', 'ignore');
    writeFileSync(join(copy, 'src', 'zz-ignored.log'), 'x');
    try {
      const ignored = prepare(join(base, 'refus-2'), git(copy, 'rev-parse', 'HEAD'));
      expect(ignored.status).toBe(3);
    } finally { rmSync(join(copy, 'src', 'zz-ignored.log')); }
    for (const name of ['refus-1', 'refus-2']) expect(readdirSync(base)).not.toContain(name);
    expect(readdirSync(temp)).toEqual([]);
  });
});
