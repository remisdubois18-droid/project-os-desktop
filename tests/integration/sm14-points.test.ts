/**
 * SM-14 — points de validation par l'API (UC-20, UC-22 ; critères (1) et (2) du plan, D-139 Q-VALIDATIONS).
 * Application réelle sur un dossier temporaire. Les appels portent `pointKey` (contrat neuf) : paramètres et réponses sont lus
 * en forme libre tant que le contrat n'est pas inscrit (commit (b) de l'étape 2).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string; details?: unknown };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const CHECK = { kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 1, message: 'Au moins un livrable.' };

/** v2 : la méthode « phases » dont la première étape porte quatre points (information, obligatoire avec exception, obligatoire strict, hors application). */
function methode(key = 'user.sm14_points'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode à points';
  d.formatVersion = 2;
  d.phases[0].exit = { ...d.phases[0].exit, id: 'pt_sortie' };
  d.phases[0].points = [
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [CHECK] },
    { id: 'pt_oblig', label: 'Revue avec exception', level: 'required', derogable: true, checks: [CHECK] },
    { id: 'pt_strict', label: 'Revue stricte', level: 'required', checks: [CHECK] },
    { id: 'pt_off', label: 'Point qui ne s’applique pas', level: 'required', appliesByDefault: false, checks: [] },
  ];
  return d as MethodDefinition;
}
async function projet(def: MethodDefinition = methode()): Promise<string> {
  await app.call('methods.importDefinition', { definition: def });
  return (await app.call('projects.create', { name: 'Projet à points', methodKey: def.key })).id;
}
const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev as number;
const decider = async (id: string, params: Json): Promise<Json> => (await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: 'cadrage', ...params } as never)) as Json;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const point = (o: Json, key: string): Json => o.points.find((p: Json) => p.key === key);
const livrable = (id: string) => app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'Note de cadrage' });
const lignes = (id: string) => app.requireSession().db.all<Json>('SELECT * FROM milestone_decisions WHERE project_id = ? ORDER BY rowid', id);

describe('SM-14 (1) — une étape à deux points, chacun décidé selon son niveau', () => {
  it('la vue porte les points de l’étape courante, leur niveau, leur état et ce qui manque au passage', async () => {
    const id = await projet();
    const o = await vue(id);
    expect(o.points.map((p: Json) => [p.key, p.level, p.state])).toEqual([
      ['pt_info', 'info', 'undecided'],
      ['pt_oblig', 'required', 'undecided'],
      ['pt_strict', 'required', 'undecided'],
    ]);
    expect(point(o, 'pt_oblig')).toMatchObject({ label: 'Revue avec exception', derogable: true, canApprove: false });
    expect(point(o, 'pt_info')).toMatchObject({ canApprove: true });
    expect(point(o, 'pt_info').checks[0]).toMatchObject({ ok: false, message: 'Au moins un livrable.' });
    expect(o.missingPoints.map((p: Json) => p.label)).toEqual(['Revue avec exception', 'Revue stricte']);
    expect(o.canApprove).toBe(false);
  });

  it('« pour information » n’arrête rien : décidé avec un prérequis manquant, sans exception, sans changer l’étape', async () => {
    const id = await projet();
    const apres = await decider(id, { pointKey: 'pt_info', kind: 'approved' });
    expect(point(apres, 'pt_info')).toMatchObject({ state: 'approved' });
    expect(apres.current).toBe('cadrage');
    expect((await app.call('projects.get', { id })).project.currentPhase).toBe('cadrage');
    expect(apres.missingPoints).toHaveLength(2);
    const reserves = await decider(id, { pointKey: 'pt_info', kind: 'approved_with_reserves', reserves: 'À revoir' });
    expect(point(reserves, 'pt_info').state).toBe('approved_with_reserves');
    const refuse = await decider(id, { pointKey: 'pt_info', kind: 'rejected', comment: 'Pas pertinent' });
    expect(point(refuse, 'pt_info').state).toBe('refused');
    // Pas d'exception justifiée pour un point qui n'arrête rien ; réserves et motif restent exigés.
    const e = await refus(decider(id, { pointKey: 'pt_info', kind: 'derogation', comment: 'Urgence' }));
    expect(e).toMatchObject({ code: 'VALIDATION' });
    expect(e.message).toBe('Un point pour information n’arrête rien : il n’a pas d’exception justifiée.');
    expect(await refus(decider(id, { pointKey: 'pt_info', kind: 'approved_with_reserves' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await refus(decider(id, { pointKey: 'pt_info', kind: 'rejected' }))).toMatchObject({ code: 'VALIDATION' });
  });

  it('« obligatoire » : validé refusé tant qu’un prérequis manque ; exception seulement si le réglage DU POINT la permet, avec motif', async () => {
    const id = await projet();
    expect(await refus(decider(id, { pointKey: 'pt_oblig', kind: 'approved' }))).toMatchObject({ code: 'VALIDATION', message: 'Des prérequis ne sont pas remplis : complétez-les ou décidez un passage par exception justifiée.' });
    expect(await refus(decider(id, { pointKey: 'pt_oblig', kind: 'derogation' }))).toMatchObject({ code: 'VALIDATION' });
    const deroge = await decider(id, { pointKey: 'pt_oblig', kind: 'derogation', comment: 'Urgence' });
    expect(point(deroge, 'pt_oblig').state).toBe('derogated');
    // Le point strict n'autorise aucune exception.
    expect(await refus(decider(id, { pointKey: 'pt_strict', kind: 'derogation', comment: 'Urgence' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refus(decider(id, { pointKey: 'pt_strict', kind: 'approved' }))).toMatchObject({ code: 'VALIDATION', message: 'Des prérequis ne sont pas remplis.' });
    await livrable(id);
    const ok = await decider(id, { pointKey: 'pt_strict', kind: 'approved' });
    expect(point(ok, 'pt_strict')).toMatchObject({ state: 'approved' });
    expect(ok.missingPoints).toEqual([]);
  });

  it('le passage de l’étape est refusé tant qu’un point obligatoire n’est pas décidé — même par l’exception justifiée de la sortie', async () => {
    const id = await projet();
    for (const kind of ['approved', 'approved_with_reserves', 'derogation'] as const) {
      const e = await refus(decider(id, { kind, comment: 'Motif', reserves: 'Réserves' }));
      expect(e.code, kind).toBe('VALIDATION');
      expect(JSON.stringify(e.details), kind).toContain('Point de validation obligatoire non décidé : « Revue avec exception ».');
      expect(JSON.stringify(e.details), kind).toContain('Point de validation obligatoire non décidé : « Revue stricte ».');
    }
    expect((await vue(id)).current).toBe('cadrage');
    // « Refusé » n'est jamais empêché par un point.
    expect((await decider(id, { kind: 'rejected', comment: 'Pas prêt' })).current).toBe('cadrage');
    // Un point refusé ne satisfait pas le passage.
    await decider(id, { pointKey: 'pt_oblig', kind: 'derogation', comment: 'Urgence' });
    await livrable(id);
    await decider(id, { pointKey: 'pt_strict', kind: 'rejected', comment: 'Non' });
    expect(await refus(decider(id, { kind: 'derogation', comment: 'Motif' }))).toMatchObject({ code: 'VALIDATION' });
    // Décidé (dernière décision) : le passage se fait, l'étape suivante est active.
    await decider(id, { pointKey: 'pt_strict', kind: 'approved' });
    const apres = await decider(id, { kind: 'derogation', comment: 'Les prérequis de la sortie restent à compléter' });
    expect(apres.current).toBe('realisation');
    expect(apres.phases.map((p: Json) => [p.key, p.status])).toEqual([['cadrage', 'passed'], ['realisation', 'active'], ['cloture', 'pending']]);
    expect(apres.points).toEqual([]);
    expect(apres.missingPoints).toEqual([]);
  });

  it('les décisions de point sont gardées : colonne `point_key`, historique, Journal ; les décisions de sortie gardent `point_key` nul', async () => {
    const id = await projet();
    await decider(id, { pointKey: 'pt_info', kind: 'approved' });
    await decider(id, { pointKey: 'pt_oblig', kind: 'derogation', comment: 'Urgence' });
    await livrable(id);
    await decider(id, { pointKey: 'pt_strict', kind: 'approved' });
    await decider(id, { kind: 'derogation', comment: 'Sortie' });
    expect(lignes(id).map((l) => [l.phase_key, l.point_key, l.kind])).toEqual([
      ['cadrage', 'pt_info', 'approved'],
      ['cadrage', 'pt_oblig', 'derogation'],
      ['cadrage', 'pt_strict', 'approved'],
      ['cadrage', null, 'derogation'],
    ]);
    const o = await vue(id);
    expect(o.decisions.map((d: Json) => d.pointKey ?? null).sort()).toEqual([null, 'pt_info', 'pt_oblig', 'pt_strict']);
    const evenements = (await app.call('history.list', { projectId: id })).filter((e) => e.action === 'milestone_decided').map((e) => (e.data as Json));
    const dePoint = evenements.find((e) => e.pointKey === 'pt_oblig')!;
    expect(dePoint.summary).toBe('Point « Revue avec exception » : passage par exception justifiée — « Urgence »');
    // Une décision de point ne change pas l'étape, une décision de sortie, si.
    expect(evenements.filter((e) => e.pointKey).every((e) => !('currentPhase' in e))).toBe(true);
  });

  it('refus : étape non courante, sortie nommée comme un point, point inconnu ou d’une autre étape, point qui ne s’applique pas, version périmée, rien d’écrit', async () => {
    const id = await projet();
    const avant = lignes(id).length;
    expect(await refus(decider(id, { phaseKey: 'realisation', pointKey: 'pt_info', kind: 'approved' }))).toMatchObject({ code: 'CONFLICT' });
    expect(await refus(decider(id, { pointKey: 'pt_sortie', kind: 'approved' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await refus(decider(id, { pointKey: 'pt_inconnu', kind: 'approved' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await refus(decider(id, { pointKey: 'pt_off', kind: 'approved' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await refus(app.call('phases.decide', { projectId: id, rev: (await rev(id)) + 5, phaseKey: 'cadrage', pointKey: 'pt_info', kind: 'approved' } as never))).toMatchObject({ code: 'CONFLICT' });
    await decider(id, { pointKey: 'pt_info', kind: 'approved' });
    expect(lignes(id).length).toBe(avant + 1);
  });

  it('un projet à la corbeille : refusé comme la décision de sortie (même code, même phrase), rien d’écrit', async () => {
    const id = await projet();
    await app.call('projects.delete', { id, rev: await rev(id) });
    const sortie = await refus(decider(id, { kind: 'rejected', comment: 'Non' }));
    const dePoint = await refus(decider(id, { pointKey: 'pt_info', kind: 'approved' }));
    expect(sortie.code).toBe('FORBIDDEN');
    expect({ code: dePoint.code, message: dePoint.message }).toEqual({ code: sortie.code, message: sortie.message });
    expect(lignes(id)).toHaveLength(0);
  });

  it('un projet sur une version sans point : la vue est celle d’aujourd’hui, `pointKey` est refusé', async () => {
    const id = (await app.call('projects.create', { name: 'v1', methodKey: 'builtin.phases' })).id;
    const o = await vue(id);
    expect(o.points).toEqual([]);
    expect(o.missingPoints).toEqual([]);
    expect(await refus(decider(id, { pointKey: 'pt_info', kind: 'approved' }))).toMatchObject({ code: 'VALIDATION' });
    // La sortie se décide exactement comme avant.
    expect((await decider(id, { kind: 'derogation', comment: 'Urgence' })).current).toBe('realisation');
  });
});

describe('SM-14 (2) — clôture : le décideur attendu est lu pour information', () => {
  /** v1 sans étape, une clôture sans prérequis et un décideur attendu : la clôture est seule en jeu. */
  const sansEtape = (): MethodDefinition => {
    const d: Souple = structuredClone(phasesMethod);
    d.key = 'user.sm14_cloture';
    d.version = '1.0.0';
    d.phases = [];
    d.projectRoles = [{ key: 'chef', label: 'Chef de projet' }];
    d.closure = { checks: [], deciderRole: 'chef' };
    return d as MethodDefinition;
  };

  it('la vue de clôture nomme le décideur ; une autre personne peut clôturer ; la ligne du Journal le dit', async () => {
    const id = await projet(sansEtape());
    expect(((await app.call('projects.closureOverview', { id })) as Json).decider).toEqual({ key: 'chef', label: 'Chef de projet', person: null });
    await app.call('phases.assignRole', { projectId: id, roleKey: 'chef', person: 'Alice Martin' });
    expect(((await app.call('projects.closureOverview', { id })) as Json).decider).toEqual({ key: 'chef', label: 'Chef de projet', person: 'Alice Martin' });
    const clos = await app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Bilan' });
    expect(clos.status).toBe('closed');
    const evt = (await app.call('history.list', { projectId: id })).find((e) => e.action === 'closed')!;
    const data = evt.data as Json;
    expect(data.expectedDecider).toMatchObject({ roleKey: 'chef', label: 'Chef de projet', person: 'Alice Martin' });
    expect(data.summary).toContain('décideur attendu : Alice Martin (rôle « Chef de projet »)');
  });

  it('sans décideur attendu ou sans personne attribuée : la ligne du Journal est celle d’avant', async () => {
    const id = await projet(sansEtape());
    await app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Bilan' });
    const data = (await app.call('history.list', { projectId: id })).find((e) => e.action === 'closed')!.data as Json;
    expect(data).not.toHaveProperty('expectedDecider');
    expect(data.summary).toBe('Projet clôturé (validé) — bilan : « Bilan »');
    const v1 = (await app.call('projects.create', { name: 'v1', methodKey: 'builtin.simple' })).id;
    expect(((await app.call('projects.closureOverview', { id: v1 })) as Json).decider ?? null).toBeNull();
  });
});
