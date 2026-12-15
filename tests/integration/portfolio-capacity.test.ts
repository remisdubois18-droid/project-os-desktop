/**
 * Cohérence des chiffres de charge entre l'onglet « Charge » d'un projet (module Finance, chantier E) et la charge
 * partagée du portefeuille, sur les mêmes objets, via l'API réelle : mêmes valeurs affichées par cellule, **une seule capacité
 * par personne** (D-328, audit US-012 : saisie une fois, la même dans le projet et le portefeuille), ressources identifiées par
 * leur nom (homonymes, variantes d'écriture) signalées plutôt que cachées derrière une somme.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { setCapacity } from '../helpers/capacite';

let env: TestEnv;
let app: BackendApp;
let alpha: string;
let beta: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  // Deux projets de méthodes différentes qui configurent tous deux la charge en « j » par semaine : méthodes d'exemple
  // importées explicitement (les méthodes fournies n'ont plus de charge d'exemple depuis le retrait avant diffusion).
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.phases_pilotage' })).id;
});
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => env.cleanup());

const action = (projectId: string, title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const financeCell = async (projectId: string, resource: string, period: string) =>
  (await app.call('finance.workload', { projectId })).resources.find((r) => r.resource === resource)?.cells.find((c) => c.period === period);
const portfolioResource = async (resource: string) => (await app.call('portfolio.workload', { period: 'week' })).groups[0]!.resources.find((r) => r.resource === resource);

describe('mêmes chiffres dans Finance et dans le Portefeuille', () => {
  it('un seul projet : chaque cellule du portefeuille égale la cellule de l’onglet « Charge » (arrondis compris)', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    // 1 j réparti sur 3 jours de travail (ven. 02/10 → mar. 06/10, CAL-g) : 1/3 sur la semaine du 28/09, 2/3 sur celle du 05/10.
    await action(alpha, 'Préparer', { responsable: 'Claire', charge: 1, debut: '2026-10-02', echeance: '2026-10-06' });
    await action(alpha, 'Installer', { responsable: 'Claire', charge: 1, debut: '2026-10-02', echeance: '2026-10-06' });
    const fin = await app.call('finance.workload', { projectId: alpha });
    const claireFin = fin.resources.find((r) => r.resource === 'Claire')!;
    const claire = (await portfolioResource('Claire'))!;
    expect(claire.cells.map((c) => [c.period, c.load])).toEqual(claireFin.cells.map((c) => [c.period, c.load]));
    expect(claire.cells.find((c) => c.period === '2026-10-05')!.load).toBe(1.33); // et non 0,67 + 0,67 = 1,34
    expect(claire.total).toBe(claireFin.total);
  });

  it('deux projets : cellule du portefeuille = somme des cellules affichées dans chaque projet ; capacités distinctes', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    await action(alpha, 'Serveurs', { responsable: 'Claire', charge: 3, echeance: '2026-10-07' });
    await action(beta, 'Bascule', { responsable: 'Claire', charge: 4, echeance: '2026-10-08' });
    // D-328 : la capacité de Claire est saisie une fois, sur sa fiche (5 j par semaine).
    const call = (m: string, p?: unknown) => app.call(m as never, p as never) as Promise<unknown>;
    await setCapacity(call, 'Claire', 5);
    const a = await financeCell(alpha, 'Claire', '2026-10-05');
    const b = await financeCell(beta, 'Claire', '2026-10-05');
    // Chaque projet seul tient dans la capacité ; la même capacité apparaît identique dans les deux projets et dans le portefeuille.
    expect([a?.load, a?.overload, b?.load, b?.overload]).toEqual([3, false, 4, false]);
    const capacityIn = async (projectId: string) => (await app.call('finance.workload', { projectId })).resources.find((r) => r.resource === 'Claire')!.capacity;
    const claire = (await portfolioResource('Claire'))!;
    expect([await capacityIn(alpha), await capacityIn(beta), claire.capacity]).toEqual([5, 5, 5]);
    // La charge de tous les projets dépasse la capacité : la surcharge apparaît au niveau du portefeuille.
    expect(claire.cells.find((c) => c.period === '2026-10-05')).toMatchObject({ load: 7, overload: true });
    // Modifiée une fois, elle change partout.
    await setCapacity(call, 'Claire', 8);
    expect([await capacityIn(alpha), await capacityIn(beta), (await portfolioResource('Claire'))!.capacity]).toEqual([8, 8, 8]);
    expect((await portfolioResource('Claire'))!.cells.find((c) => c.period === '2026-10-05')).toMatchObject({ load: 7, overload: false });
    const w = await app.call('portfolio.workload', { period: 'week' });
    expect(w.explanations.join(' ')).toContain('la même que dans la rubrique « Charge » de chaque projet');
  });
});

describe('ressources identifiées par texte libre', () => {
  it('même nom dans plusieurs projets : sommé, mais signalé comme possible homonymie', async () => {
    await action(alpha, 'Serveurs', { responsable: 'Claire', charge: 3, echeance: '2026-10-07' });
    await action(beta, 'Bascule', { responsable: 'Claire', charge: 4, echeance: '2026-10-08' });
    const w = await app.call('portfolio.workload', { period: 'week' });
    const claire = w.groups[0]!.resources.find((r) => r.resource === 'Claire')!;
    expect(claire.byProject.map((p) => [p.projectName, p.total])).toEqual([
      ['Alpha', 3],
      ['Beta', 4],
    ]);
    expect(w.nameWarnings).toContainEqual({
      unit: 'j',
      kind: 'several_projects',
      names: ['Claire'],
      message: '« Claire » apparaît dans 2 projets (Alpha, Beta) : les charges sont additionnées comme s’il s’agissait d’une seule personne. S’il s’agit d’homonymes, la somme et la surcharge sont fausses : distinguez les noms dans les projets.',
    });
  });

  it('variantes d’écriture (casse, accents, espaces) : jamais additionnées, signalées', async () => {
    await action(alpha, 'Serveurs', { responsable: 'Hélène  Martin', charge: 3, echeance: '2026-10-07' });
    // D-319 : un nom voisin d'une fiche n'est enregistré qu'après l'inscription explicite d'une autre personne.
    await app.call('people.add', { name: 'helene martin' });
    await action(beta, 'Bascule', { responsable: 'helene martin', charge: 4, echeance: '2026-10-08' });
    await setCapacity((m, p) => app.call(m as never, p as never) as Promise<unknown>, 'Hélène  Martin', 5);
    const w = await app.call('portfolio.workload', { period: 'week' });
    const names = w.groups[0]!.resources.map((r) => [r.label, r.total, r.overloadedPeriods]);
    expect(names).toEqual([
      ['Hélène  Martin', 3, 0],
      ['helene martin', 4, 0],
    ]);
    // La capacité de la fiche ne s'applique qu'à sa personne, pas à l'autre fiche voisine.
    expect(w.groups[0]!.resources.map((r) => r.capacity)).toEqual([5, null]);
    expect(w.nameWarnings).toContainEqual({
      unit: 'j',
      kind: 'variants',
      names: ['Hélène  Martin', 'helene martin'],
      message:
        'Écritures voisines comptées comme des ressources distinctes : « Hélène  Martin », « helene martin ». Si c’est la même personne, harmonisez le nom dans les projets : la charge et la capacité ne s’appliquent aujourd’hui qu’à l’écriture exacte.',
    });
  });
});
