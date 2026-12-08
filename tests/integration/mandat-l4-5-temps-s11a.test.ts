/**
 * Mandat D-288, tranche l4-5 — S11-a, preuve du geste existant (BAO-4, R-c ; aucune écriture nouvelle) : un temps saisi sur la mauvaise action d'une
 * période déjà visée se corrige en retirant le visa, en déplaçant le temps, puis en visant de nouveau.
 *
 * 1. Claire saisit 2 j sur « Migration » (A) le 10 novembre ; le projet est en « Visa du chef de projet », période mensuelle ; novembre est visé.
 * 2. La correction est refusée tant que novembre est visé (verrou).
 * 3. « Retirer le visa » : novembre redevient « à viser ».
 * 4. 1 j déplacé de A vers « Recette » (B) par `timesheets.set` (valeurs absolues : A 1 j, B 1 j).
 * 5. Nouveau visa.
 * L'historique (une ligne par enregistrement de temps, ni visa ni retrait au Journal) et `timesheets.summary` (réalisé de A et de B) sont justes.
 * Espace individuel (V1, D-289), horloge fixée au mercredi 9 décembre 2026. Données fictives.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 9, 10, 0, 0) });
});
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

const NOV = { start: '2026-11-01', end: '2026-11-30' };
const DAY = '2026-11-10';

describe('mandat-l4-5 — S11-a : corriger un temps d’une période visée (retirer le visa, corriger, viser)', () => {
  it('visa, correction refusée, retrait, 1 j déplacé de A vers B, nouveau visa ; historique et récapitulatif justes', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await a.call('profile.update', { name: 'Claire' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const projectId = (await a.call('projects.create', { name: 'École Ferry', methodKey: 'exemple.simple_pilotage', fields: {} })).id;
    const A = await a.call('items.create', { projectId, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10 } });
    const B = await a.call('items.create', { projectId, typeKey: 'action', title: 'Recette', fields: { responsable: 'Claire', charge: 4 } });
    const claire = (await a.call('people.add', { name: 'Claire' })).people.find((p) => p.name === 'Claire')!.id;
    const target = { projectId, personId: claire, ...NOV };
    const entriesSet = () => a.requireSession().db.all<{ action: string }>("SELECT action FROM events WHERE action LIKE 'timesheets.%'").map((e) => e.action);
    const actual = async () => Object.fromEntries((await a.call('timesheets.summary', { projectId })).rows.map((r) => [r.title, r.actual]));
    const state = async () => (await a.call('timesheets.reviewSettings', { projectId })).periods?.find((p) => p.personId === claire && p.start === NOV.start)?.state;

    // 1. Saisie sur la mauvaise action, réglage « Visa du chef de projet » mensuel, novembre visé.
    await a.call('timesheets.set', { projectId, entries: [{ itemId: A.id, day: DAY, quantity: 2 }] });
    await a.call('timesheets.setReviewSettings', { projectId, mode: 'visa', period: 'month' });
    await a.call('timesheets.approve', target);
    expect(await state()).toBe('approved');
    expect(await actual()).toEqual({ Migration: 2, Recette: 0 });

    // 2. Verrou : la correction est refusée tant que la période est visée ; rien ne change.
    await expect(a.call('timesheets.set', { projectId, entries: [{ itemId: A.id, day: DAY, quantity: 1 }, { itemId: B.id, day: DAY, quantity: 1 }] })).rejects.toThrow(
      /^Période visée le \d{2}\/\d{2}\/\d{4} par Claire : demandez le retrait du visa\./,
    );
    expect(await actual()).toEqual({ Migration: 2, Recette: 0 });

    // 3. « Retirer le visa » ; 4. 1 j déplacé de A vers B ; 5. nouveau visa.
    await a.call('timesheets.unapprove', target);
    expect(await state()).toBe('to_review');
    await a.call('timesheets.set', { projectId, entries: [{ itemId: A.id, day: DAY, quantity: 1 }, { itemId: B.id, day: DAY, quantity: 1 }] });
    await a.call('timesheets.approve', target);
    expect(await state()).toBe('approved');

    // Récapitulatif : le réalisé suit la correction, le total est inchangé.
    const summary = await a.call('timesheets.summary', { projectId });
    expect(await actual()).toEqual({ Migration: 1, Recette: 1 });
    expect(summary.totals.actual).toBe(2);
    // Historique : deux enregistrements de temps au Journal (la saisie et la correction) et le réglage ; ni visa ni retrait (B2).
    expect(entriesSet().filter((x) => x === 'timesheets.entries_set')).toHaveLength(2);
    expect(entriesSet().some((x) => /approve|unapprove|visa/.test(x))).toBe(false);
  }, 60_000);
});
