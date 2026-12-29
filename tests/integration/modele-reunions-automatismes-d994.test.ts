/** D-994 et D-995 : un modèle de projet reprend les réunions et les automatismes. Par l'API réelle et le code de l'écran. Dates fixes. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { fitTemplate, nameRoles, openRoles, planFromTemplate, templateFromProject, type ProjectTemplateContent } from '../../src/core/project-templates';
import type { Atomic } from '../../src/renderer/api/atomic';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { createFromTemplate, readTeamCalendar, readTemplateMethod, readTemplateSource } from '../../src/renderer/features/projects/project-templates/project-template-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import { atelier } from '../helpers/sm22-atelier';

let env: TestEnv;
let app: BackendApp;
let call: CopyCall;
let atomic: Atomic<CopyCall>;
let ici: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  ici = (await app.call('projects.create', { name: 'Ici', methodKey: 'builtin.simple' })).id;
  call = app.call.bind(app) as unknown as CopyCall;
  atomic = await lotOf<CopyCall>(app);
});
afterEach(() => env.cleanup());

const PREVENIR: FlowSpec = { typeKey: 'action', when: { kind: 'created' }, only: [], then: [{ kind: 'comment', text: 'À préparer' }, { kind: 'person', field: 'responsable', name: 'Camille Roy' }] };

async function reunion(projectId: string, title: string, date: string, repeat = false) {
  const { meeting } = await app.call('meetings.schedule', { projectId, title, date, modality: 'remote', accessLink: 'https://exemple.fr/salle', hours: { start: '09:00', end: '10:30', timeZone: 'Europe/Paris' } });
  for (const p of (await app.call('meetings.get', { meetingId: meeting.id })).agenda) await app.call('meetings.removeAgendaPoint', { id: p.id });
  await app.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Camille Roy', role: 'Animation', email: 'camille@exemple.fr' });
  await app.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Alex Petit' });
  await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Avancement', durationMin: 20, purpose: 'decide', presenter: 'Alex Petit' });
  await app.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Notes confidentielles' });
  if (repeat) await app.call('meetings.repeat', { meetingId: meeting.id, repeat: { unit: 'week', interval: 1, count: 3 } });
  return meeting.id;
}

/** Une tâche du 3 mars 2031 (un lundi), une série de trois réunions dès le lendemain, un automatisme. */
async function rempli() {
  await app.call('items.create', { projectId: ici, typeKey: 'action', title: 'Préparer', fields: { debut: '2031-03-03', echeance: '2031-03-05', responsable: 'Camille Roy' } });
  await reunion(ici, 'Point de suivi', '2031-03-04', true);
  await app.call('flow.save', { projectId: ici, name: 'Accueillir', spec: PREVENIR });
}
async function modele(projectId = ici, typeKeys = ['action']): Promise<ProjectTemplateContent> {
  const { read } = await readTemplateSource(call, projectId);
  const made = templateFromProject({ ...read!, typeKeys, withSheet: false });
  if (!made.ok) throw new Error(made.message);
  return made.content;
}
async function creer(content: ProjectTemplateContent, people: ReadonlyMap<string, string>, startsOn = '2031-06-16') {
  const { id } = await app.call('projecttemplate.create', { title: 'Type', content });
  const m = (await readTemplateMethod(call, (await app.call('projecttemplate.read', { id })).content))!;
  const planned = planFromTemplate({ content: m.content, def: m.record.definition, startsOn, calendar: await readTeamCalendar(call), people });
  if (!planned.ok) throw new Error(planned.message);
  return { planned, make: (name = 'Neuf') => createFromTemplate(call, { name, method: m.record, planned }, atomic) };
}
const roles = (c: ProjectTemplateContent, names: readonly string[]) => new Map(c.roles.map((r, n) => [r.key, names[n]!]));
const vues = async (projectId: string) => (await app.call('meetings.list', { projectId })).sort((a, b) => a.date!.localeCompare(b.date!));

describe('du projet au modèle, puis au projet neuf', () => {
  it('la série et l’automatisme sont gardés sans nom, sans note, sans lien ni adresse', async () => {
    await rempli();
    const c = await modele();
    expect(c.meetings).toEqual([expect.objectContaining({
      title: 'Point de suivi', day: 1, hours: { start: '09:00', end: '10:30' }, modality: 'remote', repeat: { unit: 'week', interval: 1, count: 3 },
      participants: [{ role: 'r1', function: 'Animation' }, { role: 'r2' }], agenda: [{ title: 'Avancement', durationMin: 20, purpose: 'decide', role: 'r2' }],
    })]);
    expect(c.flows).toEqual([{ name: 'Accueillir', spec: { ...PREVENIR, then: [PREVENIR.then[0], { kind: 'person', field: 'responsable', name: 'r1' }] } }]);
    expect(JSON.stringify(c)).not.toMatch(/Camille|Alex|exemple|confidentiel|2031|Europe/);
  });

  it('le projet neuf a la série à ses jours, avec ses participants et son ordre du jour ; l’automatisme n’a pas agi sur les éléments du modèle', async () => {
    await rempli();
    const c = await modele();
    const done = await (await creer(c, roles(c, ['Sacha Bernard', 'Lou Martin']))).make();
    expect(done).toMatchObject({ complete: true, meetingsDone: 3, flowsDone: 1 });
    const id = done.project!.id;
    const all = await vues(id);
    expect(all.map((m) => [m.item.title, m.date, m.hours?.start])).toEqual([['Point de suivi', '2031-06-17', '09:00'], ['Point de suivi', '2031-06-24', '09:00'], ['Point de suivi', '2031-07-01', '09:00']]);
    for (const m of all) {
      const d = await app.call('meetings.get', { meetingId: m.item.id });
      expect(d.agenda.map((p) => [p.title, p.durationMin, p.purpose, p.presenter])).toEqual([['Avancement', 20, 'decide', 'Lou Martin']]);
      expect(d.participants.map((p) => [p.name, p.role, p.email ?? null])).toEqual([['Sacha Bernard', 'Animation', null], ['Lou Martin', null, null]]);
      expect([d.modality, d.accessLink ?? null, d.generalNotes]).toEqual(['remote', null, '']);
    }
    const [flow] = (await app.call('flow.list', { projectId: id })).flows;
    expect(flow).toMatchObject({ name: 'Accueillir', enabled: true, problem: null });
    expect(flow!.spec!.then[1]).toMatchObject({ name: 'Sacha Bernard' });
    const [tache] = await app.call('items.list', { projectId: id }).then((l) => l.filter((i) => i.typeKey === 'action'));
    expect(await app.call('comment.list', { itemId: tache!.id }).then((x) => x.comments.length)).toBe(0);
    expect((await app.call('flow.list', { projectId: id })).runs).toEqual([]);
  });

  it('une réunion annulée reste là-bas ; un automatisme arrêté le reste ; une seule personne pour deux rôles, un seul participant', async () => {
    const annulee = await reunion(ici, 'Annulée', '2031-03-05');
    const m = await app.call('items.get', { id: annulee });
    const arret = (await app.call('projects.get', { id: ici })).method.definition.workflows.flatMap((w) => w.states).find((s) => s.category === 'cancelled')!;
    await app.call('items.transition', { id: annulee, rev: m.rev, to: arret.key, comment: 'Reportée' } as never);
    await reunion(ici, 'Tenue', '2031-03-06');
    await app.call('flow.save', { projectId: ici, name: 'Arrêté', spec: { ...PREVENIR, then: [PREVENIR.then[0]!] }, enabled: false });
    const c = await modele();
    // Sans élément daté, la première réunion est « Jour 1 ».
    expect(c.meetings!.map((x) => [x.title, x.day, x.repeat])).toEqual([['Tenue', 0, undefined]]);
    const done = await (await creer(c, roles(c, ['Sacha Bernard', 'Sacha Bernard']))).make();
    const [tenue] = await vues(done.project!.id);
    expect((await app.call('meetings.get', { meetingId: tenue!.item.id })).participants.map((p) => p.name)).toEqual(['Sacha Bernard']);
    expect((await app.call('flow.list', { projectId: done.project!.id })).flows.map((f) => f.enabled)).toEqual([false]);
  });

  it('une réunion que la méthode crée d’office n’est pas créée deux fois', async () => {
    const def = atelier('user.modele_office') as MethodDefinition;
    const lancement = def.expectedMeetings!.find((x) => x.id === 'reu_lancement')!;
    lancement.phase = def.phases[0]!.key;
    lancement.autoCreate = { when: 'start', after: 7 };
    await app.call('methods.importDefinition', { definition: def });
    const fields = { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' };
    const { id } = await app.call('projects.create', { name: 'Office', methodKey: def.key, fields });
    await app.call('phases.createExpected', { projectId: id });
    const [office] = await vues(id);
    await app.call('meetings.addAgendaPoint', { meetingId: office!.item.id, title: 'Tour de table' });
    const c = await modele(id, []);
    expect(c.meetings![0]).toMatchObject({ methodElement: 'reu_lancement' });
    const done = await (await creer({ ...c, projectFields: fields }, new Map())).make();
    const all = await vues(done.project!.id);
    expect(all).toHaveLength(1);
    expect(all[0]!.item.methodElement).toBe('reu_lancement');
    expect((await app.call('meetings.get', { meetingId: all[0]!.item.id })).agenda.map((p) => p.title)).toContain('Tour de table');
  });

  it('un échec au dernier automatisme annule tout le projet', async () => {
    await rempli();
    const c = await modele();
    const { planned } = await creer(c, roles(c, ['Sacha Bernard', 'Lou Martin']));
    const before = (await app.call('projects.list', {})).length;
    const m = (await readTemplateMethod(call, c))!;
    const rate = { ...planned, flows: planned.flows.map((f) => ({ ...f, spec: { ...f.spec, typeKey: 'inconnu' } })) };
    const done = await createFromTemplate(call, { name: 'Raté', method: m.record, planned: rate }, atomic);
    expect(done).toMatchObject({ project: null, complete: false, failure: { stage: 'flows' } });
    expect(await app.call('projects.list', {})).toHaveLength(before);
  });
});

describe('rôles et méthode', () => {
  it('un automatisme dont le rôle est vide empêche la création et le dit ; un profil à pourvoir le lève', async () => {
    await rempli();
    const c = await modele();
    const { planned } = await creer(c, new Map());
    expect(planned.obstacles).toEqual([{ title: 'Accueillir', message: 'Cet automatisme nomme une personne.', roles: ['r1'] }]);
    const open = openRoles(c, new Map(), []);
    expect(open.profiles).toHaveLength(2);
    expect((await creer(c, open.people)).planned.obstacles).toEqual([]);
  });

  it('un rôle laissé sans nom sort des réunions, et retire l’automatisme qui le nommait', async () => {
    await rempli();
    const c = nameRoles(await modele(), new Map([['r1', '']]));
    expect(c.meetings![0]!.participants).toEqual([{ role: 'r2' }]);
    expect(c.flows).toBeUndefined();
    // Deux rôles du même nom n'en font qu'un, participant une seule fois.
    expect(nameRoles(await modele(), new Map([['r1', 'Équipe'], ['r2', 'équipe']])).meetings![0]!.participants).toEqual([{ role: 'r1', function: 'Animation' }]);
  });

  it('une méthode qui a changé : ce qui n’a plus sa place est compté, le reste suit', async () => {
    await rempli();
    const c = await modele();
    const def = structuredClone((await app.call('projects.get', { id: ici })).method.definition);
    const sansChamp = structuredClone(def);
    const action = sansChamp.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.filter((f) => f.key !== 'responsable');
    expect(fitTemplate(c, sansChamp).lost.flows).toEqual(['Accueillir']);
    const sansReunion = structuredClone(def);
    sansReunion.objectTypes = sansReunion.objectTypes.filter((t) => !t.traits.includes('meeting'));
    const fitted = fitTemplate(c, sansReunion);
    expect(fitted.lost.meetings).toEqual(['Point de suivi']);
    expect(fitted.content.meetings).toBeUndefined();
  });
});
