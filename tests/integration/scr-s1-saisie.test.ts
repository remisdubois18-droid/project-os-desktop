/**
 * SCR-S1 (UC-30, UC-32) : saisie rapide d'un objet en séance. Mêmes appels que `QuickObjectDialog`
 * (`items.create` puis `meetings.addAgendaPoint { itemId }`), puis brouillon du compte rendu.
 * « Réserve » et « acteur » sont ici du contenu de méthode d'essai, pas une règle du noyau.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MeetingsConfig } from '../../src/core/contracts/api/meetings';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

async function projectWith(meetings: MeetingsConfig): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.saisie', name: 'Saisie' });
  const def = structuredClone(draft.definition) as MethodDefinition & { modules?: Record<string, unknown> };
  def.objectTypes.push({
    key: 'reserve',
    label: 'Réserve',
    pluralLabel: 'Réserves',
    refPrefix: 'RS',
    traits: [],
    workflow: 'reserve',
    fields: [{ key: 'acteur', label: 'Acteur', type: 'enum', options: [{ key: 'demandeur', label: 'Demandeur' }, { key: 'sponsor', label: 'Sponsor' }] }],
  });
  def.workflows.push({
    key: 'reserve',
    label: 'Cycle des réserves',
    initial: 'ouverte',
    states: [
      { key: 'ouverte', label: 'Ouverte', category: 'active' },
      { key: 'levee', label: 'Levée', category: 'done' },
    ],
  });
  def.modules = { ...(def.modules ?? {}), meetings };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return (await app.call('projects.create', { name: 'P', methodKey: 'org.saisie' })).id;
}

const SEANCE: MeetingsConfig = {
  meetingTypes: [
    {
      key: 'seance',
      label: 'Séance',
      sections: [
        { key: 'agenda', kind: 'agenda', title: 'Ordre du jour' },
        { key: 'reserves', kind: 'items', title: 'Réserves', items: { typeKey: 'reserve' } },
      ],
    },
  ],
};

describe('saisie rapide d’un objet en séance (M1)', () => {
  it('une réserve saisie en séance devient un point de l’ordre du jour et figure au brouillon', async () => {
    const projectId = await projectWith(SEANCE);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 1', date: '2026-10-10', meetingType: 'seance' });
    const meetingId = m.meeting.id;
    const point = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Hébergement' });

    // Ce que fait le formulaire : création de l'objet, puis inscription à l'ordre du jour.
    const reserve = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Hébergement non validé', fields: { acteur: 'sponsor' } });
    const added = await app.call('meetings.addAgendaPoint', { meetingId, itemId: reserve.id });

    const detail = await app.call('meetings.get', { meetingId });
    expect(detail.agenda.map((p) => p.id)).toEqual([point.id, added.id]);
    expect(added.itemId).toBe(reserve.id);
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    expect(draft.sections.find((s) => s.key === 'reserves')!.body).toContain(`${reserve.ref} Hébergement non validé`);
  });

  it('un même objet ne peut être inscrit deux fois à l’ordre du jour (le formulaire ne recrée pas l’objet au réessai)', async () => {
    const projectId = await projectWith(SEANCE);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 2', date: '2026-10-10', meetingType: 'seance' });
    const reserve = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Une seule fois', fields: {} });
    await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: reserve.id });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: reserve.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('M2 : l’acteur, liste de valeurs, s’affiche avec son libellé grâce à l’option `fields` ; la réserve levée sort de la section', async () => {
    const projectId = await projectWith({
      meetingTypes: [
        {
          key: 'seance',
          label: 'Séance',
          sections: [
            { key: 'agenda', kind: 'agenda', title: 'Ordre du jour' },
            { key: 'reserves', kind: 'items', title: 'Réserves ouvertes', items: { typeKey: 'reserve', states: ['ouverte'], fields: ['acteur'] } },
          ],
        },
      ],
    });
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 3', date: '2026-10-10', meetingType: 'seance' });
    const meetingId = m.meeting.id;
    const reserve = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Hébergement non validé', fields: { acteur: 'sponsor' } });
    await app.call('meetings.addAgendaPoint', { meetingId, itemId: reserve.id });

    const draft = await app.call('meetings.generateMinutes', { meetingId });
    expect(draft.sections.find((s) => s.key === 'reserves')!.body).toBe(`- ${reserve.ref} Hébergement non validé (Acteur : Sponsor) — état : Ouverte`);

    await app.call('items.transition', { id: reserve.id, rev: reserve.rev, to: 'levee' });
    expect((await app.call('meetings.generateMinutes', { meetingId })).sections.find((s) => s.key === 'reserves')!.body).toBe('Aucun élément.');
  });
});
