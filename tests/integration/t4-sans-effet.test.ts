/**
 * T4a, étape 3 (d) — l'essai qui porte D-66 et D-69 pour l'archive : « en aucun cas le Kanban fait avancer le projet ». Archiver et
 * restaurer des cartes ne change **aucun nombre du projet** : ni étape, ni avancement, ni retards (tableau de bord, cockpit), ni
 * rappels du projet, ni portefeuille, ni liste des projets (l'en-tête « N éléments »), ni charge, ni dépendances, ni clôture. Le
 * relevé complet est pris avant et après ; il est identique à l'octet près, hors Journal (la « dernière activité » du portefeuille
 * peut citer l'archivage, sans titre : elle est exclue de la comparaison). Jumeau de `d3-terminee-sans-effet.test.ts`. Fichier `.ts`,
 * aucun import d'un `.tsx` (piège 2). Balayage des sources : aucun code du projet ne lit l'archive hors des lecteurs déclarés.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { computeReminders } from '../../src/core/reminders/compute';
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
  await app.call('links.create', { projectId: libre.id, fromId: later.id, toId: late.id, kind: 'depends_on' }).catch(() => undefined);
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

describe('archiver ne change aucun nombre du projet (D-66, D-69)', () => {
  it('relevé avant et après archiver, restaurer, réarchiver : identique à l’octet près (étape, retards, cockpit, rappels, portefeuille, charge, dépendances, clôture, « N éléments »)', async () => {
    const { app, libre, fixe, late, later, stepLate } = await world();
    const ids = [libre.id, fixe.id];
    const before = await survey(app, ids);
    expect(before.length).toBeGreaterThan(2000);
    await archive(app, libre.id, [late.id, later.id]);
    await archive(app, fixe.id, [stepLate.id]);
    expect(await survey(app, ids)).toBe(before);
    await restore(app, libre.id, [late.id]);
    expect(await survey(app, ids)).toBe(before);
    await archive(app, libre.id, [late.id]);
    expect(await survey(app, ids)).toBe(before);
    await restore(app, libre.id, [late.id, later.id]);
    await restore(app, fixe.id, [stepLate.id]);
    expect(await survey(app, ids)).toBe(before);
  });

  it('une carte en retard puis archivée reste en retard au cockpit et aux rappels du projet (voulu : c’est le projet qui décide)', async () => {
    const { app, libre, late } = await world();
    const detail = await app.call('projects.get', { id: libre.id });
    const overdueIds = async () => computeCockpit(detail.method.definition, await app.call('items.list', { projectId: libre.id }), TODAY).overdue.map((e) => e.id);
    const before = await overdueIds();
    expect(before).toContain(late.id);
    await archive(app, libre.id, [late.id]);
    expect(await overdueIds()).toEqual(before);
  });

  it('archiver n’écrit rien dans items (ni rev, ni updated_*, ni étape) : seules la table de l’archive et le Journal changent ; items.list est identique', async () => {
    const { app, libre, late, stepLate, fixe } = await world();
    const db = app.requireSession().db;
    const row = (id: string) => db.get<Record<string, unknown>>('SELECT * FROM items WHERE id = ?', id);
    const count = () => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n;
    const list = async (projectId: string) => app.call('items.list', { projectId });
    const [a, b, n, la, lb] = [row(late.id), row(stepLate.id), count(), await list(libre.id), await list(fixe.id)];
    await archive(app, libre.id, [late.id]);
    await archive(app, fixe.id, [stepLate.id]);
    expect([row(late.id), row(stepLate.id), count()]).toEqual([a, b, n]);
    expect([await list(libre.id), await list(fixe.id)]).toEqual([la, lb]);
    // Le Journal ne dit rien d'une étape : une ligne de genre « board » par carte, sans titre.
    const events = await app.call('history.list', { projectId: fixe.id, limit: 50 });
    const mine = events.filter((e) => e.action === 'board.cardArchived');
    expect(mine).toHaveLength(1);
    expect(JSON.stringify(mine)).not.toContain('Étape en retard');
  });

  it('une carte cochée « Terminé » puis archivée garde sa marque ; la restaurer ne la change pas', async () => {
    const { app, libre, later } = await world();
    const marks = async () => (await app.call('board.getDone', { projectId: libre.id })).done;
    const before = await marks();
    expect(before.map((d) => d.itemId)).toEqual([later.id]);
    await archive(app, libre.id, [later.id]);
    expect(await marks()).toEqual(before);
    await restore(app, libre.id, [later.id]);
    expect(await marks()).toEqual(before);
  });
});

/** Fichiers où une mention de l'archive n'est pas une lecture (registres, libellés). */
// La grille fine des droits (EQUIPE-DROITS G1a) et les profils de droits (S2a) classent chaque méthode du catalogue : simple
// mention, comme le catalogue.
// `team/changes/catalog.ts` (D-532) : dit de quoi dépend une ligne de ces tables pour l'échanger entre ordinateurs, sans rien en calculer.
// `team/rights` (D-535) : dit quel droit demande l'écriture de ces tables ; les lignes d'un lot y sont jugées, jamais lues dans la base.
// `team/review/words.ts` (D-537) : le mot montré pour chaque table échangée, quand deux saisies sont à vérifier.
// `projectfile/references.ts` : dit quelle ligne désigne chaque colonne `*_id` du fichier du projet, sans lire ces tables.
const MENTION_ONLY = new Set(['src/backend/modules/projectfile/references.ts', 'src/core/journal/action-labels.ts', 'src/backend/modules/team/changes/catalog.ts', 'src/backend/modules/team/review/words.ts', 'src/core/team/rights/tables.ts', 'src/core/team/rights/judge.ts']);
/** Où la lecture de l'archive est permise : le module `boards`, son contrat, la règle pure, l'écran du tableau et le chargeur des rappels. */
const READERS = [
  // T9b : copie d'un tableau vers un projet neuf et modèles de tableau (lectures du tableau d'origine, écritures sur le projet neuf).
  'src/renderer/features/projects/views/board-copy-run.ts',
  'src/renderer/features/projects/views/use-board-copy.ts',
  // BAO-18 étape B, relance 1 (D-262) : la duplication d'un projet lit l'archive (`board.getArchive`, sans trace) pour écarter les cartes archivées, comme T9b.
  'src/core/domain/project-copy.ts',
  'src/renderer/features/projects/project-copy/project-copy-run.ts',
  // D-637 : un élément archivé le reste en changeant de projet (`board.archiveCards`, dans le même lot).
  'src/renderer/features/projects/transfer/transfer-run.ts',
  'src/backend/modules/boards/',
  'src/core/contracts/api/boards.ts',
  'src/core/domain/board-archive.ts',
  'src/renderer/features/projects/views/use-archive-state.ts',
  'src/renderer/features/projects/views/KanbanArchivePanel.tsx',
  'src/renderer/features/projects/views/kanban-archive-messages.ts',
  'src/renderer/features/projects/views/KanbanView.tsx',
  'src/renderer/features/projects/views/team-others.ts',
  'src/renderer/features/projects/views/use-shared-filter.ts',
  'src/renderer/features/reminders/data.ts',
  // T11a : un bouton archive et restaure des cartes (`board.archiveCards`, `board.restoreCards`) par les méthodes existantes, après aperçu ; jamais un calcul du projet.
  'src/renderer/features/projects/views/automation-run.ts',
  'src/renderer/features/projects/views/automation-undo.ts',
  // D-605 : annuler un déplacement laisse de côté les cartes et les colonnes archivées depuis ; jamais un calcul du projet.
  'src/renderer/features/projects/views/group-undo.ts',
  'src/renderer/features/projects/views/move-undo.ts',
  // T11b/T11c : l'avance range l'occurrence (`board.archiveCards`) et l'ouverture lit l'archive pour l'annulation ; jamais un calcul du projet.
  'src/renderer/features/projects/views/automation-due.ts',
  'src/renderer/features/projects/views/use-due-repeat.ts',
  'src/renderer/features/projects/views/use-open-repeats.ts',
  'src/renderer/features/projects/views/use-automations.ts',
  // T12a : une règle automatique range, coche « Terminé » ou archive la carte du geste (méthodes existantes, droits lus avant) ; jamais un calcul du projet.
  'src/renderer/features/projects/views/rules-run.ts',
  'src/renderer/features/projects/views/use-rules-engine.ts',
  'src/renderer/features/projects/views/use-rules-state.ts',
  // T12c : une règle d'échéance range, coche « Terminé » ou archive la carte à l'ouverture (mêmes méthodes, droits lus avant) ; jamais un calcul du projet.
  'src/renderer/features/projects/views/rules-due.ts',
  'src/renderer/features/projects/views/use-due-rules.ts',
  // D-564 : l'avance d'une échéance annulée relit l'archive, pour reprendre la carte propre revenue sur le tableau au lieu de la doubler ; jamais un calcul du projet.
  'src/backend/modules/automations/service.ts',
  // T12a : le service relit les colonnes archivées pour dire qu'une règle est « à corriger » (colonne disparue) ; aucune carte archivée n'est lue.
  'src/backend/modules/rules/service.ts',
  // T10 (recherche globale, D-111) : lit l'archive pour marquer « Archivée » ; l'état n'est montré qu'à qui lit le tableau
  // (`board.get`) et seulement avec la case « les cartes archivées » (filtre de `access/service.ts`) ; déclaré à l'intégration par ORCH.
  'src/backend/modules/search/sources.ts',
  // BAO-22 (analyses, Pareto) : lecture seule `board.getArchive` par `call` (`loadArchivedIds`), pour écarter les cartes
  // archivées du comptage montré dans l'analyse ; aucune écriture de l'archive, aucun calcul du projet (cockpit, rappels, portefeuille).
  'src/renderer/features/analyses/data.ts',
  // D-614 (« Toutes les tâches ») : lecture seule `board.getArchive` par `call`, pour ne pas montrer les cartes archivées, comme le Kanban du
  // projet ; aucune écriture de l'archive, aucun calcul du projet.
  'src/renderer/features/all-tasks/data.ts',
  // Échéance d'une carte d'un tableau libre (`core/domain/work-due.ts`) : une carte archivée n'attend plus rien de la personne
  // (« Mon travail », plan du jour, rappel personnel, automatismes). Lecture seule ; jamais un nombre du projet.
  'src/backend/workspace/board-marks.ts',
  'src/renderer/features/my-work/data.ts',
  // Encart d'une vue (« Cartes ») : il liste ce que la vue montre, comme son export ; `computeCockpit` ne reçoit rien de ces repères.
  'src/renderer/features/projects/CockpitView.tsx',
];
const PATTERN = /board\.getArchive|board\.archiveCards|board\.restoreCards|board\.archiveColumn|board\.restoreColumn|board\.archiveColumnCards|board\.moveAllCards|board\.setIntakeColumn|board_archived_cards|board_archived_columns|board_intake/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

describe('aucun code du projet ne lit l’archive hors des lecteurs déclarés (balayage des sources)', () => {
  it('toute occurrence de `board.getArchive`, des méthodes d’écriture ou de la table est dans le module boards, son contrat, la règle pure ou un écran attribué', () => {
    const root = process.cwd();
    const offenders: string[] = [];
    let seen = 0;
    for (const file of walk(join(root, 'src'))) {
      const rel = relative(root, file).split(sep).join('/');
      const text = readFileSync(file, 'utf8');
      if (!PATTERN.test(text)) continue;
      seen += 1;
      if (MENTION_ONLY.has(rel)) continue;
      if (READERS.some((r) => rel === r || (r.endsWith('/') && rel.startsWith(r)))) continue;
      offenders.push(rel);
    }
    expect(offenders).toEqual([]);
    expect(seen).toBeGreaterThan(0);
  });
  it('le noyau du projet (cockpit, rappels, portefeuille, comptes de projets, charge, dépendances, éléments) ne cite jamais l’archive', () => {
    const root = process.cwd();
    for (const f of ['src/core/domain/cockpit.ts', 'src/core/domain/dashboard.ts', 'src/core/reminders/compute.ts', 'src/core/reminders/board-cards.ts', 'src/core/portfolio/indicators.ts', 'src/core/portfolio/dependencies.ts', 'src/backend/modules/portfolio/service.ts', 'src/backend/modules/core/projects.ts', 'src/core/finance/workload.ts', 'src/backend/modules/core/items.ts', 'src/core/domain/board-done.ts']) {
      expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(/archivedCards|archivedColumns|board_archived|board_intake|getArchive|hiddenCardIds|hiddenIds|withoutArchived|visibleColumns|intakeColumnId|board-archive/);
    }
  });
  it('les lecteurs de la marque « Terminé » de D3 restent inchangés : l’essai de D3 n’est pas modifié par T4 (aucun fichier de D3 ne cite l’archive)', () => {
    const root = process.cwd();
    for (const f of ['src/renderer/features/projects/views/use-done-state.ts', 'src/renderer/features/projects/views/KanbanDoneBox.tsx', 'src/renderer/features/projects/views/kanban-done-messages.ts']) {
      expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(/archive/i);
    }
  });
});

/* ------------------------------------------------------------------------------------------------ T4b : colonnes */

describe('T4b : archiver une colonne, archiver ou déplacer toutes ses cartes ne change aucun nombre du projet (D-66, D-69)', () => {
  async function withColumns() {
    const x = await world();
    const cols = (await x.app.call('board.createColumns', { projectId: x.libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
    await x.app.call('board.placeCard', { itemId: x.late.id, viewKey: VIEW, columnId: cols[1]!.id });
    await x.app.call('board.placeCard', { itemId: x.later.id, viewKey: VIEW, columnId: cols[1]!.id });
    return { ...x, cols: cols as { id: string }[] };
  }
  it('relevé avant et après archiver puis restaurer une colonne (avec ses cartes, dont une en retard et une cochée « Terminé ») : identique à l’octet près', async () => {
    const { app, libre, fixe, cols } = await withColumns();
    const ids = [libre.id, fixe.id];
    const before = await survey(app, ids);
    await app.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: cols[1]!.id });
    expect(await survey(app, ids)).toBe(before);
    await app.call('board.restoreColumn', { projectId: libre.id, viewKey: VIEW, id: cols[1]!.id });
    expect(await survey(app, ids)).toBe(before);
  });
  it('relevé identique après « tout archiver » et après « tout déplacer » : aucune carte ne change d’étape, de rev ni de date', async () => {
    const { app, libre, fixe, late, later, cols } = await withColumns();
    const ids = [libre.id, fixe.id];
    const before = await survey(app, ids);
    await app.call('board.moveAllCards', { projectId: libre.id, viewKey: VIEW, fromId: cols[1]!.id, toId: cols[2]!.id, cards: [{ itemId: late.id, rank: 'V' }, { itemId: later.id, rank: 'W' }] });
    // Le rang d'une carte est écrit (c'est le tableau) : seuls ces champs de la carte peuvent changer, jamais l'étape ni la révision.
    const items = await app.call('items.list', { projectId: libre.id });
    const after = JSON.parse(await survey(app, ids)) as Record<string, unknown>;
    const was = JSON.parse(before) as Record<string, unknown>;
    for (const key of Object.keys(was)) {
      if (key.startsWith('items:') || key.startsWith('project:')) continue;
      expect(JSON.stringify(after[key]), key).toBe(JSON.stringify(was[key]));
    }
    const stripRank = (rows: unknown) => (rows as { rank?: string }[]).map(({ rank: _rank, ...r }) => r);
    expect(stripRank(after[`items:${libre.id}`])).toEqual(stripRank(was[`items:${libre.id}`]));
    expect(items.find((i) => i.id === late.id)).toMatchObject({ state: null, rev: expect.any(Number) });
    await app.call('board.archiveColumnCards', { projectId: libre.id, viewKey: VIEW, columnId: cols[2]!.id, itemIds: [late.id, later.id] });
    const afterArchive = JSON.parse(await survey(app, ids)) as Record<string, unknown>;
    for (const key of Object.keys(was)) {
      if (key.startsWith('items:') || key.startsWith('project:')) continue;
      expect(JSON.stringify(afterArchive[key]), key).toBe(JSON.stringify(was[key]));
    }
    expect(stripRank(afterArchive[`items:${libre.id}`])).toEqual(stripRank(was[`items:${libre.id}`]));
  });
  it('une carte cochée « Terminé » puis rangée dans une colonne archivée garde sa marque', async () => {
    const { app, libre, later, cols } = await withColumns();
    const marks = async () => (await app.call('board.getDone', { projectId: libre.id })).done;
    const before = await marks();
    await app.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: cols[1]!.id });
    expect(await marks()).toEqual(before);
    expect(before.map((d) => d.itemId)).toEqual([later.id]);
  });
});
