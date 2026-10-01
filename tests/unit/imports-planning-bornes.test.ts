/**
 * MC14-R-1 (lot R6 du chantier R) : la lecture MPX et XML de projet reste proportionnelle au fichier. Fichiers piégés de
 * la revue (MC14-L-1), mêmes formes, tailles égales ou supérieures : MPX « N champs × 20 000 tâches vides » (N = 2 000,
 * 12 000, 30 000), MPX « 8 000 cycles 61/70/71 », XML de projet « ressource de 500 000 caractères × 3 000 tâches ». Chaque lecture tourne dans un processus Node séparé
 * au tas limité à 256 Mo (code empaqueté par esbuild) ; mémoire résidente de pointe (`maxRSS`) et temps mesurés ; coupures
 * signalées. Avant la correction, ces fichiers construisaient de 40 M cellules à 1,5 G caractères (arrêt du processus).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLANNING_LIMITS, parseMpx } from '../../src/core/imports/mpx';
import { mspdiTaskTable, parseMspdi } from '../../src/core/imports/mspdi';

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

function run(kind: 'mpx' | 'xml', name: string, text: string) {
  const file = join(dir, name);
  writeFileSync(file, text);
  const r = spawnSync(process.execPath, ['--max-old-space-size=256', bundle, kind, file], { encoding: 'utf8', timeout: 120_000 });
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
    expect(p.tasks.table.rows.map((r) => r.cells)).toEqual([['abcde…', 'b'], ['c', 'd'], ['e', 'f']]);
    expect(p.cut.join(' ')).toMatch(/plus de 3 tâches/);
    const x = parseMspdi(longResource(20, 10), { ...PLANNING_LIMITS, maxRows: 4 });
    expect(x.tasks).toHaveLength(4);
    expect(mspdiTaskTable(x, { ...PLANNING_LIMITS, maxTableChars: 60 }).rows.length).toBeLessThan(4);
  });
});
