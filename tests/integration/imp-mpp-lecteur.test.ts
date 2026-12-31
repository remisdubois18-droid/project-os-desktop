/**
 * IMP-MPP (UC-06) — lecteur `.mpp` facultatif réel : MPXJ 16.11.0 non modifié dans un processus Java séparé.
 *
 * Exige le composant préparé (`npm run prepare:mpp`, JDK 21 → `build/mpp`) et les fichiers d'essai de MPXJ
 * (`npm run prepare:mpp -- --echantillons` → `build/mpp-echantillons`, jamais versionnés : propriétés réelles des fichiers,
 * voir docs/formats/MPP.md). Absents, les essais réels s'ignorent avec ce motif (rien n'est prouvé) ;
 * PROJECT_OS_REQUIRE_MPP=1 fait de cette absence un échec. Les refus « composant absent » et « Java absent » s'éprouvent
 * toujours (ils n'ont besoin d'aucun composant).
 */
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, type TestContext } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { MPP_FALLBACK, mppStatus, readMpp } from '../../src/backend/modules/imports/mpp';
import { mppTaskTable } from '../../src/core/imports/mpp';

const component = resolve('build/mpp');
const samples = resolve('build/mpp-echantillons');
function requireMpp(context: TestContext): void {
  if (existsSync(join(component, 'component.json')) && existsSync(join(samples, 'mpp14relations.mpp'))) return;
  const why = 'composant .mpp ou fichiers d’essai absents (build/mpp, build/mpp-echantillons ; npm run prepare:mpp -- --echantillons, JDK 21)';
  if (process.env.PROJECT_OS_REQUIRE_MPP === '1') throw new Error(`PROJECT_OS_REQUIRE_MPP=1 : ${why}.`);
  context.skip(`${why} : essai .mpp réel non exécuté, rien n’est prouvé`);
}
/** Le planning protégé de MPXJ, repéré parmi les fichiers d'essai. */
const locked = () => readdirSync(samples).find((name) => name.includes('protected'))!;
const sample = (name: string) => new Uint8Array(readFileSync(join(samples, name)));
async function refused(promise: Promise<unknown>): Promise<PosError> {
  try { await promise; } catch (e) { if (e instanceof PosError) return e; throw e; }
  throw new Error('aucun refus');
}

let scratch: string;
beforeEach(() => { scratch = mkdtempSync(join(tmpdir(), 'imp-mpp-')); });
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

describe('lecteur .mpp absent : refus clair, conduite donnée', () => {
  it('composant non préparé : « non pris en charge sur ce poste », avec le XML de projet comme conduite', async () => {
    // Java désigné (n'importe quel exécutable) : l'absence du composant est constatée avant toute exécution.
    const options = { componentDirectory: join(scratch, 'absent'), java: process.execPath };
    const status = await mppStatus(options);
    expect(status.state).toBe('missing');
    const e = await refused(readMpp(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), 10, options));
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.message).toContain('n’est pas pris en charge sur ce poste');
    expect(e.message).toContain('n’est pas préparé');
    expect(e.message).toContain(MPP_FALLBACK);
  });

  it('Java absent : refus clair, même conduite', async () => {
    const e = await refused(readMpp(new Uint8Array(8), 10, { componentDirectory: component, java: null }));
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.message).toContain('Java 21 minimum');
    expect(e.message).toContain(MPP_FALLBACK);
  });
});

describe('lecteur .mpp réel (MPXJ 16.11.0, processus Java séparé)', () => {
  beforeEach((context) => requireMpp(context));

  it('témoin : Java 21 et composant intact', async () => {
    const s = await mppStatus({}, true);
    expect(s.state, s.message).toBe('available');
    expect(s.message).toContain('MPXJ 16.11.0');
  });

  it.each([['mpp9relations.mpp', 'MPP9'], ['mpp12relations.mpp', 'MPP12'], ['mpp14relations.mpp', 'MPP14']])('%s (%s) : tâches, dates, durées et liens typés avec leur décalage', async (file, format) => {
    const { result } = await readMpp(sample(file), 5001);
    expect(result.fileFormat).toBe(format);
    expect(result.tasks.map((t) => t.name)).toEqual(['Task 1', 'Task 2', 'Task 3', 'Task 4', 'Task 5']);
    expect(result.tasks[0]).toMatchObject({ start: '2006-09-21', finish: '2006-09-21', durationHours: 8, milestone: false });
    expect(result.tasks.map((t) => t.predecessors)).toEqual([
      [],
      [{ uid: '1', type: 'FS', lag: 0, lagUnit: 'd' }],
      [{ uid: '2', type: 'SS', lag: 1, lagUnit: 'd' }],
      [{ uid: '3', type: 'FF', lag: 0, lagUnit: 'd' }],
      [{ uid: '4', type: 'SF', lag: 0, lagUnit: 'd' }],
    ]);
  });

  it('Project 98 (MPP8) : récapitulatives, jalon, notes, ressources et affectations', async () => {
    const { result } = await readMpp(sample('sample98.mpp'), 5001);
    expect(result.fileFormat).toBe('MPP8');
    const byName = new Map(result.tasks.map((t) => [t.name, t]));
    expect(byName.get('First Task')).toMatchObject({ summary: true, notes: 'Test Task Notes', durationHours: 400 });
    expect(byName.get('Third task')).toMatchObject({ milestone: true, durationHours: 0, start: '2003-01-07' });
    expect(byName.get('Second Task')!.resourceNames).toEqual(['First Resource', 'Second Resource']);
    expect(byName.get('Related Task 2b')!.predecessors).toEqual([{ uid: '11', type: 'FS', lag: 1, lagUnit: 'd' }]);
    expect(result.resources.map((r) => [r.name, r.initials])).toEqual([['First Resource', 'FR'], ['Second Resource', 'SR']]);
  });

  it('tâche interrompue et affectations : les périodes travaillées et les unités viennent du fichier (D-1525, D-1526)', async () => {
    const split = mppTaskTable((await readMpp(sample('mpp14splittask.mpp'), 5001)).result);
    // Mêmes arrêts que le XML enregistré par Microsoft Project pour ce planning.
    expect((split.planningMarks ?? []).map((m) => m?.interrupted)).toEqual([
      { days: 10, stops: [{ from: '2006-09-27', to: '2006-09-29' }] },
      { days: 15, stops: [{ from: '2006-09-26', to: '2006-09-27' }, { from: '2006-10-05', to: '2006-10-09' }] },
    ]);
    const shared = mppTaskTable((await readMpp(sample('mpp14resource.mpp'), 5001)).result);
    expect(shared.headers[shared.planningPeople!.column]).toBe('Noms des ressources');
    expect(shared.planningPeople!.tasks.map((t) => t?.people.map((p) => p.weight))).toEqual([[24, 24, 24], [40], [16]]);
  });

  it('borne de lignes : au plus maxRows tâches, le surplus est dit', async () => {
    const { result } = await readMpp(sample('sample98.mpp'), 3);
    expect(result.tasks).toHaveLength(3);
    expect(result.more.tasks).toBe(true);
  });

  it('fichier protégé par mot de passe : refusé, jamais contourné', async () => {
    const e = await refused(readMpp(sample(locked()), 5001));
    expect(e.code).toBe('VALIDATION');
    expect(e.details).toEqual({ reason: 'PASSWORD_PROTECTED' });
    expect(e.message).toContain('protégé par un mot de passe');
  });

  it('version inconnue (signature MSProject.MPP15 forgée sur un vrai fichier) : refus avec la conduite', async () => {
    const bytes = Buffer.from(sample('mpp9relations.mpp'));
    const at = bytes.indexOf('MSProject.MPP9');
    expect(at).toBeGreaterThan(0);
    bytes.write('MSProject.MPPX', at, 'latin1');
    const e = await refused(readMpp(new Uint8Array(bytes), 5001));
    expect(e.details).toEqual({ reason: 'UNKNOWN_VERSION' });
    expect(e.message).toContain('XML de projet');
  });

  it('faux .mpp (en-tête OLE puis octets quelconques) et fichier texte : « n’est pas pris en charge »', async () => {
    for (const bytes of [Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(2048, 0x41)]), Buffer.from('MPX,Microsoft Project for Windows,4.0,ANSI\r\n')]) {
      const e = await refused(readMpp(new Uint8Array(bytes), 5001));
      expect(e.message).toContain('n’est pas pris en charge');
      expect(['NOT_MPP', 'READ_FAILED']).toContain((e.details as { reason: string }).reason);
    }
  });

  it('composant altéré (une bibliothèque modifiée) : refusé avant toute lecture', async () => {
    const copy = join(scratch, 'mpp');
    cpSync(component, copy, { recursive: true });
    const jar = join(copy, 'lib', 'rtfparserkit-1.16.0.jar');
    const bytes = readFileSync(jar); bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 0xff; writeFileSync(jar, bytes);
    const options = { componentDirectory: copy };
    expect((await mppStatus(options, true)).state).toBe('incomplete');
    const e = await refused(readMpp(sample('mpp9relations.mpp'), 5001, options));
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.message).toContain('empreinte');
  });
});
