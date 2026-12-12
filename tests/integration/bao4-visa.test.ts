/**
 * BAO-4 relance D-264, étape R-c (UC-18) — visa au choix par projet (D-264 question 3 : « laisser le choix et avoir les deux possibilité :
 * Pas de validation et visa » ; D-265 question 19 : « Oui, refus avec motif » ; question 20 : « Compté tout de suite (Recommandé) »).
 * - réglage par projet (mode, période) ; une ligne au Journal pour le changement de réglage seulement ;
 * - catalogue : le **même droit** sert à lire les états et à viser (m6) ; en V1 individuelle (D-313), le poste seul a tous les droits ;
 * - **aucune ligne au Journal** pour un visa, un refus, leur retrait ou leur levée (B2) ;
 * - verrou d'une période visée, saisie tardive comprise (m15) ; refus avec motif, levé par une correction ; période ouverte ou vide non
 *   visable ; chevauchement refusé (m5) ; « dont N non visées » au seul responsable ;
 * - fusion, effacement d'une personne retirée, purge ; export anonymisé (R-c1).
 * Horloge fixée : mercredi 2 décembre 2026 (novembre et la semaine du 16 au 22 novembre sont finis ; décembre est en cours).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { TimesheetReviewSettings } from '../../src/core/contracts/api/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULES = buildRules(API_MODULE_PARAMS);
const NOV = { start: '2026-11-01', end: '2026-11-30' };
let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 2, 10, 0, 0) });
});
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

const refused = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

describe('BAO-4 R-c : catalogue et espace individuel', () => {
  it('`reviewSettings` toujours permise avec contrôle de l’appelant ; quatre écritures du groupe « Budget et charge », portée : le projet ; préréglages', () => {
    expect(RULES.get('timesheets.reviewSettings')).toMatchObject({ status: 'always', nature: 'read', group: 'finance', callerChecked: true });
    for (const m of ['timesheets.setReviewSettings', 'timesheets.approve', 'timesheets.unapprove', 'timesheets.refuse']) {
      expect(RULES.get(m), m).toMatchObject({ status: 'precise', nature: 'write', group: 'finance', target: { kind: 'project', param: 'projectId' } });
    }
  });

  it('m3 : seul (espace individuel), la personne du poste vise, refuse et retire sur ses propres temps', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Solo' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    const me = a.requireSession().actor.name;
    const self = (await a.call('people.add', { name: me })).people.find((p) => p.name === me)!.id;
    await a.call('timesheets.set', { projectId: alpha, entries: [{ itemId: item.id, day: '2026-11-16', quantity: 2 }] });
    await a.call('timesheets.setReviewSettings', { projectId: alpha, mode: 'visa', period: 'month' });
    const s = await a.call('timesheets.reviewSettings', { projectId: alpha });
    expect(s.gestures).toEqual({ settings: true, approve: true, refuse: true, unapprove: true });
    const mine = (x: TimesheetReviewSettings) => x.periods!.find((r) => r.personId === self && r.start === NOV.start)!;
    expect(mine(s)).toMatchObject({ state: 'to_review' });
    expect(mine(s).own).toBeUndefined();
    expect(mine(await a.call('timesheets.refuse', { projectId: alpha, personId: self, ...NOV, reason: 'À reprendre' }))).toMatchObject({ state: 'refused' });
    expect(mine(await a.call('timesheets.approve', { projectId: alpha, personId: self, ...NOV }))).toMatchObject({ state: 'approved', decidedBy: me });
    expect(mine(await a.call('timesheets.unapprove', { projectId: alpha, personId: self, ...NOV }))).toMatchObject({ state: 'to_review' });
  }, 120_000);
});
