/**
 * Une personne à chaque endroit où une personne se choisit ou s'écrit seule dans son champ, par l'API réelle. `name(place, moment)` donne le nom
 * à poser : `avant`, puis remplacé par `apres` quand l'endroit se modifie. L'inventaire des noms et l'export sans noms s'en servent.
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { DEFAULT_DISPLAY } from '../../src/core/domain/board-display';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { fromTemplate } from '../../src/core/surveys';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

export type Moment = 'avant' | 'apres';
export type NameOf = (place: string, moment: Moment) => string;

const KEY = 'exemple.noms';
const def = (): MethodDefinition => {
  const base = withRecommendedDocuments(pilotageSimpleMethod());
  return {
    ...base,
    key: KEY,
    projectFields: [...base.projectFields, { key: 'chef', label: 'Chef', type: 'person' }],
    projectRoles: [...(base.projectRoles ?? []), { key: 'sponsor', label: 'Sponsor' }],
    objectTypes: base.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'equipe', label: 'Équipe', type: 'people' }] } : t)),
  } as MethodDefinition;
};

/** Rend le projet et les endroits remplis. */
export async function nameEverywhere(app: BackendApp, name: NameOf): Promise<{ projectId: string; itemId: string }> {
  const both = async (place: string, set: (who: string, moment: Moment) => Promise<unknown>) => {
    for (const moment of ['avant', 'apres'] as const) await set(name(place, moment), moment);
  };
  const method = def();
  await app.call('methods.importDefinition', { definition: method });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: KEY, fields: { chef: name('information du projet', 'avant') } });
  const projectId = project.id;
  await app.call('projects.update', { id: projectId, rev: project.rev, fields: { chef: name('information du projet', 'apres') } });
  const item = await app.call('items.create', {
    projectId,
    typeKey: 'action',
    title: 'Relire',
    fields: { responsable: name('responsable', 'avant'), equipe: [name('équipe', 'avant')], charge: 4, debut: '2031-02-03', echeance: '2031-02-07' },
  });
  const itemId = item.id;
  await app.call('items.update', { id: itemId, rev: item.rev, fields: { responsable: name('responsable', 'apres'), equipe: [name('équipe', 'apres')] } });
  const personId = async (who: string) => (await app.call('people.list')).people.find((p) => p.name === who)?.id ?? (await app.call('people.add', { name: who })).people.find((p) => p.name === who)!.id;

  await both('rôle', (person) => app.call('phases.assignRole', { projectId, roleKey: 'sponsor', person }));
  await app.call('checklist.add', { itemId, text: 'Vérifier' });
  const box = app.requireSession().db.get<{ id: string }>('SELECT id FROM checklist_items')!.id;
  await both('case à cocher', (who) => app.call('checklist.setDetails', { id: box, assignee: who, dueOn: null }));

  const { id: sheetId } = await app.call('runsheet.create', { projectId, title: 'Bascule', startAt: '2031-02-03T20:00:00.000Z' });
  const stepValues = (assignee: string) => ({ title: 'Couper les accès', assignee, offsetMin: 0, durationMin: 10 });
  const planned = (await app.call('runsheet.addStep', { id: sheetId, track: 'main', kind: 'step', ...stepValues(name('étape de déroulé', 'avant')) })).steps[0]!;
  await app.call('runsheet.updateStep', { id: sheetId, stepId: planned.id, rev: planned.rev, ...stepValues(name('étape de déroulé', 'apres')) });

  /* Tableau : modèle de carte, affichage gardé, bouton ; automatisme. */
  const viewKey = method.views.find((v) => v.kind === 'kanban')!.key;
  await both('modèle de carte', (who) => app.call('board.saveTemplate', { projectId, typeKey: 'action', title: `Modèle ${who}`.slice(0, 9), fields: { responsable: who, equipe: [who] }, labelNames: [], entries: [] }));
  let viewId: string | undefined;
  await both('affichage du tableau', async (who) => {
    const filter = { text: '', labelIds: [], noLabel: false, people: [who], noPerson: false, due: [], done: 'all' as const, mine: false, rules: { match: 'all' as const, groups: [{ match: 'all' as const, rules: [{ field: 'responsable', op: 'any' as const, values: [], people: [who] }] }] } };
    viewId = (await app.call('board.saveView', { projectId, viewKey, ...(viewId ? { id: viewId } : {}), name: 'Gardé', config: { display: DEFAULT_DISPLAY, filter } })).id;
  });
  let buttonId: string | undefined;
  await both('bouton', async (who) => {
    const spec = { target: { kind: 'card' }, steps: [{ kind: 'assignee', who: 'person', name: who }] };
    buttonId = (await app.call('automation.saveButton', { projectId, viewKey, scope: 'card', title: 'Confier', spec: spec as never, ...(buttonId ? { id: buttonId } : {}) })).buttons[0]!.id;
  });
  let flow: { id: string; rev: number } | undefined;
  await both('automatisme', async (who) => {
    const spec = {
      typeKey: 'action',
      when: { kind: 'created' as const },
      only: [{ kind: 'person' as const, is: true, field: 'responsable', name: who }],
      then: [{ kind: 'person' as const, field: 'responsable', name: who }],
    };
    flow = (await app.call('flow.save', { projectId, name: 'Suite', spec, enabled: false, ...(flow ? { id: flow.id, rev: flow.rev } : {}) })).flows[0]!;
  });
  await both('recherche', (who) =>
    app.call('ui.setPreferences', { scope: 'searches', data: { format: 'project-os/ui-searches', version: 1, searches: [{ id: '0b0e7f6e-3f0b-4d6c-9a51-6a4f3c0d1e01', name: 'Gardée', query: '', sort: 'relevance', person: { kind: 'named', name: who } }] } as never }),
  );
  await both('vue de liste', (who) => {
    const filter = { text: '', labelIds: [], noLabel: false, people: [who], noPerson: false, due: [], done: 'all', mine: false, rules: { match: 'all', groups: [{ match: 'all', rules: [{ field: 'person', op: 'any', values: [], people: [who] }] }] } };
    const saved = [{ name: 'Gardée', display: { columns: null, groupBy: 'none', sort: { key: 'due', dir: 1 }, hideClosed: false, filter } }];
    return app.call('ui.setPreferences', { scope: 'lists:all-tasks', data: { format: 'project-os/ui-lists', version: 1, projectId: 'all-tasks', lists: { list: { current: null, saved } } } as never });
  });

  /* Réunion à venir. */
  const { meeting } = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2031-02-03' });
  await both('participant', async (who) => {
    const { participants } = await app.call('meetings.get', { meetingId: meeting.id });
    for (const p of participants) await app.call('meetings.removeParticipant', { id: p.id });
    await app.call('meetings.addParticipant', { meetingId: meeting.id, name: who });
  });
  await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget', presenter: name('intervenant', 'avant') });
  const point = (await app.call('meetings.get', { meetingId: meeting.id })).agenda[0]!;
  await app.call('meetings.updateAgendaPoint', { id: point.id, presenter: name('intervenant', 'apres') });

  /* Portefeuille. */
  let program: { id: string } | undefined;
  await both('programme', async (who, moment) => {
    program = await app.call('portfolio.saveProgram', { ...(program ? { id: program.id } : {}), name: 'Relation clients', owner: who, sponsor: name('commanditaire du programme', moment) } as never);
  });
  let goal: { id: string; rev: number } | undefined;
  await both('objectif', async (who) => {
    goal = await app.call('portfolio.saveGoal', {
      ...(goal ? { id: goal.id, rev: goal.rev } : {}),
      programId: program!.id,
      title: 'Dossiers en ligne',
      owner: who,
      kind: 'number',
      unit: '%',
      start: 20,
      target: 80,
      startsOn: '2031-01-01',
      dueOn: '2031-12-31',
      projectIds: [],
    });
  });
  const asked = (moment: Moment) => ({ owner: name('demande', moment), requester: name('demandeur', moment), sponsor: name('commanditaire de la demande', moment) });
  const request = await app.call('portfolio.createRequest', { title: 'Portail', ...asked('avant') });
  await app.call('portfolio.updateRequest', { id: request.id, rev: request.rev, ...asked('apres') });

  /* Visa attendu. */
  const doc = await app.call('documents.createPage', { projectId, typeKey: typesWithTrait(method, 'document')[0]!.key, title: 'Cadrage' });
  const [version] = (await app.call('documents.saveNativeVersion', { documentId: doc.item.id, baseVersion: 1, blocks: [{ kind: 'text', text: 'Version 2' }] })).versions;
  await app.call('docReview.open', { documentId: doc.item.id, versionId: version!.id, version: version!.version, reviewers: [{ accountId: null, name: name('visa', 'apres') }] });

  /* Personnes : taux, capacité, affectation, temps passés, jours de travail. */
  const rated = await personId(name('taux', 'apres'));
  await app.call('resources.setRate', { personId: rated, amount: 400, currency: '€', unit: 'j' });
  await app.call('resources.setCapacity', { personId: rated, unit: 'j', period: 'week', capacity: 4 });
  await app.call('resources.assign', { projectId, itemId, parts: [{ personId: await personId(name('affectation', 'apres')), percent: 100 }] });
  await app.call('timesheets.setFor', { projectId, personId: await personId(name('temps passé', 'apres')), entries: [{ itemId, day: '2026-11-16', quantity: 2 }] });
  await app.call('workcal.setPerson', { account: null, name: name('jours de travail', 'apres'), rhythms: [], off: [{ from: '2031-02-04', to: '2031-02-05', part: 'day' }], worked: [] });

  /* Arbitrage : la simulation de charge nomme la personne visée et celle qui reprend la tâche. */
  const borne = await app.call('items.create', { projectId, typeKey: 'action', title: 'Chiffrer', fields: { responsable: name('arbitrage', 'avant'), charge: 4, debut: '2031-02-03', echeance: '2031-02-07' } });
  await app.call('portfolio.recordArbitration', {
    title: 'Priorités',
    decidedOn: '2031-01-15',
    decision: 'Reprise de la tâche',
    projects: [{ projectId }],
    workload: {
      period: 'week',
      scenario: { resource: name('arbitrage', 'avant'), unit: 'j', options: [{ changes: [{ kind: 'reassign', itemId: borne.id, to: name('arbitrage', 'apres') }] }] },
    },
  });
  await app.call('items.update', { id: borne.id, rev: borne.rev, fields: { responsable: null } });

  /* Avis automatiques d'un canal (D-1350) : un responsable posé puis retiré, pas encore annoncé. Rien ne part : aucun envoi n'est lancé ici. */
  const channel = await app.call('connectors.channelCreate', { projectId, label: 'Avis', tool: 'webhook', address: 'https://avis.exemple.test/essai' });
  const spec = { types: ['action'], events: ['assignee' as const] };
  const { fingerprint } = await app.call('connectors.channelAutoPreview', { id: channel.id, spec });
  for (const [first, then] of [[name('avis automatique', 'apres'), null], [null, name('avis automatique', 'apres')]] as const) {
    const told = await app.call('items.create', { projectId, typeKey: 'action', title: 'Prévenir', fields: first ? { responsable: first } : {} });
    if (first) await app.call('connectors.channelAutoStart', { id: channel.id, spec, fingerprint, consent: true });
    await app.call('items.update', { id: told.id, rev: told.rev, fields: { responsable: then } });
  }

  /* Proposition, sondage nominatif, collecte d'une transcription. */
  await app.call('proposals.create', { projectId, sourceKind: 'meeting', sourceExcerpt: 'Point 1', targetTypeKey: 'action', payload: { title: 'Chiffrer la suite', fields: { responsable: name('proposition', 'apres') } } });
  const survey = await app.call('survey.create', { projectId, mode: 'named', questionnaire: fromTemplate('satisfaction') });
  const open = await app.call('survey.open', { id: survey.id, rev: survey.rev });
  await app.call('survey.answer', { surveyId: open.id, respondentName: name('sondage', 'apres'), answers: { note: 4, duree: true } });
  return { projectId, itemId };
}
