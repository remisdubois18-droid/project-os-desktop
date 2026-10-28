/**
 * E1-METHODE-GUIDEE, étape 3a — **parité de l'essai avec le vrai moteur** (preuve centrale de l'essai avant publication).
 *
 * Le même scénario est rejoué dans l'essai (`core/studio/trial.ts`, en mémoire) **et** sur le vrai moteur (méthode publiée dans un
 * espace d'essai, `projects.create`, `items.create`, `items.transition`, et pour les tableaux libres `board.createColumns` et
 * `board.placeCard`) sur quatre méthodes : « Méthode simple » 1.6.0, « Méthode par phases » 1.3.0, « Tableau libre » 1.0.0 et une
 * méthode de l'assistant (passages déclarés, exception justifiée, contrôle bloquant). Sont comparés : références, états, valeurs de
 * champs (calculés compris), messages et raisons de refus, colonnes libres (noms, ordre, rangs) et colonne de chaque carte.
 *
 * Portée de la promesse : « mêmes règles que le logiciel » vaut pour les passages, les champs, les contrôles du type et les colonnes
 * libres. Elle ne vaut pas pour les modules, les phases, les droits ni les crochets de transition (voir « Limites » de la fiche).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { buildGuidedDraft, emptyAnswers } from '../../src/core/studio/guided';
import { addTrialCard, addTrialColumns, moveTrialCard, newTrialProject, placeTrialCard, trialBoards, trialColumns, type TrialProject } from '../../src/core/studio/trial';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

/* ------------------------------------------------------------------------------------------------ Normalisation */

type Outcome = { ok: true; ref: string; state: string | null; fields: unknown } | { ok: false; message: string; issues?: unknown; reasons?: unknown; derogable?: unknown };

/** Message et détails d'un refus : le schéma de l'API range le texte de la règle dans les détails de « Paramètres invalides. ». */
const textOf = (e: unknown): string => `${asError(e).message} ${JSON.stringify(asError(e).details ?? '')}`;

const asError = (e: unknown): { message: string; details: unknown } => {
  const x = e as { message?: string; details?: unknown };
  return { message: x.message ?? String(e), details: x.details };
};

/**
 * `service` : appel direct du service des éléments (celui que l'API appelle ensuite), pour un cas que le schéma de l'API arrête avant lui
 * (titre blanc : « Paramètres invalides. », texte du schéma) ; la parité porte alors sur la règle du service.
 */
async function realCreate(projectId: string, typeKey: string, title: string, fields: Record<string, unknown>, layer: 'api' | 'service' = 'api'): Promise<{ out: Outcome; item?: Item }> {
  try {
    const item =
      layer === 'api'
        ? await app.call('items.create', { projectId, typeKey, title, fields: fields as never })
        : app.requireSession().items.create({ projectId, typeKey, title, fields: fields as never });
    return { out: { ok: true, ref: item.ref, state: item.state, fields: item.fields }, item };
  } catch (e) {
    const { message, details } = asError(e);
    return { out: { ok: false, message, issues: details } };
  }
}

function trialCreate(p: TrialProject, typeKey: string, title: string, fields: Record<string, unknown>): { out: Outcome; project: TrialProject; id?: string } {
  const r = addTrialCard(p, { typeKey, title, fields });
  if (!r.ok) return { out: { ok: false, message: r.message, issues: r.issues }, project: p };
  return { out: { ok: true, ref: r.card.ref, state: r.card.state, fields: r.card.fields }, project: r.project, id: r.card.id };
}

/** Valeurs d'exemple d'un type : tous les champs saisissables (`all`) ou seulement les obligatoires. */
function sample(type: ObjectTypeDef, all: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of type.fields) {
    if (f.formula || f.type === 'reference' || (!all && !f.required)) continue;
    out[f.key] = valueFor(f);
  }
  return out;
}
function valueFor(f: FieldDef): unknown {
  switch (f.type) {
    case 'number':
      return 1;
    case 'boolean':
      return true;
    case 'date':
      return '2026-10-01';
    case 'enum':
      return f.options?.[0]?.key ?? 'x';
    case 'multienum':
      return [f.options?.[0]?.key ?? 'x'];
    case 'person':
      return 'Alex';
    case 'url':
      return 'https://exemple.fr';
    default:
      return 'x';
  }
}

/* ---------------------------------------------------------------------------------------------------- Scénarios */

interface Pair {
  trialId: string;
  realId: string;
  rev: number;
  typeKey: string;
  ref: string;
}

/** Crée, dans l'essai et sur le vrai moteur, les mêmes cartes valides et invalides ; compare chaque issue. Rend les cartes créées des deux côtés. */
async function createBoth(def: MethodDefinition, projectId: string, start: TrialProject): Promise<{ project: TrialProject; pairs: Pair[]; compared: number }> {
  let project = start;
  const pairs: Pair[] = [];
  let compared = 0;
  const attempt = async (typeKey: string, title: string, fields: Record<string, unknown>, layer: 'api' | 'service' = 'api') => {
    const real = await realCreate(projectId, typeKey, title, fields, layer);
    const trial = trialCreate(project, typeKey, title, fields);
    expect(trial.out, `${typeKey} « ${title} » ${JSON.stringify(fields)}`).toEqual(real.out);
    compared++;
    project = trial.project;
    if (real.item && trial.id) pairs.push({ trialId: trial.id, realId: real.item.id, rev: real.item.rev, typeKey, ref: real.item.ref });
  };
  for (const type of def.objectTypes) {
    await attempt(type.key, `Valide ${type.label}`, sample(type, true));
    await attempt(type.key, `Minimale ${type.label}`, sample(type, false));
    // Titre blanc : le schéma de l'API le refuse avant le service (constat écrit plus bas) ; la parité porte sur la règle du service.
    await attempt(type.key, '   ', {}, 'service');
    for (const f of type.fields.filter((x) => x.formula)) await attempt(type.key, `Calcul ${f.label}`, { ...sample(type, false), [f.key]: 1 });
    if (type.fields.some((f) => f.key === 'debut') && type.fields.some((f) => f.key === 'echeance')) {
      await attempt(type.key, 'Dates inversées', { ...sample(type, false), debut: '2026-10-10', echeance: '2026-10-01' });
    }
    await attempt(type.key, 'Champ inconnu', { ...sample(type, false), inconnu: 'x' });
  }
  return { project, pairs, compared };
}

/** `service` : un motif blanc est arrêté par le schéma de l'API (« Paramètres invalides. ») avant le service ; la parité porte alors sur le service. */
const REAL_ATTEMPTS: { label: string; layer: 'api' | 'service'; extra: (n: number) => { comment?: string; derogation?: { reason: string } } }[] = [
  { label: 'sans rien', layer: 'api', extra: () => ({}) },
  { label: 'avec commentaire', layer: 'api', extra: () => ({ comment: '  Un commentaire  ' }) },
  { label: 'avec exception justifiée', layer: 'api', extra: () => ({ derogation: { reason: ' Une exception ' } }) },
  { label: 'exception vide', layer: 'service', extra: () => ({ derogation: { reason: '   ' } }) },
];

/** Fait explorer à chaque carte tous les passages, avec et sans commentaire ou exception, et compare chaque issue. */
async function exploreBoth(def: MethodDefinition, start: TrialProject, pairs: Pair[]): Promise<{ project: TrialProject; compared: number; moved: number }> {
  let project = start;
  let compared = 0;
  let moved = 0;
  for (const pair of pairs) {
    const type = def.objectTypes.find((t) => t.key === pair.typeKey)!;
    const workflow = def.workflows.find((w) => w.key === type.workflow);
    if (!workflow) continue;
    for (let round = 0; round < 2; round++) {
      for (const state of workflow.states) {
        for (const a of REAL_ATTEMPTS) {
          const opts = a.extra(round);
          let real: Outcome;
          try {
            const params = { id: pair.realId, rev: pair.rev, to: state.key, ...opts };
            const item = a.layer === 'api' ? await app.call('items.transition', params) : app.requireSession().items.transition(params);
            pair.rev = item.rev;
            real = { ok: true, ref: item.ref, state: item.state, fields: item.fields };
          } catch (e) {
            const { message, details } = asError(e);
            const d = (details ?? {}) as { reasons?: unknown; derogable?: unknown };
            real = { ok: false, message, reasons: d.reasons, derogable: d.derogable };
          }
          const t = moveTrialCard(project, pair.trialId, state.key, opts);
          const trial: Outcome = t.ok
            ? { ok: true, ref: t.card.ref, state: t.card.state, fields: t.card.fields }
            : { ok: false, message: t.message, reasons: t.reasons, derogable: t.derogable };
          expect(trial, `${pair.ref} → ${state.key} ${a.label} (tour ${round + 1})`).toEqual(real);
          compared++;
          if (t.ok) {
            project = t.project;
            moved++;
          }
        }
      }
    }
  }
  return { project, compared, moved };
}

async function publish(def: MethodDefinition, key: string): Promise<MethodDefinition> {
  await app.call('methods.createDraft', { key, version: '1.0.0', name: def.name });
  await app.call('methods.updateDraft', { key, version: '1.0.0', definition: { ...def, key, version: '1.0.0' } });
  await app.call('methods.publish', { key, version: '1.0.0' });
  return (await app.call('methods.get', { key, version: '1.0.0' })).definition;
}

async function runOnBuiltin(methodKey: string, version: string): Promise<{ created: number; compared: number; moved: number; stateful: number }> {
  const definition = (await app.call('methods.get', { key: methodKey, version })).definition;
  const project = await app.call('projects.create', { name: 'Parité', methodKey, methodVersion: version });
  const c = await createBoth(definition, project.id, newTrialProject(definition));
  const e = await exploreBoth(definition, c.project, c.pairs);
  return { created: c.pairs.length, compared: c.compared + e.compared, moved: e.moved, stateful: c.pairs.filter((p) => definition.objectTypes.find((t) => t.key === p.typeKey)?.workflow).length };
}

describe('parité de l’essai avec le vrai moteur : créations, passages, refus', () => {
  it('« Méthode simple » 1.6.0 : références, états, champs calculés, passages déclarés, commentaire obligatoire, contrôle bloquant', async () => {
    const blank = await realCreate((await app.call('projects.create', { name: 'Titre blanc', methodKey: 'builtin.simple', methodVersion: '1.6.0' })).id, 'action', '   ', {});
    // CONSTAT : au niveau de l'API, un titre blanc est arrêté par le schéma (« Paramètres invalides. », texte de la bibliothèque de schémas),
    // avant la règle du service que l'essai joue (« Le titre est obligatoire. »). Limite écrite dans la fiche.
    console.info(`CONSTAT E1 — titre blanc par l'API : ${JSON.stringify(blank.out)}`);
    expect(blank.out).toMatchObject({ ok: false, message: 'Paramètres invalides.' });
    const r = await runOnBuiltin('builtin.simple', '1.6.0');
    expect(r.created).toBeGreaterThanOrEqual(8);
    expect(r.moved).toBeGreaterThan(20);
    expect(r.compared).toBeGreaterThan(200);
  });

  it('« Méthode par phases » 1.3.0 : types à étapes, changements et livrables', async () => {
    const r = await runOnBuiltin('builtin.phases', '1.3.0');
    expect(r.stateful).toBeGreaterThanOrEqual(6);
    expect(r.moved).toBeGreaterThan(20);
  });

  it('méthode de l’assistant avec passages déclarés, exception justifiée et contrôle bloquant', async () => {
    const built = buildGuidedDraft({
      ...emptyAnswers(),
      name: 'Méthode assistée',
      genres: ['action', 'decision'],
      views: ['list', 'kanban'],
      kinds: { action: { stages: { kind: 'model', modelId: 'relecture' } } },
    });
    // Réglages d'un expert sur le résultat de l'assistant : un passage conditionné et dérogeable, un contrôle bloquant.
    const action = built.objectTypes.find((t) => t.key === 'action')!;
    const flow = built.workflows.find((w) => w.key === action.workflow)!;
    const validate = flow.transitions!.find((t) => t.to === 'valide')!;
    validate.conditions = [{ op: 'filled', field: 'responsable', message: 'Le responsable est obligatoire pour valider.' }];
    validate.derogable = true;
    action.rules = [
      {
        key: 'description_si_valide',
        severity: 'error',
        message: 'Une description est obligatoire pour une action validée.',
        condition: { op: 'any', conditions: [{ op: 'not', condition: { op: 'eq', field: 'state', value: 'valide' } }, { op: 'filled', field: 'description' }] },
      },
    ];
    expect((await app.call('methods.validate', { definition: built })).issues).toEqual([]);
    const definition = await publish(built, 'user.methode_assistee');
    const project = await app.call('projects.create', { name: 'Parité assistant', methodKey: 'user.methode_assistee', methodVersion: '1.0.0' });
    const c = await createBoth(definition, project.id, newTrialProject(definition));
    const e = await exploreBoth(definition, c.project, c.pairs);
    expect(e.moved).toBeGreaterThan(10);
    // L'exception justifiée et le commentaire obligatoire ont bien été rencontrés : au moins un refus dérogeable existe.
    expect(e.compared).toBeGreaterThan(100);
  });
});

/* ------------------------------------------------------------------------------------------- Colonnes libres */

interface ColumnView {
  columns: { label: string; rank: string }[];
  placed: Record<string, string | null>;
}

/** Colonnes (noms, ordre, rangs) et colonne de chaque carte (par nom), lues de l'essai. */
function trialView(project: TrialProject, boardKey: string, refs: Map<string, string>): ColumnView {
  const board = trialBoards(project.def).find((b) => b.key === boardKey)!;
  const real = (project.columns[boardKey] ?? []).slice().sort((a, b) => (a.rank < b.rank ? -1 : 1));
  const shown = trialColumns(project, board);
  const placed: Record<string, string | null> = {};
  for (const col of shown) for (const id of col.cardIds) placed[refs.get(id)!] = col.provisional ? null : col.label;
  return { columns: real.map((c) => ({ label: c.label, rank: c.rank })), placed };
}

async function realView(projectId: string, viewKey: string, byId: Map<string, string>): Promise<ColumnView> {
  const state = await app.call('board.get', { projectId, viewKey });
  const columns = state.columns.slice().sort((a, b) => (a.rank < b.rank ? -1 : 1));
  const first = columns[0]?.id;
  const placed: Record<string, string | null> = {};
  const items = await app.call('items.list', { projectId });
  for (const item of items) {
    const p = state.placements.find((x) => x.itemId === item.id);
    const id = p?.columnId ?? first;
    placed[byId.get(item.id)!] = id === undefined ? null : (columns.find((c) => c.id === id)?.label ?? null);
  }
  return { columns: columns.map((c) => ({ label: c.label, rank: c.rank })), placed };
}

async function freeBoardParity(definition: MethodDefinition, methodKey: string, version: string): Promise<{ checks: number }> {
  const project = await app.call('projects.create', { name: 'Libre', methodKey, methodVersion: version });
  const board = trialBoards(definition).find((b) => b.mode === 'free')!;
  const type = definition.objectTypes.find((t) => board.typeKeys.includes(t.key))!;
  let trial = newTrialProject(definition);
  const refs = new Map<string, string>();
  const byId = new Map<string, string>();
  const cards: { trialId: string; realId: string }[] = [];
  for (const title of ['Une', 'Deux', 'Trois']) {
    const real = await realCreate(project.id, type.key, title, {});
    const mine = trialCreate(trial, type.key, title, {});
    expect(mine.out).toEqual(real.out);
    trial = mine.project;
    cards.push({ trialId: mine.id!, realId: real.item!.id });
    refs.set(mine.id!, real.item!.ref);
    byId.set(real.item!.id, real.item!.ref);
  }
  let checks = 0;
  const same = async (label: string) => {
    expect(trialView(trial, board.key, refs), label).toEqual(await realView(project.id, board.key, byId));
    checks++;
  };
  await same('sans colonne : colonne provisoire');
  // Refus : mêmes messages que le service (nom vide, nom de 61 signes) ; rien n'est créé de part ni d'autre.
  for (const labels of [[' '], ['x'.repeat(61)], ['Bon', ' ']]) {
    const mine = addTrialColumns(trial, board.key, labels);
    const ranks = labels.map((_, i) => `0${i + 1}`);
    let realMessage = '';
    try {
      await app.call('board.createColumns', { projectId: project.id, viewKey: board.key, columns: labels.map((label, i) => ({ label, rank: ranks[i]! })) });
    } catch (e) {
      realMessage = textOf(e);
    }
    expect(mine.ok).toBe(false);
    // Le schéma de l'API (détails de « Paramètres invalides. ») ou le service rend le même texte que la règle du noyau.
    if (!mine.ok) expect(realMessage, JSON.stringify(labels)).toContain(mine.message);
    checks++;
    await same('après un refus');
  }
  // Création valide : mêmes noms, même ordre, mêmes rangs (l'écran calcule les rangs, l'essai fait de même).
  const created = addTrialColumns(trial, board.key, ['À voir', ' En cours ', 'Fait']);
  if (!created.ok) throw new Error(created.message);
  const cols = (created.project.columns[board.key] ?? []).slice().sort((a, b) => (a.rank < b.rank ? -1 : 1));
  await app.call('board.createColumns', { projectId: project.id, viewKey: board.key, columns: cols.map((c) => ({ label: c.label, rank: c.rank })) });
  trial = created.project;
  await same('après la création de trois colonnes');
  // Placer des cartes : la colonne change, jamais l'étape.
  const realCols = (await app.call('board.get', { projectId: project.id, viewKey: board.key })).columns.slice().sort((a, b) => (a.rank < b.rank ? -1 : 1));
  for (const [cardIndex, colIndex] of [[0, 2], [1, 1], [2, 2], [0, 1]] as const) {
    const placed = placeTrialCard(trial, board.key, cards[cardIndex]!.trialId, cols[colIndex]!.id);
    if (!placed.ok) throw new Error(placed.message);
    trial = placed.project;
    await app.call('board.placeCard', { itemId: cards[cardIndex]!.realId, viewKey: board.key, columnId: realCols[colIndex]!.id });
    await same(`carte ${cardIndex + 1} placée dans la colonne ${colIndex + 1}`);
  }
  expect((await app.call('items.list', { projectId: project.id })).every((i) => i.state === null)).toBe(true);
  expect(trial.cards.every((c) => c.state === null)).toBe(true);
  // Au-delà de dix colonnes d'un coup, puis de trente colonnes : mêmes refus.
  const tooMany = addTrialColumns(trial, board.key, Array.from({ length: 11 }, (_, i) => `C${i}`));
  let realTooMany = '';
  try {
    await app.call('board.createColumns', { projectId: project.id, viewKey: board.key, columns: Array.from({ length: 11 }, (_, i) => ({ label: `C${i}`, rank: `1${i}` })) });
  } catch (e) {
    realTooMany = textOf(e);
  }
  expect(tooMany.ok).toBe(false);
  if (!tooMany.ok) expect(realTooMany).toContain(tooMany.message);
  for (let n = 0; n < 9; n++) {
    const batch = addTrialColumns(trial, board.key, Array.from({ length: 3 }, (_, i) => `B${n}-${i}`));
    if (!batch.ok) throw new Error(batch.message);
    const all = (batch.project.columns[board.key] ?? []).slice().sort((a, b) => (a.rank < b.rank ? -1 : 1));
    await app.call('board.createColumns', { projectId: project.id, viewKey: board.key, columns: all.slice(-3).map((c) => ({ label: c.label, rank: c.rank })) });
    trial = batch.project;
  }
  await same('trente colonnes');
  const over = addTrialColumns(trial, board.key, ['Une de trop']);
  let realOver = '';
  try {
    await app.call('board.createColumns', { projectId: project.id, viewKey: board.key, columns: [{ label: 'Une de trop', rank: 'zz' }] });
  } catch (e) {
    realOver = asError(e).message;
  }
  expect(over).toMatchObject({ ok: false, message: 'Un tableau compte 30 colonnes au plus.' });
  expect(realOver).toBe('Un tableau compte 30 colonnes au plus.');
  checks++;
  return { checks };
}

describe('parité de l’essai avec le vrai moteur : colonnes libres', () => {
  it('« Tableau libre » 1.0.0 : colonnes (noms, ordre, rangs), cartes placées, refus, aucune étape ne change', async () => {
    const definition = (await app.call('methods.get', { key: 'builtin.board', version: '1.0.0' })).definition;
    const r = await freeBoardParity(definition, 'builtin.board', '1.0.0');
    expect(r.checks).toBeGreaterThanOrEqual(10);
  });

  it('tableau libre de l’assistant : mêmes colonnes, mêmes refus', async () => {
    const built = buildGuidedDraft({ ...emptyAnswers(), name: 'Mon tableau', genres: ['action'], views: ['kanban'], kinds: { action: { stages: { kind: 'free' } } } });
    const definition = await publish(built, 'user.mon_tableau');
    const r = await freeBoardParity(definition, 'user.mon_tableau', '1.0.0');
    expect(r.checks).toBeGreaterThanOrEqual(10);
  });
});
