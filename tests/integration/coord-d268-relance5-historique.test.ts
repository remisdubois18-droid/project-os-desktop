/**
 * COORD-FUITES-D268, relance 5 (UC-08, UC-21 ; règle des fuites de D-267) contre le vrai serveur — restes de la relecture de la
 * relance 3 :
 * - m2 : la « Dernière activité » du portefeuille ne relit plus l'historique d'un projet pour un compte à qui rien ne peut en
 *   être gardé (aucune lecture de l'historique dont la portée touche le projet, aucune copie détenue) ; le résultat est le même
 *   qu'avant le raccourci, pour chaque compte, et égal au premier événement de `history.list({ projectId, limit: 1 })` ;
 * - m3 : `history.list({ entityId })` sans compte choisi ou sous un compte désactivé : refus ordinaire, jamais une liste vide ;
 * - m4 : replis neutres du résumé de la dernière activité (`describeEvent` du portefeuille), essayés directement.
 * Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { PortfolioService } from '../../src/backend/modules/portfolio/service';
import { ACCESS_GROUPS } from '../../src/core/access/catalog';
import { historyLastKeptOf } from '../../src/core/access/history-last-kept';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-06-01';
const groupReads = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
const capability = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
/** Toutes les lectures, sauf celles des méthodes de ce préfixe (les autres lectures de leur groupe sont données une à une). */
function readsWithout(prefix: string): AccessPermission[] {
  const excluded = (m: string) => m.startsWith(`${prefix}.`);
  const groups = new Set([...ACCESS_RULES.values()].filter((r) => excluded(r.method)).map((r) => r.group));
  const others = ACCESS_GROUPS.map((g) => g.key).filter((g) => !groups.has(g)).map(groupReads);
  const sameGroup = [...ACCESS_RULES.values()].filter((r) => groups.has(r.group) && r.status === 'precise' && r.nature === 'read' && !excluded(r.method)).map((r) => capability(r.method));
  return [...others, ...sameGroup];
}
const rejection = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    const x = e as { code: string; message: string };
    return { code: x.code, message: x.message };
  }
  throw new Error('un refus était attendu');
};

/** Nombre d'événements ajoutés à l'historique d'Alpha : plus de deux lots de complément (500) pour un compte à qui rien n'est gardé. */
const MANY = 1200;

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Visible' });
  const decision = await a.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision cachée' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const s = a.requireSession();
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const member = async (name: string, permissions: AccessPermission[], scope: AccessPermission['scope'] = WS) => {
    await as(admin.id);
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await as(acc.id);
    return acc;
  };
  /** Long historique : `MANY` modifications de la décision cachée, recopiées de son événement de création (mêmes colonnes). */
  const lengthen = () => {
    s.db.run(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
       INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id)
       SELECT 'essai-long-' || n.i, e.at, e.actor_id, e.actor_name, e.project_id, e.entity_kind, e.entity_id, 'updated', '[]', NULL, NULL
       FROM n, (SELECT * FROM events WHERE entity_id = ? ORDER BY seq LIMIT 1) e`,
      MANY,
      decision.id,
    );
  };
  /** Lectures brutes de l'historique d'Alpha pendant `run` (appels de `HistoryService.list` pour ce projet). */
  const rawReads = async (run: () => unknown): Promise<number> => {
    const spy = vi.spyOn(s.history, 'list');
    await run();
    const n = spy.mock.calls.filter(([p]) => p?.projectId === alpha.id).length;
    spy.mockRestore();
    return n;
  };
  const lastKept = (accountId: string | null) => historyLastKeptOf(s)!.lastOf(accountId, [alpha.id, beta.id])!;
  const firstOfHistory = async (projectId: string) => ((await a.call('history.list', { projectId, limit: 1 })) as HistoryEvent[])[0] ?? null;
  return { a, s, alpha, beta, action, decision, admin, as, member, lengthen, rawReads, lastKept, firstOfHistory };
}

describe('COORD-FUITES-D268, relance 5, m2 (relecture r3) — « Dernière activité » : aucune relecture de l’historique d’un projet dont rien ne peut être gardé', () => {
  it('compte sans aucune lecture de l’historique, long historique : aucune lecture brute pour le portefeuille, aucune activité rendue', async () => {
    const w = await world();
    const sans = await w.member('Sans historique', readsWithout('history'));
    w.lengthen();
    expect(w.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', w.alpha.id)!.n).toBeGreaterThan(MANY);
    // Par le port (celui que lit le portefeuille) : rien de gardé, sans une seule lecture de l'historique du projet.
    let kept: Map<string, HistoryEvent> | undefined;
    expect(await w.rawReads(() => (kept = w.lastKept(sans.id)))).toBe(0);
    expect([...kept!.keys()]).toEqual([]);
    // Par le portefeuille : la ligne d'Alpha n'a pas de dernière activité, sans une seule lecture de l'historique du projet.
    let row: { lastActivity: unknown } | undefined;
    expect(await w.rawReads(async () => (row = (await w.a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === w.alpha.id)))).toBe(0);
    expect(row).toBeDefined();
    expect(row!.lastActivity).toBeNull();
  }, 60_000);

  it('témoins : pour chaque compte, le port rend le premier événement de `history.list({ projectId, limit: 1 })` — le raccourci ne retire rien', async () => {
    const w = await world();
    const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
    const accounts = [
      w.admin,
      await w.member('Sans connecteurs', readsWithout('connectors')),
      await w.member('Sans historique', readsWithout('history')),
      // Lecture de l'historique par une portée étroite : un élément, un type, un seul projet.
      await w.member('Par objet', [groupReads('projects'), object(w.action.id)]),
      await w.member('Par type', [groupReads('projects'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]),
      await w.member('Bêta seul', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: w.beta.id }),
    ];
    // D'abord ce que le port garde à chaque compte, avant tout refus provoqué par l'essai (un refus inscrit une trace).
    const seen: Record<string, (string | null)[]> = {};
    for (const acc of accounts) {
      const kept = w.lastKept(acc.id);
      seen[acc.name] = [w.alpha, w.beta].map((p) => {
        const e = kept.get(p.id);
        return e ? `${e.entityKind}:${e.action}` : null;
      });
    }
    // Dernier événement de Bêta : pour « Marc Petit » (qui gère la liste des accès), l'attribution du rôle de « Bêta seul », de
    // portée « projet », inscrite dans son historique.
    expect(seen).toEqual({
      'Marc Petit': ['item:created', 'access_assignment:access.assigned'],
      // Attente changée par EQUIPE-DROITS 1a (fuite n° 13) : l'attribution de « Bêta seul » n'est rendue qu'à qui lit la liste des
      // accès de Bêta ou au compte dont elle parle (avant : 'access_assignment:access.assigned').
      'Sans connecteurs': ['item:created', 'project:created'],
      'Sans historique': [null, null],
      // L'élément lu (« Visible ») : son événement de création, gardé par la lecture de l'historique de l'élément.
      'Par objet': ['item:created', null],
      'Par type': ['item:created', null],
      'Bêta seul': [null, 'access_assignment:access.assigned'],
    });
    // Puis l'égalité avec l'appel direct quand il est permis (lecture de l'historique du projet) ; un lecteur par portée étroite
    // reçoit un refus de `history.list({ projectId })` : son attendu est celui écrit en dur ci-dessus.
    const refused: string[] = [];
    for (const acc of accounts) {
      await w.as(acc.id);
      for (const project of [w.alpha, w.beta]) {
        const kept = w.lastKept(acc.id).get(project.id) ?? null;
        const first = await w.firstOfHistory(project.id).catch(() => undefined);
        if (first !== undefined) expect(kept, `${acc.name} / ${project.name}`).toEqual(first);
        else refused.push(`${acc.name} / ${project.name}`);
      }
    }
    expect(refused).toEqual(['Sans historique / Alpha', 'Sans historique / Bêta', 'Par objet / Alpha', 'Par objet / Bêta', 'Par type / Alpha', 'Par type / Bêta', 'Bêta seul / Alpha']);
    // L'événement gardé au lecteur par objet est celui de l'élément lu, pas celui de la décision cachée (créée après).
    await w.as(accounts[3]!.id);
    expect(w.lastKept(accounts[3]!.id).get(w.alpha.id)!.entityId).toBe(w.action.id);
    // Compte inconnu ou absent : rien.
    expect([...w.lastKept(null).keys()]).toEqual([]);
    expect([...w.lastKept('compte-inexistant').keys()]).toEqual([]);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 5, m2 — le raccourci ne s’applique pas à un projet ou à un élément détenu en copie partielle', () => {
  it('compte sans aucune lecture de l’historique, projet copié et élément copié seul : leurs événements restent gardés', async () => {
    const w = await world();
    const sans = await w.member('Sans historique', readsWithout('history'));
    const db = w.s.db;
    // Lignes de copie posées directement (comme `acces-copies.test.ts`) : un projet copié, et un élément seul d'un projet jamais copié.
    const pose = (kind: 'item' | 'project', id: string, document: unknown) =>
      db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, 1, ?, ?)', kind, id, JSON.stringify(document), '2026-10-09T10:00:00Z');
    pose('project', 'p-copie', { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } });
    pose('item', 'itm-a1', { id: 'itm-a1', projectId: 'p-autre', ref: 'A-9', typeKey: 'action', title: 'Objet sans projet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T07:00:00Z' });
    const event = (id: string, projectId: string, entityKind: string, entityId: string) =>
      db.run(
        `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, '2026-10-09T10:00:00.000Z', NULL, 'Autre poste', ?, ?, ?, 'updated', '[]', NULL, NULL)`,
        id,
        projectId,
        entityKind,
        entityId,
      );
    event('evt-copie', 'p-copie', 'project', 'p-copie');
    event('evt-objet', 'p-autre', 'item', 'itm-a1');
    event('evt-rien', 'p-rien', 'project', 'p-rien');
    const kept = historyLastKeptOf(w.s)!.lastOf(sans.id, ['p-copie', 'p-autre', 'p-rien', w.alpha.id])!;
    expect([...kept.entries()].map(([projectId, e]) => `${projectId}:${e.id}`)).toEqual(['p-copie:evt-copie', 'p-autre:evt-objet']);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 5, m3 (relecture r3) — `history.list({ entityId })` sans compte ou sous un compte désactivé : refus ordinaire', () => {
  it('aucun compte choisi : refus « aucun compte n’est choisi », que l’identifiant existe ou non', async () => {
    const w = await world();
    await w.a.call('access.leaveAccount');
    for (const entityId of [w.decision.id, 'identifiant-inexistant']) {
      const e = await rejection(w.a.call('history.list', { entityId }));
      expect(e.code, entityId).toBe('FORBIDDEN');
      expect(e.message, entityId).toMatch(/aucun compte n’est choisi sur ce poste/);
    }
  }, 60_000);

  it('compte désactivé resté choisi sur le poste : refus « est désactivé », que l’identifiant existe ou non', async () => {
    const w = await world();
    // Un second administrateur se désactive lui-même : son compte reste le compte choisi du poste.
    const adminRole = (await w.a.call('access.roles'))[0]!;
    const dan = await w.a.call('access.createAccount', { name: 'Dan' });
    await w.a.call('access.assign', { accountId: dan.id, roleId: adminRole.id, scope: WS });
    await w.as(dan.id);
    expect(await w.a.call('history.list', { entityId: w.decision.id })).not.toEqual([]);
    const rev = (await w.a.call('access.accounts')).find((x) => x.id === dan.id)!.rev;
    await w.a.call('access.updateAccount', { id: dan.id, rev, active: false });
    expect(w.s.db.get<{ active: number }>('SELECT active FROM access_accounts WHERE id = ?', dan.id)).toEqual({ active: 0 });
    for (const entityId of [w.decision.id, 'identifiant-inexistant']) {
      const e = await rejection(w.a.call('history.list', { entityId }));
      expect(e.code, entityId).toBe('FORBIDDEN');
      expect(e.message, entityId).toBe('Opération refusée : le compte « Dan » est désactivé.');
    }
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 5, m4 (relecture r3) — replis neutres du résumé de la dernière activité (`describeEvent`)', () => {
  type Card = { id: string; ref: string; title: string };
  /** Appel direct de la méthode privée, avec un cache et des décisions de lecture écrits à la main. */
  async function describer(readable: string[], whole = false) {
    const w = await world();
    const cards = new Map<string, Card>([
      ['lu', { id: 'lu', ref: 'A-1', title: 'Action lue' }],
      ['cache', { id: 'cache', ref: 'D-9', title: 'Décision secrète' }],
    ]);
    const ends = new Map<string, { ref: string; title: string }>([['lien-1|absent', { ref: 'X-7', title: 'Objet d’un autre poste' }]]);
    const cache = { item: (id: string) => (cards.has(id) ? { item: cards.get(id)! } : undefined), linkEnd: (linkId: string, id: string) => ends.get(`${linkId}|${id}`) ?? null };
    const reads = { row: (c: Card) => readable.includes(c.id), item: (id: string) => readable.includes(id) };
    const svc = new PortfolioService(w.s) as unknown as { describeEvent(ev: HistoryEvent, cache: unknown, reads: unknown, whole: boolean): string };
    const event = (over: Partial<HistoryEvent>): HistoryEvent =>
      ({ seq: 1, id: 'e', at: '2026-06-01T08:00:00.000Z', actorId: null, actorName: 'Marc Petit', projectId: w.alpha.id, entityKind: 'item', entityId: 'cache', action: 'updated', changes: [], data: null, ...over }) as HistoryEvent;
    return (over: Partial<HistoryEvent>) => svc.describeEvent(event(over), cache, reads, whole);
  }
  const SECRET = /Décision secrète|D-9|Objet d’un autre poste|X-7|texte saisi/;

  it('résumé stocké (`data.summary`) : rendu seulement à qui lit l’objet de l’événement, sinon le libellé de l’action, sinon « Activité »', async () => {
    const partial = await describer(['lu']);
    const summary = { summary: 'Pièce « texte saisi » jointe à D-9 « Décision secrète »' };
    // Objet connu et non lu : libellé de l'action ; action sans libellé : « Activité ».
    expect(partial({ entityId: 'cache', action: 'updated', data: summary })).toBe('Modification');
    expect(partial({ entityId: 'cache', action: 'action.inconnue', data: summary })).toBe('Activité');
    // Entité qui n'est pas un objet (connexion, réunion…) et projet non lu en entier : même repli.
    expect(partial({ entityKind: 'connector', entityId: 'connexion-1', action: 'updated', data: summary })).toBe('Modification');
    expect(partial({ entityKind: 'connector', entityId: 'connexion-1', action: 'action.inconnue', data: summary })).toBe('Activité');
    // Objet lu : le résumé est rendu.
    expect(partial({ entityId: 'lu', data: { summary: 'Pièce jointe à A-1' } })).toBe('Pièce jointe à A-1');
    // Lecteur de tout le projet : résumé d'une entité qui n'est pas un objet rendu ; celui d'un objet non lu, jamais.
    const whole = await describer(['lu'], true);
    expect(whole({ entityKind: 'connector', entityId: 'connexion-1', data: summary })).toBe(summary.summary);
    expect(whole({ entityId: 'cache', data: summary })).toBe('Modification');
  }, 60_000);

  it('événement d’un objet sans résumé : référence et titre seulement pour un objet lu', async () => {
    const d = await describer(['lu']);
    expect(d({ entityId: 'lu', action: 'created' })).toBe('Création : A-1 « Action lue »');
    expect(d({ entityId: 'cache', action: 'created' })).toBe('Création');
    expect(d({ entityId: 'introuvable', action: 'created' })).toBe('Création');
    expect(d({ entityKind: 'project', entityId: 'p', action: 'updated' })).toBe('Modification du projet');
  }, 60_000);

  it('événement d’un lien : une extrémité non lue, introuvable, ou une charge de remplacement non lue ne sont jamais citées', async () => {
    const d = await describer(['lu']);
    const link = (fromId: unknown, toId: unknown) => ({ entityKind: 'link', entityId: 'lien-1', action: 'created', data: { fromId, toId, kind: 'depends_on' } }) as Partial<HistoryEvent>;
    for (const [from, to] of [
      ['lu', 'cache'],
      ['cache', 'lu'],
      ['lu', 'introuvable'],
      ['lu', 'absent'],
      ['lu', 42],
      ['cache', 'cache'],
    ] as [unknown, unknown][]) {
      const text = d(link(from, to));
      expect(text, `${String(from)} → ${String(to)}`).toBe('Création d’un lien');
      expect(text).not.toMatch(SECRET);
    }
    // Témoins : deux extrémités lues ; charge de remplacement lue (détenteur de la copie de l'objet).
    const both = await describer(['lu', 'cache', 'absent']);
    expect(both(link('lu', 'cache'))).toBe('Création d’un lien : A-1 « Action lue » dépend de D-9 « Décision secrète »');
    expect(both(link('lu', 'absent'))).toMatch(/^Création d’un lien : A-1 « Action lue » dépend de X-7 « Objet d’un autre poste » \(.+\)$/);
  }, 60_000);
});
