/**
 * SONDAGES-REUNIONS, étape 1 — rattacher un sondage à une réunion (zone `surveys`, D-263 ; décision de la coordination sur
 * l'identifiant de réunion). Un sondage peut naître rattaché à une réunion **du même projet, lisible par l'appelant** ; tout
 * autre cas est refusé par **un seul refus, au même message**, qui ne recopie rien et ne dit rien de la réunion. À la lecture,
 * `meetingId` vaut `null` pour qui ne lit pas la réunion ; le filtre `survey.list { meetingId }` rend alors une liste vide,
 * sans refus inscrit. La copie ne garde pas le lien. Aucun bulletin n'est lu ni déplacé par ces gestes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';
import { sync, world, type World } from '../fixtures/sondages/monde';

let env: TestEnv | undefined;
let w: World | undefined;
afterEach(async () => {
  env?.cleanup();
  env = undefined;
  await w?.close();
  w = undefined;
});

const Q = fromTemplate('satisfaction');
const UNKNOWN = '01990000-0000-7000-8000-00000000000c';
const MEETING_TITLE = 'COMITE-REPERE-7741';

async function rejected(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

const defs = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT * FROM survey_defs ORDER BY id`));
const denials = (x: BackendApp) => Number(x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n);
const linkOf = (x: BackendApp, id: string) => x.requireSession().db.get<{ meeting_id: string | null }>('SELECT meeting_id FROM survey_defs WHERE id = ?', id)!.meeting_id;

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const meeting = (await app.call('meetings.schedule', { projectId: alpha.id, title: MEETING_TITLE, date: '2026-11-26' })).meeting;
  const second = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Autre réunion', date: '2026-11-27' })).meeting;
  const elsewhere = (await app.call('meetings.schedule', { projectId: beta.id, title: 'Réunion de Bêta', date: '2026-11-26' })).meeting;
  const action = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Une action' });
  return { app, alpha, beta, meeting, second, elsewhere, action };
}

describe('SONDAGES-REUNIONS — rattacher un sondage à une réunion', () => {
  it('migration `surveys.0002_meeting` en fin de liste : colonne `meeting_id` et index, rien d’autre', async () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'surveys')!;
    expect(mod.migrations!.map((m) => m.id)).toEqual(['surveys.0001_init', 'surveys.0002_meeting']);
    const { app } = await setup();
    const db = app.requireSession().db;
    const columns = db.all<{ name: string; type: string; notnull: number }>(`PRAGMA table_info(survey_defs)`);
    expect(columns.at(-1)).toMatchObject({ name: 'meeting_id', type: 'TEXT', notnull: 0 });
    expect(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'survey_defs' AND name = 'survey_defs_meeting'`)).toHaveLength(1);
    // Les tables de bulletins ne gagnent aucune colonne : rien ne relie un bulletin à une réunion.
    expect(db.all<{ name: string }>(`PRAGMA table_info(survey_ballot_answers)`).map((c) => c.name)).toEqual(['id', 'survey_id', 'question', 'value']);
    expect(db.all<{ name: string }>(`PRAGMA table_info(survey_ballot_counts)`).map((c) => c.name)).toEqual(['survey_id', 'count']);
  });

  it('créer rattaché, lire, filtrer la liste ; un sondage sans réunion garde `null`', async () => {
    const { app, alpha, meeting, second } = await setup();
    const attached = await app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    const other = await app.call('survey.create', { projectId: alpha.id, mode: 'anonymous', questionnaire: Q, meetingId: second.id });
    const free = await app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q });
    expect(attached.meetingId).toBe(meeting.id);
    expect(free.meetingId).toBeNull();
    expect((await app.call('survey.get', { id: attached.id })).meetingId).toBe(meeting.id);
    const all = await app.call('survey.list', { projectId: alpha.id });
    expect(Object.fromEntries(all.map((s) => [s.id, s.meetingId]))).toEqual({ [attached.id]: meeting.id, [other.id]: second.id, [free.id]: null });
    expect((await app.call('survey.list', { projectId: alpha.id, meetingId: meeting.id })).map((s) => s.id)).toEqual([attached.id]);
    expect((await app.call('survey.list', { projectId: alpha.id, meetingId: second.id })).map((s) => s.id)).toEqual([other.id]);
    // Le lien suit le sondage dans ses états (ouvrir, clore) ; l'événement de création ne dit rien de la réunion.
    const opened = await app.call('survey.open', { id: attached.id, rev: attached.rev });
    expect((await app.call('survey.close', { id: opened.id, rev: opened.rev })).meetingId).toBe(meeting.id);
    const events = JSON.stringify(app.requireSession().db.all(`SELECT data, changes FROM events WHERE entity_kind = 'survey'`));
    expect(events).not.toContain(meeting.id);
    expect(events).not.toContain(MEETING_TITLE);
  });

  it('un seul refus, au même message : identifiant inconnu, autre projet, objet qui n’est pas une réunion, réunion supprimée', async () => {
    const { app, alpha, beta, meeting, elsewhere, action } = await setup();
    const removed = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Réunion retirée', date: '2026-11-28' })).meeting;
    await app.call('items.delete', { id: removed.id, rev: removed.rev });
    const before = defs(app);
    const create = (projectId: string, meetingId: string) => rejected(app.call('survey.create', { projectId, mode: 'named', questionnaire: Q, meetingId }));
    const reference = await create(alpha.id, UNKNOWN);
    expect(reference.code).toBe('VALIDATION');
    const cases: Record<string, PosError> = {
      'autre projet': await create(alpha.id, elsewhere.id),
      'réunion d’Alpha demandée depuis Bêta': await create(beta.id, meeting.id),
      'objet qui n’est pas une réunion': await create(alpha.id, action.id),
      'réunion supprimée': await create(alpha.id, removed.id),
    };
    for (const [name, e] of Object.entries(cases)) {
      expect(e.code, name).toBe(reference.code);
      expect(e.message, name).toBe(reference.message);
      expect(e.details ?? null, name).toEqual(reference.details ?? null);
    }
    // Le refus ne recopie aucune valeur reçue et ne dit rien de la réunion.
    const text = JSON.stringify([reference.message, reference.details ?? null, ...Object.values(cases).map((e) => [e.message, e.details ?? null])]);
    for (const secret of [UNKNOWN, meeting.id, elsewhere.id, action.id, removed.id, MEETING_TITLE, 'Réunion de Bêta', 'Réunion retirée', 'Une action']) expect(text).not.toContain(secret);
    expect(defs(app)).toBe(before);
  });

  it('compte qui ne lit qu’une partie du projet (sans les réunions) : même refus à la création, `meetingId` à `null`, filtre sans effet, aucun refus inscrit', async () => {
    const { app, alpha, meeting } = await setup();
    const attached = await app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const partial = await app.call('access.createAccount', { name: 'Partielle' });
    // Groupe « Projets » sur Alpha (sondages lus et écrits) ; aucun droit sur les objets : la réunion n'est pas lisible.
    const permissions: AccessPermission[] = [{ grant: { kind: 'group', group: 'projects' }, scope: { kind: 'workspace' } }];
    const role = await app.call('access.createRole', { name: 'Sondages sans réunions', permissions });
    await app.call('access.assign', { accountId: partial.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });

    await app.call('access.selectAccount', { accountId: partial.id });
    expect((await rejected(app.call('meetings.get', { meetingId: meeting.id }))).code).toBe('FORBIDDEN');
    const base = denials(app);
    // Lectures : le sondage est lu, sans rien de la réunion.
    const seen = await app.call('survey.get', { id: attached.id });
    expect(seen.id).toBe(attached.id);
    expect(seen.meetingId).toBeNull();
    const list = await app.call('survey.list', { projectId: alpha.id });
    expect(list.map((s) => [s.id, s.meetingId])).toEqual([[attached.id, null]]);
    expect(JSON.stringify([seen, list])).not.toContain(meeting.id);
    // Filtre : sans effet pour une réunion illisible, exactement comme pour un identifiant inconnu.
    expect(await app.call('survey.list', { projectId: alpha.id, meetingId: meeting.id })).toEqual([]);
    expect(await app.call('survey.list', { projectId: alpha.id, meetingId: UNKNOWN })).toEqual([]);
    // Écriture : ce compte crée un sondage libre, mais pas un sondage rattaché — même refus que pour un identifiant inconnu.
    expect((await app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q })).meetingId).toBeNull();
    const unreadable = await rejected(app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q, meetingId: meeting.id }));
    const absent = await rejected(app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q, meetingId: UNKNOWN }));
    expect(unreadable.code).toBe('VALIDATION');
    expect([unreadable.code, unreadable.message, unreadable.details ?? null]).toEqual([absent.code, absent.message, absent.details ?? null]);
    // Une copie faite par ce compte ne porte pas le lien non plus.
    const copy = await app.call('survey.copy', { id: attached.id });
    expect(linkOf(app, copy.id)).toBeNull();
    // Aucun de ces gestes n'a inscrit de refus d'accès.
    expect(denials(app)).toBe(base);

    // Le lien est resté en base : qui lit la réunion le retrouve.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('survey.get', { id: attached.id })).meetingId).toBe(meeting.id);
    expect((await app.call('survey.list', { projectId: alpha.id, meetingId: meeting.id })).map((s) => s.id)).toEqual([attached.id]);
  });

  /**
   * Relance 1, m1 (règle des fuites, D-267) : la réunion n'est « lisible » que si la décision de lecture de l'objet
   * (`items.get`) **et** celle de `meetings.get` admettent l'appelant. Deux rôles : objets sans réunions, réunions sans objets.
   */
  for (const [name, group, reads] of [
    ['objets sans réunions', 'items', { item: true, meeting: false }],
    ['réunions sans objets', 'meetings', { item: false, meeting: true }],
  ] as const) {
    it(`compte « ${name} » : même refus à la création, \`meetingId\` à \`null\`, liste filtrée vide, aucun refus inscrit`, async () => {
      const { app, alpha, meeting } = await setup();
      const attached = await app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
      const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
      const partial = await app.call('access.createAccount', { name: 'Partielle' });
      const permissions: AccessPermission[] = [
        { grant: { kind: 'group', group: 'projects' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'group', group }, scope: { kind: 'workspace' } },
      ];
      const role = await app.call('access.createRole', { name: `Sondages, ${name}`, permissions });
      await app.call('access.assign', { accountId: partial.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
      await app.call('access.selectAccount', { accountId: partial.id });
      // Le rôle est bien celui qu'on croit : une seule des deux lectures est permise.
      const read = async (p: Promise<unknown>) => p.then(() => true, (e: PosError) => (expect(e.code).toBe('FORBIDDEN'), false));
      expect(await read(app.call('items.get', { id: meeting.id }))).toBe(reads.item);
      expect(await read(app.call('meetings.get', { meetingId: meeting.id }))).toBe(reads.meeting);

      const base = denials(app);
      const seen = await app.call('survey.get', { id: attached.id });
      expect(seen.meetingId).toBeNull();
      const list = await app.call('survey.list', { projectId: alpha.id });
      expect(list.map((s) => [s.id, s.meetingId])).toEqual([[attached.id, null]]);
      expect(JSON.stringify([seen, list])).not.toContain(meeting.id);
      expect(await app.call('survey.list', { projectId: alpha.id, meetingId: meeting.id })).toEqual([]);
      const unreadable = await rejected(app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q, meetingId: meeting.id }));
      const absent = await rejected(app.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: Q, meetingId: UNKNOWN }));
      expect(unreadable.code).toBe('VALIDATION');
      expect([unreadable.code, unreadable.message, unreadable.details ?? null]).toEqual([absent.code, absent.message, absent.details ?? null]);
      expect(linkOf(app, (await app.call('survey.copy', { id: attached.id })).id)).toBeNull();
      // Aucun de ces gestes n'a inscrit de refus d'accès.
      expect(denials(app)).toBe(base);

      // Qui lit l'objet et la réunion retrouve le lien.
      await app.call('access.selectAccount', { accountId: owner.id });
      expect((await app.call('survey.get', { id: attached.id })).meetingId).toBe(meeting.id);
      expect((await app.call('survey.list', { projectId: alpha.id, meetingId: meeting.id })).map((x) => x.id)).toEqual([attached.id]);
    });
  }

  it('rejeu d’une création forgée, rattachée à une réunion d’un autre projet : refusée, rien n’est créé (seule garde du rejeu)', async () => {
    w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    const other = await w.a.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    await w.a.call('access.shareProject', { projectId: other.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: other.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    const meeting = (await w.a.call('meetings.schedule', { projectId: project.id, title: MEETING_TITLE, date: '2026-11-26' })).meeting;
    const elsewhere = (await w.a.call('meetings.schedule', { projectId: other.id, title: 'Réunion d’ailleurs', date: '2026-11-26' })).meeting;
    await sync(w.a);
    await sync(w.n);
    // La réunion de l'autre projet est bien connue du poste qui rejoue : le refus ne vient pas d'une absence.
    expect(w.n.requireSession().db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', elsewhere.id)).toEqual({ project_id: other.id });
    // Opération honnête, créée sur A et pas encore poussée : sa forme sert de modèle.
    const honest = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    const row = w.a.requireSession().db.get<{ id: string; params: string; created_ids: string }>(`SELECT id, params, created_ids FROM sync_ops WHERE method = 'survey.create' ORDER BY local_seq DESC LIMIT 1`)!;
    const params = JSON.parse(row.params) as { projectId: string; meetingId: string };
    expect(params).toMatchObject({ projectId: project.id, meetingId: meeting.id });
    const replay = (meetingId: string) =>
      w!.contextsN.get('sync')!.capture.replay({ id: row.id, method: 'survey.create', params: { ...params, meetingId }, createdIds: JSON.parse(row.created_ids) as string[], accountId: w!.camille.id, accountName: w!.camille.name, source: 'received' });
    const before = defs(w.n);
    // Forgée : même opération, réunion d'un autre projet. L'origine honnête ne peut pas la produire (elle contrôle le projet).
    const forged = await replay(elsewhere.id);
    expect(forged).toMatchObject({ ok: false, error: { code: 'VALIDATION', message: 'Ce sondage ne peut pas être rattaché à cette réunion. Rouvrez la réunion puis recommencez.' } });
    expect(JSON.stringify(forged)).not.toContain(elsewhere.id);
    expect(defs(w.n)).toBe(before);
    // Témoin : la même opération, non forgée, passe au rejeu.
    expect(await replay(meeting.id)).toMatchObject({ ok: true });
    expect(linkOf(w.n, honest.id)).toBe(meeting.id);
  });

  it('copie sans lien ; réunion supprimée ensuite : le lien reste en base, la lecture rend `null`, le filtre rend une liste vide', async () => {
    const { app, alpha, meeting } = await setup();
    const attached = await app.call('survey.create', { projectId: alpha.id, mode: 'anonymous', questionnaire: Q, meetingId: meeting.id });
    const copy = await app.call('survey.copy', { id: attached.id });
    expect(copy.meetingId).toBeNull();
    expect(linkOf(app, copy.id)).toBeNull();
    await app.call('items.delete', { id: meeting.id, rev: meeting.rev });
    expect(linkOf(app, attached.id)).toBe(meeting.id);
    expect((await app.call('survey.get', { id: attached.id })).meetingId).toBeNull();
    expect(await app.call('survey.list', { projectId: alpha.id, meetingId: meeting.id })).toEqual([]);
    expect((await app.call('survey.list', { projectId: alpha.id })).find((s) => s.id === attached.id)!.meetingId).toBeNull();
  });

  it('deux postes et un point : la création rattachée est rejouée telle quelle ; rejeu admis quand la réunion a été supprimée entre-temps', async () => {
    w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    const meeting = (await w.a.call('meetings.schedule', { projectId: project.id, title: MEETING_TITLE, date: '2026-11-26' })).meeting;
    const gone = (await w.a.call('meetings.schedule', { projectId: project.id, title: 'Réunion retirée', date: '2026-11-27' })).meeting;
    await sync(w.a);
    await sync(w.n);
    const attached = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    // Sur A, pas encore poussé : sondage rattaché à une réunion que B supprime (et pousse) avant que A ne synchronise.
    const late = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q, meetingId: gone.id });
    await w.n.call('items.delete', { id: gone.id, rev: gone.rev });
    await sync(w.n);
    await sync(w.a);
    await sync(w.n);
    expect(defs(w.p)).toBe(defs(w.a));
    expect(defs(w.n)).toBe(defs(w.a));
    expect(linkOf(w.n, attached.id)).toBe(meeting.id);
    expect(linkOf(w.p, late.id)).toBe(gone.id);
    expect((await w.n.call('survey.get', { id: attached.id })).meetingId).toBe(meeting.id);
    expect((await w.n.call('survey.list', { projectId: project.id, meetingId: meeting.id })).map((s) => s.id)).toEqual([attached.id]);
    // La réunion supprimée : le lien reste, la lecture ne rend plus l'identifiant.
    expect((await w.n.call('survey.get', { id: late.id })).meetingId).toBeNull();
  });
});
