/**
 * Recette Excel/XLSB (FMT.recette-excel-vm) : contrat de comparaison et lectures bornées de
 * `scripts/qualification/formats/excel-contract.mjs` et `verify-excel.mjs`. Essais du contrat seulement : ni Excel, ni
 * Windows, ni export XLSB réel ici (l'export réel est éprouvé par `formats-excel-production.test.ts`). Observations et
 * octets des cas sont synthétiques : une charge « PK… » n'est pas un classeur.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CASES, ENGINE_SHA256, FIXTURE_BLOB, SAME_BYTES, WORKER_SHA256, compareExcel, decodeEvidence, digest, expectedWorkbook,
  gitBlob, readEvidence, validateManifest, type ExcelManifest, type ExpectedWorkbook,
} from '../../scripts/qualification/formats/excel-contract.mjs';
import { run } from '../../scripts/qualification/formats/verify-excel.mjs';

const WIN = process.platform === 'win32';
const cli = resolve('scripts/qualification/formats/verify-excel.mjs');
const sourceSha = 'a'.repeat(40);
const payload = Buffer.from('PK\x03\x04SYNTHETIC-IO-ONLY-NOT-A-WORKBOOK', 'binary');

interface ObservedCase {
  id: string; inputSha256: string; afterSha256: string; readOnly: boolean; hasVbaProject: boolean; connectionCount: number;
  linkCount: number; nameCount: number; sheetCount: number; fileFormat: number; workbook: ExpectedWorkbook;
}
interface Observation {
  schema: string; sourceSha: string; manifestSha256: string; status: string; reason: string | null; excelVersion: string | null;
  excelBuild: string | null; cleanupSucceeded: boolean;
  policy: { macroSecurity: number; eventsEnabled: boolean; updateLinksArgument: number; ignoreRemoteRequests: boolean } | null;
  results: ObservedCase[];
}

const manifest = (): ExcelManifest => ({ schema: 'project-os-excel-input/1', sourceSha, fixtureBlob: FIXTURE_BLOB,
  engineSha256: ENGINE_SHA256, workerSha256: WORKER_SHA256,
  cases: CASES.map(({ id }) => ({ id, file: `${id}.xlsb`, sourceSha256: 'b'.repeat(64), sha256: digest(payload), bytes: payload.length })) });
const manifestBytes = (m: ExcelManifest) => Buffer.from(JSON.stringify(m) + '\n');
const observation = (m: ExcelManifest): Observation => ({ schema: 'project-os-excel-observation/1', sourceSha: m.sourceSha,
  manifestSha256: digest(manifestBytes(m)), status: 'OBSERVED', reason: null, excelVersion: '16.0', excelBuild: '12345', cleanupSucceeded: true,
  policy: { macroSecurity: 3, eventsEnabled: false, updateLinksArgument: 0, ignoreRemoteRequests: true },
  results: m.cases.map(item => ({ id: item.id, inputSha256: item.sha256, afterSha256: item.sha256, readOnly: true,
    hasVbaProject: false, connectionCount: 0, linkCount: 0, nameCount: 0, sheetCount: 2, fileFormat: 50, workbook: expectedWorkbook(item.id) })) });
const compare = (m: ExcelManifest, o: unknown) => compareExcel(m, o, digest(manifestBytes(m)));
const cellsOf = (o: Observation, sheet = 0) => o.results[0]!.workbook.sheets[sheet]!.cells;
const withTemp = <T>(fn: (dir: string) => T): T => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-excel-contrat-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const withInputs = <T>(fn: (dir: string, m: ExcelManifest) => T): T => withTemp(dir => {
  const m = manifest();
  writeFileSync(join(dir, 'manifest.json'), manifestBytes(m));
  for (const c of m.cases) writeFileSync(join(dir, c.file), payload);
  return fn(dir, m);
});

// Attentes écrites d'après scripts/sheetjs/fixtures.ts, pas d'après une relecture de l'export.
describe('oracle écrit à la main', () => {
  it('épingle trois cas et des numéros de série distincts pour les dates 1900 et 1904', () => {
    expect(CASES.map(c => c.id)).toEqual(['xlsb-1900', 'xlsb-1904', 'xltx-1900']);
    const a = expectedWorkbook('xlsb-1900'), b = expectedWorkbook('xlsb-1904');
    expect(a.date1904).toBe(false); expect(b.date1904).toBe(true);
    expect(a.sheets[0]!.cells.find(c => c.address === 'B5')!.value).toBe(46308.5);
    expect(b.sheets[0]!.cells.find(c => c.address === 'B5')!.value).toBe(44846.5);
    expect(a.sheets[0]!.cells.find(c => c.address === 'B1')!.value).toBe('=2+2');
    expect(a.sheets[0]!.merges).toEqual(['C1:D1']);
    expect(a.sheets[1]!.name).toBe('Feuille 2 α'); expect(a.sheets[1]!.visibility).toBe('hidden');
    expect(a.sheets[0]!.cells).toHaveLength(20); expect(a.sheets[1]!.cells).toHaveLength(3);
  });
  it('distingue texte vide, cellule vide, booléens et zéros initiaux', () => {
    const cells = expectedWorkbook('xlsb-1900').sheets[0]!.cells, at = (address: string) => cells.find(c => c.address === address)!;
    expect(at('A2')).toMatchObject({ kind: 'text', value: '' });
    expect(at('B2')).toMatchObject({ kind: 'blank', value: null });
    expect(at('D3').value).toBe(false);
    expect(at('D5').value).toBe('000012345678901234567890');
    expect(cells[0]!.value).toBe('é 漢字 🙂\nDeuxième ligne');
  });
  it('rend des attentes neuves à chaque appel ; un cas inconnu est refusé', () => {
    const a = expectedWorkbook('xlsb-1900'); a.sheets[0]!.cells[0]!.value = 'modifié';
    expect(expectedWorkbook('xlsb-1900').sheets[0]!.cells[0]!.value).not.toBe('modifié');
    expect(() => expectedWorkbook('inconnu')).toThrow();
  });
  it('empreinte Git d’un fichier vide conforme à la définition de Git', () => {
    expect(gitBlob(Buffer.alloc(0))).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
  });
});

describe('comparaison d’une observation', () => {
  it('une observation synthétique concordante ne déclare aucune qualification (OS, produit, compte standard)', () => {
    const m = manifest(), r = compare(m, observation(m));
    expect(r.status).toBe('OBSERVED_MATCH'); expect(r.casesCompared).toBe(3);
    for (const key of ['productWindowsQualified', 'standardAccountQualified', 'applicationUiQualified', 'authenticityAttested'] as const) expect(r[key]).toBe(false);
  });
  it.each<[string, (o: Observation) => void, string]>([
    ['valeur différente', o => { cellsOf(o)[0]!.value = 'wrong'; }, 'WORKSHEET_CONTENT'],
    ['formule introduite', o => { cellsOf(o)[1]!.hasFormula = true; }, 'WORKSHEET_CONTENT'],
    ['texte vide perdu', o => { Object.assign(cellsOf(o)[4]!, { kind: 'blank', value: null }); }, 'WORKSHEET_CONTENT'],
    ['booléen changé en nombre', o => { Object.assign(cellsOf(o)[10]!, { kind: 'number', value: 1 }); }, 'WORKSHEET_CONTENT'],
    ['zéros initiaux perdus', o => { cellsOf(o)[19]!.value = '12345678901234567890'; }, 'WORKSHEET_CONTENT'],
    ['espaces perdus', o => { cellsOf(o, 1)[2]!.value = 'espaces'; }, 'WORKSHEET_CONTENT'],
    ['feuille masquée devenue visible', o => { o.results[0]!.workbook.sheets[1]!.visibility = 'visible'; }, 'WORKSHEET_CONTENT'],
    ['fusion perdue', o => { o.results[0]!.workbook.sheets[0]!.merges = []; }, 'WORKSHEET_CONTENT'],
    ['format numérique changé', o => { cellsOf(o)[17]!.numberFormat = 'General'; }, 'WORKSHEET_CONTENT'],
    ['système de dates changé', o => { o.results[0]!.workbook.date1904 = true; }, 'DATE_SYSTEM'],
    ['plage utilisée changée', o => { o.results[0]!.workbook.sheets[0]!.usedRange = 'A1:D6'; }, 'WORKSHEET_CONTENT'],
    ['cellule manquante', o => { cellsOf(o).pop(); }, 'WORKSHEET_CONTENT'],
    ['cellule déplacée', o => { cellsOf(o)[0]!.address = 'E1'; }, 'WORKSHEET_CONTENT'],
    ['ouverture non en lecture seule', o => { o.results[0]!.readOnly = false; }, 'NOT_READ_ONLY'],
    ['source modifiée', o => { o.results[0]!.inputSha256 = 'c'.repeat(64); }, 'INPUT_CHANGED'],
    ['fichier modifié après lecture', o => { o.results[0]!.afterSha256 = 'd'.repeat(64); }, 'INPUT_CHANGED'],
    ['projet VBA détecté', o => { o.results[0]!.hasVbaProject = true; }, 'UNEXPECTED_STRUCTURE'],
    ['connexion externe', o => { o.results[0]!.connectionCount = 1; }, 'UNEXPECTED_STRUCTURE'],
    ['lien externe', o => { o.results[0]!.linkCount = 1; }, 'UNEXPECTED_STRUCTURE'],
    ['plage nommée', o => { o.results[0]!.nameCount = 1; }, 'UNEXPECTED_STRUCTURE'],
    ['feuille de graphique ou de macro', o => { o.results[0]!.sheetCount = 3; }, 'UNEXPECTED_STRUCTURE'],
    ['XLSX au lieu de XLSB', o => { o.results[0]!.fileFormat = 51; }, 'UNEXPECTED_STRUCTURE'],
    ['nettoyage en échec', o => { o.cleanupSucceeded = false; }, 'CLEANUP_FAILED'],
  ])('différence de données ou de structure refusée : %s', (_name, mutate, code) => {
    const m = manifest(), o = observation(m); mutate(o); const r = compare(m, o);
    expect(r.status).toBe('MISMATCH'); expect(r.differences.some(d => d.code === code)).toBe(true);
    expect(JSON.stringify(r)).not.toContain('wrong'); expect(r.productWindowsQualified).toBe(false);
  });
  it.each(['WINDOWS_REQUIRED', 'EXCEL_NOT_INSTALLED', 'DISPOSABLE_SESSION_REQUIRED', 'INTERACTIVE_DESKTOP_REQUIRED'])('absence d’Excel ou de session : NOT_TESTED (%s)', reason => {
    const m = manifest(), o = { ...observation(m), status: 'UNAVAILABLE', reason, excelVersion: null, excelBuild: null, results: [], policy: null };
    expect(compare(m, o).status).toBe('NOT_TESTED');
  });
  it.each<[string, (o: Observation) => void]>([
    ['SHA de source différent', o => { o.sourceSha = 'e'.repeat(40); }],
    ['manifeste différent', o => { o.manifestSha256 = 'e'.repeat(64); }],
    ['cas manquant', o => { o.results.pop(); }],
    ['cas en double', o => { o.results[1] = structuredClone(o.results[0]!); }],
    ['champ de résultat inconnu', o => { Object.assign(o.results[0]!, { secret: 'not-allowed' }); }],
    ['chaîne au lieu d’un booléen', o => { Object.assign(o.results[0]!, { readOnly: 'true' }); }],
    ['nombre de cellule invalide', o => { cellsOf(o)[8]!.value = Infinity; }],
    ['adresse de cellule en double', o => { cellsOf(o)[1]!.address = 'A1'; }],
    ['sorte de cellule inconnue', o => { Object.assign(cellsOf(o)[0]!, { kind: 'formula' }); }],
    ['sécurité des macros non forcée', o => { o.policy!.macroSecurity = 1; }],
    ['événements actifs', o => { o.policy!.eventsEnabled = true; }],
    ['liens mis à jour', o => { o.policy!.updateLinksArgument = 3; }],
    ['requêtes DDE acceptées', o => { o.policy!.ignoreRemoteRequests = false; }],
    ['politique d’ouverture absente', o => { o.policy = null; }],
    ['fausse absence', o => { o.status = 'UNAVAILABLE'; o.reason = 'EXCEL_NOT_INSTALLED'; }],
    ['statut inconnu', o => { o.status = 'QUALIFIED'; }],
    ['indicateur de qualification forgé', o => { Object.assign(o, { productWindowsQualified: true }); }],
  ])('preuve invalide refusée : %s', (_name, mutate) => {
    const m = manifest(), o = observation(m); mutate(o); expect(() => compare(m, o)).toThrow();
  });
});

describe('manifeste des cas publiés', () => {
  it.each<[string, (m: ExcelManifest) => void]>([
    ['chemin arbitraire', m => { m.cases[0]!.file = '../secret.xlsb'; }], ['cas manquant', m => { m.cases.pop(); }],
    ['autre moteur', m => { m.engineSha256 = '0'.repeat(64); }], ['autre passerelle', m => { m.workerSha256 = '0'.repeat(64); }],
    ['fixture modifiée', m => { m.fixtureBlob = '0'.repeat(40); }], ['fichier énorme', m => { m.cases[0]!.bytes = 11 * 1024 * 1024; }],
    ['fichier vide', m => { m.cases[0]!.bytes = 0; }], ['SHA de source invalide', m => { m.sourceSha = 'x'; }],
  ])('manifeste invalide refusé : %s', (_name, mutate) => {
    const m = manifest(); mutate(m); expect(() => validateManifest(m)).toThrow();
  });
  // Le cas XLTX donne les octets du cas XLSX 1900 (export de valeurs) : son ouverture dans Excel n'est pas une
  // observation distincte. Un manifeste qui l'en distingue est refusé, pour qu'un changement du producteur soit relu.
  it('le cas XLTX doit porter exactement les octets du cas XLSX aux dates 1900', () => {
    expect(SAME_BYTES).toEqual({ 'xltx-1900': 'xlsb-1900' });
    const m = manifest(); expect(validateManifest(m)).toBe(m);
    const other = Buffer.from('PK\x03\x04AUTRE-CHARGE', 'binary');
    Object.assign(m.cases[2]!, { sha256: digest(other), bytes: other.length });
    expect(() => validateManifest(m)).toThrow('FORMAT_EVIDENCE_INVALID');
    const sizeOnly = manifest(); sizeOnly.cases[2]!.bytes += 1;
    expect(() => validateManifest(sizeOnly)).toThrow('FORMAT_EVIDENCE_INVALID');
  });
});

describe('lectures bornées et JSON strict', () => {
  it.each<[string, Buffer]>([
    ['clé en double', Buffer.from('{"a":1,"a":2}')], ['clé en double échappée', Buffer.from('{"a":1,"\\u0061":2}')],
    ['doublon imbriqué', Buffer.from('{"a":[{"b":1,"b":2}]}')], ['imbrication excessive', Buffer.from('['.repeat(20) + '0' + ']'.repeat(20))],
    ['nombre non fini', Buffer.from('{"a":1e999}')], ['texte après la valeur', Buffer.from('{"a":1}x')],
    ['UTF-8 invalide', Buffer.from([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d])], ['BOM', Buffer.from('\uFEFF{}')],
    ['trop volumineux', Buffer.alloc(131073, 32)],
  ])('le lecteur JSON refuse : %s', (_name, bytes) => { expect(() => decodeEvidence(bytes)).toThrow(); });
  it('accepte les décimaux de PowerShell et les guillemets échappés', () => {
    expect(decodeEvidence(Buffer.from('{"value":42.0,"v":"a\\"b","b":[true,false,null]}'))).toEqual({ value: 42, v: 'a"b', b: [true, false, null] });
  });
  it('lecture bornée sans modifier les octets', () => withTemp(dir => {
    const file = join(dir, 'r'); writeFileSync(file, 'é');
    expect(readEvidence(file).toString()).toBe('é'); expect(readFileSync(file, 'utf8')).toBe('é');
  }));
  it('refuse un dossier, un fichier vide et un fichier trop grand', () => withTemp(dir => {
    expect(() => readEvidence(dir)).toThrow();
    const p = join(dir, 'p'); writeFileSync(p, ''); expect(() => readEvidence(p)).toThrow();
    writeFileSync(p, '123'); expect(() => readEvidence(p, 2)).toThrow();
  }));
  // Lien symbolique de fichier : privilège requis sous Windows (hors mode développeur) ; l'ouvrier hébergé est administrateur
  // (D-226) : le lien y est créé et le refus éprouvé ; sans privilège, saut motivé (EPERM). Hors Windows : inchangé.
  it('refuse un lien final sans lire sa cible', ctx => withTemp(dir => {
    const file = join(dir, 'target'), link = join(dir, 'link'); writeFileSync(file, 'private');
    try { symlinkSync(file, link); } catch (e) {
      if (WIN && ['EPERM', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) return ctx.skip('Lien symbolique de fichier non permis sur ce poste Windows (privilège absent).');
      throw e;
    }
    expect(() => readEvidence(link)).toThrow();
  }));
});

describe('commande verify-excel.mjs', () => {
  it('le contrôle préalable vérifie les octets sans tenir une charge « PK » factice pour un classeur validé', () => withInputs((dir, m) => {
    const r = run(['--prepared', dir, '--manifest-sha', digest(manifestBytes(m))]);
    expect(r.code).toBe(0);
    expect(r.report).toMatchObject({ status: 'INPUTS_MATCH_MANIFEST', authenticityAttested: false, productWindowsQualified: false });
  }));
  it('la comparaison ne réussit que pour l’observation complète et concordante', () => withInputs((dir, m) => {
    const file = join(dir, 'observation.json'); writeFileSync(file, JSON.stringify(observation(m)));
    const r = spawnSync(process.execPath, [cli, '--prepared', dir, '--manifest-sha', digest(manifestBytes(m)), '--observation', file], { encoding: 'utf8', timeout: 20_000 });
    expect(r.stderr).toBe(''); expect(r.status).toBe(0);
    expect((JSON.parse(r.stdout) as { status: string }).status).toBe('OBSERVED_MATCH');
  }));
  it('absence : code 2 ; différence : code 1', () => withInputs((dir, m) => {
    const file = join(dir, 'observation.json'), args = ['--prepared', dir, '--manifest-sha', digest(manifestBytes(m)), '--observation', file];
    writeFileSync(file, JSON.stringify({ ...observation(m), status: 'UNAVAILABLE', reason: 'EXCEL_NOT_INSTALLED', excelVersion: null, excelBuild: null, results: [], policy: null }));
    expect(run(args).code).toBe(2);
    const changed = observation(m); changed.results[0]!.workbook.date1904 = true; writeFileSync(file, JSON.stringify(changed));
    expect(run(args).code).toBe(1);
  }));
  it('un manifeste ou un cas altéré est refusé avant toute observation', () => withInputs((dir, m) => {
    const args = ['--prepared', dir, '--manifest-sha', digest(manifestBytes(m))];
    writeFileSync(join(dir, m.cases[0]!.file), 'changed'); expect(() => run(args)).toThrow();
    writeFileSync(join(dir, m.cases[0]!.file), payload); expect(() => run(['--prepared', dir, '--manifest-sha', '0'.repeat(64)])).toThrow();
  }));
  it('une publication marquée INCOMPLETE est refusée même avec un manifeste', () => withInputs((dir, m) => {
    writeFileSync(join(dir, 'INCOMPLETE.json'), '{}');
    expect(() => run(['--prepared', dir, '--manifest-sha', digest(manifestBytes(m))])).toThrow('INCOMPLETE_PUBLICATION');
  }));
  it.each([[], ['--prepared'], ['--unknown', 'PRIVATE_CANARY'], ['--prepared', 'PRIVATE_CANARY', '--prepared', 'x'], ['--pre', 'x'], ['--prepared', 'x', '--manifest-sha', 'no']].map(args => ({ args })))(
    'arguments invalides $args : code 3 fermé, aucun texte reflété', ({ args }) => {
      const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 20_000 });
      expect(r.status).toBe(3); expect(r.stderr).toBe('FORMAT_EVIDENCE_INVALID\n'); expect(r.stdout).toBe('');
    });
});
