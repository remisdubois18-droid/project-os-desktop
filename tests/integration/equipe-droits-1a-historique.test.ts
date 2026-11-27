/**
 * EQUIPE-DROITS, étape 1a, fuite n° 13 (UC-08, UC-36 ; règle des fuites de D-267, RC-17) contre le vrai serveur : dans
 * l'historique d'un projet, dans le Journal et dans la « Dernière activité » du portefeuille, les lignes d'accès (attribution,
 * retrait, changement de propriétaire avec son motif, refus d'un autre compte) ne sont rendues qu'à un compte qui lit la liste
 * des accès du projet — propriétaire actif du projet, ou « gérer les droits » (`access.assign`) sur l'espace : le contrôle de
 * `assertSharingCaller`. Un autre lecteur ne reçoit que la ligne qui parle de lui, si la règle d'avant la lui rendait déjà.
 * La règle ne fait que retirer : aucun rôle, aucun droit ne change. Attendus écrits en dur.
 *
 * Scène de la fiche : Marc propriétaire d'Alpha, Tom en Lecture, Ana à qui l'accès est donné puis retiré, puis changement de
 * propriétaire de Marc à Paul avec le motif « arrêt maladie ».
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CLOSED_ACCESS_LINE_READER, HISTORY_MODULE_RULE_SERVICE, accessLineReaderOf, type HistoryModuleRule } from '../../src/core/access/history-module-rule';
import { historyLastKeptOf } from '../../src/core/access/history-last-kept';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const MOTIF = 'arrêt maladie';
const ACCESS_ACTIONS = ['access.assigned', 'access.unassigned', 'access.owner_changed', 'access.denied'];

type Line = { seq: number; action: string; entityKind: string; data: unknown };

async function scene() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  const as = (acc: { id: string }) => a.call('access.selectAccount', { accountId: acc.id });
  const account = async (name: string) => {
    await as(admin);
    return a.call('access.createAccount', { name });
  };
  const marc = await account('Marc');
  const tom = await account('Tom');
  const ana = await account('Ana');
  const paul = await account('Paul');
  const lib = await account('Lib');
  const tout = await account('Tout');
  const names: Record<string, string> = { [admin.id]: 'Admin', [marc.id]: 'Marc', [tom.id]: 'Tom', [ana.id]: 'Ana', [paul.id]: 'Paul', [lib.id]: 'Lib', [tout.id]: 'Tout' };

  await as(marc);
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Première tâche' });

  // Lib : rôle libre limité au projet, qui porte la capacité du catalogue `access.projectShares` et toutes les lectures —
  // `projectShares()` le refuse (ni propriétaire, ni administrateur). Tout : lit tout l'espace (raccourci « lit tout »).
  await as(admin);
  const free: AccessPermission[] = [
    { grant: { kind: 'capability', method: 'access.projectShares' }, scope: WS },
    { grant: { kind: 'nature', nature: 'read' }, scope: WS },
  ];
  const libRole = await a.call('access.createRole', { name: 'Rôle libre', permissions: free });
  await a.call('access.assign', { accountId: lib.id, roleId: libRole.id, scope: { kind: 'project', projectId: alpha.id } });
  const allRole = await a.call('access.createRole', { name: 'Lit tout', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }] });
  await a.call('access.assign', { accountId: tout.id, roleId: allRole.id, scope: WS });

  /** Lignes d'accès d'Alpha, de la plus ancienne à la plus récente : « action:compte » ou « action:de>à ». */
  const told = (events: Line[]) =>
    events
      .filter((e) => ACCESS_ACTIONS.includes(e.action))
      .sort((x, y) => x.seq - y.seq)
      .map((e) => {
        const d = (e.data ?? {}) as { accountId?: string; from?: string[]; to?: string };
        return e.action === 'access.owner_changed' ? `${e.action}:${(d.from ?? []).map((id) => names[id]).join('+')}>${names[d.to ?? '']}` : `${e.action}:${names[d.accountId ?? ''] ?? '?'}`;
      });
  const history = async () => (await a.call('history.list', { projectId: alpha.id, limit: 1000 })) as Line[];
  const journal = () => a.call('backup.auditQuery', { projectId: alpha.id, limit: 200 });
  // « Dernière activité » du portefeuille : par le port que lit le portefeuille (`portfolio.overview` est une lecture de l'espace).
  const lastActivity = (acc: { id: string }) => historyLastKeptOf(a.requireSession())!.lastOf(acc.id, [alpha.id])!.get(alpha.id) ?? null;
  /** Tout ce qu'un compte reçoit d'Alpha par les trois voies. */
  const everything = async (acc: { id: string }) => {
    await as(acc);
    return { history: await history(), journal: await journal(), last: lastActivity(acc) };
  };
  const refusedWrite = (acc: { id: string }) =>
    as(acc).then(() =>
      a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Refusée' }).then(
        () => {
          throw new Error('un refus était attendu');
        },
        (e: { code: string }) => expect(e.code).toBe('FORBIDDEN'),
      ),
    );

  // Tom en Lecture, puis son propre refus (une ligne qui parle de lui).
  await as(marc);
  await a.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'read' });
  await refusedWrite(tom);

  /** Ana reçoit l'accès, est refusée, puis le perd. */
  const anaComesAndGoes = async () => {
    await as(marc);
    await a.call('access.shareProject', { projectId: alpha.id, accountId: ana.id, level: 'read' });
    await refusedWrite(ana);
    await as(marc);
    await a.call('access.shareProject', { projectId: alpha.id, accountId: ana.id, level: 'none' });
  };
  const transfer = async () => {
    await as(marc);
    await a.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: paul.id, formerAccess: 'read', motif: MOTIF });
  };
  return { a, as, admin, marc, tom, ana, paul, lib, tout, alpha, told, history, journal, everything, anaComesAndGoes, transfer };
}

const BEFORE_ANA = ['access.assigned:Marc', 'access.assigned:Lib', 'access.assigned:Tom', 'access.denied:Tom'];
const WITH_ANA = [...BEFORE_ANA, 'access.assigned:Ana', 'access.denied:Ana', 'access.unassigned:Ana'];
const ALL = [...WITH_ANA, 'access.assigned:Paul', 'access.unassigned:Marc', 'access.assigned:Marc', 'access.owner_changed:Marc>Paul'];
const NAMES_OF_OTHERS = /Ana|Paul|Lib|arrêt maladie/;

describe('EQUIPE-DROITS 1a, n° 13 — lignes d’accès de l’historique, du Journal et de la dernière activité', () => {
  it('Tom (Lecture) : aucune ligne d’accès d’un autre compte, ni le motif ; la sienne gardée ; réponse identique avec ou sans ces événements', async () => {
    const w = await scene();
    const before = await w.everything(w.tom);
    expect(w.told(before.history)).toEqual(['access.assigned:Tom', 'access.denied:Tom']);
    expect(w.told(before.journal.events)).toEqual(['access.assigned:Tom', 'access.denied:Tom']);
    // Sa ligne de refus garde le motif neutre (il n'administre pas l'espace).
    const own = before.history.find((e) => e.action === 'access.denied')!;
    expect((own.data as { message: string }).message).toBe('Motif du refus non présenté : rédigé pour le compte refusé, il peut nommer ce que ce compte-ci ne lit pas.');
    // La dernière activité de Tom n'est pas une ligne d'accès d'un autre.
    expect(JSON.stringify(before)).not.toMatch(NAMES_OF_OTHERS);

    await w.anaComesAndGoes();
    await w.transfer();
    const after = await w.everything(w.tom);
    expect(JSON.stringify(after)).not.toMatch(NAMES_OF_OTHERS);
    // Comparaison exacte : ni ligne, ni compte, ni nombre, ni auteur, ni dernière activité ne trahissent les événements retirés.
    expect(after).toEqual(before);
  }, 120_000);

  it('avant le transfert, Marc (propriétaire) les reçoit toutes ; après, Paul et l’administrateur les reçoivent toutes, Marc seulement les siennes (dont le changement de propriétaire et son motif)', async () => {
    const w = await scene();
    await w.anaComesAndGoes();
    const marcBefore = await w.everything(w.marc);
    expect(w.told(marcBefore.history)).toEqual(WITH_ANA);
    expect(w.told(marcBefore.journal.events)).toEqual(WITH_ANA);

    await w.transfer();
    for (const reader of [w.paul, w.admin]) {
      const got = await w.everything(reader);
      expect(w.told(got.history)).toEqual(ALL);
      expect(w.told(got.journal.events)).toEqual(ALL);
      expect(got.last).toMatchObject({ action: 'access.owner_changed' });
    }
    const mine = ['access.assigned:Marc', 'access.unassigned:Marc', 'access.assigned:Marc', 'access.owner_changed:Marc>Paul'];
    const marcAfter = await w.everything(w.marc);
    expect(w.told(marcAfter.history)).toEqual(mine);
    expect(w.told(marcAfter.journal.events)).toEqual(mine);
    expect((marcAfter.history.find((e) => e.action === 'access.owner_changed')!.data as { motif: string }).motif).toBe(MOTIF);
    expect(JSON.stringify([marcAfter.history, marcAfter.journal])).not.toMatch(/Ana|Lib|Tom/);
  }, 120_000);

  it('rôle libre qui a `access.projectShares` sans être propriétaire, et lecteur de tout l’espace (raccourci « lit tout ») : aucune ligne d’accès d’un autre', async () => {
    const w = await scene();
    await w.anaComesAndGoes();
    await w.transfer();
    // Le rôle libre : `projectShares()` lui est refusée par le contrôle « propriétaire ou administrateur ».
    await w.as(w.lib);
    await expect(w.a.call('access.projectShares', { projectId: w.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const lib = await w.everything(w.lib);
    // Sa ligne à lui (son attribution) reste ; le refus de `projectShares` n'est pas une ligne du projet rendue.
    expect(w.told(lib.history)).toEqual(['access.assigned:Lib']);
    expect(w.told(lib.journal.events)).toEqual(['access.assigned:Lib']);
    // « Marc » reste l’auteur des événements de création (projet, élément) : ce ne sont pas des lignes d’accès.
    expect(JSON.stringify(lib)).not.toMatch(/Ana|Paul|Tom|arrêt maladie/);
    // Lecteur de tout l'espace : son attribution est hors projet (jamais rendue) ; rien d'autre.
    const tout = await w.everything(w.tout);
    expect(w.told(tout.history)).toEqual([]);
    expect(w.told(tout.journal.events)).toEqual([]);
    expect(JSON.stringify(tout)).not.toMatch(/Ana|Paul|Tom|Lib|arrêt maladie/);
    // Témoin : il reçoit toujours le reste de l'historique.
    expect(tout.history.map((e) => `${e.entityKind}:${e.action}`)).toEqual(expect.arrayContaining(['project:created', 'item:created']));
  }, 120_000);

  it('port absent (règle retirée de la case) : le Journal ne montre plus aucune ligne d’accès, même au propriétaire ; règle remise : il les montre', async () => {
    const w = await scene();
    await w.anaComesAndGoes();
    await w.as(w.marc);
    expect(w.told((await w.journal()).events)).toEqual(WITH_ANA);
    const slot = w.a.requireSession().service<{ rule: HistoryModuleRule | null }>(HISTORY_MODULE_RULE_SERVICE, () => ({ rule: null }));
    const rule = slot.rule;
    expect(rule).not.toBeNull();
    slot.rule = null;
    const closed = (await w.journal()).events;
    expect(w.told(closed)).toEqual([]);
    expect(closed.some((e) => e.entityKind === 'item')).toBe(true);
    slot.rule = rule;
    expect(w.told((await w.journal()).events)).toEqual(WITH_ANA);
    // Repli fermé du port, directement : une ligne d'accès n'est pas rendue, un autre événement n'est pas concerné.
    const services = new Map<string, unknown>();
    const bare = { service: <T,>(key: string, factory: () => T): T => (services.has(key) ? services : services.set(key, factory())).get(key) as T };
    const reader = accessLineReaderOf(bare, 'compte');
    expect(reader).toBe(CLOSED_ACCESS_LINE_READER);
    for (const action of ACCESS_ACTIONS) expect(reader({ projectId: 'p', action, data: { accountId: 'compte', from: ['compte'], to: 'compte' } })).toBe(false);
    expect(reader({ projectId: 'p', action: 'created', data: {} })).toBe(true);
  }, 120_000);
});
