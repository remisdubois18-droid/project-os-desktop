/**
 * COORD-FUITES-D268, relance 3 (UC-08 ; règle des fuites de D-267) contre le vrai serveur — historique du projet et Journal :
 * - m1 : `history.list({ entityId })` rend `[]` pour un identifiant existant que le compte ne lit pas **et** pour un identifiant
 *   inexistant (plus de refus pour l'un et de liste vide pour l'autre) ;
 * - m3 : le port de la règle des événements de module est une case remplie par `access` — l'ordre d'inscription n'a pas d'effet,
 *   et sans règle inscrite le Journal ne montre aucun événement de module (repli fermé) ;
 * - m4 : la relecture par lots de la page complétée garde `includeIncomingLinks` ; la mémoire de la règle Q1 est tenue par réunion ;
 * - m6 : un événement d'enregistrement rattaché à une réunion est gardé si le compte lit les enregistrements de cette réunion par
 *   `recordings.meeting` **ou** par `recordings.list` (sur la réunion ou sur son projet), jamais au-delà.
 * Attendus écrits en dur.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { HISTORY_MODULE_RULE_SERVICE, historyModuleRuleOf, provideHistoryModuleRule, type HistoryModuleRule } from '../../src/core/access/history-module-rule';
import { ACCESS_GROUPS } from '../../src/core/access/catalog';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const groupReads = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
const capability = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
/** Toutes les lectures, sauf ces méthodes (les autres lectures de leur groupe sont données une à une). */
function readsExcept(excluded: (method: string) => boolean): AccessPermission[] {
  const groups = new Set([...ACCESS_RULES.values()].filter((r) => excluded(r.method)).map((r) => r.group));
  const others = ACCESS_GROUPS.map((g) => g.key).filter((g) => !groups.has(g)).map(groupReads);
  const sameGroup = [...ACCESS_RULES.values()].filter((r) => groups.has(r.group) && r.status === 'precise' && r.nature === 'read' && !excluded(r.method)).map((r) => capability(r.method));
  return [...others, ...sameGroup];
}
const readsWithout = (prefix: string) => readsExcept((m) => m.startsWith(`${prefix}.`));

const outcome = async (p: Promise<unknown>): Promise<unknown> => {
  try {
    return await p;
  } catch (e) {
    const x = e as { code: string; message: string; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
};
const recordingEvents = (events: { entityKind: string; action: string; data?: unknown }[]) =>
  events.filter((e) => e.entityKind.startsWith('recording')).map((e) => `${e.entityKind}:${e.action}:${(e.data as { meetingId?: string } | null)?.meetingId ?? ''}`).sort();

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Visible' });
  const decision = await a.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision cachée' });
  const other = await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Bêta' });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const csv = join(env.root, 'sources', 'suivi.csv');
  writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Visible']], ';'));
  const connection = await a.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Suivi-secret', filePath: csv, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  const meetingWithRecording = async (title: string) => {
    const meeting = (await a.call('meetings.schedule', { projectId: alpha.id, title, date: '2026-10-01' })).meeting;
    await a.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await a.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
    return meeting;
  };
  const m1 = await meetingWithRecording('Comité un');
  const m2 = await meetingWithRecording('Comité deux');
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const member = async (name: string, permissions: AccessPermission[], scope: AccessPermission['scope'] = WS) => {
    await as(admin.id);
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await as(acc.id);
    return acc;
  };
  const list = (p: Record<string, unknown> = {}) => a.call('history.list', { projectId: alpha.id, ...p } as { projectId: string }) as Promise<HistoryEvent[]>;
  const denials = () => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
  return { a, alpha, beta, action, decision, other, connection, m1, m2, admin, member, as, list, denials };
}

describe('COORD-FUITES-D268, relance 3, m1 — `history.list({ entityId })` : liste vide pour une cible non lue comme pour un identifiant inexistant', () => {
  it('lecteur des seules actions d’Alpha avec l’historique : `[]` pour une décision d’Alpha, la connexion, un élément de Bêta et un identifiant inexistant ; aucune trace', async () => {
    const w = await world();
    const alphaScope = { kind: 'project', projectId: w.alpha.id } as const;
    await w.member('Léa', [
      capability('projects.list'),
      capability('projects.get', alphaScope),
      { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: alphaScope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } },
    ]);
    const before = w.denials();
    const seen: Record<string, unknown> = {};
    for (const [name, id] of [['décision d’Alpha', w.decision.id], ['connexion d’Alpha', w.connection.id], ['action de Bêta', w.other.id], ['projet Bêta', w.beta.id], ['inexistant', 'identifiant-inexistant']] as const) {
      seen[name] = await outcome(w.a.call('history.list', { entityId: id }));
    }
    expect(seen).toEqual({ 'décision d’Alpha': [], 'connexion d’Alpha': [], 'action de Bêta': [], 'projet Bêta': [], inexistant: [] });
    expect(w.denials()).toBe(before);
    // Témoin : l'historique de l'action lue reste rendu.
    const own = (await w.a.call('history.list', { entityId: w.action.id })) as HistoryEvent[];
    expect(own.map((e) => `${e.entityKind}:${e.action}`)).toEqual(['item:created']);
  }, 60_000);

  it('compte sans aucune lecture de l’historique : mêmes réponses pour une cible non lue et un identifiant inexistant ; sur un élément lu, le refus ordinaire reste', async () => {
    const w = await world();
    await w.member('Sans historique', [capability('projects.list'), capability('projects.get'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } }, capability('items.get', { kind: 'type', typeKey: 'action', projectId: w.alpha.id })]);
    const unread = await outcome(w.a.call('history.list', { entityId: w.decision.id }));
    const phantom = await outcome(w.a.call('history.list', { entityId: 'identifiant-inexistant' }));
    expect(unread).toEqual([]);
    expect(phantom).toEqual([]);
  }, 60_000);

  it('témoins : administrateur et mode individuel — historique d’une entité rendu, identifiant inexistant : liste vide', async () => {
    const w = await world();
    expect(((await w.a.call('history.list', { entityId: w.decision.id })) as HistoryEvent[]).length).toBe(1);
    expect(await w.a.call('history.list', { entityId: 'identifiant-inexistant' })).toEqual([]);
    await w.a.call('access.disableTeam', { reason: 'Retour au mode individuel (essai)' });
    expect(((await w.a.call('history.list', { entityId: w.decision.id })) as HistoryEvent[]).length).toBe(1);
    expect(await w.a.call('history.list', { entityId: 'identifiant-inexistant' })).toEqual([]);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 3, m3 — port de la règle des événements de module : ordre d’inscription sans effet, repli fermé', () => {
  /** Session réduite à ses services (même règle que `WorkspaceSession.service` : la première fabrique gagne). */
  const fakeSession = () => {
    const services = new Map<string, unknown>();
    return {
      service<T>(key: string, factory: () => T): T {
        if (!services.has(key)) services.set(key, factory());
        return services.get(key) as T;
      },
    };
  };
  const moduleEvent = { projectId: 'p', entityKind: 'connector', data: {} };
  const open: HistoryModuleRule = { readerFor: () => () => true };

  it('ordre inverse (le Journal lit avant l’inscription) : repli fermé d’abord, puis la règle inscrite — jamais un repli resté en place', () => {
    const s = fakeSession();
    expect(historyModuleRuleOf(s).readerFor('compte')(moduleEvent)).toBe(false);
    provideHistoryModuleRule(s, open);
    expect(historyModuleRuleOf(s).readerFor('compte')(moduleEvent)).toBe(true);
    // Ordre ordinaire : inscription d'abord.
    const t = fakeSession();
    provideHistoryModuleRule(t, open);
    expect(historyModuleRuleOf(t).readerFor('compte')(moduleEvent)).toBe(true);
  });

  it('vrai serveur, règle retirée de la case : le Journal d’un lecteur de tout l’espace ne montre plus aucun événement de module ; règle remise : il les montre', async () => {
    const w = await world();
    await w.member('Paul', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
    const journal = async () => (await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 })).events;
    const moduleKinds = (events: { entityKind: string }[]) => [...new Set(events.filter((e) => e.entityKind.startsWith('connector') || e.entityKind.startsWith('recording')).map((e) => e.entityKind))].sort();
    expect(moduleKinds(await journal())).toEqual(['connector', 'recording', 'recording_consent']);
    const slot = w.a.requireSession().service<{ rule: HistoryModuleRule | null }>(HISTORY_MODULE_RULE_SERVICE, () => ({ rule: null }));
    const rule = slot.rule;
    expect(rule).not.toBeNull();
    slot.rule = null;
    const closed = await journal();
    expect(moduleKinds(closed)).toEqual([]);
    expect(closed.some((e) => e.entityKind === 'item')).toBe(true);
    slot.rule = rule;
    expect(moduleKinds(await journal())).toEqual(['connector', 'recording', 'recording_consent']);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 3, m4 — deux trous d’essai de la relance 1', () => {
  it('page complétée avec `includeIncomingLinks` : la relecture par lots garde les liens entrants', async () => {
    const w = await world();
    // Un lien entrant (Bêta dépend de l'action d'Alpha), puis un événement de connecteur d'Alpha, plus récent.
    await w.a.call('links.create', { projectId: w.beta.id, fromId: w.other.id, toId: w.action.id, kind: 'depends_on' });
    await w.a.call('connectors.update', { id: w.connection.id, rev: w.connection.rev, label: 'Suivi-secret-2' });
    const raw = await w.list({ includeIncomingLinks: true, limit: 2 });
    expect(raw.map((e) => `${e.entityKind}:${e.projectId === w.beta.id ? 'Bêta' : 'Alpha'}`)).toEqual(['connector:Alpha', 'link:Bêta']);
    await w.member('Tom', readsWithout('connectors'));
    // La première page brute (limite 1) ne contient que l'événement du connecteur, retiré : la suite est relue par lots.
    const page = await w.list({ includeIncomingLinks: true, limit: 1 });
    expect(page.map((e) => `${e.entityKind}:${e.projectId === w.beta.id ? 'Bêta' : 'Alpha'}`)).toEqual(['link:Bêta']);
    // Sans l'option, le lien entrant n'est pas dans la page (témoin).
    expect((await w.list({ limit: 1 }))[0]!.entityKind).not.toBe('link');
  }, 60_000);

  it('Q1, deux réunions aux droits différents : seuls les événements d’enregistrement de la réunion dont le compte lit les enregistrements sont gardés', async () => {
    const w = await world();
    // Toutes les lectures sauf celles des enregistrements, plus « Lire les enregistrements d'une réunion » sur la seule réunion « Comité un ».
    await w.member('Zoé', [...readsWithout('recordings'), capability('recordings.meeting', { kind: 'object', objectId: w.m1.id })]);
    expect((await w.a.call('recordings.meeting', { meetingId: w.m1.id })).recordings.length).toBe(1);
    expect((await outcome(w.a.call('recordings.meeting', { meetingId: w.m2.id }))) as { code: string }).toMatchObject({ code: 'FORBIDDEN' });
    const expected = [`recording:imported:${w.m1.id}`, `recording_consent:recording_granted:${w.m1.id}`];
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual(expected);
    expect(recordingEvents((await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 })).events as never)).toHaveLength(2);
    // L'ordre des réunions dans la page ne change rien : même résultat avec la permission sur l'autre réunion.
    await w.member('Yan', [...readsWithout('recordings'), capability('recordings.meeting', { kind: 'object', objectId: w.m2.id })]);
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual([`recording:imported:${w.m2.id}`, `recording_consent:recording_granted:${w.m2.id}`]);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 3, m6 — Q1 : événements d’enregistrement gardés si le compte lit les enregistrements de la réunion par l’une ou l’autre méthode', () => {
  it('`recordings.list` sur tout l’espace, sans `recordings.meeting` : `recordings.list` montre les enregistrements, l’historique et le Journal gardent leurs événements', async () => {
    const w = await world();
    await w.member('Noé', readsExcept((m) => m === 'recordings.meeting'));
    expect((await outcome(w.a.call('recordings.meeting', { meetingId: w.m1.id }))) as { code: string }).toMatchObject({ code: 'FORBIDDEN' });
    expect((await w.a.call('recordings.list', { projectId: w.alpha.id })).length).toBe(2);
    const all = [`recording:imported:${w.m1.id}`, `recording:imported:${w.m2.id}`, `recording_consent:recording_granted:${w.m1.id}`, `recording_consent:recording_granted:${w.m2.id}`].sort();
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual(all);
    expect(recordingEvents((await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 })).events as never)).toHaveLength(4);
  }, 60_000);

  it('`recordings.list` limitée à une réunion : seuls les événements de cette réunion (jamais au-delà de ce que le compte lit)', async () => {
    const w = await world();
    await w.member('Ines', [...readsWithout('recordings'), capability('recordings.list', { kind: 'object', objectId: w.m2.id })]);
    expect((await w.a.call('recordings.list', { meetingId: w.m2.id })).length).toBe(1);
    expect((await outcome(w.a.call('recordings.list', { meetingId: w.m1.id }))) as { code: string }).toMatchObject({ code: 'FORBIDDEN' });
    expect((await outcome(w.a.call('recordings.list', { projectId: w.alpha.id }))) as { code: string }).toMatchObject({ code: 'FORBIDDEN' });
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual([`recording:imported:${w.m2.id}`, `recording_consent:recording_granted:${w.m2.id}`]);
  }, 60_000);

  it('ni `recordings.meeting` ni `recordings.list` : aucun événement d’enregistrement (inchangé)', async () => {
    const w = await world();
    await w.member('Sam', readsWithout('recordings'));
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual([]);
    expect(recordingEvents((await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 })).events as never)).toEqual([]);
  }, 60_000);
});
