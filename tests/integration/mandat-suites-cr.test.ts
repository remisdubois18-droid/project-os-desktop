/**
 * Mandat D-288, tranche suites-cr (CH-392 ; D-310 Q6, Q7, Q8) — API réelle :
 * - Q6 : adresse facultative d'un participant ; jamais au journal ; aucune adresse exigée ; refus d'une adresse mal formée ;
 *   retirée de l'export anonymisé (constante lue par `sav-anon-inventaire`) ;
 * - Q7 : réserve inscrite à l'ordre du jour puis levée pendant la réunion → ligne « Réserve RS-1 « … » levée le … » proposée
 *   sous le point ; levée avant l'inscription ou après la clôture : rien ; la ligne reste modifiable et supprimable ;
 * - Q8 : la correction du compte rendu d'une réunion passée garde l'état des réserves du jour de la réunion : levée plus tard,
 *   la réserve reste dans « Réserves ouvertes » de la version 2, publiable sans régénérer ; ce qui a changé est dit en mots ;
 * - relance 2 (D-311) : l'état relevé à la version 1 est celui du jour de la réunion, reconstitué depuis l'historique (une V1
 *   publiée trois jours après garde ouverte une réserve levée le lendemain) ; historique absent ou troué : état actuel, dit en mots.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { WITHHELD_COLUMNS } from '../../src/backend/modules/backup/anonymize-columns';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

/** Méthode d'essai : « Simple » + type « Réserve » (ouverte, levée) et un type de réunion « Comité » à section « Réserves ouvertes ». */
async function methodeReserves(): Promise<string> {
  const draft = await app.call('methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'essai.reserves',
    name: 'Méthode des réserves',
  });
  const definition = draft.definition as MethodDefinition & {
    modules?: Record<string, unknown>;
  };
  definition.objectTypes.push({
    key: 'reserve',
    label: 'Réserve',
    pluralLabel: 'Réserves',
    refPrefix: 'RS',
    traits: [],
    workflow: 'reserve',
    fields: [{ key: 'acteur', label: 'Acteur', type: 'text' }],
  } as never);
  definition.workflows.push({
    key: 'reserve',
    label: 'Cycle des réserves',
    initial: 'ouverte',
    states: [
      { key: 'ouverte', label: 'Ouverte', category: 'active' },
      { key: 'levee', label: 'Levée', category: 'done' },
    ],
  } as never);
  definition.modules = {
    ...(definition.modules ?? {}),
    meetings: {
      meetingTypes: [
        {
          key: 'comite',
          label: 'Comité',
          sections: [
            {
              key: 'participants',
              kind: 'participants',
              title: 'Participants',
            },
            { key: 'faits', kind: 'facts', title: 'Faits et échanges' },
            {
              key: 'reserves',
              kind: 'items',
              title: 'Réserves ouvertes',
              items: {
                typeKey: 'reserve',
                states: ['ouverte'],
                fields: ['acteur'],
              },
            },
          ],
        },
      ],
    },
  };
  await app.call('methods.updateDraft', {
    key: draft.key,
    version: draft.version,
    definition,
  });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', {
    directory: join(env.workspacesDir, 'ws'),
    name: 'WS',
  });
  const methodKey = await methodeReserves();
  projectId = (await app.call('projects.create', { name: 'Tablettes', methodKey })).id;
});
afterEach(() => env.cleanup());

const schedule = (title: string, date = toIsoDate(new Date())) => app.call('meetings.schedule', { projectId, title, date });
const close = async (meetingId: string) => {
  const m = await app.call('items.get', { id: meetingId });
  await app.call('items.transition', {
    id: meetingId,
    rev: m.rev,
    to: 'tenue',
  });
};
const lift = async (id: string) => {
  const r = await app.call('items.get', { id });
  await app.call('items.transition', { id, rev: r.rev, to: 'levee' });
};
const newReserve = (title: string) =>
  app.call('items.create', {
    projectId,
    typeKey: 'reserve',
    title,
    fields: { acteur: 'Marie Martin' },
  });
const section = (sections: { key: string; body: string }[], key: string) => sections.find((s) => s.key === key)!.body;
const today = () => formatDateFr(toIsoDate(new Date()));

describe('Q6 — adresse facultative d’un participant', () => {
  it('notée, modifiée, retirée ; jamais au journal ; un participant sans adresse reste valable', async () => {
    const m = await schedule('Comité de suivi');
    const marie = await app.call('meetings.addParticipant', {
      meetingId: m.meeting.id,
      name: 'Marie Martin',
      attendance: 'present',
      email: '  marie.martin@exemple.test ',
    });
    const dgs = await app.call('meetings.addParticipant', {
      meetingId: m.meeting.id,
      name: 'Directrice générale des services',
      attendance: 'present',
    });
    expect(marie.email).toBe('marie.martin@exemple.test');
    expect(dgs.email).toBeNull();
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).participants.map((p) => p.email)).toEqual(['marie.martin@exemple.test', null]);
    // Modification puis retrait ; les autres valeurs restent.
    expect(
      (
        await app.call('meetings.updateParticipant', {
          id: marie.id,
          email: 'm.martin@exemple.test',
        })
      ).email,
    ).toBe('m.martin@exemple.test');
    expect(
      (
        await app.call('meetings.updateParticipant', {
          id: marie.id,
          attendance: 'excused',
        })
      ).email,
    ).toBe('m.martin@exemple.test');
    const removed = await app.call('meetings.updateParticipant', {
      id: marie.id,
      email: null,
    });
    expect([removed.email, removed.attendance, removed.name]).toEqual([null, 'excused', 'Marie Martin']);
    await app.call('meetings.updateParticipant', {
      id: dgs.id,
      email: 'dgs@exemple.test',
    });
    // Jamais au journal en clair : ni dans les libellés, ni dans les données ; le changement est dit en mots.
    const events = await app.call('history.list', {
      entityId: m.meeting.id,
      limit: 200,
    });
    const journal = JSON.stringify(events);
    expect(journal).not.toContain('@exemple.test');
    expect(journal).toContain('(adresse ajoutée)');
    expect(journal).toContain('(adresse modifiée)');
    expect(journal).toContain('(adresse retirée)');
    // Adresse mal formée : refus lisible, rien d'écrit.
    await expect(
      app.call('meetings.updateParticipant', {
        id: dgs.id,
        email: 'pas une adresse',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      app.call('meetings.addParticipant', {
        meetingId: m.meeting.id,
        name: 'Paul',
        email: 'paul@',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).participants.map((p) => p.email)).toEqual([null, 'dgs@exemple.test']);
    // L'adresse n'entre pas dans le compte rendu et ne le rend pas périmé.
    await close(m.meeting.id);
    const draft = (await app.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!;
    await app.call('meetings.updateParticipant', {
      id: marie.id,
      email: 'marie@exemple.test',
    });
    const after = (await app.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!;
    expect(after.sourceChanged).toBe(false);
    expect(JSON.stringify(draft.sections)).not.toContain('@');
  });

  it('retirée de l’export anonymisé (donnée personnelle) : export réel, en clair puis anonymisé', async () => {
    expect(WITHHELD_COLUMNS.meeting_participants?.has('email')).toBe(true);
    const m = await schedule('Comité de suivi');
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Marie Martin', attendance: 'present', email: 'marie.martin@exemple.test' });
    const exporter = async (anonymize: boolean) => {
      const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}.json`);
      await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const raw = readFileSync(dest, 'utf8');
      const doc = JSON.parse(raw) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
      return { raw, participants: doc.tables.find((t) => t.name === 'meeting_participants')! };
    };
    const clair = await exporter(false);
    expect(clair.participants.rows.map((r) => r.email)).toEqual(['marie.martin@exemple.test']);
    const anonyme = await exporter(true);
    expect(anonyme.raw).not.toContain('marie.martin@exemple.test');
    expect(anonyme.raw).not.toContain('Marie Martin');
    expect(anonyme.participants.rows).toHaveLength(1);
    expect(anonyme.participants.rows.every((r) => r.email === undefined || r.email === null)).toBe(true);
  });
});

describe('Q7 — réserve levée pendant la réunion : ligne proposée au brouillon', () => {
  it('levée depuis la liste pendant la réunion → ligne sous le point ; modifiable et supprimable ; régénération sans la ramener', async () => {
    const rs = await newReserve('Test hors ligne non fait');
    const m = await schedule('Comité de direction');
    const point = await app.call('meetings.addAgendaPoint', {
      meetingId: m.meeting.id,
      itemId: rs.id,
    });
    await app.call('meetings.updateAgendaPoint', {
      id: point.id,
      notes: 'Test fait jeudi.',
    });
    await lift(rs.id);
    await close(m.meeting.id);
    const draft = (await app.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!;
    const line = `Réserve RS-1 « Test hors ligne non fait » levée le ${today()}`;
    expect(section(draft.sections, 'faits')).toBe(`1. RS-1 — Test hors ligne non fait\n   Test fait jeudi.\n   ${line}`);
    expect(section(draft.sections, 'reserves')).not.toContain('RS-1');
    expect(draft.sourceChanged).toBe(false);
    // Proposition du brouillon : Claire la supprime, l'enregistre ; la régénération ne la ramène pas (correction gardée).
    const edited = await app.call('meetings.saveMinutesDraft', {
      meetingId: m.meeting.id,
      rev: draft.rev,
      sections: [
        {
          key: 'faits',
          body: '1. RS-1 — Test hors ligne non fait\n   Test fait jeudi.',
        },
      ],
    });
    const regen = await app.call('meetings.generateMinutes', {
      meetingId: m.meeting.id,
    });
    expect(section(regen.sections, 'faits')).not.toContain('levée le');
    expect(edited.rev).toBeLessThan(regen.rev);
    // Rien n'est écrit sans publication : la version 1 dit ce que Claire a gardé.
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).minutesVersions).toHaveLength(0);
    const v1 = await app.call('meetings.publishMinutes', {
      meetingId: m.meeting.id,
    });
    expect(section(v1.sections, 'faits')).not.toContain('levée le');
  });

  it('point sans note : le point est repris en sous-titre (NOV-07), la ligne de levée s’y ajoute ; brouillon d’avant la levée déclaré périmé', async () => {
    const rs = await newReserve('Accès au bâtiment');
    const m = await schedule('Comité');
    await app.call('meetings.addAgendaPoint', {
      meetingId: m.meeting.id,
      itemId: rs.id,
    });
    const before = await app.call('meetings.generateMinutes', {
      meetingId: m.meeting.id,
    });
    // Audit du 21/12 (NOV-07) : le point de l'ordre du jour est repris même sans note.
    expect(section(before.sections, 'faits')).toBe('1. RS-1 — Accès au bâtiment');
    await lift(rs.id);
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!.sourceChanged).toBe(true);
    const after = await app.call('meetings.generateMinutes', {
      meetingId: m.meeting.id,
    });
    expect(section(after.sections, 'faits')).toBe(`1. RS-1 — Accès au bâtiment\n   Réserve RS-1 « Accès au bâtiment » levée le ${today()}`);
  });

  it('levée un autre jour que celui de la réunion (préparation, réunion encore planifiée) : aucune ligne', async () => {
    const rs = await newReserve('Levée en préparation');
    const m = await schedule('Comité de la semaine prochaine', '2099-01-15');
    await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: rs.id });
    await lift(rs.id);
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(section(draft.sections, 'faits')).not.toContain('levée le');
  });

  it('après la version 1, l’élément levé renommé ne force pas la régénération', async () => {
    const rs = await newReserve('Badge perdu');
    const m = await schedule('Comité');
    await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: rs.id });
    await lift(rs.id);
    await close(m.meeting.id);
    await app.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    const r = await app.call('items.get', { id: rs.id });
    await app.call('items.update', { id: rs.id, rev: r.rev, title: 'Badge perdu puis retrouvé' });
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!.sourceChanged).toBe(false);
  });

  it('réserve inscrite à deux comités le même jour : la levée va au comité dont la séance est en cours, jamais à l’autre', async () => {
    const rs = await newReserve('Test hors ligne non fait');
    const a = await schedule('Comité A');
    const b = await schedule('Comité B');
    await app.call('meetings.addAgendaPoint', { meetingId: a.meeting.id, itemId: rs.id });
    const pb = await app.call('meetings.addAgendaPoint', { meetingId: b.meeting.id, itemId: rs.id });
    // Séance de B tenue sur ce poste (console de la tenue : point de la réserve), levée pendant B, puis B close ; A reste ouverte.
    await app.call('meetings.logSession', { meetingId: b.meeting.id, kind: 'point', agendaId: pb.id });
    await lift(rs.id);
    await close(b.meeting.id);
    const fa = section((await app.call('meetings.generateMinutes', { meetingId: a.meeting.id })).sections, 'faits');
    const fb = section((await app.call('meetings.get', { meetingId: b.meeting.id })).minutesDraft!.sections, 'faits');
    expect(fa).not.toContain('levée le');
    expect(fb).toContain(`Réserve RS-1 « Test hors ligne non fait » levée le ${today()}`);
  });

  it('deux comités le même jour sans séance tenue sur ce poste : dans le doute, aucune ligne', async () => {
    const rs = await newReserve('Clés du local');
    const a = await schedule('Comité A');
    const b = await schedule('Comité B');
    await app.call('meetings.addAgendaPoint', { meetingId: a.meeting.id, itemId: rs.id });
    await app.call('meetings.addAgendaPoint', { meetingId: b.meeting.id, itemId: rs.id });
    await lift(rs.id);
    for (const m of [a, b]) expect(section((await app.call('meetings.generateMinutes', { meetingId: m.meeting.id })).sections, 'faits')).not.toContain('levée le');
  });

  it('levée avant l’inscription au point, ou après la clôture : aucune ligne', async () => {
    const early = await newReserve('Levée avant la réunion');
    await lift(early.id);
    const late = await newReserve('Levée après la réunion');
    const m = await schedule('Comité');
    await app.call('meetings.addAgendaPoint', {
      meetingId: m.meeting.id,
      itemId: early.id,
    });
    await app.call('meetings.addAgendaPoint', {
      meetingId: m.meeting.id,
      itemId: late.id,
    });
    await close(m.meeting.id);
    await lift(late.id);
    const draft = await app.call('meetings.generateMinutes', {
      meetingId: m.meeting.id,
    });
    expect(section(draft.sections, 'faits')).not.toContain('levée le');
  });
});

describe('Q8 — correction d’un compte rendu passé : état du jour de la réunion gardé (constat B2)', () => {
  it('réserve levée à la réunion suivante : la V2 du comité 1 la garde en « Réserves ouvertes », publiable sans régénérer ; changement dit en mots', async () => {
    const rs = await newReserve('Test hors ligne non fait');
    const c1 = await schedule('Comité de suivi', '2026-12-01');
    await app.call('meetings.addAgendaPoint', {
      meetingId: c1.meeting.id,
      itemId: rs.id,
    });
    await close(c1.meeting.id);
    let d1 = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    expect(d1.dayState).toBeUndefined();
    expect(section(d1.sections, 'reserves')).toContain('RS-1 Test hors ligne non fait');
    const v1 = await app.call('meetings.publishMinutes', {
      meetingId: c1.meeting.id,
    });
    d1 = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    expect(d1.sourceChanged).toBe(false);
    expect(d1.dayState).toEqual({ since: v1.publishedAt, retaken: false, changes: [] });

    // Comité 2 : la réserve est inscrite puis levée.
    const c2 = await schedule('Comité de direction');
    await app.call('meetings.addAgendaPoint', {
      meetingId: c2.meeting.id,
      itemId: rs.id,
    });
    await lift(rs.id);
    await close(c2.meeting.id);
    expect(section((await app.call('meetings.get', { meetingId: c2.meeting.id })).minutesDraft!.sections, 'faits')).toContain('Réserve RS-1 « Test hors ligne non fait » levée le');

    // Retour au comité 1 : pas de régénération imposée ; l'état a changé depuis, dit en mots.
    d1 = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    expect(d1.sourceChanged).toBe(false);
    expect(d1.dayState!.changes).toEqual(['RS-1 « Test hors ligne non fait » ne figurerait plus aujourd’hui dans « Réserves ouvertes » (état actuel : Levée).']);
    // Coquille corrigée, version 2 publiée : la réserve y reste ouverte (état du jour de la réunion).
    await app.call('meetings.saveMinutesDraft', {
      meetingId: c1.meeting.id,
      rev: d1.rev,
      sections: [{ key: 'faits', body: 'Erratum : test hors ligne prévu jeudi.' }],
    });
    const v2 = await app.call('meetings.publishMinutes', {
      meetingId: c1.meeting.id,
      reason: 'Coquille',
    });
    expect(v2.version).toBe(2);
    expect(section(v2.sections, 'reserves')).toContain('RS-1 Test hors ligne non fait');
    expect(section(v2.sections, 'reserves')).toBe(section(v1.sections, 'reserves'));
    // Régénérer reste possible et garde aussi l'état du jour.
    const regen = await app.call('meetings.generateMinutes', {
      meetingId: c1.meeting.id,
    });
    expect(section(regen.sections, 'reserves')).toContain('RS-1 Test hors ligne non fait');
    // Version 3 (autre coquille) : toujours l'état de la version 1.
    const d3 = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    await app.call('meetings.saveMinutesDraft', { meetingId: c1.meeting.id, rev: d3.rev, sections: [{ key: 'faits', body: 'Erratum : test hors ligne prévu jeudi 17.' }] });
    const v3 = await app.call('meetings.publishMinutes', { meetingId: c1.meeting.id, reason: 'Seconde coquille' });
    expect(v3.version).toBe(3);
    expect(section(v3.sections, 'reserves')).toBe(section(v1.sections, 'reserves'));
    // L'état gardé est celui relevé à la version 1, jamais réécrit par une version suivante.
    const kept = app.requireSession().db.get<{ day_items: string; day_items_at: string }>('SELECT day_items, day_items_at FROM meeting_minutes_drafts WHERE meeting_id = ?', c1.meeting.id)!;
    expect([JSON.parse(kept.day_items).sections, kept.day_items_at]).toEqual([[{ key: 'reserves', body: '- RS-1 Test hors ligne non fait (Acteur : Marie Martin) — état : Ouverte' }], v1.publishedAt]);
    const shown = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!.dayState!;
    expect([shown.since, shown.retaken]).toEqual([v1.publishedAt, false]);

    // Choix explicite « Reprendre l'état d'aujourd'hui » en régénérant : RS-1 sort, l'état gardé devient celui-ci, dit en mots.
    const retaken = await app.call('meetings.generateMinutes', { meetingId: c1.meeting.id, todayState: true });
    expect(section(retaken.sections, 'reserves')).toBe('Aucun élément.');
    const after = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    expect(after.sourceChanged).toBe(false);
    expect(after.dayState!.retaken).toBe(true);
    expect(after.dayState!.changes).toEqual([]);
    const v4 = await app.call('meetings.publishMinutes', { meetingId: c1.meeting.id, reason: 'Réserves mises à jour' });
    expect(section(v4.sections, 'reserves')).toBe('Aucun élément.');
    const journal = JSON.stringify(await app.call('history.list', { entityId: c1.meeting.id, limit: 200 }));
    expect(journal).toContain('état des éléments liés repris à aujourd’hui');
  });

  it('réunion du jour, avant la première publication : l’état actuel compte (rien n’est figé) ; autre donnée changée : régénération toujours demandée', async () => {
    const rs = await newReserve('Clés du local');
    const c1 = await schedule('Comité');
    await app.call('meetings.addAgendaPoint', {
      meetingId: c1.meeting.id,
      itemId: rs.id,
    });
    await close(c1.meeting.id);
    const c2 = await schedule('Comité 2', '2026-12-09');
    await app.call('meetings.addAgendaPoint', {
      meetingId: c2.meeting.id,
      itemId: rs.id,
    });
    await lift(rs.id);
    // Comité 1 jamais publié : le brouillon est périmé et la régénération reprend l'état actuel.
    expect((await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!.sourceChanged).toBe(true);
    expect(
      section(
        (
          await app.call('meetings.generateMinutes', {
            meetingId: c1.meeting.id,
          })
        ).sections,
        'reserves',
      ),
    ).not.toContain('RS-1');
    await app.call('meetings.publishMinutes', { meetingId: c1.meeting.id });
    // Après la V1, une note changée demande toujours la régénération.
    const [point] = (await app.call('meetings.get', { meetingId: c1.meeting.id })).agenda;
    await app.call('meetings.updateAgendaPoint', {
      id: point!.id,
      notes: 'Ajout tardif',
    });
    expect((await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!.sourceChanged).toBe(true);
  });
});

describe('D-311 — état du jour de la réunion reconstitué depuis l’historique (relance 2)', () => {
  /** Heure locale du poste (fuseau du poste), le jour donné de décembre 2026. */
  const at = (day: number, hour = 10) => vi.setSystemTime(new Date(2026, 11, day, hour, 0, 0));
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(1, 8);
  });
  afterEach(() => vi.useRealTimers());

  it('V1 publiée trois jours après la réunion, réserve levée le lendemain : la réserve reste ouverte dans le compte rendu', async () => {
    const rs = await newReserve('Test hors ligne non fait');
    const c1 = await schedule('Comité de suivi', '2026-12-01');
    at(1, 10);
    await app.call('meetings.addAgendaPoint', { meetingId: c1.meeting.id, itemId: rs.id });
    at(1, 12);
    await close(c1.meeting.id);
    at(2);
    await lift(rs.id);
    at(4);
    const d1 = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    // Le brouillon du jour de la réunion reste à jour : la levée du lendemain ne change pas l'état du jour.
    expect(d1.sourceChanged).toBe(false);
    expect(d1.dayGaps).toBeUndefined();
    expect(section(d1.sections, 'reserves')).toBe('- RS-1 Test hors ligne non fait (Acteur : Marie Martin) — état : Ouverte');
    // Régénérer trois jours après reprend aussi l'état du jour de la réunion, et aucune ligne de levée (autre jour).
    const regen = await app.call('meetings.generateMinutes', { meetingId: c1.meeting.id });
    expect(section(regen.sections, 'reserves')).toBe('- RS-1 Test hors ligne non fait (Acteur : Marie Martin) — état : Ouverte');
    expect(section(regen.sections, 'faits')).not.toContain('levée le');
    const v1 = await app.call('meetings.publishMinutes', { meetingId: c1.meeting.id });
    expect(section(v1.sections, 'reserves')).toBe('- RS-1 Test hors ligne non fait (Acteur : Marie Martin) — état : Ouverte');
    const after = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    expect(after.sourceChanged).toBe(false);
    expect(after.dayState).toEqual({
      since: v1.publishedAt,
      retaken: false,
      changes: ['RS-1 « Test hors ligne non fait » ne figurerait plus aujourd’hui dans « Réserves ouvertes » (état actuel : Levée).'],
    });
    // La case « Reprendre l'état d'aujourd'hui » reste le seul moyen de reprendre l'état actuel.
    const retaken = await app.call('meetings.generateMinutes', { meetingId: c1.meeting.id, todayState: true });
    expect(section(retaken.sections, 'reserves')).toBe('Aucun élément.');
  });

  it('levée le jour même, après la séance : comptée (fin du jour de la réunion) ; réunion dont le jour n’est pas fini : état actuel', async () => {
    const rs = await newReserve('Badge');
    const c1 = await schedule('Comité', '2026-12-01');
    at(1, 10);
    await app.call('meetings.addAgendaPoint', { meetingId: c1.meeting.id, itemId: rs.id });
    at(1, 23);
    await lift(rs.id);
    at(3);
    // La réserve était levée à la fin du jour de la réunion : elle n'est pas dans « Réserves ouvertes ».
    expect(section((await app.call('meetings.generateMinutes', { meetingId: c1.meeting.id })).sections, 'reserves')).not.toContain('RS-1');
    const rs2 = await newReserve('Clés');
    const c2 = await schedule('Comité 2', '2026-12-03');
    await app.call('meetings.addAgendaPoint', { meetingId: c2.meeting.id, itemId: rs2.id });
    await lift(rs2.id);
    expect(section((await app.call('meetings.generateMinutes', { meetingId: c2.meeting.id })).sections, 'reserves')).not.toContain('RS-2');
  });

  it('historique absent ou troué : rien n’est deviné, l’état actuel est repris et dit en mots dans l’encadré', async () => {
    const modele = await newReserve('Modèle');
    const trouee = await newReserve('Réserve trouée');
    const suivie = await newReserve('Réserve suivie');
    const modifiee = await newReserve('Réserve modifiée en base');
    const db = app.requireSession().db;
    // Élément antérieur à l'historique (base reprise d'avant le journal) : présent en base, sans aucun événement.
    const cols = db.all<{ name: string }>('PRAGMA table_info(items)').map((c) => c.name);
    const ancienneId = `${modele.id.slice(0, -1)}${modele.id.endsWith('Z') ? 'Y' : 'Z'}`;
    const pick = (c: string) => (c === 'id' ? '?' : c === 'ref' ? "'RS-9'" : c === 'seq' ? '9' : c === 'title' ? "'Ancienne réserve'" : c);
    db.run(`INSERT INTO items (${cols.join(', ')}) SELECT ${cols.map(pick).join(', ')} FROM items WHERE id = ?`, ancienneId, modele.id);
    const c1 = await schedule('Comité de suivi', '2026-12-01');
    for (const id of [ancienneId, trouee.id, suivie.id, modifiee.id]) await app.call('meetings.addAgendaPoint', { meetingId: c1.meeting.id, itemId: id });
    // Trou : levée le jour de la réunion sans que l'historique le dise, puis rouverte le lendemain (changement connu, qui ne
    // part pas de l'état connu) ; et une levée connue de la réserve suivie, le lendemain.
    db.run("UPDATE items SET state = 'levee' WHERE id = ?", trouee.id);
    at(2);
    const t = await app.call('items.get', { id: trouee.id });
    await app.call('items.transition', { id: trouee.id, rev: t.rev, to: 'ouverte' });
    await lift(suivie.id);
    // Trou après le dernier changement connu : l'état actuel n'est pas celui où l'historique aboutit.
    db.run("UPDATE items SET state = 'levee' WHERE id = ?", modifiee.id);
    at(4);
    const body = section((await app.call('meetings.generateMinutes', { meetingId: c1.meeting.id })).sections, 'reserves');
    // Ancienne et trouée : état actuel (ouverte) ; suivie : reconstituée ouverte.
    expect(body).toBe(
      ['- RS-2 Réserve trouée (Acteur : Marie Martin) — état : Ouverte', '- RS-3 Réserve suivie (Acteur : Marie Martin) — état : Ouverte', '- RS-9 Ancienne réserve (Acteur : Marie Martin) — état : Ouverte'].join('\n'),
    );
    const shown = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    expect(shown.dayGaps).toEqual([
      'RS-2 « Réserve trouée » : son historique ne permet pas de retrouver son état au jour de la réunion ; son état actuel est repris (Ouverte).',
      'RS-4 « Réserve modifiée en base » : son historique ne permet pas de retrouver son état au jour de la réunion ; son état actuel est repris (Levée).',
      'RS-9 « Ancienne réserve » : son historique ne permet pas de retrouver son état au jour de la réunion ; son état actuel est repris (Ouverte).',
    ]);
    // Après la version 1, l'encadré dit que l'état gardé est celui de la rédaction de la V1.
    await app.call('meetings.publishMinutes', { meetingId: c1.meeting.id });
    const kept = (await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!;
    expect(kept.dayGaps![2]).toBe('RS-9 « Ancienne réserve » : son historique ne permet pas de retrouver son état au jour de la réunion ; le compte rendu garde l’état connu lors de la rédaction de la version 1.');
  });
  /** Élément présent en base sans aucun événement (base reprise d'avant le journal), copié d'un modèle ; `deleted` : supprimé. */
  const withoutHistory = (modelId: string, ref: string, title: string, deleted = false): string => {
    const db = app.requireSession().db;
    const cols = db.all<{ name: string }>('PRAGMA table_info(items)').map((c) => c.name);
    // Identifiant voisin du modèle, à deux chiffres de fin ; un voisin déjà pris (éléments créés à la même milliseconde) est
    // sauté, sinon l'insertion échoue au hasard (UNIQUE items.id, vu sur GitHub le 18/12/2026).
    let n = Number(ref.replace(/\D/g, '')) % 100;
    let id = `${modelId.slice(0, -2)}${String(n).padStart(2, '0')}`;
    while (db.get('SELECT 1 AS x FROM items WHERE id = ?', id)) id = `${modelId.slice(0, -2)}${String((n = (n + 1) % 100)).padStart(2, '0')}`;
    const seq = ref.replace(/\D/g, '');
    const pick = (c: string) => (c === 'id' ? '?' : c === 'ref' ? `'${ref}'` : c === 'seq' ? seq : c === 'title' ? `'${title}'` : c === 'deleted_at' ? (deleted ? "'2026-12-01T00:00:00.000Z'" : 'NULL') : c);
    db.run(`INSERT INTO items (${cols.join(', ')}) SELECT ${cols.map(pick).join(', ')} FROM items WHERE id = ?`, id, modelId);
    return id;
  };
  const point = (meetingId: string, itemId: string) => app.call('meetings.addAgendaPoint', { meetingId, itemId });
  const reserves = async (meetingId: string) => section((await app.call('meetings.generateMinutes', { meetingId })).sections, 'reserves');
  const gapsOf = async (meetingId: string) => (await app.call('meetings.get', { meetingId })).minutesDraft!.dayGaps;

  it('titre et champs affichés aussi au jour de la réunion ; champ troué : valeur actuelle, dite', async () => {
    const rs = await newReserve('Test hors ligne non fait');
    const rs2 = await newReserve('Clés du local');
    const c1 = await schedule('Comité', '2026-12-01');
    at(1, 10);
    await point(c1.meeting.id, rs.id);
    await point(c1.meeting.id, rs2.id);
    at(2);
    const r = await app.call('items.get', { id: rs.id });
    await app.call('items.update', { id: rs.id, rev: r.rev, title: 'Test hors ligne refait', fields: { acteur: 'Paul' } });
    // Trou sur un champ : la valeur a changé sans que l'historique le dise.
    app.requireSession().db.run(`UPDATE items SET fields = json_set(fields, '$.acteur', 'Jeanne') WHERE id = ?`, rs2.id);
    at(4);
    expect(await reserves(c1.meeting.id)).toBe(
      ['- RS-1 Test hors ligne non fait (Acteur : Marie Martin) — état : Ouverte', '- RS-2 Clés du local (Acteur : Jeanne) — état : Ouverte'].join('\n'),
    );
    expect(await gapsOf(c1.meeting.id)).toEqual(['RS-2 « Clés du local » : son historique ne permet pas de retrouver le champ « Acteur » au jour de la réunion ; la valeur actuelle est reprise.']);
  });

  it('élément supprimé après la réunion : il reste dans le compte rendu ; supprimé le jour même : absent ; illisible : dit', async () => {
    const tard = await newReserve('Supprimée le lendemain');
    const jour = await newReserve('Supprimée le soir même');
    const c1 = await schedule('Comité', '2026-12-01');
    at(1, 10);
    await point(c1.meeting.id, tard.id);
    await point(c1.meeting.id, jour.id);
    const illisible = withoutHistory(tard.id, 'RS-9', 'Ancienne supprimée');
    await point(c1.meeting.id, illisible);
    // Supprimée sans trace au journal (base reprise) : rien ne permet de la relire au jour de la réunion.
    app.requireSession().db.run("UPDATE items SET deleted_at = '2026-12-02T09:00:00.000Z' WHERE id = ?", illisible);
    at(1, 22);
    await app.call('items.delete', { id: jour.id, rev: (await app.call('items.get', { id: jour.id })).rev });
    at(2);
    await app.call('items.delete', { id: tard.id, rev: (await app.call('items.get', { id: tard.id })).rev });
    at(4);
    expect(await reserves(c1.meeting.id)).toBe('- RS-1 Supprimée le lendemain (Acteur : Marie Martin) — état : Ouverte');
    expect(await gapsOf(c1.meeting.id)).toEqual(['RS-9 « Ancienne supprimée » a été supprimé et son historique ne permet pas de retrouver son état au jour de la réunion : il n’est pas repris.']);
  });

  it('élément créé par une proposition de la réunion, renommé le lendemain : le brouillon reste à jour', async () => {
    const c1 = await schedule('Comité', '2026-12-01');
    at(1, 10);
    const { proposal } = await app.call('meetings.createProposal', { meetingId: c1.meeting.id, targetTypeKey: 'action', title: 'Action née en séance' });
    const { item } = (await app.call('meetings.acceptProposal', { id: proposal.id })) as { item: { id: string } };
    at(1, 12);
    await close(c1.meeting.id);
    expect((await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!.sourceChanged).toBe(false);
    at(2);
    await app.call('items.update', { id: item.id, rev: (await app.call('items.get', { id: item.id })).rev, title: 'Action renommée' });
    at(4);
    expect((await app.call('meetings.get', { meetingId: c1.meeting.id })).minutesDraft!.sourceChanged).toBe(false);
  });

  it('ordre des heures d’origine, pas du rang local : un changement reçu plus tard mais daté du jour de la réunion compte', async () => {
    const rs = await newReserve('Titre A');
    const c1 = await schedule('Comité', '2026-12-01');
    at(1, 10);
    await point(c1.meeting.id, rs.id);
    const db = app.requireSession().db;
    at(2);
    // Le poste avait reçu le titre B (changement du 1er, à 15 h) ; il ne l'inscrit au journal qu'après le changement local du 2.
    db.run("UPDATE items SET title = 'Titre B' WHERE id = ?", rs.id);
    await app.call('items.update', { id: rs.id, rev: (await app.call('items.get', { id: rs.id })).rev, title: 'Titre C' });
    db.run(
      "INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, ?, NULL, 'Autre poste', ?, 'item', ?, 'updated', ?, NULL, NULL)",
      `${rs.id}-recu`,
      new Date(2026, 11, 1, 15, 0, 0).toISOString(),
      projectId,
      rs.id,
      JSON.stringify([{ field: 'title', before: 'Titre A', after: 'Titre B' }]),
    );
    at(4);
    expect(await reserves(c1.meeting.id)).toBe('- RS-1 Titre B (Acteur : Marie Martin) — état : Ouverte');
    expect(await gapsOf(c1.meeting.id)).toBeUndefined();
  });

  it('créé après le jour de la réunion : état actuel, dit ; jour de la réunion pas fini : état actuel, rien à dire', async () => {
    const c1 = await schedule('Comité', '2026-12-01');
    at(2);
    const tard = await newReserve('Notée le lendemain');
    await point(c1.meeting.id, tard.id);
    at(4);
    expect(await reserves(c1.meeting.id)).toBe('- RS-1 Notée le lendemain (Acteur : Marie Martin) — état : Ouverte');
    expect(await gapsOf(c1.meeting.id)).toEqual(['RS-1 « Notée le lendemain » a été créé après le jour de la réunion ; son état actuel est repris (Ouverte).']);
    // Réunion du jour (4 décembre, 10 h) : rien à reconstituer, même pour un élément sans historique.
    const c2 = await schedule('Comité du jour', '2026-12-04');
    await point(c2.meeting.id, withoutHistory(tard.id, 'RS-8', 'Sans historique'));
    expect(await reserves(c2.meeting.id)).toBe('- RS-8 Sans historique (Acteur : Marie Martin) — état : Ouverte');
    expect(await gapsOf(c2.meeting.id)).toBeUndefined();
  });

  it('après la version 1, les trous viennent de ce qui a été gardé, pas des liens d’aujourd’hui', async () => {
    const rs = await newReserve('Réserve suivie');
    const c1 = await schedule('Comité', '2026-12-01');
    at(1, 10);
    await point(c1.meeting.id, rs.id);
    at(4);
    await app.call('meetings.generateMinutes', { meetingId: c1.meeting.id });
    await app.call('meetings.publishMinutes', { meetingId: c1.meeting.id });
    expect(await gapsOf(c1.meeting.id)).toBeUndefined();
    // Élément lié après la V1 : il n'est pas dans le texte gardé, aucune phrase ne dit qu'il l'est.
    await point(c1.meeting.id, withoutHistory(rs.id, 'RS-7', 'Liée après la V1'));
    expect(await gapsOf(c1.meeting.id)).toBeUndefined();
  });
});
