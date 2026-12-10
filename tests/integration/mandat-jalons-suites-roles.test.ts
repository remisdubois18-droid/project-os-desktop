/**
 * Mandat D-288, tranche jalons-suites, poste seul (application réelle, dossier temporaire, horloge fixée au 15/12/2026).
 * - EXT-A-10 (suite J1) : « Rôles du projet » (`phases.overview().roles`) dit, pour chaque rôle, les points et la clôture qu'il décide et
 *   s'ils sont réservés (`decides`), et marque réservée la sortie d'étape qu'il décide (`phases[].reserved`). Rôle qui ne décide rien :
 *   vue d'avant, sans membre nouveau.
 * - Absence (`phases.assignRole`, suite de j4a et j4b, R1) : le relevé (titulaire, délégataires prévus) est **calculé au poste d'origine**,
 *   jamais pris de l'appelant. Déclarée sans relevé envoyé : relevé gardé ; un relevé envoyé qui diffère est refusé (`CONFLICT`), rien
 *   n'est écrit. La réplication (relevé porté par l'opération, rejeu reçu) : `mandat-jalons-suites-deux-postes.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { isPublicationBar } from '../../src/core/studio/issue-text';
import { simulateMethod } from '../../src/core/studio/simulation';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const POINT = 'pt_arbitrage';
const clock = { at: new Date(2026, 11, 15, 10, 0, 0).getTime() };
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  clock.at = new Date(2026, 11, 15, 10, 0, 0).getTime();
  app = env.makeApp({ clock: () => new Date(clock.at) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Quartiers' });
});
afterEach(() => env.cleanup());

function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.jalons_suites',
    version: '1.0.0',
    name: 'Aménagement (jalons réservés)',
    formatVersion: 2,
    projectRoles: [
      { key: 'resp_budget', label: 'Responsable du budget' },
      { key: 'suppleant', label: 'Suppléant' },
      { key: 'chef', label: 'Chef de projet' },
    ],
    phases: d.phases.map((p, i) =>
      i === 0
        ? {
            ...p,
            ownerRole: 'chef',
            exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'] },
            points: [
              { id: POINT, label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] },
              { id: 'pt_info', label: 'Point d’information', level: 'info', deciderRole: 'chef', checks: [] },
            ],
          }
        : p,
    ),
    closure: { label: 'Clôture du projet', checks: [], deciderRole: 'resp_budget' },
  } as MethodDefinition;
}

async function projet(): Promise<string> {
  await app.call('methods.importDefinition', { definition: methode() });
  const p = await app.call('projects.create', { name: 'Square des Tilleuls', methodKey: 'user.jalons_suites', methodVersion: '1.0.0' });
  await app.call('phases.assignRole', { projectId: p.id, roleKey: 'resp_budget', person: 'Marie Martin' });
  await app.call('phases.assignRole', { projectId: p.id, roleKey: 'suppleant', person: 'Luc Petit' });
  return p.id;
}
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const role = (v: Json, key: string): Json => (v.roles as Json[]).find((r) => r.key === key)!;
const rolesText = (id: string) => app.requireSession().db.get<{ r: string | null }>('SELECT role_assignments AS r FROM projects WHERE id = ?', id)!.r;
const events = (id: string) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', id)!.n;
const ABS = { from: '2026-12-10', to: '2026-12-20' };
const RELEVE = { holder: { person: 'Marie Martin', accountId: null }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }] };

describe('jalons-suites — rôles du projet : points et clôture décidés (EXT-A-10)', () => {
  it('chaque rôle dit les points et la clôture qu’il décide, et s’ils sont réservés ; la sortie réservée est marquée', async () => {
    const id = await projet();
    const v = await vue(id);
    const budget = role(v, 'resp_budget');
    const first = methode().phases[0]!;
    expect(budget.phases).toEqual([{ key: first.key, label: first.label, as: 'decider', reserved: true }]);
    expect(budget.decides).toEqual([
      { kind: 'point', phaseKey: first.key, pointKey: POINT, label: 'Arbitrage budgétaire', reserved: true },
      { kind: 'closure', phaseKey: null, pointKey: null, label: 'Clôture du projet', reserved: false },
    ]);
    const chef = role(v, 'chef');
    expect(chef.decides).toEqual([{ kind: 'point', phaseKey: first.key, pointKey: 'pt_info', label: 'Point d’information', reserved: false }]);
    // Pilote seulement (aucune décision de sortie) : `phases` d'avant, sans `reserved`.
    expect(chef.phases).toEqual([{ key: first.key, label: first.label, as: 'owner' }]);
  });

  it('rôle qui ne décide rien : vue d’avant, sans membre nouveau', async () => {
    const id = await projet();
    const sup = role(await vue(id), 'suppleant');
    expect('decides' in sup).toBe(false);
    expect(sup.phases).toEqual([]);
  });
});

describe('jalons-suites — avertissement de l’essai jamais bloquant (EXT-A-4)', () => {
  it('méthode dont un point réservé n’a aucun délégataire : importée (barre unique de publication), l’avertissement reste « à vérifier »', async () => {
    const d = methode();
    const sans = {
      ...d,
      key: 'user.jalons_suites_sans',
      phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...p.exit!, delegateRoles: undefined }, points: p.points!.map((pt) => ({ ...pt, delegateRoles: undefined })) } : p)),
    } as MethodDefinition;
    for (const ph of sans.phases) {
      if (ph.exit && ph.exit.delegateRoles === undefined) delete ph.exit.delegateRoles;
      for (const pt of ph.points ?? []) if (pt.delegateRoles === undefined) delete pt.delegateRoles;
    }
    // L'essai de la méthode l'avertit (« à vérifier », jamais bloquant) …
    const alerte = simulateMethod(sans).findings.filter((f) => f.message.includes('aucun délégataire prévu'));
    expect(alerte.map((f) => [f.path, f.severity, isPublicationBar(f, sans)])).toEqual([
      ['phases[0].exit', 'warning', false],
      ['phases[0].points[0]', 'warning', false],
    ]);
    // … et la barre unique de publication et d'import l'accepte.
    await expect(app.call('methods.importDefinition', { definition: sans })).resolves.toBeTruthy();
    const p = await app.call('projects.create', { name: 'Rue des Lilas', methodKey: 'user.jalons_suites_sans', methodVersion: '1.0.0' });
    expect(p.id).toBeTruthy();
  });
});

describe('jalons-suites — relevé de l’absence calculé au poste d’origine', () => {
  it('absence déclarée sans relevé envoyé : titulaire et délégataires prévus relevés par le noyau et gardés', async () => {
    const id = await projet();
    const before = events(id);
    const v = (await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...ABS } } as never)) as Json;
    expect(events(id)).toBe(before + 1);
    const abs = role(v, 'resp_budget').absences as Json[];
    expect(abs).toHaveLength(1);
    expect(abs[0]).toMatchObject({ ...ABS, holder: RELEVE.holder, delegates: RELEVE.delegates, state: 'current' });
    // Gardé dans la colonne, relu ensuite ; la note du jalon de sortie dit le délégataire.
    expect(JSON.parse(rolesText(id)!).resp_budget.absences[0]).toMatchObject({ holder: RELEVE.holder, delegates: RELEVE.delegates });
    expect((await vue(id)).approval.holderAbsence).toMatchObject({ holder: 'Marie Martin', delegates: [{ key: 'suppleant', person: 'Luc Petit' }] });
  });

  it('relevé envoyé par l’appelant : comparé ; égal, accepté ; différent, refusé (CONFLICT) sans rien écrire', async () => {
    const id = await projet();
    const before = { events: events(id), roles: rolesText(id) };
    const faux = { holder: RELEVE.holder, delegates: [{ ...RELEVE.delegates[0]!, person: 'Paul Durand' }] };
    let err: { code?: string; message?: string } | null = null;
    try {
      await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...ABS }, absenceRecord: faux } as never);
    } catch (e) {
      err = e as { code: string; message: string };
    }
    expect(err?.code).toBe('CONFLICT');
    expect(err?.message).toContain('rouvrez');
    expect({ events: events(id), roles: rolesText(id) }).toEqual(before);
    // Le relevé que l'écran montrait, égal à celui du noyau : accepté (forme d'avant, compatible).
    const v = (await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...ABS, ...RELEVE } } as never)) as Json;
    expect(role(v, 'resp_budget').absences[0]).toMatchObject({ holder: RELEVE.holder, delegates: RELEVE.delegates });
  });

  it('relevé envoyé deux fois (`absenceRecord` égal, `absence.delegates` périmé) : chacun comparé, refus CONFLICT', async () => {
    const id = await projet();
    const before = { events: events(id), roles: rolesText(id) };
    const perime = [{ ...RELEVE.delegates[0]!, person: 'Paul Durand' }];
    await expect(
      app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...ABS, delegates: perime }, absenceRecord: RELEVE } as never),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect({ events: events(id), roles: rolesText(id) }).toEqual(before);
  });

  // « Rien de journalisé » : prouvé sur un poste inscrit (`mandat-jalons-suites-deux-postes.test.ts`) ; un espace individuel ne journalise rien.
  it('titulaire faux dans `absenceRecord`, délégataires justes : refus CONFLICT, rien d’écrit', async () => {
    const id = await projet();
    const before = { events: events(id), roles: rolesText(id) };
    const faux = { holder: { person: 'Paul Durand', accountId: null }, delegates: RELEVE.delegates };
    await expect(
      app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...ABS }, absenceRecord: faux } as never),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Le titulaire du rôle « Responsable du budget » a changé depuis l’ouverture de la fenêtre (Marie Martin) : rouvrez-la pour voir la personne à jour.',
    });
    expect({ events: events(id), roles: rolesText(id) }).toEqual(before);
  });

  it('rôle non attribué, sans relevé envoyé : refus d’avant (« attribuez-le »), rien d’écrit', async () => {
    const id = await projet();
    await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: null });
    const before = { events: events(id), roles: rolesText(id) };
    await expect(app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...ABS } } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect({ events: events(id), roles: rolesText(id) }).toEqual(before);
  });
});
