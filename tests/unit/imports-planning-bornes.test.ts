/**
 * MC14-R-1 (lot R6 du chantier R) : la lecture MPX et XML de projet reste proportionnelle au fichier. Fichiers piégés de
 * la revue (MC14-L-1), mêmes formes, tailles égales ou supérieures : MPX « N champs × 20 000 tâches vides » (N = 2 000,
 * 12 000, 30 000), MPX « 8 000 cycles 61/70/71 », XML de projet « ressource de 500 000 caractères × 3 000 tâches ». Chaque lecture tourne dans un processus Node séparé
 * au tas limité à 256 Mo (code empaqueté par esbuild) ; mémoire résidente de pointe (`maxRSS`) et temps mesurés ; coupures
 * signalées. Avant la correction, ces fichiers construisaient de 40 M cellules à 1,5 G caractères (arrêt du processus).
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLANNING_LIMITS, parseMpx } from '../../src/core/imports/mpx';
import { mspdiTaskTable, parseMspdi, type MspdiProject, type MspdiTask } from '../../src/core/imports/mspdi';
import { clipValue, joinBounded } from '../../src/core/imports/mpx';
import { PLANNING_TEXT_LIMITS } from '../../src/backend/modules/documents/readers';

const require = createRequire(import.meta.url);
let dir: string;
let bundle: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-planning-'));
  bundle = join(dir, 'lecture.mjs');
  writeFileSync(
    join(dir, 'entree.ts'),
    `import { readFileSync } from 'node:fs';
import { parseMpx } from ${JSON.stringify(join(process.cwd(), 'src/core/imports/mpx.ts'))};
import { parseMspdi, mspdiTaskTable } from ${JSON.stringify(join(process.cwd(), 'src/core/imports/mspdi.ts'))};
const [kind, file] = process.argv.slice(2);
const text = readFileSync(file, 'utf8');
const t0 = performance.now();
let cells = 0, chars = 0, cut = [];
if (kind === 'mpx') {
  const p = parseMpx(text);
  for (const t of [p.tasks.table, p.resources.table]) for (const r of t.rows) { cells += r.cells.length; for (const c of r.cells) chars += c.length; }
  cut = p.cut;
} else {
  const p = parseMspdi(text);
  const t = mspdiTaskTable(p);
  for (const r of t.rows) { cells += r.cells.length; for (const c of r.cells) chars += c.length; }
  cut = [...p.cut, ...t.issues.map((i) => i.message)];
}
const ms = performance.now() - t0;
process.stdout.write(JSON.stringify({ ms, cells, chars, cut, maxRssMb: process.resourceUsage().maxRSS / 1024 }));
`,
  );
  buildSync({ entryPoints: [join(dir, 'entree.ts')], bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent' });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const electronBin = (() => {
  try {
    return require('electron') as unknown as string;
  } catch {
    return null;
  }
})();

function run(kind: 'mpx' | 'xml', name: string, text: string, runtime: 'node' | 'electron' = 'node') {
  const file = join(dir, name);
  writeFileSync(file, text);
  const bin = runtime === 'electron' ? electronBin! : process.execPath;
  const env = runtime === 'electron' ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' } : process.env;
  const r = spawnSync(bin, ['--max-old-space-size=256', bundle, kind, file], { encoding: 'utf8', timeout: 120_000, env });
  expect(r.status, r.stderr).toBe(0);
  return { size: Buffer.byteLength(text), ...(JSON.parse(r.stdout) as { ms: number; cells: number; chars: number; cut: string[]; maxRssMb: number }) };
}

const emptyTasks = (fields: number, rows: number) =>
  ['MPX,Outil,4.0,ANSI', `61,${Array.from({ length: fields }, (_, i) => i + 1).join(',')}`, ...Array.from({ length: rows }, () => '70'), ''].join('\r\n');
const cycles = (n: number) =>
  ['MPX,Outil,4.0,ANSI', ...Array.from({ length: n }, (_, i) => `61,1,${i + 2}\r\n70,T${i}\r\n71,note`), ''].join('\r\n');
const longResource = (nameChars: number, tasks: number) =>
  `<Project xmlns="http://schemas.microsoft.com/project"><Tasks>${Array.from({ length: tasks }, (_, i) => `<Task><UID>${i + 1}</UID><Name>T${i}</Name></Task>`).join('')}</Tasks>` +
  `<Resources><Resource><UID>1</UID><Name>${'R'.repeat(nameChars)}</Name></Resource></Resources>` +
  `<Assignments>${Array.from({ length: tasks }, (_, i) => `<Assignment><TaskUID>${i + 1}</TaskUID><ResourceUID>1</ResourceUID></Assignment>`).join('')}</Assignments></Project>`;

const results: Record<string, unknown>[] = [];
afterAll(() => console.log('MC14-R-1 mesures', JSON.stringify(results)));

describe('lecture bornée des plannings (MC14-R-1)', () => {
  it('MPX « champs × 20 000 tâches vides » (2 000, 12 000, 30 000 champs ; 89 à 249 Ko) : aucune cellule construite pour les lignes vides', () => {
    for (const [fields, name] of [
      [2_000, 'vides-2000-champs.mpx'],
      [12_000, 'vides-12000-champs.mpx'],
      [30_000, 'vides-30000-champs.mpx'],
    ] as const) {
      const r = run('mpx', name, emptyTasks(fields, 20_000));
      results.push({ name, ...r });
      expect(r.cells).toBe(0);
      expect(r.cut.join(' ')).toMatch(/vide ignorée/);
      if (fields > PLANNING_LIMITS.maxFields) expect(r.cut.join(' ')).toMatch(/seuls les 500 premiers/);
      expect(r.maxRssMb).toBeLessThan(250);
      expect(r.ms).toBeLessThan(5_000);
    }
  });

  it('MPX « 8 000 cycles 61/70/71 » (238 Ko) : redéfinitions ignorées, colonne « Notes » ajoutée une seule fois', () => {
    const r = run('mpx', 'cycles-8000.mpx', cycles(8_000));
    results.push({ name: 'cycles-8000.mpx', ...r });
    expect(r.size).toBeGreaterThan(100_000);
    expect(r.cells).toBe(8_000 * 3); // linéaire : 8 000 tâches × (2 champs + « Notes ») ; l'ancienne lecture : 32 M cellules
    expect(r.cut.join(' ')).toMatch(/nouvelle définition des champs/);
    expect(r.maxRssMb).toBeLessThan(250);
  });

  it('XML de projet « ressource de 500 000 caractères × 3 000 tâches » (863 Ko) : valeurs et table bornées, coupure signalée', () => {
    const r = run('xml', 'ressource-longue.xml', longResource(500_000, 3_000));
    results.push({ name: 'ressource-longue.xml', ...r });
    expect(r.size).toBeGreaterThan(500_000);
    expect(r.chars).toBeLessThanOrEqual(PLANNING_LIMITS.maxTableChars);
    expect(r.cut.join(' ')).toMatch(/coupée|caractères/);
    expect(r.maxRssMb).toBeLessThan(250);
  });

  it('bornes dans le processus de test : cellules et lignes plafonnées, valeurs coupées', () => {
    const limits = { ...PLANNING_LIMITS, maxRows: 3, maxCells: 10, maxValueChars: 5 };
    const p = parseMpx(['MPX,O,4.0,ANSI', '61,1,2', '70,abcdefgh,b', '70,c,d', '70,e,f', '70,g,h', ''].join('\r\n'), limits);
    expect(p.tasks.table.rows.map((r) => r.cells)).toEqual([['abcd…', 'b'], ['c', 'd'], ['e', 'f']]);
    expect(p.cut.join(' ')).toMatch(/plus de 3 tâches/);
    const x = parseMspdi(longResource(20, 10), { ...PLANNING_LIMITS, maxRows: 4 });
    expect(x.tasks).toHaveLength(4);
    expect(mspdiTaskTable(x, { ...PLANNING_LIMITS, maxTableChars: 60 }).rows.length).toBeLessThan(4);
  });

  it('MC15-R-2 : XML aux listes recopiées par tâche (ressources nombreuses, prédécesseurs répétés), sous Electron', () => {
    // 200 ressources de 1 000 caractères affectées chacune aux 620 tâches (~9,7 Mo) : chaque liste dépasse la limite d'une
    // valeur ; rien n'est construit au-delà, et la mémoire reste bornée sous le runtime d'Electron.
    const names = Array.from({ length: 200 }, (_, r) => `${String(r).padStart(4, '0')}${'N'.repeat(996)}`);
    const tasks = 620;
    const xml =
      `<Project xmlns="http://schemas.microsoft.com/project"><Tasks>${Array.from({ length: tasks }, (_, i) => `<Task><UID>${i + 1}</UID><Name>T${i}</Name></Task>`).join('')}</Tasks>` +
      `<Resources>${names.map((n, r) => `<Resource><UID>${r + 1}</UID><Name>${n}</Name></Resource>`).join('')}</Resources>` +
      `<Assignments>${Array.from({ length: tasks }, (_, i) => names.map((_, r) => `<Assignment><TaskUID>${i + 1}</TaskUID><ResourceUID>${r + 1}</ResourceUID></Assignment>`).join('')).join('')}</Assignments></Project>`;
    const runtimes = electronBin ? (['node', 'electron'] as const) : (['node'] as const);
    for (const runtime of runtimes) {
      const r = run('xml', `ressources-nombreuses-${runtime}.xml`, xml, runtime);
      results.push({ name: `ressources-nombreuses (${runtime})`, ...r });
      expect(r.size).toBeGreaterThan(9_000_000);
      expect(r.chars).toBeLessThanOrEqual(PLANNING_LIMITS.maxTableChars);
      expect(r.cut.join(' ')).toMatch(/liste des ressources \(200 éléments\) coupée/);
      expect(r.maxRssMb).toBeLessThan(450);
    }
    const preds = 400;
    const xml2 =
      `<Project xmlns="http://schemas.microsoft.com/project"><Tasks>${Array.from(
        { length: 300 },
        (_, i) => `<Task><UID>${i + 1}</UID><Name>T${i}</Name>${Array.from({ length: preds }, (_, k) => `<PredecessorLink><PredecessorUID>${(k % 300) + 1}</PredecessorUID><Type>3</Type></PredecessorLink>`).join('')}</Task>`,
      ).join('')}</Tasks></Project>`;
    const r2 = run('xml', 'predecesseurs.xml', xml2, electronBin ? 'electron' : 'node');
    results.push({ name: 'predecesseurs', ...r2 });
    expect(r2.cells).toBe(300 * 19); // D-337 : 15 colonnes + début et fin réels, début et fin de référence
    expect(r2.maxRssMb).toBeLessThan(450);
  });

  it('MC15-R-4, MC15-R-6 : coupures signalées (cellule XML, notes cumulées), plafond de cellules, pas de « note sans tâche » après coupure', () => {
    // Plafond de cellules atteint avant le plafond de lignes (mutation RM4).
    const cellsCap = parseMpx(['MPX,O,4.0,ANSI', '61,1,2,3', ...Array.from({ length: 10 }, (_, i) => `70,t${i},b,c`), '71,note après coupure', ''].join('\r\n'), {
      ...PLANNING_LIMITS,
      maxCells: 12,
    });
    expect(cellsCap.tasks.table.rows).toHaveLength(4);
    expect(cellsCap.cut.join(' ')).toMatch(/plus de 12 valeurs lues/);
    expect(cellsCap.issues.some((i) => /note sans tâche/.test(i.message))).toBe(false);
    // Notes cumulées d'une même tâche bornées et signalées.
    const notes = parseMpx(['MPX,O,4.0,ANSI', '61,1', '70,t', ...Array.from({ length: 50 }, () => '71,' + 'n'.repeat(10)), ''].join('\r\n'), { ...PLANNING_LIMITS, maxValueChars: 100 });
    expect(notes.tasks.table.rows[0]!.cells[1]!.length).toBeLessThanOrEqual(100);
    expect(notes.cut.join(' ')).toMatch(/notes de la tâche/);
    // Cellule XML coupée : signalée (et versée dans `cut`).
    const x = parseMspdi('<Project><Tasks><Task><UID>1</UID><Name>T</Name><Notes>' + 'x'.repeat(50) + '</Notes></Task></Tasks></Project>', { ...PLANNING_LIMITS, maxValueChars: 20 });
    const t = mspdiTaskTable(x, { ...PLANNING_LIMITS, maxValueChars: 20 });
    expect(t.rows[0]!.cells[14]).toHaveLength(20);
    expect(x.cut.join(' ')).toMatch(/valeur de 50 caractères/);
  });

  it('MC16-R-2 : coupures de mspdiTaskTable visibles dans `cut` seul ; borne de lignes au-dessus de celle de L', () => {
    expect(PLANNING_LIMITS.maxRows).toBeGreaterThan(PLANNING_TEXT_LIMITS.rowsPerTable);
    // Projet construit sans `readProject` (aucune coupure en amont) : seules celles de la table peuvent remplir `cut`.
    const task = (uid: string, extra: Partial<MspdiTask> = {}): MspdiTask => ({
      uid, id: '', name: 'T', outlineLevel: null, outlineNumber: '', wbs: '', start: null, finish: null, durationHours: null,
      milestone: false, summary: false, percentComplete: null, notes: '', predecessors: [], resourceNames: [], ...extra,
    });
    const longUid = 'U'.repeat(150_000);
    const p: MspdiProject = {
      name: '', title: '', resources: [], issues: [], cut: [],
      tasks: [task(longUid, { name: '' }), task('2', { resourceNames: Array.from({ length: 30 }, (_, i) => `Ressource ${i}`) }), task('3'), task('4')],
    };
    const limits = { ...PLANNING_LIMITS, maxValueChars: 100, maxTableChars: 200 };
    const t = mspdiTaskTable(p, limits);
    const cut = p.cut.join('\n');
    expect(cut).toMatch(/valeur de 150000 caractères/); // identifiant long : seule valeur que `readProject` ne coupe pas
    expect(cut).toMatch(/liste des ressources \(30 éléments\) coupée/);
    expect(cut).toMatch(/Table des tâches : plus de 200 caractères/);
    expect(t.rows.length).toBeLessThan(4);
    // MC16-R-4 : identifiant cité coupé dans le message ; MC16-R-5 : un second appel ne double pas les coupures.
    expect(Math.max(...p.cut.map((m) => m.length))).toBeLessThan(300);
    // MC17-R-2 : tâche sans nom, message à l'identifiant coupé (jamais les 150 000 caractères recopiés).
    expect(t.rows[0]!.issue).toMatch(/^Tâche U{39}… sans nom\.$/);
    const before = p.cut.length;
    mspdiTaskTable(p, limits);
    expect(p.cut.length).toBe(before);
  });

  it('MC17-R-3 : nom et titre du projet trop longs, un message par champ', () => {
    const x = parseMspdi(`<Project><Name>${'n'.repeat(50)}</Name><Title>${'t'.repeat(60)}</Title><Tasks/></Project>`, { ...PLANNING_LIMITS, maxValueChars: 20 });
    expect(x.cut).toEqual([
      expect.stringMatching(/^Projet, champ Name : valeur de 50 caractères/),
      expect.stringMatching(/^Projet, champ Title : valeur de 60 caractères/),
    ]);
  });

  it('MC16-R-4 : message XML qui situe la tâche et le champ ; coupure jamais au milieu d’un caractère', () => {
    const x = parseMspdi(`<Project><Tasks><Task><UID>7</UID><ID>${'I'.repeat(60)}</ID><Name>T</Name><Notes>${'x'.repeat(50)}</Notes></Task></Tasks></Project>`, {
      ...PLANNING_LIMITS,
      maxValueChars: 20,
    });
    expect(x.cut.join(' ')).toMatch(/Tâche I{39}…, champ Notes : valeur de 50 caractères/);
    const emoji = '🙂'.repeat(10); // 20 unités UTF-16
    for (const max of [4, 5, 6, 7]) {
      const c = clipValue(emoji, max, () => undefined);
      expect(c).not.toContain('\uFFFD');
      expect(c.length).toBeLessThanOrEqual(max);
      expect(/[\uD800-\uDBFF]…$/.test(c)).toBe(false);
      const j = joinBounded(['a', emoji], ',', max, () => undefined);
      expect(/[\uD800-\uDBFF]…$/.test(j)).toBe(false);
      expect(j).not.toContain('\uFFFD');
    }
  });

  it('MC16-R-3 : forme de la revue (tâche à l’identifiant de 10 000 caractères, 1 000 liens × 140 tâches, environ 11,6 Mo ; MC17-R-6), sous Electron, < 450 Mo', () => {
    const longId = 'L'.repeat(10_000);
    const xml =
      `<Project xmlns="http://schemas.microsoft.com/project"><Tasks><Task><UID>1</UID><ID>${longId}</ID><Name>Racine</Name></Task>` +
      Array.from(
        { length: 140 },
        (_, i) => `<Task><UID>${i + 2}</UID><Name>T${i}</Name>${'<PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type></PredecessorLink>'.repeat(1_000)}</Task>`,
      ).join('') +
      '</Tasks></Project>';
    const r = run('xml', 'predecesseurs-revue.xml', xml, electronBin ? 'electron' : 'node');
    results.push({ name: `predecesseurs-revue (${electronBin ? 'electron' : 'node'})`, ...r });
    expect(r.size).toBeGreaterThan(9_500_000);
    expect(r.cut.join(' ')).toMatch(/liste des prédécesseurs \(1000 éléments\) coupée/);
    expect(r.maxRssMb).toBeLessThan(450);
  });
});
