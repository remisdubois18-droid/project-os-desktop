/**
 * Recette Excel/XLSB (FMT.recette-excel-vm) : reçu du superviseur, publication des exports, attestation des sources par
 * un vrai Git, verdict final, et gardes textuelles sur le code natif. Windows et Excel ne sont JAMAIS simulés comme des
 * exécutions natives réussies : les reçus sont synthétiques ; les gardes textuelles ne compilent pas le C# et n'analysent
 * pas le PowerShell (code natif jamais exécuté à ce jour).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CASES, ENGINE_SHA256, FIXTURE_BLOB, WORKER_SHA256, digest, expectedWorkbook, type ExcelManifest } from '../../scripts/qualification/formats/excel-contract.mjs';
import { assertOrdinaryAncestors, attestSource, outsideOutput, publishPreparedCases } from '../../scripts/qualification/formats/export-publication.mjs';
import { SUPERVISION_FIELDS, validateSupervision, type SupervisionReceipt } from '../../scripts/qualification/formats/supervision-contract.mjs';
import { run as preflight } from '../../scripts/qualification/formats/verify-excel.mjs';
import { verifySupervised } from '../../scripts/qualification/formats/verify-supervised-excel.mjs';
import { removeTreeSync } from '../../src/backend/util/files';

const WIN = process.platform === 'win32';
const hash = 'b'.repeat(64);
const folder = resolve('scripts/qualification/formats');
const source = (name: string) => readFileSync(join(folder, name), 'utf8');
/** Code sans les lignes de commentaire (`#` PowerShell, `//` C#). */
const code = (text: string) => text.replace(/^\s*(?:#|\/\/).*$/gm, '');

// Reçu SYNTHÉTIQUE pour éprouver le validateur, pas un processus Windows observé.
const receipt = (): SupervisionReceipt => ({ schema: 'project-os-excel-supervision/1', manifestSha256: hash, status: 'OBSERVATION_COMPLETE', reason: null,
  excelExecutableSha256: 'e'.repeat(64), timeoutSeconds: 120, timedOut: false, workerExitCode: 0, activationAttempted: true,
  excelIdentityVerified: true, excelAssignedToJob: true, excelPid: 54321, excelCreationTime: '133700000000000000', workerExited: true,
  excelExited: true, jobEmpty: true, jobClosed: true, untrackedActivationPossible: false, unexpectedExcelPresent: false,
  cleanupSucceeded: true, observationSha256: 'c'.repeat(64), windowsExecuted: true, productWindowsQualified: false });
// Retrait par `removeTreeSync` : les publications écrivent en 0o400 (lecture seule sous Windows) et l'un des essais
// place une jonction, retirée sans être suivie.
const withRoot = <T>(fn: (dir: string) => T): T => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-excel-supervision-'));
  try { return fn(dir); } finally { removeTreeSync(dir); }
};

describe('reçu du superviseur (supervision-contract.mjs)', () => {
  it('accepte un reçu synthétique complet sans lui conférer d’authenticité', () => {
    const r = receipt(); expect(Object.keys(r)).toHaveLength(SUPERVISION_FIELDS.length);
    expect(validateSupervision(r, hash)).toBe(r); expect(r.productWindowsQualified).toBe(false);
  });
  it.each<[string, (r: SupervisionReceipt) => void]>([
    ['champ manquant', r => { Reflect.deleteProperty(r, 'jobClosed'); }], ['champ en trop', r => { Object.assign(r, { secret: 'CANARY' }); }],
    ['statut inconnu', r => { Object.assign(r, { status: 'QUALIFIED' }); }], ['fausse qualification', r => { Object.assign(r, { productWindowsQualified: true }); }],
    ['nettoyage absent', r => { r.cleanupSucceeded = false; }], ['Job non vide', r => { r.jobEmpty = false; }],
    ['Job non fermé', r => { r.jobClosed = false; }], ['observateur encore actif', r => { r.workerExited = false; }],
    ['Excel encore actif', r => { r.excelExited = false; }], ['identité non vérifiée', r => { r.excelIdentityVerified = false; }],
    ['Excel hors du Job', r => { r.excelAssignedToJob = false; }], ['heure de création absente', r => { r.excelCreationTime = null; }],
    ['PID nul', r => { r.excelPid = 0; }], ['PID en texte', r => { Object.assign(r, { excelPid: '54321' }); }],
    ['heure de création hors bornes', r => { r.excelCreationTime = '9999999999999999999'; }],
    ['délai dépassé', r => { r.timedOut = true; }], ['observateur en échec', r => { r.workerExitCode = 3; }],
    ['activation non suivie', r => { r.untrackedActivationPossible = true; }], ['Excel inconnu encore présent', r => { r.unexpectedExcelPresent = true; }],
    ['Windows non exécuté', r => { r.windowsExecuted = false; }], ['activation absente', r => { r.activationAttempted = false; }],
    ['empreinte d’observation absente', r => { r.observationSha256 = null; }], ['autre manifeste', r => { r.manifestSha256 = 'd'.repeat(64); }],
    ['délai excessif', r => { r.timeoutSeconds = 301; }], ['booléen en texte', r => { Object.assign(r, { jobClosed: 'true' }); }],
    ['empreinte de l’exécutable absente', r => { r.excelExecutableSha256 = null; }],
  ])('reçu synthétique incohérent refusé : %s', (_name, mutate) => {
    const r = receipt(); mutate(r); expect(() => validateSupervision(r, hash)).toThrow();
  });
  it('une activation COM bloquée sans Excel identifié ne peut pas déclarer le nettoyage réussi', () => {
    const r: SupervisionReceipt = { ...receipt(), status: 'FAILED', reason: 'CLEANUP_UNPROVEN', timedOut: true, workerExitCode: 3,
      excelPid: null, excelCreationTime: null, excelIdentityVerified: false, excelAssignedToJob: false, excelExited: false,
      untrackedActivationPossible: true, cleanupSucceeded: false, observationSha256: null };
    expect(validateSupervision(r, hash).status).toBe('FAILED'); r.cleanupSucceeded = true; expect(() => validateSupervision(r, hash)).toThrow();
  });
  it('un délai dépassé après identification peut garder un vrai nettoyage, jamais devenir une réussite', () => {
    const r: SupervisionReceipt = { ...receipt(), status: 'FAILED', reason: 'TIMEOUT', timedOut: true, workerExitCode: 3, observationSha256: null };
    expect(validateSupervision(r, hash).status).toBe('FAILED'); r.status = 'OBSERVATION_COMPLETE'; expect(() => validateSupervision(r, hash)).toThrow();
  });
});

const fake = Buffer.from('PK\x03\x04SYNTHETIC_VALIDATOR_TEST_NOT_A_WORKBOOK');
const manifest = (): ExcelManifest => ({ schema: 'project-os-excel-input/1', sourceSha: 'a'.repeat(40), fixtureBlob: FIXTURE_BLOB,
  engineSha256: ENGINE_SHA256, workerSha256: WORKER_SHA256,
  cases: CASES.map(c => ({ id: c.id, file: `${c.id}.xlsb`, sourceSha256: 'd'.repeat(64), sha256: digest(fake), bytes: fake.length })) });
function stage(p: string): [string, ExcelManifest] {
  const dir = join(p, 'stage'); mkdirSync(dir); const m = manifest();
  for (const c of m.cases) writeFileSync(join(dir, c.file), fake);
  return [dir, m];
}

describe('publication des exports (export-publication.mjs)', () => {
  it('réserve un dossier neuf et n’écrit le manifeste qu’après les deux recontrôles des sources', () => withRoot(p => {
    const [dir, m] = stage(p), out = join(p, 'out'); let checks = 0;
    const v = publishPreparedCases(dir, out, m, () => checks++);
    expect(checks).toBe(2); expect(existsSync(join(out, 'INCOMPLETE.json'))).toBe(false);
    expect(v.manifestSha256).toBe(digest(readFileSync(join(out, 'manifest.json'))));
    expect(preflight(['--prepared', out, '--manifest-sha', v.manifestSha256]).code).toBe(0);
  }));
  it('un second recontrôle en échec ne publie jamais de manifeste utilisable', () => withRoot(p => {
    const [dir, m] = stage(p), out = join(p, 'out'); let checks = 0;
    expect(() => publishPreparedCases(dir, out, m, () => { if (++checks === 2) throw new Error('source changed'); })).toThrow();
    expect(existsSync(join(out, 'INCOMPLETE.json'))).toBe(true); expect(existsSync(join(out, 'manifest.json'))).toBe(false);
    writeFileSync(join(out, 'manifest.json'), JSON.stringify(m));
    expect(() => preflight(['--prepared', out, '--manifest-sha', digest(readFileSync(join(out, 'manifest.json')))])).toThrow();
  }));
  it('ne remplace jamais une tentative précédente', () => withRoot(p => {
    const [dir, m] = stage(p), out = join(p, 'out'); mkdirSync(out); writeFileSync(join(out, 'keep'), 'DO_NOT_TOUCH');
    expect(() => publishPreparedCases(dir, out, m)).toThrow();
    expect(readFileSync(join(out, 'keep'), 'utf8')).toBe('DO_NOT_TOUCH'); expect(existsSync(join(out, 'manifest.json'))).toBe(false);
  }));
  it('un cas altéré est refusé avant la réservation de la destination', () => withRoot(p => {
    const [dir, m] = stage(p), out = join(p, 'out'); writeFileSync(join(dir, m.cases[0]!.file), 'wrong');
    expect(() => publishPreparedCases(dir, out, m)).toThrow(); expect(existsSync(out)).toBe(false);
  }));
  it('un fichier inattendu dans la préparation empêche la publication', () => withRoot(p => {
    const [dir, m] = stage(p); writeFileSync(join(dir, 'extra'), 'x');
    expect(() => publishPreparedCases(dir, join(p, 'out'), m)).toThrow();
  }));
  // Jonction (sans privilège sous Windows) pour le dossier ; lien de fichier joué partout, saut motivé sous Windows seulement si le privilège manque (essai suivant).
  it('refuse un dossier parent lié', () => withRoot(p => {
    mkdirSync(join(p, 'actual')); writeFileSync(join(p, 'actual', 'case'), 'x'); symlinkSync(join(p, 'actual'), join(p, 'alias'), 'junction');
    expect(() => assertOrdinaryAncestors(join(p, 'alias', 'case'), true)).toThrow();
    expect(assertOrdinaryAncestors(join(p, 'actual', 'case'), true)).toBe(join(p, 'actual', 'case'));
  }));
  it('refuse un lien final', ctx => withRoot(p => {
    writeFileSync(join(p, 'case'), 'x');
    try { symlinkSync(join(p, 'case'), join(p, 'link')); } catch (e) {
      // Sous Windows le lien de fichier exige un privilège (l'ouvrier hébergé est administrateur, D-226) : saut motivé sinon.
      if (WIN && ['EPERM', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) return ctx.skip('Lien symbolique de fichier non permis sur ce poste Windows (privilège absent).');
      throw e;
    }
    expect(() => assertOrdinaryAncestors(join(p, 'link'), true)).toThrow();
  }));
  it('refuse une destination dans le dépôt, accepte un dossier voisin', () => withRoot(p => {
    mkdirSync(join(p, 'repo')); expect(() => outsideOutput(join(p, 'repo'), join(p, 'repo', 'out'))).toThrow();
    expect(outsideOutput(join(p, 'repo'), join(p, 'outside'))).toBe(join(p, 'outside'));
  }));
});

const gitOk = spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;
// Dépôt jetable : identité et signature fixées ici, indépendantes de la configuration du poste.
const git = (root: string, ...args: string[]) => execFileSync('git', ['-C', root, '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t.t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t.t' } }).trim();
function repository(p: string): [string, string] {
  const root = join(p, 'repo'); mkdirSync(join(root, 'src'), { recursive: true }); mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'src', 'one.ts'), 'export const x=1;\n'); writeFileSync(join(root, 'package-lock.json'), '{}\n');
  git(root, 'init', '-q'); git(root, 'add', '.'); git(root, 'commit', '-qm', 'fixture');
  return [root, git(root, 'rev-parse', 'HEAD')];
}

describe.skipIf(!gitOk)('attestation des sources par un vrai Git (attestSource)', () => {
  it('accepte un dépôt propre au commit demandé', () => withRoot(p => {
    const [root, head] = repository(p); expect(attestSource(root, head).sourceSha).toBe(head);
  }));
  it('refuse une modification suivie', () => withRoot(p => {
    const [root, head] = repository(p); writeFileSync(join(root, 'src', 'one.ts'), 'changed'); expect(() => attestSource(root, head)).toThrow();
  }));
  it('refuse un fichier non suivi qui masquerait un import', () => withRoot(p => {
    const [root, head] = repository(p); writeFileSync(join(root, 'src', 'one.js'), 'shadow'); expect(() => attestSource(root, head)).toThrow();
  }));
  it('refuse aussi un fichier ignoré qui masquerait un import', () => withRoot(p => {
    const [root] = repository(p); writeFileSync(join(root, '.gitignore'), '*.js\n'); git(root, 'add', '.gitignore'); git(root, 'commit', '-qm', 'ignore');
    writeFileSync(join(root, 'src', 'one.js'), 'shadow'); expect(() => attestSource(root, git(root, 'rev-parse', 'HEAD'))).toThrow();
  }));
  it.skipIf(WIN)('refuse un lien symbolique suivi parmi les sources', () => withRoot(p => {
    const [root] = repository(p); writeFileSync(join(p, 'outside'), 'external'); symlinkSync(join(p, 'outside'), join(root, 'src', 'shadow.ts'));
    git(root, 'add', 'src/shadow.ts'); git(root, 'commit', '-qm', 'link'); expect(() => attestSource(root, git(root, 'rev-parse', 'HEAD'))).toThrow();
  }));
  it('un GIT_DIR hérité ne désigne pas un autre dépôt', () => withRoot(p => {
    const [root, head] = repository(p), prior = process.env.GIT_DIR; process.env.GIT_DIR = join(p, 'nonexistent');
    try { expect(attestSource(root, head).sourceSha).toBe(head); } finally { if (prior === undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR = prior; }
  }));
});

function observation(m: ExcelManifest, h: string) {
  return { schema: 'project-os-excel-observation/1', sourceSha: m.sourceSha, manifestSha256: h, status: 'OBSERVED', reason: null,
    excelVersion: '16.0', excelBuild: '1', cleanupSucceeded: true,
    policy: { macroSecurity: 3, eventsEnabled: false, updateLinksArgument: 0, ignoreRemoteRequests: true },
    results: m.cases.map(c => ({ id: c.id, inputSha256: c.sha256, afterSha256: c.sha256, readOnly: true, hasVbaProject: false,
      connectionCount: 0, linkCount: 0, nameCount: 0, sheetCount: 2, fileFormat: 50, workbook: expectedWorkbook(c.id) })) };
}
function finalInputs(p: string) {
  const [dir, m] = stage(p), out = join(p, 'out'), { manifestSha256: h } = publishPreparedCases(dir, out, m);
  const o = join(p, 'observation.json'), s = join(p, 'supervision.json'); writeFileSync(o, JSON.stringify(observation(m, h)));
  const r: SupervisionReceipt = { ...receipt(), manifestSha256: h, observationSha256: digest(readFileSync(o)) }; writeFileSync(s, JSON.stringify(r));
  return { o, s, r, args: ['--prepared', out, '--manifest-sha', h, '--observation', o, '--supervision', s] };
}

describe('verdict final (verify-supervised-excel.mjs)', () => {
  it('lie le reçu synthétique complet aux octets exacts de l’observation', () => withRoot(p => {
    const { args } = finalInputs(p), r = verifySupervised(args);
    expect(r.code).toBe(0); expect(r.report).toMatchObject({ status: 'OBSERVED_MATCH', productWindowsQualified: false, authenticityAttested: false });
  }));
  it('une observation concordante ne masque pas un délai dépassé', () => withRoot(p => {
    const { args, s, r } = finalInputs(p);
    Object.assign(r, { status: 'FAILED', reason: 'TIMEOUT', timedOut: true, workerExitCode: 3 }); writeFileSync(s, JSON.stringify(r));
    const result = verifySupervised(args); expect(result.code).toBe(3); expect(result.report.status).toBe('SUPERVISION_FAILED');
  }));
  it('une observation remplacée est refusée malgré un cycle de vie réussi', () => withRoot(p => {
    const { args, o } = finalInputs(p); writeFileSync(o, readFileSync(o, 'utf8') + ' '); expect(() => verifySupervised(args)).toThrow();
  }));
  it('l’absence du reçu ne se rattrape pas par l’ancien comparateur', () => withRoot(p => {
    const { args, s } = finalInputs(p); rmSync(s); expect(() => verifySupervised(args)).toThrow();
  }));
  it('un cycle de vie valide ne masque pas une différence de contenu', () => withRoot(p => {
    const { args, s, o, r } = finalInputs(p), v = JSON.parse(readFileSync(o, 'utf8')) as ReturnType<typeof observation>;
    v.results[0]!.workbook.sheets[0]!.cells[0]!.value = 'wrong'; writeFileSync(o, JSON.stringify(v));
    r.observationSha256 = digest(readFileSync(o)); writeFileSync(s, JSON.stringify(r));
    expect(verifySupervised(args).code).toBe(1);
  }));
  it('les erreurs de la commande ne reflètent aucun texte fourni', () => {
    const r = spawnSync(process.execPath, [join(folder, 'verify-supervised-excel.mjs'), '--unknown', 'PRIVATE_SENTINEL'], { encoding: 'utf8', timeout: 20_000 });
    expect(r.status).toBe(3); expect(r.stderr).toBe('EXCEL_SUPERVISED_EVIDENCE_INVALID\n'); expect(r.stdout).toBe('');
  });
});

// Gardes de STRUCTURE du texte source : ni analyse PowerShell, ni compilation C#, ni exécution Win32.
describe('gardes textuelles du code natif (jamais exécuté)', () => {
  it('le signal du superviseur précède la création d’Excel, l’identification précède la première ouverture', () => {
    const s = source('observe-excel.ps1');
    expect(s.indexOf('Wait-ExcelSupervisor')).toBeLessThan(s.indexOf('New-Object -ComObject'));
    expect(s.indexOf('Register-ExcelInstance $SupervisorDirectory')).toBeLessThan(s.indexOf('$workbooks.Open'));
  });
  it('le superviseur rattache l’observateur au Job avant de lever le signal de départ', () => {
    const s = source('supervise-excel.ps1');
    expect(s.indexOf('$lifetime.AddWorker($worker)')).toBeLessThan(s.indexOf("Write-NewJson (Join-Path $control 'start.json')"));
    expect(s).toContain('$info.Environment.Clear()'); expect(s).toContain('$TimeoutSeconds*1000');
  });
  it('aucune fin de processus par nom ni modification globale des réglages d’Office', () => {
    const s = ['supervise-excel.ps1', 'excel-lifetime.cs', 'excel-worker-gate.ps1', 'observe-excel.ps1', 'native-lifetime.ps1'].map(source).join('\n');
    expect(code(s)).not.toMatch(/Stop-Process|taskkill|GetActiveObject|Set-ItemProperty|BREAKAWAY_OK/);
    for (const name of ['GetProcessTimes', 'QueryFullProcessImageNameW', 'StandardIdentity']) expect(s).toContain(name);
  });
  it('une activation non suivie reste explicitement non prouvée', () => {
    const s = source('supervise-excel.ps1');
    expect(s).toContain('$uncertain=$activationAttempted -and -not $tracked'); expect(s).toContain("$result.reason='CLEANUP_UNPROVEN'");
  });
  it('une instance refusée par l’identification native ne reçoit pas Quit', () => {
    const s = source('observe-excel.ps1');
    expect(s).toContain('if($instanceApproved){try{$excel.Quit()}');
    expect(s.indexOf('Register-ExcelInstance $SupervisorDirectory')).toBeLessThan(s.indexOf('$instanceApproved=$true'));
  });
  it('un Excel contenant un classeur est refusé avant tout enregistrement ou réglage', () => {
    const s = source('observe-excel.ps1');
    expect(s.indexOf('EXCEL_INSTANCE_NOT_EMPTY')).toBeLessThan(s.indexOf('Register-ExcelInstance $SupervisorDirectory'));
    expect(s.indexOf('Register-ExcelInstance $SupervisorDirectory')).toBeLessThan(s.indexOf('$excel.Visible=$false'));
  });
  it('le résultat natif de la fermeture du Job n’est pas remplacé par un « vrai » écrit en dur', () => {
    const s = source('excel-lifetime.cs');
    expect(s).toContain('NativeCloseSucceeded=Native.CloseHandle(handle)'); expect(s).toContain('Closed=job.NativeCloseSucceeded');
    expect(s).not.toContain('Closed=true');
  });
  // Défaut de la contre-vérification de la PR #13 : WorksheetFunction n'a pas de méthode IsBlank (liste des membres de la
  // documentation Microsoft, dépôt MicrosoftDocs/VBA-Docs, page Excel.WorksheetFunction.md) ; seules les méthodes Is*
  // listées sont permises. Une cellule vide se reconnaît à Value2 nul, recoupé par CountA.
  it('l’observateur n’appelle que des méthodes WorksheetFunction de la documentation Microsoft ; cellule vide par Value2 nul', () => {
    const s = code(source('observe-excel.ps1'));
    const called = [...s.matchAll(/\$functions\.([A-Za-z]+)\(/g)].map(m => m[1]);
    const documented = new Set(['CountA', 'IsErr', 'IsError', 'IsEven', 'IsLogical', 'IsNA', 'IsNonText', 'IsNumber', 'IsOdd', 'IsText']);
    expect(called.length).toBeGreaterThan(0);
    expect(called.filter(name => !documented.has(name!))).toEqual([]);
    expect(s).toContain('$empty=($null -eq $value)');
    expect(s.indexOf('$empty=($null -eq $value)')).toBeLessThan(s.indexOf('$functions.IsText($cell)'));
  });
  // Contre-vérification de la PR #13 : un administrateur non élevé (type d'élévation Limited) passait pour un compte
  // standard ; le type d'élévation doit être « Default » (classe 18 du jeton, valeur 1).
  it('le compte standard exige aussi le type d’élévation « Default » (TokenElevationType = 1)', () => {
    expect(code(source('excel-lifetime.cs'))).toContain('TokenInt(token,18)==1');
  });
  it('la préparation et la publication ne retirent rien par rmSync (TECH.retrait-lecture-seule)', () => {
    for (const name of ['prepare-excel.mjs', 'export-publication.mjs']) expect(code(source(name))).not.toMatch(/\brmSync\b/);
    expect(source('prepare-excel.mjs')).toContain('producer.removeTreeSync(temporary)');
    expect(source('prepare-excel-cases.ts')).toContain("export { removeTreeSync } from '../../../src/backend/util/files';");
  });
});
