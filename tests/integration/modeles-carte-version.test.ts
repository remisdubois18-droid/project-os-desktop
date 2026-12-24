/**
 * Modèles de carte après un changement de version de la méthode (studio-4, UC-14, UC-16), sur l'API réelle : la carte est créée avec les
 * valeurs que son type accepte encore, la personne lit ce qui n'a pas été repris, et un refus dit toutes ses raisons. Trois chemins : à la
 * main, carte qui se répète, bouton.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { newId } from '../../src/core/domain/ids';
import { runDone } from '../../src/renderer/features/projects/views/automation-messages';
import { incomplete } from '../../src/renderer/features/projects/views/automation-repeat-messages';
import { runOpening } from '../../src/renderer/features/projects/views/automation-open';
import { readButtonContext, runButton } from '../../src/renderer/features/projects/views/automation-run';
import { runTemplateCard } from '../../src/renderer/features/projects/views/card-copy-run';
import { fromTemplateSentences } from '../../src/renderer/features/projects/views/kanban-template-messages';
import { testEnv, type TestEnv } from '../helpers/backend';
import { callOf, DAYS } from './t11-exec-montage';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const KEY = 'org.chantier';
const VIEW = 'kanban';
const TODAY = '2026-03-10';
const champs = (def: MethodDefinition): FieldDef[] => def.objectTypes.find((t) => t.key === 'action')!.fields;
const sans = (def: MethodDefinition, key: string, option: string): void => {
  const f = champs(def).find((x) => x.key === key)!;
  f.options = f.options!.filter((o) => o.key !== option);
};

async function publier(app: BackendApp, edit: (def: MethodDefinition) => void, from?: string): Promise<string> {
  const draft = await app.call('methods.createDraft', from ? { from: { key: KEY, version: from } } : { from: { key: 'builtin.simple', version: '1.6.0' }, key: KEY, name: 'Chantier type' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  edit(def);
  await app.call('methods.updateDraft', { key: KEY, version: draft.version, definition: def });
  await app.call('methods.publish', { key: KEY, version: draft.version });
  return draft.version;
}

/** Le projet a un modèle « Contrôle » rempli en 1.0.0 ; « Note », l'option « Haute », un thème et une famille sont retirés en 1.1.0. */
async function setup(edit: (def: MethodDefinition) => void = () => undefined) {
  env = testEnv();
  const app = env.makeApp({ clock: () => new Date(`${TODAY}T09:00:00`) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const v1 = await publier(app, (def) => {
    champs(def).push(
      { key: 'note', label: 'Note', type: 'text' },
      { key: 'themes', label: 'Thèmes', type: 'multienum', options: [{ key: 'sol', label: 'Sol' }, { key: 'mur', label: 'Mur' }] },
      { key: 'famille', label: 'Famille', type: 'enum', options: [{ key: 'gros', label: 'Gros œuvre' }, { key: 'fin', label: 'Finition' }] },
      { key: 'metier', label: 'Métier', type: 'enum', optionsFrom: 'famille', options: [{ key: 'macon', label: 'Maçon', parents: ['gros'] }, { key: 'peintre', label: 'Peintre', parents: ['fin'] }] },
      { key: 'reste', label: 'Reste', type: 'number' },
    );
  });
  const projectId = (await app.call('projects.create', { name: 'Chantier A', methodKey: KEY })).id;
  const fields = { note: 'Voir le plan', description: 'Contrôler', priorite: 'haute', themes: ['sol', 'mur'], famille: 'gros', metier: 'macon', reste: 3 };
  const { id: templateId } = await app.call('board.saveTemplate', { projectId, typeKey: 'action', title: 'Contrôle', fields, labelNames: [], entries: [] });
  const column = (await app.call('board.get', { projectId, viewKey: VIEW })).columns[0]!.id;
  const repeats = (await app.call('automation.saveRepeat', { projectId, viewKey: VIEW, templateId, column, unit: 'day', every: 1, firstOn: TODAY, dueOffset: null })).cardRepeats;
  const spec: ButtonSpec = { target: { kind: 'new', template: templateId, column }, steps: [] };
  const button = (await app.call('automation.saveButton', { projectId, viewKey: VIEW, scope: 'board', title: 'Contrôler', spec: spec as never })).buttons[0]!;
  const v2 = await publier(app, (def) => {
    const type = def.objectTypes.find((t) => t.key === 'action')!;
    type.fields = type.fields.filter((f) => f.key !== 'note');
    // Deux façons de retirer une option : plus proposée à la saisie, ou absente de la méthode.
    type.fields.find((f) => f.key === 'priorite')!.options!.find((o) => o.key === 'haute')!.retired = true;
    sans(def, 'themes', 'mur');
    sans(def, 'famille', 'gros');
    type.fields.find((f) => f.key === 'metier')!.options!.shift();
    type.fields.find((f) => f.key === 'metier')!.options!.push({ key: 'macon', label: 'Maçon', parents: ['fin'] });
    type.fields.find((f) => f.key === 'reste')!.formula = { op: 'add', args: [{ value: 1 }, { value: 1 }] };
    edit(def);
  }, v1);
  const { project } = await app.call('projects.get', { id: projectId });
  await app.call('projects.migrate', { id: projectId, rev: project.rev, toVersion: v2, acceptDataLoss: true });
  const ctx = async () => readButtonContext(callOf(app), { projectId, viewKey: VIEW, def: (await app.call('projects.get', { id: projectId })).method.definition, me: 'Camille', dueDays: DAYS });
  return {
    app,
    projectId,
    column,
    modele: async () => (await app.call('board.getTemplates', { projectId })).templates[0]!,
    cartes: () => app.call('items.list', { projectId }),
    ouvrir: async () => runOpening(callOf(app), { ctx: await ctx(), repeats, today: TODAY, station: 'poste' }),
    appuyer: async () => runButton(callOf(app), await ctx(), { buttonId: button.id, scope: 'board', spec, pressedId: null, today: TODAY, station: 'poste', pressId: newId() }),
  };
}
const NOMS = '« Note », « Priorité », « Thèmes » (en partie), « Famille », « Métier », « Reste »';
/** Ce qui reste du modèle : la valeur par défaut de « Priorité » reprend sa place, « Reste » se calcule. */
const REPRIS = { description: 'Contrôler', priorite: 'normale', themes: ['sol'], reste: 2 };

describe('studio-4 : la carte garde ce que son type accepte encore, et dit le reste', () => {
  it('à la main', async () => {
    const t = await setup();
    const m = await t.modele();
    const r = await runTemplateCard(callOf(t.app), t.projectId, m, 'Contrôle du lundi', { viewKey: VIEW, columnId: t.column });
    expect(r.failures).toEqual([]);
    expect(r.item!.fields).toEqual(REPRIS);
    expect(fromTemplateSentences(r, { rolledBack: false, column: 'À faire', hidden: false })).toEqual({ created: true, sentences: ['Carte créée : A-1.', `Ces champs du modèle n’ont pas été repris, car la méthode a changé : ${NOMS}.`] });
  });

  it('carte qui se répète : créée, le bandeau dit ce qui manque', async () => {
    const t = await setup();
    const r = await t.ouvrir();
    expect(r.failures).toEqual([]);
    expect(r.created[0]!.item.fields).toEqual(REPRIS);
    expect(incomplete('Contrôle', r.created[0]!.incomplete!)).toBe(`La carte « Contrôle » a été créée mais incomplète : champs non repris, car la méthode a changé : ${NOMS}`);
  });

  it('bouton : créée, la phrase dit ce qui manque', async () => {
    const t = await setup();
    const r = await t.appuyer();
    expect(r.failures).toEqual([]);
    expect((await t.cartes()).map((i) => i.fields)).toEqual([REPRIS]);
    expect(runDone('Contrôler', r)).toBe(`Contrôler : 1 carte créée. Ces champs du modèle n’ont pas été repris, car la méthode a changé : ${NOMS}.`);
  });

  it('le modèle gardé ne change pas : revenu à l’ancienne version, il se reprend en entier', async () => {
    const t = await setup();
    expect((await t.modele()).leftFields).toHaveLength(6);
    const [migration] = await t.app.call('projects.migrations', { id: t.projectId });
    const { project } = await t.app.call('projects.get', { id: t.projectId });
    await t.app.call('projects.revertMigration', { id: t.projectId, rev: project.rev, migrationId: migration!.id });
    const m = await t.modele();
    expect(m.leftFields).toBeUndefined();
    expect(m.fields).toMatchObject({ note: 'Voir le plan', priorite: 'haute', themes: ['sol', 'mur'], metier: 'macon' });
  });
});

describe('studio-4 : un refus qui demeure dit ses raisons', () => {
  const exige = (def: MethodDefinition): void => void champs(def).push({ key: 'lieu', label: 'Lieu', type: 'text', required: true }, { key: 'lot', label: 'Lot', type: 'text', required: true });
  const RAISONS = /« Lieu ».*« Lot »/;

  it('à la main, à l’ouverture et par un bouton : les deux champs à remplir sont nommés, rien n’est créé', async () => {
    const t = await setup(exige);
    const r = await runTemplateCard(callOf(t.app), t.projectId, await t.modele(), 'Contrôle du lundi', { viewKey: VIEW, columnId: t.column });
    const said = fromTemplateSentences(r, { rolledBack: false, column: 'À faire', hidden: false });
    expect(said.created).toBe(false);
    expect(said.sentences).toEqual([expect.stringMatching(RAISONS)]);
    expect((await t.ouvrir()).failures.map((f) => f.message)).toEqual([expect.stringMatching(RAISONS)]);
    expect(runDone('Contrôler', await t.appuyer())).toMatch(RAISONS);
    expect(await t.cartes()).toEqual([]);
  });
});
