/**
 * T5a, étapes 1 à 4 (D-66, D-69) : l'essai qui porte « le Kanban ne fait jamais avancer le projet » pour les actions groupées et la
 * copie. Déplacer, étiqueter et archiver des cartes choisies ne change **aucun nombre du projet** (relevé avant et après identique
 * hors rang). **Copier crée une carte neuve** : les deltas sont écrits en nombres (+1 carte, +1 au total et aux ouvertes de son type,
 * +1 retard au cockpit pour un type à étapes daté dans le passé, +1 dans les rappels « Cartes du tableau » pour un type sans étapes),
 * et **aucun autre nombre** ne bouge. Horloge injectée (`TODAY`), aucun essai ne dépend du jour de la semaine. Fichier `.ts`, aucun
 * import d'un `.tsx` (piège 2). Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { computeReminders } from '../../src/core/reminders/compute';
import { computeBoardCardReminders } from '../../src/core/reminders/board-cards';
import { runCardCopy, type CopyRights } from '../../src/renderer/features/projects/views/card-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const TODAY = '2026-10-29';
const VIEW = 'kanban';

/** Supprime récursivement les clés qui portent le Journal (dernière activité) : seul le Journal a le droit de bouger. */
function withoutActivity(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
}

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const libre = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const fixe = await app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
  const late = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'En retard', fields: { echeance: '2026-10-01' } }))!;
  const later = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'À venir', fields: { echeance: '2026-12-01' } }))!;
  await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Sans date' });
  const stepLate = (await app.call('items.create', { projectId: fixe.id, typeKey: 'action', title: 'Étape en retard', fields: { echeance: '2026-10-02' } }))!;
  await app.call('items.create', { projectId: fixe.id, typeKey: 'action', title: 'Étape', fields: { echeance: '2026-11-15' } });
  await app.call('board.setDone', { itemId: later.id, done: true });
  return { app, libre, fixe, late, later, stepLate };
}

/** Tout ce que le projet calcule, hors Journal. */
async function survey(app: BackendApp, ids: string[]) {
  const out: Record<string, unknown> = {};
  out.projects = withoutActivity(await app.call('projects.list', {}));
  out.overview = withoutActivity(await app.call('portfolio.overview', { today: TODAY }));
  out.dependencies = await app.call('portfolio.dependencies', { today: TODAY });
  out.sharedWorkload = await app.call('portfolio.workload', { period: 'week' });
  const reminderProjects = [];
  for (const id of ids) {
    const detail = await app.call('projects.get', { id });
    const items = await app.call('items.list', { projectId: id, includeDeleted: true });
    const definition = detail.method.definition;
    out[`project:${id}`] = detail.project;
    out[`items:${id}`] = items;
    out[`cockpit:${id}`] = computeCockpit(definition, items, TODAY);
    out[`workload:${id}`] = await app.call('finance.workload', { projectId: id });
    out[`closure:${id}`] = await app.call('projects.closureOverview', { id });
    out[`done:${id}`] = (await app.call('board.getDone', { projectId: id })).done.map((d) => d.itemId);
    reminderProjects.push({ id, name: detail.project.name, definition, items });
  }
  out.reminders = computeReminders(reminderProjects, TODAY);
  return JSON.stringify(out);
}

const archive = (app: BackendApp, projectId: string, itemIds: string[]) => app.call('board.archiveCards', { projectId, viewKey: VIEW, itemIds });
const restore = (app: BackendApp, projectId: string, itemIds: string[]) => app.call('board.restoreCards', { projectId, viewKey: VIEW, cards: itemIds.map((itemId) => ({ itemId, columnId: null })) });


const ALL: CopyRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, placeCard: true, reorder: true };

async function boards() {
  const x = await world();
  const cols = (await x.app.call('board.createColumns', { projectId: x.libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
  const plain = (await x.app.call('items.create', { projectId: x.libre.id, typeKey: 'action', title: 'Sans date' }))!;
  const lateDone = (await x.app.call('items.create', { projectId: x.libre.id, typeKey: 'action', title: 'Terminée en retard', fields: { echeance: '2026-09-01' } }))!;
  await x.app.call('board.setDone', { itemId: lateDone.id, done: true });
  for (const [i, c] of [x.late, x.later, plain, lateDone].entries()) await x.app.call('board.placeCard', { itemId: c.id, viewKey: VIEW, columnId: cols[0]!.id, rank: `a${i}` });
  const label = (await x.app.call('label.create', { projectId: x.libre.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
  // Un tableau fourni (type « carte » sans étapes, date de carte sans échéance de tâche) : ses cartes entrent aux rappels « Cartes du tableau ».
  const tab = await x.app.call('projects.create', { name: 'Tableau fourni', methodKey: 'builtin.board' });
  const tabCard = async (title: string, fields: Record<string, string> = {}) => (await x.app.call('items.create', { projectId: tab.id, typeKey: 'carte', title, fields }))!;
  const tabLate = await tabCard('Carte datée dans le passé', { echeance: '2026-10-01' });
  const tabDone = await tabCard('Carte terminée et datée', { echeance: '2026-09-01' });
  const tabPlain = await tabCard('Carte sans date');
  await x.app.call('board.setDone', { itemId: tabDone.id, done: true });
  return { ...x, cols: cols as { id: string }[], plain, lateDone, label, tab, tabLate, tabDone, tabPlain };
}
const typeOf = async (app: BackendApp, projectId: string, typeKey: string): Promise<{ type: ObjectTypeDef; def: MethodDefinition }> => {
  const def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
  return { type: def.objectTypes.find((t) => t.key === typeKey)!, def };
};
const stripRank = (rows: unknown) => (rows as { rank?: string }[]).map(({ rank: _rank, ...r }) => r);
const parse = (s: string) => JSON.parse(s) as Record<string, any>;

describe('déplacer, étiqueter et archiver des cartes choisies ne change aucun nombre du projet (D-66, D-69)', () => {
  it('relevé avant et après déplacer, étiqueter, archiver, restaurer : identique hors rang et hors Journal', async () => {
    const { app, libre, fixe, late, later, plain, cols, label } = await boards();
    const ids = [libre.id, fixe.id];
    const was = parse(await survey(app, ids));
    await app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [late, later, plain].map((c, i) => ({ itemId: c.id, columnId: cols[1]!.id, rank: `b${i}` })) });
    await app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [late.id, later.id], attached: true });
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [plain.id] });
    await app.call('board.restoreCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: plain.id, columnId: null }] });
    const now = parse(await survey(app, ids));
    for (const key of Object.keys(was)) {
      if (key.startsWith('items:') || key.startsWith('project:')) continue;
      expect(JSON.stringify(now[key]), key).toBe(JSON.stringify(was[key]));
    }
    expect(stripRank(now[`items:${libre.id}`])).toEqual(stripRank(was[`items:${libre.id}`]));
    expect(now[`project:${libre.id}`]).toEqual(was[`project:${libre.id}`]);
  });
});

describe('copier une carte : les deltas exacts (P2, choix 9)', () => {
  async function copyOf(x: Awaited<ReturnType<typeof boards>>, item: Item, projectId: string) {
    const { type } = await typeOf(x.app, projectId, item.typeKey);
    const result = await runCardCopy((m, p) => (x.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p), item, type, null, ALL);
    expect(result.failures).toEqual([]);
    return result.item!;
  }
  // Un type sans étapes n'a pas de ligne d'avancement au cockpit : ses compteurs restent à zéro, seul le nombre d'éléments monte.
  const open = (c: ReturnType<typeof computeCockpit>) => c.progress.find((p) => p.typeKey === 'action' || p.typeKey === 'carte') ?? { total: 0, open: 0, done: 0 };
  const boardReminders = async (x: Awaited<ReturnType<typeof boards>>) => {
    const out = [];
    for (const p of [x.libre, x.fixe, x.tab]) {
      const detail = await x.app.call('projects.get', { id: p.id });
      const done = new Set((await x.app.call('board.getDone', { projectId: p.id })).done.map((d) => d.itemId));
      out.push({ id: p.id, name: p.name, definition: detail.method.definition as MethodDefinition, items: await x.app.call('items.list', { projectId: p.id }), doneIds: done as ReadonlySet<string> });
    }
    return computeBoardCardReminders(out, TODAY, 3);
  };
  async function measure(x: Awaited<ReturnType<typeof boards>>) {
    const out: Record<string, any> = {};
    for (const p of [x.libre, x.fixe, x.tab]) {
      const detail = await x.app.call('projects.get', { id: p.id });
      const items = await x.app.call('items.list', { projectId: p.id });
      const cockpit = computeCockpit(detail.method.definition, items, TODAY);
      out[p.id] = { items: items.length, total: open(cockpit).total, open: open(cockpit).open, done: open(cockpit).done, overdue: cockpit.overdue.length };
    }
    out.cards = (await boardReminders(x)).counts;
    out.others = await survey(x.app, [x.libre.id, x.fixe.id, x.tab.id]).then((s) => {
      const o = parse(s);
      for (const k of Object.keys(o)) if (k.startsWith('items:') || k.startsWith('project:') || k.startsWith('cockpit:') || k === 'reminders' || k === 'projects' || k === 'overview') delete o[k];
      return JSON.stringify(o);
    });
    return out;
  }

  it('carte sans date : +1 carte, aucun retard, aucun rappel', async () => {
    const x = await boards();
    const before = await measure(x);
    await copyOf(x, x.plain, x.libre.id);
    const after = await measure(x);
    expect(after[x.libre.id]).toEqual({ ...before[x.libre.id], items: before[x.libre.id].items + 1 });
    expect(after[x.fixe.id]).toEqual(before[x.fixe.id]);
    expect(after.cards).toEqual(before.cards);
    expect(after.others).toBe(before.others);
  });

  it('carte datée dans le passé, type sans étapes (tableau fourni) : en plus, +1 dans le groupe « Cartes du tableau » des rappels ; aucun autre nombre', async () => {
    const x = await boards();
    const before = await measure(x);
    await copyOf(x, x.tabLate, x.tab.id);
    const after = await measure(x);
    expect(after[x.tab.id]).toEqual({ ...before[x.tab.id], items: before[x.tab.id].items + 1 });
    expect(after.cards).toEqual({ ...before.cards, overdue: before.cards.overdue + 1 });
    expect(after[x.libre.id]).toEqual(before[x.libre.id]);
    expect(after[x.fixe.id]).toEqual(before[x.fixe.id]);
    expect(after.others).toBe(before.others);
  });

  it('carte terminée et datée dans le passé : la copie n’est pas terminée et compte (+1 dans « Cartes du tableau »)', async () => {
    const x = await boards();
    const before = await measure(x);
    const copy = await copyOf(x, x.tabDone, x.tab.id);
    expect((await x.app.call('board.getDone', { projectId: x.tab.id })).done.map((d) => d.itemId)).not.toContain(copy.id);
    const after = await measure(x);
    expect(after[x.tab.id]).toEqual({ ...before[x.tab.id], items: before[x.tab.id].items + 1 });
    expect(after.cards).toEqual({ ...before.cards, overdue: before.cards.overdue + 1 });
    expect(after.others).toBe(before.others);
  });

  it('type avec échéance de tâche, sans étapes, daté dans le passé : +1 retard au cockpit (la carte est ouverte), aucun rappel « Cartes du tableau »', async () => {
    const x = await boards();
    const before = await measure(x);
    await copyOf(x, x.late, x.libre.id);
    const after = await measure(x);
    expect(after[x.libre.id]).toEqual({ ...before[x.libre.id], items: before[x.libre.id].items + 1, overdue: before[x.libre.id].overdue + 1 });
    expect(after.cards).toEqual(before.cards);
    expect(after.others).toBe(before.others);
  });

  it('type à étapes daté dans le passé : +1 carte, +1 aux ouvertes, +1 retard au cockpit ; la copie commence au statut de départ', async () => {
    const x = await boards();
    const before = await measure(x);
    const original = (await x.app.call('items.list', { projectId: x.fixe.id })).find((i) => i.id === x.stepLate.id)!;
    const copy = await copyOf(x, original, x.fixe.id);
    expect(copy.state).toBe(original.state);
    const after = await measure(x);
    expect(after[x.fixe.id]).toEqual({ ...before[x.fixe.id], items: before[x.fixe.id].items + 1, total: before[x.fixe.id].total + 1, open: before[x.fixe.id].open + 1, overdue: before[x.fixe.id].overdue + 1 });
    expect(after[x.libre.id]).toEqual(before[x.libre.id]);
    expect(after.cards).toEqual(before.cards);
    expect(after.others).toBe(before.others);
  });

  it('copier ne change pas la carte d’origine, ni l’étape, ni la clôture du projet', async () => {
    const x = await boards();
    const row = (id: string) => x.app.requireSession().db.get<Record<string, unknown>>('SELECT * FROM items WHERE id = ?', id);
    const snap = [row(x.late.id), row(x.stepLate.id)];
    const closure = await x.app.call('projects.closureOverview', { id: x.libre.id });
    await copyOf(x, x.late, x.libre.id);
    expect([row(x.late.id), row(x.stepLate.id)]).toEqual(snap);
    expect(await x.app.call('projects.closureOverview', { id: x.libre.id })).toEqual(closure);
  });
});

/** Fichiers où une mention d'une méthode de T5 n'est pas une lecture (registres, libellés). */
// La grille fine des droits (EQUIPE-DROITS G1a) et les profils de droits (S2a, S2c) classent chaque méthode du catalogue : simple
// mention, comme le catalogue.
const MENTION_ONLY = new Set(['src/core/access/catalog.ts', 'src/core/access/domains.ts', 'src/core/access/grid.ts', 'src/core/access/profiles.ts', 'src/backend/modules/sync/recovery-fields.ts', 'src/core/journal/action-labels.ts']);
const WRITERS = [
  // T9b : copie d'un tableau vers un projet neuf et modèles de tableau (lectures du tableau d'origine, écritures sur le projet neuf).
  'src/core/domain/board-copy.ts',
  'src/backend/modules/boards/',
  'src/backend/modules/labels/',
  'src/core/contracts/api/boards.ts',
  'src/core/contracts/api/labels.ts',
  'src/core/domain/board-selection.ts',
  'src/core/domain/card-copy.ts',
  // BAO-18 étape B (D-262) : duplication d'un projet ; réemploie la recette de copie de T5 (`copyRecipe`, CH-12), écrit sur le projet neuf.
  'src/core/domain/project-copy.ts',
  'src/renderer/features/projects/',
];
const PATTERN = /board\.moveCards|label\.setOnCards|board-selection|card-copy/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

describe('aucun code du projet ne cite les méthodes de T5 hors du Kanban, de ses modules et de son contrat (balayage des sources)', () => {
  it('toute occurrence est dans le module boards ou labels, un contrat, une règle pure ou un écran du projet', () => {
    const root = process.cwd();
    const offenders: string[] = [];
    let seen = 0;
    for (const file of walk(join(root, 'src'))) {
      const rel = relative(root, file).split(sep).join('/');
      if (!PATTERN.test(readFileSync(file, 'utf8'))) continue;
      seen += 1;
      if (MENTION_ONLY.has(rel) || WRITERS.some((r) => rel === r || (r.endsWith('/') && rel.startsWith(r)))) continue;
      offenders.push(rel);
    }
    expect(offenders).toEqual([]);
    expect(seen).toBeGreaterThan(0);
  });
  it('le noyau du projet (cockpit, tableau de bord, rappels, portefeuille, charge, éléments) ne cite jamais ces règles', () => {
    const root = process.cwd();
    for (const f of ['src/core/domain/cockpit.ts', 'src/core/domain/dashboard.ts', 'src/core/reminders/compute.ts', 'src/core/reminders/board-cards.ts', 'src/core/portfolio/indicators.ts', 'src/core/portfolio/dependencies.ts', 'src/backend/modules/portfolio/service.ts', 'src/backend/modules/core/projects.ts', 'src/core/finance/workload.ts', 'src/backend/modules/core/items.ts', 'src/core/domain/board-done.ts']) {
      expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(PATTERN);
    }
  });
});
