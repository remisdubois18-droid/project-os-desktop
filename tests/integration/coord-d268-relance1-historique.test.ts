/**
 * COORD-FUITES-D268, relance 1 (UC-08) contre le vrai serveur — historique du projet et Journal :
 * - B1 : la page rendue par `history.list` (borne `limit`, curseur `beforeSeq`, filtre `kinds`) est la même que si les événements
 *   retirés par le filtre d'accès n'avaient jamais existé ;
 * - D4 (a) : un lecteur de tout l'espace sans la lecture d'un module ne voit pas les événements de ce module (raccourci) ;
 * - D4 (b) : le Journal applique la même règle que l'historique (événements d'un module non lu retirés) ;
 * - Q1 : un événement d'enregistrement rattaché à une réunion n'est rendu que si « Lire les enregistrements d'une réunion »
 *   (`recordings.meeting`) est accordée sur cette réunion ; `meetings.minutesSource` ne liste aucun enregistrement en équipe.
 * Attendus écrits en dur.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { ACCESS_GROUPS } from '../../src/core/access/catalog';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { HISTORY_PAGE, endState, mergeOlder, oldestSeq } from '../../src/core/domain/history-page';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const groupReads = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
/** Toutes les lectures, sauf ces méthodes (les autres lectures de leur groupe sont données une à une). */
function readsExcept(excluded: (method: string) => boolean): AccessPermission[] {
  const groups = new Set([...ACCESS_RULES.values()].filter((r) => excluded(r.method)).map((r) => r.group));
  const others = ACCESS_GROUPS.map((g) => g.key).filter((g) => !groups.has(g)).map(groupReads);
  const sameGroup = [...ACCESS_RULES.values()].filter((r) => groups.has(r.group) && r.status === 'precise' && r.nature === 'read' && !excluded(r.method)).map((r) => capability(r.method));
  return [...others, ...sameGroup];
}
const readsWithout = (prefix: string) => readsExcept((m) => m.startsWith(`${prefix}.`));

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('un refus était attendu');
};

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Visible' });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const csv = join(env.root, 'sources', 'suivi.csv');
  writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Visible']], ';'));
  const connection = await a.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Suivi-secret', filePath: csv, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  const meeting = (await a.call('meetings.schedule', { projectId: alpha.id, title: 'Comité', date: '2026-10-01' })).meeting;
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  await a.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
  // Des événements du noyau après ceux des modules : une page courte en contient des deux sortes.
  await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Seconde' });
  await a.call('projects.update', { id: alpha.id, rev: (await a.call('projects.get', { id: alpha.id })).project.rev, description: 'Fiche modifiée' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  /** Compte attribué (au projet Alpha, ou à tout l'espace), puis choisi sur le poste. */
  const member = async (name: string, permissions: AccessPermission[], wholeSpace = false) => {
    await as(admin.id);
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope: wholeSpace ? WS : { kind: 'project', projectId: alpha.id } });
    await as(acc.id);
    return acc;
  };
  const list = (p: Record<string, unknown> = {}) => a.call('history.list', { projectId: alpha.id, ...p } as { projectId: string }) as Promise<HistoryEvent[]>;
  const ids = (events: HistoryEvent[]) => events.map((e) => `${e.seq}:${e.entityKind}:${e.action}`);
  return { a, alpha, action, connection, meeting, admin, member, as, list, ids };
}

const chunks = <T>(all: T[], size: number): T[][] => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));

describe('COORD-FUITES-D268, relance 1, B1 — la borne `limit` de `history.list` ne trahit pas les événements retirés', () => {
  it('`limit: 1` : même page avant, après un refus sur un identifiant inexistant et après un refus sur la connexion existante', async () => {
    const w = await world();
    await w.member('Hugo', readsWithout('connectors'));
    const before = w.ids(await w.list({ limit: 1 }));
    expect(before).toHaveLength(1);
    expect(before[0]).toContain(':access_assignment:');
    expect((await failure(w.a.call('connectors.get', { id: 'identifiant-inexistant' }))).code).toBe('FORBIDDEN');
    expect(w.ids(await w.list({ limit: 1 }))).toEqual(before);
    expect((await failure(w.a.call('connectors.get', { id: w.connection.id }))).code).toBe('FORBIDDEN');
    expect(w.ids(await w.list({ limit: 1 }))).toEqual(before);
    // Encart « Dernières modifications » (limite 8) : huit événements, les mêmes qu'avant le refus retiré.
    const eight = w.ids(await w.list({ limit: 8 }));
    expect(eight).toHaveLength(8);
    expect(eight).toEqual(w.ids(await w.list({ limit: 500 })).slice(0, 8));
  }, 60_000);

  it('`kinds` : demander en plus un genre retiré ne change pas la page (`[connector, project]` comme `[project]`)', async () => {
    const w = await world();
    const hugo = await w.member('Hugo', readsWithout('connectors'));
    // Un événement de connecteur plus récent que le dernier événement de la fiche du projet.
    await w.as(w.admin.id);
    await w.a.call('connectors.update', { id: w.connection.id, rev: w.connection.rev, label: 'Suivi-secret-2' });
    const raw = w.ids(await w.list({ kinds: ['connector', 'project'], limit: 1 }));
    expect(raw[0]).toContain(':connector:');
    await w.as(hugo.id);
    const only = w.ids(await w.list({ kinds: ['project'], limit: 1 }));
    expect(only).toHaveLength(1);
    expect(only[0]).toContain(':project:');
    expect(w.ids(await w.list({ kinds: ['connector', 'project'], limit: 1 }))).toEqual(only);
    expect(w.ids(await w.list({ kinds: ['connector', 'project'], limit: 500 }))).toEqual(w.ids(await w.list({ kinds: ['project'], limit: 500 })));
    expect(await w.list({ kinds: ['connector'], limit: 5 })).toEqual([]);
  }, 60_000);

  it.each([1, 2, 3])('curseur `beforeSeq`, pages de %i : chaque page est pleine jusqu’à la dernière, et leur suite est l’historique lu en une fois', async (size) => {
    const w = await world();
    await w.member('Hugo', readsWithout('connectors'));
    await failure(w.a.call('connectors.get', { id: w.connection.id }));
    const all = await w.list({ limit: 1000 });
    expect(all.length).toBeGreaterThan(6);
    expect(all.some((e) => e.entityKind.startsWith('connector') || e.entityKind === 'access_denial')).toBe(false);
    const pages: string[][] = [];
    let before: number | undefined;
    for (let i = 0; i < 200; i++) {
      const page = await w.list({ limit: size, ...(before === undefined ? {} : { beforeSeq: before }) });
      if (page.length === 0) break;
      pages.push(w.ids(page));
      before = page.at(-1)!.seq;
    }
    expect(pages).toEqual(chunks(w.ids(all), size));
  }, 60_000);

  it('appel de l’écran (`ProjectHistory` : pages de `HISTORY_PAGE`, liens entrants) : première page pleine malgré les événements retirés, suite par le curseur, sans trou ni doublon', async () => {
    const w = await world();
    const hugo = await w.member('Hugo', readsWithout('connectors'));
    // Plus d'une page d'événements lus, puis des événements retirés au sommet (refus rendu neutre, connecteur modifié).
    await w.as(w.admin.id);
    for (let i = 0; i < HISTORY_PAGE + 5; i++) await w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: `Carte ${i}` });
    await w.a.call('connectors.update', { id: w.connection.id, rev: w.connection.rev, label: 'Suivi-secret-2' });
    await w.as(hugo.id);
    await failure(w.a.call('connectors.get', { id: w.connection.id }));
    const first = await w.list({ limit: HISTORY_PAGE, includeIncomingLinks: true });
    // Page pleine : l'écran propose « plus ancien » (`endState` : `more`) au lieu d'annoncer à tort la fin.
    expect(first).toHaveLength(HISTORY_PAGE);
    expect(endState('server', first.length)).toBe('more');
    const second = await w.list({ limit: HISTORY_PAGE, includeIncomingLinks: true, beforeSeq: oldestSeq(first)! });
    expect(endState('server', second.length)).toBe('end');
    const merged = mergeOlder(first, second);
    expect(merged).toHaveLength(first.length + second.length);
    expect(w.ids(merged)).toEqual(w.ids(await w.list({ limit: 1000, includeIncomingLinks: true })));
    expect(merged.some((e) => e.entityKind.startsWith('connector') || e.entityKind === 'access_denial')).toBe(false);
  }, 120_000);

  it('témoins : l’administrateur reçoit la page brute ; en mode individuel rien ne change', async () => {
    const w = await world();
    await w.member('Hugo', readsWithout('connectors'));
    await failure(w.a.call('connectors.get', { id: w.connection.id }));
    await w.as(w.admin.id);
    const top = await w.list({ limit: 1 });
    expect(top.map((e) => e.entityKind)).toEqual(['access_denial']);
    const all = await w.list({ limit: 1000 });
    expect(w.ids(await w.list({ limit: 3, beforeSeq: all[2]!.seq }))).toEqual(w.ids(all).slice(3, 6));
  }, 60_000);

  it('témoin, mode individuel : la borne coupe la liste brute (aucun filtre)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const p = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Une' });
    await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Deux' });
    const all = await a.call('history.list', { projectId: p.id, limit: 1000 });
    expect((await a.call('history.list', { projectId: p.id, limit: 2 })).map((e) => e.seq)).toEqual(all.slice(0, 2).map((e) => e.seq));
    expect((await a.call('history.list', { projectId: p.id, limit: 2, beforeSeq: all[1]!.seq })).map((e) => e.seq)).toEqual(all.slice(2, 4).map((e) => e.seq));
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 1, D4 (a) — raccourci du lecteur de tout l’espace', () => {
  it('lecteur de tout l’espace sauf les connecteurs : aucun événement de connecteur dans l’historique, comme `moduleData` et `connectors.list`', async () => {
    const w = await world();
    const tom = await w.member('Tom', readsWithout('connectors'), true);
    await w.as(w.admin.id);
    const all = await w.list({ limit: 1000 });
    expect(all.filter((e) => e.entityKind.startsWith('connector')).length).toBeGreaterThan(0);
    await w.as(tom.id);
    expect((await w.a.call('projects.get', { id: w.alpha.id })).moduleData.connectors).toBe(false);
    expect((await failure(w.a.call('connectors.list', { projectId: w.alpha.id }))).code).toBe('FORBIDDEN');
    const seen = await w.list({ limit: 1000 });
    expect(seen.filter((e) => e.entityKind.startsWith('connector'))).toEqual([]);
    expect(JSON.stringify(seen)).not.toContain('Suivi-secret');
    // Tout le reste du projet est rendu (le refus de `connectors.list`, que l'administrateur a vu naître ensuite, mis à part).
    const kept = all.filter((e) => !e.entityKind.startsWith('connector'));
    expect(w.ids(seen.filter((e) => e.entityKind !== 'access_denial'))).toEqual(w.ids(kept));
  }, 60_000);

  it('témoin : lecteur de tout l’espace avec toutes les lectures — même historique que l’administrateur', async () => {
    const w = await world();
    const paul = await w.member('Paul', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], true);
    await w.as(w.admin.id);
    const all = await w.list({ limit: 1000 });
    await w.as(paul.id);
    expect(w.ids(await w.list({ limit: 1000 }))).toEqual(w.ids(all));
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 1, D4 (b) — le Journal suit la règle de l’historique', () => {
  it.each([
    { name: 'lecteur du projet Alpha', whole: false },
    { name: 'lecteur de tout l’espace', whole: true },
  ])('$name sans les connecteurs : aucun événement de connecteur au Journal (ni libellé, ni fichier)', async ({ whole }) => {
    const w = await world();
    const hugo = await w.member('Hugo', readsWithout('connectors'), whole);
    await w.as(w.admin.id);
    const admin = await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 });
    expect(admin.events.filter((e) => e.entityKind.startsWith('connector')).length).toBeGreaterThan(0);
    expect(JSON.stringify(admin.events)).toContain('Suivi-secret');
    await w.as(hugo.id);
    const journal = await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 });
    expect(journal.events.filter((e) => e.entityKind.startsWith('connector'))).toEqual([]);
    expect(JSON.stringify(journal.events)).not.toContain('Suivi-secret');
    expect(JSON.stringify(journal.events)).not.toContain('suivi.csv');
    // Même ensemble d'événements que l'historique du projet pour ce compte.
    const history = await w.list({ limit: 1000 });
    expect(journal.events.map((e) => e.seq)).toEqual(history.map((e) => e.seq));
    expect(journal.total).toBe(history.length);
  }, 60_000);

  it('témoin : avec la lecture des connecteurs, le Journal garde leurs événements', async () => {
    const w = await world();
    const paul = await w.member('Paul', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
    await w.as(paul.id);
    const journal = await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 });
    expect(journal.events.filter((e) => e.entityKind.startsWith('connector')).length).toBeGreaterThan(0);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 1, Q1 — événements d’enregistrement d’une réunion lue', () => {
  const recordingEvents = (events: { entityKind: string; action: string }[]) => events.filter((e) => e.entityKind.startsWith('recording')).map((e) => `${e.entityKind}:${e.action}`).sort();

  it('réunion lue, `recordings.meeting` et `recordings.list` refusées : ni l’historique ni le Journal ne montrent ses enregistrements', async () => {
    const w = await world();
    const sam = await w.member('Sam', readsWithout('recordings'));
    await w.as(w.admin.id);
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual(['recording:imported', 'recording_consent:recording_granted']);
    await w.as(sam.id);
    expect((await w.a.call('meetings.get', { meetingId: w.meeting.id })).meeting.id).toBe(w.meeting.id);
    expect((await failure(w.a.call('recordings.meeting', { meetingId: w.meeting.id }))).code).toBe('FORBIDDEN');
    const seen = await w.list({ limit: 1000 });
    expect(recordingEvents(seen)).toEqual([]);
    expect(seen.some((e) => e.entityKind === 'meeting')).toBe(true);
    expect(recordingEvents((await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 })).events)).toEqual([]);
  }, 60_000);

  it('`recordings.meeting` accordée sans `recordings.list` : les événements de la réunion sont gardés (historique et Journal)', async () => {
    const w = await world();
    const lea = await w.member('Léa', readsExcept((m) => m === 'recordings.list'));
    await w.as(lea.id);
    expect((await failure(w.a.call('recordings.list', { projectId: w.alpha.id }))).code).toBe('FORBIDDEN');
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual(['recording:imported', 'recording_consent:recording_granted']);
    expect(recordingEvents((await w.a.call('backup.auditQuery', { projectId: w.alpha.id, limit: 200 })).events)).toEqual(['recording:imported', 'recording_consent:recording_granted']);
  }, 60_000);

  // Relance 3, m6 : Q1 était trop restrictif — `recordings.list` montre ces enregistrements à ce compte, leurs événements sont gardés.
  it('`recordings.list` accordée sans `recordings.meeting` : les événements rattachés à la réunion sont gardés (relance 3, m6)', async () => {
    const w = await world();
    const noe = await w.member('Noé', readsExcept((m) => m === 'recordings.meeting'));
    await w.as(noe.id);
    expect((await w.a.call('recordings.list', { projectId: w.alpha.id })).length).toBe(1);
    expect(recordingEvents(await w.list({ limit: 1000 }))).toEqual(['recording:imported', 'recording_consent:recording_granted']);
  }, 60_000);

  it('`meetings.minutesSource` en équipe : aucun enregistrement listé, quel que soit le compte (rien à corriger)', async () => {
    const w = await world();
    const sam = await w.member('Sam', readsWithout('recordings'));
    for (const id of [w.admin.id, sam.id]) {
      await w.as(id);
      const source = await w.a.call('meetings.minutesSource', { meetingId: w.meeting.id });
      expect(source.team).toBe(true);
      expect(source.recordings).toEqual([]);
      expect(source.selectedRecordingId).toBeNull();
      expect(source.effect).toBeNull();
    }
  }, 60_000);
});
