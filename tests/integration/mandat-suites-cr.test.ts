/**
 * Mandat D-288, tranche suites-cr (CH-392 ; D-310 Q6, Q7, Q8) — API réelle :
 * - Q6 : adresse facultative d'un participant ; jamais au journal ; aucune adresse exigée ; refus d'une adresse mal formée ;
 *   retirée de l'export anonymisé (constante lue par `sav-anon-inventaire`) ;
 * - Q7 : réserve inscrite à l'ordre du jour puis levée pendant la réunion → ligne « Réserve RS-1 « … » levée le … » proposée
 *   sous le point ; levée avant l'inscription ou après la clôture : rien ; la ligne reste modifiable et supprimable ;
 * - Q8 : la correction du compte rendu d'une réunion passée garde l'état des réserves du jour de la réunion : levée plus tard,
 *   la réserve reste dans « Réserves ouvertes » de la version 2, publiable sans régénérer ; ce qui a changé est dit en mots.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { WITHHELD_COLUMNS } from '../../src/backend/modules/backup/anonymize';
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

  it('retirée de l’export anonymisé (donnée personnelle)', () => {
    expect(WITHHELD_COLUMNS.meeting_participants?.has('email')).toBe(true);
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

  it('point sans note : la ligne seule fait apparaître le point ; brouillon d’avant la levée déclaré périmé', async () => {
    const rs = await newReserve('Accès au bâtiment');
    const m = await schedule('Comité');
    await app.call('meetings.addAgendaPoint', {
      meetingId: m.meeting.id,
      itemId: rs.id,
    });
    const before = await app.call('meetings.generateMinutes', {
      meetingId: m.meeting.id,
    });
    expect(section(before.sections, 'faits')).toBe('Aucun élément.');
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
    expect(d1.dayState).toEqual({ since: v1.publishedAt, changes: [] });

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
    // L'état relevé est celui de la version 1, jamais réécrit par une version suivante.
    const rows = app.requireSession().db.all<{
      version: number;
      day_items: string | null;
    }>('SELECT version, day_items FROM meeting_minutes WHERE meeting_id = ? ORDER BY version', c1.meeting.id);
    expect(rows.map((r) => [r.version, r.day_items === null ? null : JSON.parse(r.day_items)])).toEqual([
      [
        1,
        [
          {
            key: 'reserves',
            body: '- RS-1 Test hors ligne non fait (Acteur : Marie Martin) — état : Ouverte',
          },
        ],
      ],
      [2, null],
    ]);
  });

  it('avant la première publication, l’état actuel compte (rien n’est figé) ; autre donnée changée : régénération toujours demandée', async () => {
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
