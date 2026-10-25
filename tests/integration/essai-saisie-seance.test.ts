/**
 * Essai SCR-E2 (UC-30, UC-33) : que permet AUJOURD'HUI la saisie en séance d'une réserve et d'une remarque reliées à un
 * point de l'ordre du jour, et leur présence dans le brouillon du compte rendu (section `items` de SCR-A3) ?
 * Aucun fichier de `src/` ne change. Noms génériques : « réserve », « remarque » et « acteur » sont ici du contenu de méthode d'essai.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MeetingsConfig } from '../../src/core/contracts/api/meetings';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const MEETINGS: MeetingsConfig = {
  meetingTypes: [
    {
      key: 'seance',
      label: 'Séance',
      sections: [
        { key: 'agenda', kind: 'agenda', title: 'Ordre du jour' },
        { key: 'reserves', kind: 'items', title: 'Réserves ouvertes', items: { typeKey: 'reserve', states: ['ouverte', 'bloquante'] } },
        { key: 'remarques', kind: 'items', title: 'Remarques', items: { typeKey: 'remarque' } },
      ],
    },
  ],
};

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

/**
 * `actorRole` vrai : « acteur » est un champ texte déclaré rôle `assignee` (seule façon aujourd'hui de le voir dans la ligne du
 * brouillon : le rôle exige un champ texte ou personne, donc pas de liste de valeurs) ; faux : liste de valeurs, absent du brouillon.
 */
async function projectWithTypes(actorRole = true): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.saisie', name: 'Essai saisie' });
  const def = structuredClone(draft.definition) as MethodDefinition & { modules?: Record<string, unknown> };
  const acteur = actorRole
    ? { key: 'acteur', label: 'Acteur', type: 'text' as const }
    : { key: 'acteur', label: 'Acteur', type: 'enum' as const, options: [{ key: 'demandeur', label: 'Demandeur' }, { key: 'sponsor', label: 'Sponsor' }] };
  def.objectTypes.push(
    { key: 'reserve', label: 'Réserve', pluralLabel: 'Réserves', refPrefix: 'RS', traits: [], workflow: 'reserve', fields: [acteur], ...(actorRole ? { roles: { assignee: 'acteur' } } : {}) },
    { key: 'remarque', label: 'Remarque', pluralLabel: 'Remarques', refPrefix: 'RM', traits: [], workflow: 'remarque', fields: [acteur, { key: 'point', label: 'Point', type: 'reference', refType: 'reunion' }], ...(actorRole ? { roles: { assignee: 'acteur' } } : {}) },
  );
  def.workflows.push(
    {
      key: 'reserve',
      label: 'Cycle des réserves',
      initial: 'ouverte',
      states: [
        { key: 'ouverte', label: 'Ouverte', category: 'active' },
        { key: 'bloquante', label: 'Bloquante', category: 'active', blocked: true },
        { key: 'levee', label: 'Levée', category: 'done' },
      ],
    },
    { key: 'remarque', label: 'Cycle des remarques', initial: 'notee', states: [{ key: 'notee', label: 'Notée', category: 'active' }] },
  );
  def.modules = { ...(def.modules ?? {}), meetings: MEETINGS };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return (await app.call('projects.create', { name: 'P', methodKey: 'org.saisie' })).id;
}

describe('saisie en séance : ce qui marche aujourd’hui', () => {
  it('une réserve et une remarque créées en séance puis inscrites à l’ordre du jour figurent dans le brouillon', async () => {
    const projectId = await projectWithTypes();
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 1', date: '2026-10-10', meetingType: 'seance' });
    const meetingId = m.meeting.id;

    // 1. Saisie en séance : même appel que n'importe quel objet (`items.create`), puis lien par un point (`itemId`).
    const reserve = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Hébergement non validé', fields: { acteur: 'sponsor' } });
    const remarque = await app.call('items.create', { projectId, typeKey: 'remarque', title: 'Prévoir une reprise de données', fields: { acteur: 'demandeur' } });
    const pointReserve = await app.call('meetings.addAgendaPoint', { meetingId, itemId: reserve.id });
    await app.call('meetings.addAgendaPoint', { meetingId, itemId: remarque.id });
    const bloquante = await app.call('items.transition', { id: reserve.id, rev: reserve.rev, to: 'bloquante' });

    // 2. Le brouillon liste les deux, avec acteur et état.
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    const body = (key: string) => draft.sections.find((s) => s.key === key)!.body;
    expect(body('reserves')).toBe(`- ${reserve.ref} Hébergement non validé (Acteur : sponsor) — état : Bloquante`);
    expect(body('remarques')).toBe(`- ${remarque.ref} Prévoir une reprise de données (Acteur : demandeur) — état : Notée`);
    expect(pointReserve.itemId).toBe(reserve.id);

    // 3. Levée de la réserve : elle sort de la section (états retenus) au brouillon suivant.
    await app.call('items.transition', { id: bloquante.id, rev: bloquante.rev, to: 'levee' });
    expect((await app.call('meetings.generateMinutes', { meetingId })).sections.find((s) => s.key === 'reserves')!.body).toBe('Aucun élément.');
  });

  it('[limite 0] sans rôle déclaré, la valeur du champ « acteur » n’apparaît pas dans la ligne du brouillon', async () => {
    const projectId = await projectWithTypes(false);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 0', date: '2026-10-10', meetingType: 'seance' });
    const r = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Sans rôle', fields: { acteur: 'sponsor' } });
    await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: r.id });
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(draft.sections.find((s) => s.key === 'reserves')!.body).toBe(`- ${r.ref} Sans rôle — état : Ouverte`);
  });

  it('[limite 1] un champ `reference` vers la réunion ne relie rien : seul le lien de séance compte', async () => {
    const projectId = await projectWithTypes();
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 2', date: '2026-10-10', meetingType: 'seance' });
    const reserve = await app.call('items.create', { projectId, typeKey: 'remarque', title: 'Remarque référencée', fields: { point: m.meeting.id } });
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(draft.sections.find((s) => s.key === 'remarques')!.body).not.toContain(reserve.ref);
  });

  it('[limite 2] un point à intitulé libre ne peut pas porter une réserve ; un même objet ne figure qu’une fois à l’ordre du jour', async () => {
    const projectId = await projectWithTypes();
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 3', date: '2026-10-10', meetingType: 'seance' });
    const libre = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Hébergement' });
    expect(libre.itemId).toBeNull();
    const r = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Réserve sur l’hébergement', fields: {} });
    await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: r.id });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: r.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Le lien est réunion → objet : rien ne rattache la réserve au point libre « Hébergement ».
    const agenda = (await app.call('meetings.get', { meetingId: m.meeting.id })).agenda;
    expect(agenda.find((p) => p.title === 'Hébergement')!.itemId).toBeNull();
  });
});
