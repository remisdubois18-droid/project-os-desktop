/** Revue adverse SM-26 : essais qui doivent être rouges si le défaut existe. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';
import { join } from 'node:path';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const KEY = 'user.zr';

function v1(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = KEY;
  d.version = '1.0.0';
  d.name = 'Méthode Revue';
  d.formatVersion = 2;
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', derogable: true, checks: [] } },
  ];
  d.closure = { id: 'fin_projet', derogable: true, checks: [] };
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }];
  d.expectedMeetings = [{ id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', obligation: 'required' }];
  return d as MethodDefinition;
}
async function publier(mutate: (d: Souple) => void, from = '1.0.0'): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: KEY, version: from } });
  const def: Souple = structuredClone(draft.definition);
  mutate(def);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.version;
}
const AJOUTS = (d: Souple) => {
  d.phases.unshift({ key: 'etude', label: 'Étude', exit: { id: 'sortie_etude', label: 'Fin de l’étude', derogable: true, checks: [] } });
  d.deliverables.push(
    { id: 'doc_etude', label: 'Rapport d’étude', phase: 'etude', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_charte', label: 'Charte du projet', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_futur', label: 'Dossier de livraison', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
  );
  d.expectedMeetings.push({ id: 'reu_bilan', label: 'Réunion de bilan', phase: 'cadrage', obligation: 'required' });
};
async function projet(importer = true, name = 'Projet A') {
  if (importer) await app.call('methods.importDefinition', { definition: v1() });
  const id = (await app.call('projects.create', { name, methodKey: KEY })).id as string;
  const rev = async () => (await app.call('projects.get', { id })).project.rev as number;
  return { id, rev };
}
async function apresCadrage() {
  const p = await projet();
  await app.call('phases.decide', { projectId: p.id, rev: await p.rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Exception' });
  return p;
}
const plan = async (id: string, toVersion: string, resolutions?: Json): Promise<Json> => (await app.call('projects.migrationPlan', { id, toVersion, ...(resolutions ? { resolutions } : {}) } as never)) as Json;
const migrer = async (id: string, rev: number, toVersion: string, resolutions?: Json) => app.call('projects.migrate', { id, rev, toVersion, ...(resolutions ? { resolutions } : {}) } as never);
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const decisions = async (id: string): Promise<Json[]> => (await app.call('projects.resolutions' as never, { id } as never)) as unknown as Json[];
const TOUT = (decision: string) => ({ 'phase:etude': decision, 'deliverable:doc_charte': decision, 'meeting:reu_bilan': decision });

describe('revue SM-26', () => {
  it('Z1 projet clos : « repasser en à compléter » refusé', async () => {
    const { id, rev } = await apresCadrage();
    const v = await publier(AJOUTS);
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'derogation', comment: 'x' } as never);
    await app.call('projects.close', { id, rev: await rev(), kind: 'approved', comment: 'Bilan' } as never);
    expect((await app.call('projects.get', { id })).project.status).toBe('closed');
    const r = await refus(app.call('projects.resolveLeftBehind' as never, { id, rev: await rev(), key: 'deliverable:doc_charte', decision: 'complete' } as never));
    expect(r.code).toBeTruthy();
    expect((await decisions(id)).filter((x) => x.key === 'deliverable:doc_charte')).toHaveLength(1);
  });

  it('Z2 retour arrière : `expected` identique à avant (obligations, dates)', async () => {
    const { id, rev } = await apresCadrage();
    const avant = (await vue(id)).expected;
    const v = await publier(AJOUTS);
    const m = await migrer(id, await rev(), v, TOUT('complete'));
    await app.call('projects.revertMigration', { id, rev: await rev(), migrationId: m.migration.id });
    expect((await vue(id)).expected).toEqual(avant);
  });

  it('Z3 retour arrière en R1 : étapes et courante identiques', async () => {
    const { id, rev } = await apresCadrage();
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'approved' } as never);
    const avant = await vue(id);
    const v = await publier((d) => void d.phases.push({ key: 'bilan', label: 'Bilan', exit: { id: 'sortie_bilan', label: 'Fin', derogable: true, checks: [] } }));
    const m = await migrer(id, await rev(), v, { 'phase:bilan': 'complete' });
    await app.call('projects.revertMigration', { id, rev: await rev(), migrationId: m.migration.id });
    const apres = await vue(id);
    expect(apres.current).toBe(avant.current);
    expect(apres.phases.map((p: Json) => [p.key, p.status, p.exitedAt, p.enteredAt])).toEqual(avant.phases.map((p: Json) => [p.key, p.status, p.exitedAt, p.enteredAt]));
  });

  it('Z4 deux migrations, retour de la seconde : la décision de la première reste en vigueur', async () => {
    const { id, rev } = await apresCadrage();
    const v = await publier(AJOUTS);
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    const v2 = await publier((d) => void d.deliverables.push({ id: 'doc_n2', label: 'Nouveau 2', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }), v);
    const p2 = await plan(id, v2);
    expect(p2.leftBehind.map((x: Json) => x.key)).toEqual(['deliverable:doc_n2']); // Z4a : l'étape déjà tranchée ne revient pas
    const m2 = await migrer(id, await rev(), v2, { 'deliverable:doc_n2': 'complete' });
    await app.call('projects.revertMigration', { id, rev: await rev(), migrationId: m2.migration.id });
    const act = (await decisions(id)).filter((x) => x.active);
    expect(act.map((x) => x.key).sort()).toEqual(['deliverable:doc_charte', 'meeting:reu_bilan', 'phase:etude']);
    expect((await vue(id)).expected.documents.some((e: Json) => e.id === 'doc_charte')).toBe(false);
  });

  it('Z5 clé d’un élément devant le projet (non resté derrière) refusée, rien écrit', async () => {
    const { id, rev } = await apresCadrage();
    const v = await publier(AJOUTS);
    const r = await refus(migrer(id, await rev(), v, { ...TOUT('complete'), 'deliverable:doc_futur': 'not_applicable' }));
    expect(r.code).toBe('VALIDATION');
    expect(await decisions(id)).toEqual([]);
    expect((await app.call('projects.get', { id })).project.methodVersion).toBe('1.0.0');
  });

  it('Z6 document existant déplacé vers une étape passée / devenu obligatoire : le passage en tient-il compte ?', async () => {
    const { id, rev } = await apresCadrage();
    const v = await publier((d) => { d.deliverables.push({ id: 'doc_dep', label: 'Doc déplacé', phase: 'realisation', typeKey: 'livrable', obligation: 'optional' }); });
    // 1.0 -> 1.1 (le doc existe, facultatif), puis 1.2 le déplace dans Cadrage (passée) et le rend obligatoire
    await migrer(id, await rev(), v);
    const v2 = await publier((d) => { const x = d.deliverables.find((y: Json) => y.id === 'doc_dep'); x.phase = 'cadrage'; x.obligation = 'required'; }, v);
    const p = await plan(id, v2);
    const r = p.blocking.length ? 'bloque' : 'ok';
    expect(r).toBe('ok');
    // « Ce qui change » le dit AVANT le changement : devient obligatoire, demandé au prochain point, rien rouvert.
    expect(p.impacts.join(' ')).toContain('Doc déplacé');
    expect(p.impacts.join(' ')).toContain('prochain point');
    expect(p.leftBehind).toEqual([]); // pas de tranche « non applicable » : il n'est pas nouveau
    await migrer(id, await rev(), v2);
    const o = await vue(id);
    const e = o.expected.documents.find((x: Json) => x.id === 'doc_dep');
    expect(e).toMatchObject({ required: true });
    // le passage de Réalisation doit réclamer ce document
    const dec = await refus(app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'approved' } as never));
    expect(JSON.stringify((await vue(id)).checks)).toContain('Doc déplacé');
    expect(dec.code).toBe('VALIDATION');
  });

  it('Z7 « non applicable » de Marc repris par Paul via un second changement de version (contourne « la même personne »)', async () => {
    const { id, rev } = await apresCadrage();
    const WS = { kind: 'workspace' } as const;
    const marc = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const paul = await app.call('access.createAccount', { name: 'Paul' });
    const role = await app.call('access.createRole', { name: 'Tous droits', permissions: [{ grant: { kind: 'all' }, scope: WS }] });
    await app.call('access.assign', { accountId: paul.id, roleId: role.id, scope: WS });
    const v = await publier(AJOUTS);
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    const v2 = await publier((d) => void d.deliverables.push({ id: 'doc_n2', label: 'Nouveau 2', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }), v);
    await app.call('access.selectAccount', { accountId: paul.id });
    // Paul n'a pas le droit de reprendre le « non applicable » de Marc…
    expect((await refus(app.call('projects.resolveLeftBehind' as never, { id, rev: await rev(), key: 'phase:etude', decision: 'complete' } as never))).code).toBe('FORBIDDEN');
    // …mais le second changement lui redemande de trancher la même étape
    const avant = await decisions(id);
    const r = await refus(migrer(id, await rev(), v2, { 'phase:etude': 'complete', 'deliverable:doc_n2': 'complete' }));
    expect(r.code).toBe('VALIDATION'); // relance 1 : une clé déjà tranchée envoyée est refusée, rien écrit
    expect(await decisions(id)).toEqual(avant);
    expect((await app.call('projects.get', { id })).project.methodVersion).toBe(v);
    // Le changement sans la clé tranchée passe ; la décision de Marc est reportée telle quelle.
    await migrer(id, await rev(), v2, { 'deliverable:doc_n2': 'complete' });
    const etude = (await decisions(id)).filter((x) => x.key === 'phase:etude' && x.active);
    expect(etude).toHaveLength(1);
    expect(etude[0]?.decision).toBe('not_applicable');
    void marc;
  });

  it('Z8 compte sans rôle : ni changement ni décision', async () => {
    const { id, rev } = await apresCadrage();
    await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' });
    const zoe = await app.call('access.createAccount', { name: 'Zoe' });
    const v = await publier(AJOUTS);
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    const r0 = await rev();
    await app.call('access.selectAccount', { accountId: zoe.id });
    expect((await refus(app.call('projects.resolveLeftBehind' as never, { id, rev: r0, key: 'phase:etude', decision: 'complete' } as never))).code).toBe('FORBIDDEN');
    expect((await refus(app.call('projects.migrationPlan' as never, { id, toVersion: '1.1.0' } as never))).code).toBeTruthy();
    expect((await refus(app.call('projects.resolutions' as never, { id } as never))).code).toBeTruthy();
    expect((await refus(app.call('phases.overview' as never, { projectId: id } as never))).code).toBeTruthy();
  });

  it('Z9 étape rattrapée : son document (non fourni, exception au passage) reste demandé à la clôture comme celui d’une étape passée', async () => {
    const { id, rev } = await apresCadrage();
    const v = await publier(AJOUTS);
    await migrer(id, await rev(), v, TOUT('complete'));
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'derogation', comment: 'Exception' } as never);
    const c = await app.call('projects.closureOverview', { id });
    const txt = JSON.stringify(c.checks);
    console.log('CLOTURE', txt, JSON.stringify((await vue(id)).expected.documents));
    expect(txt).toContain('Charte du projet');
    expect(txt).toContain('Rapport d’étude');
  });

  it('Z10 point neuf d’une étape passée « à compléter » : à décider dans l’étape en cours ; « non applicable » : rien', async () => {
    await app.call('methods.importDefinition', { definition: v1() });
    const id = (await app.call('projects.create', { name: 'PtA', methodKey: KEY })).id as string;
    const rev = async () => (await app.call('projects.get', { id })).project.rev as number;
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Exception' } as never);
    const v = await publier((d) => { d.phases[0].points = [{ id: 'pt_neuf', label: 'Revue neuve', level: 'required', derogable: false, checks: [] }]; });
    const p = await plan(id, v);
    expect(p.leftBehind.map((x: Json) => x.key)).toEqual(['point:pt_neuf']);
    await migrer(id, await rev(), v, { 'point:pt_neuf': 'complete' });
    const o = await vue(id);
    expect(o.points.map((x: Json) => x.key ?? x.id)).toContain('pt_neuf');
    const r = await refus(app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'approved' } as never));
    expect(r.code).toBe('VALIDATION');
    // le point est décidable dans l'étape en cours
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', pointKey: 'pt_neuf', kind: 'approved' } as never);
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'approved' } as never);
    expect((await app.call('projects.closureOverview', { id })).phasesComplete).toBe(true);
  });

  it('Z11 projet d’une méthode sans étapes (v1) : expected vide, changement de version inchangé', async () => {
    const d: Souple = structuredClone(phasesMethod);
    d.key = 'user.zr1'; d.version = '1.0.0'; d.name = 'Sans étapes'; d.phases = []; d.closure = undefined; delete d.closure;
    await app.call('methods.importDefinition', { definition: d });
    const id = (await app.call('projects.create', { name: 'S', methodKey: 'user.zr1' })).id as string;
    const o = await vue(id);
    expect(o.expected).toEqual({ documents: [], meetings: [] });
    const dr = await app.call('methods.createDraft', { from: { key: 'user.zr1', version: '1.0.0' } });
    await app.call('methods.publish', { key: dr.key, version: dr.version });
    const p = await plan(id, dr.version);
    expect(p.leftBehind).toEqual([]);
    expect(p.blocking).toEqual([]);
  });

  it('Z12 décider directement l’étape rattrapée / non applicable (avant l’étape en cours) est refusé', async () => {
    const { id, rev } = await apresCadrage();
    const v = await publier(AJOUTS);
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    const r = await refus(app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'etude', kind: 'approved' } as never));
    expect(r.code).toBeTruthy();
    const o = await vue(id);
    expect(o.phases.find((x: Json) => x.key === 'etude').status).toBe('pending');
    expect(o.current).toBe('realisation');
  });

  it('Z13 « devenu obligatoire le » après reprise en « à compléter » : date de la reprise (pas celle du changement)', async () => {
    const { id, rev } = await apresCadrage();
    const v = await publier(AJOUTS);
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    await new Promise((r) => setTimeout(r, 30));
    await app.call('projects.resolveLeftBehind' as never, { id, rev: await rev(), key: 'deliverable:doc_charte', decision: 'complete' } as never);
    const liste = (await decisions(id)).filter((x) => x.key === 'deliverable:doc_charte');
    const reprise = liste.find((x) => x.decision === 'complete')!;
    const e = (await vue(id)).expected.documents.find((x: Json) => x.id === 'doc_charte');
    expect(e.becameRequiredOn).toBe(reprise.decidedAt);
  });

  it('Z14 projet sans lignes d’étapes en base (ancien / reçu) : une étape ajoutée avant l’étape en cours est tout de même à trancher', async () => {
    const { id, rev } = await apresCadrage();
    const db = app.requireSession().db;
    const n = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM project_phases WHERE project_id = ?', id)!.n;
    expect(n).toBe(2);
    db.run('DELETE FROM project_phases WHERE project_id = ?', id); // lecture rend les lignes manquantes sans les écrire (SM-07)
    const v = await publier(AJOUTS);
    const p = await plan(id, v);
    expect(p.leftBehind.map((x: Json) => x.key)).toContain('phase:etude');
    void rev;
  });
});
