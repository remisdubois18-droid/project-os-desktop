/**
 * SM-20 — réunions attendues exécutées par le moteur (UC-20, UC-22 ; critères (1) et (2) du plan ; D-139 Q-FOURNI, ARB-I-09, ARB-R-05).
 * Application réelle sur un dossier temporaire. Une réunion attendue est portée par un élément de sorte « réunion » dont
 * `items.method_element` est son identifiant (colonne de `core.0016`, SM-17) : aucune migration ici.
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
const NOM = 'Réunions obligatoires tenues';
const DOCS = 'Documents obligatoires fournis';

/** v2 : « cadrage » (un point avec exception, un point sans exception, sortie), « realisation », fin de projet ; deux réunions de l'Atelier et un document. */
function methode(key = 'user.sm20_reunions'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode à réunions';
  d.formatVersion = 2;
  d.phases = [
    {
      key: 'cadrage',
      label: 'Cadrage',
      exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] },
      points: [
        { id: 'pt_lancement', label: 'Lancement validé', level: 'required', derogable: true, checks: [] },
        { id: 'pt_strict', label: 'Revue stricte', level: 'required', checks: [] },
        { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
      ],
    },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.closure = { id: 'fin_projet', derogable: true, checks: [] };
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }];
  d.expectedMeetings = [
    { id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', point: 'pt_lancement', obligation: 'required' },
    { id: 'reu_strict', label: 'Revue de conception', phase: 'cadrage', point: 'pt_strict', obligation: 'required' },
    { id: 'reu_copil', label: 'Comité de pilotage', phase: 'cadrage', obligation: 'required' },
    { id: 'reu_point', label: 'Point d’équipe', phase: 'cadrage', obligation: 'optional' },
    { id: 'reu_bilan', label: 'Bilan du projet', phase: null, obligation: 'required' },
    { id: 'reu_off', label: 'Réunion hors application', phase: 'cadrage', obligation: 'required', appliesByDefault: false },
  ];
  return d as MethodDefinition;
}
async function projet(def: MethodDefinition = methode()): Promise<string> {
  await app.call('methods.importDefinition', { definition: def });
  return (await app.call('projects.create', { name: 'Projet à réunions', methodKey: def.key })).id;
}
const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev as number;
const decider = async (id: string, phaseKey: string, params: Json): Promise<Json> => (await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, ...params } as never)) as Json;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const point = (o: Json, key: string): Json => o.points.find((p: Json) => p.key === key);
const check = (checks: Json[], nom = NOM): Json | undefined => checks.find((c) => c.message === nom);
/** Crée l'élément « réunion » qui porte la réunion attendue ; `etat` : clé d'état à atteindre (`tenue`, `annulee`). */
async function planifier(id: string, methodElement: string, etat?: string, typeKey = 'reunion'): Promise<Json> {
  const fields = typeKey === 'reunion' ? { date_reunion: '2026-11-20' } : {};
  const it = (await app.call('items.create', { projectId: id, typeKey, title: `Séance ${methodElement}`, fields, methodElement } as never)) as Json;
  if (!etat) return it;
  return (await app.call('items.transition', { id: it.id, rev: it.rev, to: etat })) as Json;
}

describe('SM-20 (1) — une réunion obligatoire reste signalée tant qu’elle n’est pas tenue', () => {
  it('la vue du point porte « Réunions obligatoires tenues », non remplie, avec le nom de la réunion', async () => {
    const id = await projet();
    const o = await vue(id);
    expect(check(point(o, 'pt_lancement').checks)).toMatchObject({ ok: false, detail: '0 sur 1 tenue. Manquante : « Réunion de lancement ».' });
    expect(point(o, 'pt_lancement').canApprove).toBe(false);
    expect(check(point(o, 'pt_info').checks)).toBeUndefined();
    expect(check(o.checks)?.detail).toBe('0 sur 1 tenue. Manquante : « Comité de pilotage ».'); // la sortie : réunions sans point (la facultative et celle « hors application » ne comptent pas)
    expect(check(o.checks, DOCS)?.detail).toBe('0 sur 1 fourni. Manquant : « Note de cadrage ».'); // les documents gardent leur propre prérequis
  });

  it('« Validé » refusé tant que la réunion n’est pas tenue ; la phrase offre l’exception parce que le point la permet', async () => {
    const id = await projet();
    const r = await refus(decider(id, 'cadrage', { pointKey: 'pt_lancement', kind: 'approved' }));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toMatch(/exception justifiée/);
    expect(JSON.stringify(r.details)).toContain(NOM);
  });

  it('planifiée, en cours ou annulée : pas tenue ; tenue : oui (une réunion annulée ne compte pas)', async () => {
    const id = await projet();
    const lancement = () => check(point(vueSync, 'pt_lancement').checks)!;
    let vueSync = await vue(id);
    const plan = await planifier(id, 'reu_lancement');
    vueSync = await vue(id);
    expect(lancement().ok).toBe(false);
    const annulee = await app.call('items.transition', { id: plan.id, rev: plan.rev, to: 'annulee' });
    vueSync = await vue(id);
    expect(lancement()).toMatchObject({ ok: false, detail: '0 sur 1 tenue. Manquante : « Réunion de lancement ».' });
    expect(annulee).toBeDefined();
    await planifier(id, 'reu_lancement', 'tenue');
    vueSync = await vue(id);
    expect(lancement()).toMatchObject({ ok: true, detail: '1 sur 1 tenue.' });
    expect(point(vueSync, 'pt_lancement').canApprove).toBe(true);
  });

  it('une réunion tenue permet « Validé » ; la décision garde le texte du prérequis', async () => {
    const id = await projet();
    await planifier(id, 'reu_lancement', 'tenue');
    const r = await decider(id, 'cadrage', { pointKey: 'pt_lancement', kind: 'approved' });
    const d = (r.decisions ?? (await vue(id)).decisions).find((x: Json) => x.pointKey === 'pt_lancement');
    expect(check(d.checks)?.detail).toBe('1 sur 1 tenue.');
  });

  it('exception justifiée selon le réglage du point : permise sur « Lancement validé » (motif obligatoire), refusée sur « Revue stricte »', async () => {
    const id = await projet();
    const sans = await refus(decider(id, 'cadrage', { pointKey: 'pt_lancement', kind: 'derogation' }));
    expect(sans.code).toBe('VALIDATION'); // motif obligatoire
    const ok = await decider(id, 'cadrage', { pointKey: 'pt_lancement', kind: 'derogation', comment: 'Réunion reportée à la semaine prochaine' });
    expect(JSON.stringify(ok)).toContain('Réunion reportée');
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_strict', kind: 'approved' }))).code).toBe('VALIDATION');
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_strict', kind: 'derogation', comment: 'On passe' }))).code).toBe('FORBIDDEN');
  });

  it('la sortie de l’étape et la clôture portent leurs réunions : refus, puis passage une fois tenues', async () => {
    const id = await projet();
    const r = await refus(decider(id, 'cadrage', { kind: 'approved' }));
    expect(r.code).toBe('VALIDATION');
    expect(JSON.stringify(r.details)).toContain(NOM);
    expect(check((await app.call('projects.closureOverview', { id } as never) as Json).checks)).toMatchObject({ ok: false, detail: '0 sur 1 tenue. Manquante : « Bilan du projet ».' });
    await planifier(id, 'reu_bilan', 'tenue');
    expect(check((await app.call('projects.closureOverview', { id } as never) as Json).checks)).toMatchObject({ ok: true });
  });

  it('une réunion facultative ne bloque jamais ; une réunion « hors application » n’est jamais demandée', async () => {
    const id = await projet();
    const o = await vue(id);
    // Adaptation SM-26 : la vue porte désormais `expected` (obligation effective, facultative comprise) ; ce qui ne bloque pas, ce sont les prérequis.
    const sansAttendus = JSON.stringify({ ...o, expected: undefined });
    expect(sansAttendus).not.toContain('Point d’équipe');
    expect(sansAttendus).not.toContain('hors application');
    expect(o.expected.meetings.find((m: Json) => m.id === 'reu_point')).toMatchObject({ required: false });
    expect(o.expected.meetings.some((m: Json) => m.id === 'reu_off')).toBe(false); // jamais demandée
  });

  it('« Terminé » et l’archivage d’une carte ne comptent pas : les réunions n’ont pas de coche, l’archivage ne change rien', async () => {
    const id = await projet();
    const plan = await planifier(id, 'reu_lancement');
    await app.call('board.archiveCards', { projectId: id, ids: [plan.id] } as never).catch(() => undefined);
    expect(check(point(await vue(id), 'pt_lancement').checks)).toMatchObject({ ok: false, detail: '0 sur 1 tenue. Manquante : « Réunion de lancement ».' });
  });
});

describe('SM-20 — `items.create` et l’identifiant d’une réunion attendue', () => {
  it('accepté pour une sorte de réunion ; refusé pour une réunion inconnue, pour une autre sorte, et par une méthode du format 1', async () => {
    const id = await projet();
    const ok = await planifier(id, 'reu_copil');
    expect(ok.methodElement).toBe('reu_copil');
    const inconnue = await refus(planifier(id, 'reu_fantome'));
    expect(inconnue.message).toMatch(/ne demande pas/);
    const autre = await refus(planifier(id, 'reu_copil', undefined, 'livrable'));
    expect(autre.message).toMatch(/réunion/);
    const v1 = (await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.phases' })).id;
    expect((await refus(planifier(v1, 'reu_copil'))).message).toMatch(/ne demande pas/);
  });

  it('un document et une réunion se distinguent : un élément « document » ne fournit pas une réunion, et inversement', async () => {
    const id = await projet();
    const note = (await app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'Note', methodElement: 'doc_note' } as never)) as Json;
    await app.call('items.transition', { id: note.id, rev: note.rev, to: 'valide' });
    const o = await vue(id);
    expect(check(o.checks, DOCS)).toMatchObject({ ok: true });
    expect(check(o.checks)).toMatchObject({ ok: false });
  });
});

describe('SM-20 — méthode du format 1 : vue et comportement d’avant', () => {
  it('« Méthode par phases » : aucun prérequis de réunion, vue identique', async () => {
    const id = (await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.phases' })).id;
    const o = await vue(id);
    expect(JSON.stringify(o)).not.toContain(NOM);
  });
});
