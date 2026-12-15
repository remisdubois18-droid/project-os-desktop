/**
 * SONDAGES-REUNIONS, étape 1 — rattacher un sondage à une réunion (zone `surveys`, D-263 ; décision de la coordination sur
 * l'identifiant de réunion). Un sondage peut naître rattaché à une réunion **du même projet, lisible par l'appelant** ; tout
 * autre cas est refusé par **un seul refus, au même message**, qui ne recopie rien et ne dit rien de la réunion. À la lecture,
 * `meetingId` vaut `null` pour qui ne lit pas la réunion ; le filtre `survey.list { meetingId }` rend alors une liste vide,
 * sans refus inscrit. La copie ne garde pas le lien. Aucun bulletin n'est lu ni déplacé par ces gestes.
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { PosError } from '../../src/core/contracts/errors';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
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
  it('migration `surveys.0002_meeting` : colonne `meeting_id` et index, rien d’autre ; suivie de `surveys.0003_trash` (D-326, corbeille)', async () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'surveys')!;
    expect(mod.migrations!.map((m) => m.id)).toEqual(['surveys.0001_init', 'surveys.0002_meeting', 'surveys.0003_trash']);
    const { app } = await setup();
    const db = app.requireSession().db;
    const columns = db.all<{ name: string; type: string; notnull: number }>(`PRAGMA table_info(survey_defs)`);
    expect(columns.slice(-3).map((c) => c.name)).toEqual(['meeting_id', 'deleted_at', 'deleted_by']);
    expect(columns.at(-3)).toMatchObject({ name: 'meeting_id', type: 'TEXT', notnull: 0 });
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
});
