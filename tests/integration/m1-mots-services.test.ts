/**
 * M1-MOTS-MOTEUR — les messages des services du noyau (transition d'un élément, propositions) disent « élément » et
 * « étapes ». Preuve : intégration (API réelle, SQLite temporaire). Seul le texte change : codes d'erreur et détails inchangés.
 * Aucune phrase ne cite le titre ni une valeur de l'élément visé (leçon 1 de D-60 (14)) : un titre secret ne s'y retrouve jamais.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

const definition = (): MethodDefinition => ({
  format: 'project-os/method',
  formatVersion: 1,
  key: 'test.m1_mots',
  version: '1.0.0',
  name: 'Mots du moteur',
  description: '',
  projectFields: [],
  objectTypes: [
    { key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], fields: [{ key: 'responsable', label: 'Responsable', type: 'text' }], workflow: 'suivi' },
    { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: [], fields: [] },
  ],
  workflows: [
    {
      key: 'suivi',
      label: 'Suivi',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'termine', label: 'Terminé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [{ from: ['a_faire'], to: 'termine' }],
    },
  ],
  phases: [],
  views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action', 'note'] }],
});

const src = { sourceKind: 'extension', sourceExcerpt: 'Extension « essai » 1.0.0' };
const MOTS = /\b(workflows?|objets?)\b/i;
const SECRET = 'Titre-secret-M1';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: definition() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'test.m1_mots' })).id;
});
afterEach(() => env.cleanup());

/** Message et code d'un refus ; le test échoue si l'appel réussit. */
async function refus(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    const err = e as { code: string; message: string };
    expect(err.message).not.toMatch(MOTS);
    expect(err.message).not.toContain(SECRET);
    return err;
  }
  throw new Error('Un refus était attendu.');
}

describe('items.transition : type sans étapes', () => {
  it('TRANSITION_BLOCKED, « Le type « Note » n’a pas de statuts. »', async () => {
    const note = await app.call('items.create', { projectId, typeKey: 'note', title: SECRET });
    const err = await refus(app.call('items.transition', { id: note.id, rev: note.rev, to: 'termine' }));
    expect(err).toMatchObject({ code: 'TRANSITION_BLOCKED', message: 'Le type « Note » n’a pas de statuts.' });
  });

  it('raison de refus du moteur : « L’élément est déjà au statut … »', async () => {
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: SECRET });
    const err = await refus(app.call('items.transition', { id: action.id, rev: action.rev, to: 'a_faire' }));
    expect(err).toMatchObject({ code: 'TRANSITION_BLOCKED', message: 'L’élément est déjà au statut « À faire ».' });
  });
});

describe('proposals.create / accept : messages', () => {
  it('transition proposée sur un type sans étapes', async () => {
    const note = await app.call('items.create', { projectId, typeKey: 'note', title: SECRET });
    const err = await refus(app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: note.id, baseRev: note.rev, to: 'termine' }));
    expect(err).toMatchObject({ code: 'VALIDATION', message: 'Le type « Note » n’a pas de statuts.' });
  });

  it('transition non déclarée dans les statuts du type', async () => {
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: SECRET });
    const err = await refus(app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: action.id, baseRev: action.rev, to: 'abandonne' }));
    expect(err).toMatchObject({ code: 'VALIDATION', message: 'Aucune transition de « a_faire » vers « abandonne » dans les statuts du type « Action ».' });
  });

  it('modification qui ne change rien', async () => {
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: SECRET });
    const err = await refus(app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: action.id, baseRev: action.rev, payload: { title: SECRET } }));
    expect(err).toMatchObject({ code: 'VALIDATION', message: 'La proposition ne change rien à l’élément.' });
  });

  it('élément d’un autre projet, supprimé, modifié depuis sa lecture', async () => {
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: SECRET });
    const other = (await app.call('projects.create', { name: 'Autre', methodKey: 'test.m1_mots' })).id;
    expect(await refus(app.call('proposals.create', { projectId: other, ...src, kind: 'update', itemId: action.id, baseRev: action.rev, payload: { title: 'X' } }))).toMatchObject({
      code: 'VALIDATION',
      message: 'L’élément visé doit appartenir au projet.',
    });
    expect(await refus(app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: action.id, baseRev: action.rev + 1, payload: { title: 'X' } }))).toMatchObject({
      code: 'CONFLICT',
      message: 'L’élément a été modifié depuis sa lecture : relisez-le avant de proposer.',
    });
    const deleted = await app.call('items.delete', { id: action.id, rev: action.rev });
    expect(await refus(app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: action.id, baseRev: deleted.rev, payload: { title: 'X' } }))).toMatchObject({
      code: 'VALIDATION',
      message: 'L’élément visé est supprimé.',
    });
  });

  it('proposition périmée : acceptation refusée, rien d’écrasé', async () => {
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: SECRET });
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: action.id, baseRev: action.rev, payload: { title: 'Nouveau titre' } });
    await app.call('items.update', { id: action.id, rev: action.rev, title: 'Changé ailleurs' });
    const err = await refus(app.call('proposals.accept', { id: p.id }));
    expect(err).toMatchObject({
      code: 'CONFLICT',
      message: 'Proposition périmée : ce qu’elle change a été modifié depuis, ou l’élément a été supprimé. Rien n’a été modifié ; rejetez-la ou demandez une nouvelle proposition.',
    });
    expect((await app.call('items.get', { id: action.id })).title).toBe('Changé ailleurs');
  });
});

describe('phases : exception justifiée à la place de « dérogation » (étape 5)', () => {
  const MOT = /dérogation|déroger/i;
  it('refus d’une validation, motif, prérequis remplis : textes exacts, codes inchangés', async () => {
    const p = await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' });
    const rev = async () => (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: SECRET, phase: 'realisation' });
    const actuel = await rev();
    const sans = await refusSansMot(app.call('phases.decide', { projectId: p.id, rev: actuel, phaseKey: 'cadrage', kind: 'approved' }), MOT);
    expect(sans).toMatchObject({ code: 'VALIDATION', message: 'Des prérequis ne sont pas remplis : complétez-les ou décidez un passage par exception justifiée.' });
    const sansMotif = await refusSansMot(app.call('phases.decide', { projectId: p.id, rev: actuel, phaseKey: 'cadrage', kind: 'derogation' }), MOT);
    expect(sansMotif).toMatchObject({ code: 'VALIDATION', message: 'Le motif de l’exception justifiée est obligatoire.' });
    // Résumé stocké de l'événement : seul le mot change (« passage par exception justifiée »), aucune donnée de plus.
    const o = await app.call('phases.decide', { projectId: p.id, rev: actuel, phaseKey: 'cadrage', kind: 'derogation', comment: 'Calendrier imposé' });
    expect(o.current).toBe('realisation');
    const [ev] = await app.call('history.list', { projectId: p.id, limit: 1 });
    expect(ev!.data).toMatchObject({ kind: 'derogation' });
    const resume = String((ev!.data as { summary: string }).summary);
    expect(resume).toMatch(/^Jalon « .+ » : passage par exception justifiée — « Calendrier imposé »$/);
    expect(resume).not.toMatch(MOT);
    expect(resume).not.toContain(SECRET);
  });
});

async function refusSansMot(p: Promise<unknown>, mot: RegExp) {
  try {
    await p;
  } catch (e) {
    const err = e as { code: string; message: string };
    expect(err.message).not.toMatch(mot);
    expect(err.message).not.toContain(SECRET);
    return err;
  }
  throw new Error('Un refus était attendu.');
}
