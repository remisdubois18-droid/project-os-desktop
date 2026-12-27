/**
 * D3 — l'essai qui porte D-66 : « en aucun cas le Kanban fait avancer le projet ». Cocher, décocher, recocher la case
 * « Terminé » d'une carte ne change **aucun nombre du projet** : ni étape, ni avancement, ni retards (tableau de bord,
 * cockpit), ni rappels, ni portefeuille, ni liste des projets, ni charge, ni dépendances. Le relevé complet est pris avant et
 * après ; il est identique à l'octet près, hors Journal et historique (dernière activité du portefeuille mise à part).
 * Balayage des sources : aucun code du projet ne lit la marque (`board.getDone`, table `board_done`).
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
  return { app, libre, fixe, late, later, stepLate };
}

/** Tout ce que le projet calcule, hors Journal. */
async function survey(app: BackendApp, ids: string[]) {
  const out: Record<string, unknown> = {};
  out.projects = await app.call('projects.list', {});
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
    reminderProjects.push({ id, name: detail.project.name, definition, items });
  }
  out.reminders = computeReminders(reminderProjects, TODAY);
  return JSON.stringify(out);
}

describe('cocher ne change aucun nombre du projet (D-66)', () => {
  it('relevé avant et après cocher, décocher, recocher : identique à l’octet près', async () => {
    const { app, libre, fixe, late, later } = await world();
    const ids = [libre.id, fixe.id];
    const before = await survey(app, ids);
    expect(before.length).toBeGreaterThan(2000);
    await app.call('board.setDone', { itemId: late.id, done: true });
    await app.call('board.setDone', { itemId: later.id, done: true });
    expect(await survey(app, ids)).toBe(before);
    await app.call('board.setDone', { itemId: late.id, done: false });
    expect(await survey(app, ids)).toBe(before);
    await app.call('board.setDone', { itemId: late.id, done: true });
    expect(await survey(app, ids)).toBe(before);
  });
  it('une carte cochée dont l’échéance est dépassée reste en retard au cockpit et aux rappels (voulu : c’est le projet qui décide)', async () => {
    const { app, libre, late } = await world();
    const detail = await app.call('projects.get', { id: libre.id });
    const overdueIds = async () => computeCockpit(detail.method.definition, await app.call('items.list', { projectId: libre.id }), TODAY).overdue.map((e) => e.id);
    const before = await overdueIds();
    await app.call('board.setDone', { itemId: late.id, done: true });
    expect(await overdueIds()).toEqual(before);
  });
  it('cocher n’écrit rien dans items (ni rev, ni updated_*) : seule la table board_done et le Journal changent', async () => {
    const { app, late } = await world();
    const db = app.requireSession().db;
    const row = () => db.get<Record<string, unknown>>('SELECT * FROM items WHERE id = ?', late.id);
    const counts = () => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n;
    const before = row();
    const n = counts();
    await app.call('board.setDone', { itemId: late.id, done: true });
    expect(row()).toEqual(before);
    expect(counts()).toBe(n);
  });
});

/** Fichiers où une mention de `board.getDone` ou de `board_done` n'est pas une lecture (registres, libellés, contrats). */
// La grille fine des droits (EQUIPE-DROITS G1a) et les profils de droits (S2a, S2c) classent chaque méthode du catalogue : simple
// mention, comme le catalogue.
// `team/changes/catalog.ts` (D-532) : dit de quoi dépend une ligne de ces tables pour l'échanger entre ordinateurs, sans rien en calculer.
// `team/rights` (D-535) : dit quel droit demande l'écriture de ces tables ; les lignes d'un lot y sont jugées, jamais lues dans la base.
// `team/review/words.ts` (D-537) : le mot montré pour chaque table échangée, quand deux saisies sont à vérifier.
// `projectfile/references.ts` : dit quelle ligne désigne chaque colonne `*_id` du fichier du projet, sans lire ces tables.
const MENTION_ONLY = new Set(['src/backend/modules/projectfile/references.ts', 'src/core/journal/action-labels.ts', 'src/backend/modules/team/changes/catalog.ts', 'src/backend/modules/team/review/words.ts', 'src/core/team/rights/tables.ts']);
/** Où la lecture de la marque est permise : le module `boards`, son contrat, le calcul du tableau et les écrans attribués. */
const READERS = [
  'src/backend/modules/boards/',
  'src/backend/modules/myday/service.ts', // lot Tâches : cocher depuis « Mon plan du jour » avance aussi une répétition
  'src/core/contracts/api/boards.ts',
  'src/core/domain/board-done.ts',
  'src/renderer/features/projects/views/KanbanDoneBox.tsx',
  'src/renderer/features/projects/views/kanban-done-messages.ts',
  'src/renderer/features/projects/views/use-done-state.ts',
  // T11a : les boutons lisent la marque (aperçu, exécution) pour la poser ou la défaire par `board.setDone`, jamais pour un calcul du projet.
  'src/renderer/features/projects/views/automation-run.ts',
  'src/renderer/features/projects/views/use-automations.ts',
  // T12a : une règle automatique range, coche « Terminé » ou archive la carte du geste (méthodes existantes, droits lus avant) ; jamais un calcul du projet.
  'src/renderer/features/projects/views/rules-run.ts',
  'src/renderer/features/projects/views/use-rules-engine.ts',
  // T12c : une règle d'échéance lit la case « Terminé » (condition « n'est pas terminée ») et la coche ou décoche ; jamais un calcul du projet.
  'src/renderer/features/projects/views/rules-due.ts',
  // T11b/T11c : l'avance d'une échéance exige la carte cochée (le service lit la marque pour refuser sinon) ; l'ouverture lit la marque pour ranger la copie (limites) — jamais un calcul du projet.
  'src/backend/modules/automations/service.ts',
  'src/renderer/features/projects/views/use-due-repeat.ts',
  'src/renderer/features/projects/views/use-open-repeats.ts',
  'src/renderer/features/projects/views/KanbanView.tsx',
  'src/renderer/features/projects/views/KanbanCard.tsx',
  'src/renderer/features/projects/ItemEditor.tsx',
  // TL1b (D-69) : les rappels des cartes du tableau sont propres au Kanban ; une carte cochée « Terminé » n'y rappelle rien. Lecture seule,
  // dans le chargeur de l'écran des rappels ; le calcul du projet (cockpit, rappels du projet, portefeuille…) ne cite toujours jamais la marque
  // (l'essai suivant le prouve). Passage accordé par ORCH le 2026-10-30.
  'src/renderer/features/reminders/data.ts',
  // D-603 : pour un type sans statuts, « terminé » se dit par cette case ; les automatismes et les rappels de la personne la lisent comme un statut terminé.
  'src/backend/modules/flows/service.ts',
  'src/backend/modules/reminders/service.ts',
  // D-614 (« Toutes les tâches ») : Kanban de tous les projets ; la marque y range la carte dans « Terminé », et le déplacement la pose ou la
  // retire par `board.setDone`, comme dans le Kanban du projet ; jamais un calcul du projet.
  'src/renderer/features/all-tasks/data.ts',
  'src/renderer/features/all-tasks/ProjectMover.tsx',
  // Échéance d'une carte d'un tableau libre (`core/domain/work-due.ts`) : une carte cochée n'est plus un travail à faire pour la personne
  // (« Mon travail », plan du jour, recherche filtrée, rappel personnel, automatismes). Lecture seule ; jamais un nombre du projet.
  'src/backend/workspace/board-marks.ts',
  'src/backend/modules/search/sources.ts',
  'src/renderer/features/my-work/data.ts',
  // Encart d'une vue (« Cartes ») : il liste ce que la vue montre, comme son export ; `computeCockpit` ne reçoit rien de ces repères.
  'src/renderer/features/projects/CockpitView.tsx',
  // D-563 : « Mon plan du jour » montre faite la carte cochée d'un tableau libre, que la personne y a placée elle-même. Plan privé du poste ; jamais
  // un calcul du projet.
  'src/backend/modules/myday/service.ts',
  // D-636, D-637 : l'export de « Toutes les tâches » reprend la case comme l'écran ; un élément garde son état « Terminé » en changeant de projet.
  'src/backend/modules/documents/portfolio-sheets.ts',
  'src/renderer/features/projects/transfer/transfer-run.ts',
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

describe('aucun code du projet ne lit la marque (balayage des sources)', () => {
  it('toute occurrence de `board.getDone` ou de la table `board_done` est dans le module boards, son contrat, ou un écran attribué', () => {
    const root = process.cwd();
    const offenders: string[] = [];
    let seen = 0;
    for (const file of walk(join(root, 'src'))) {
      const rel = relative(root, file).split(sep).join('/');
      const text = readFileSync(file, 'utf8');
      if (!/board\.getDone|board_done/.test(text)) continue;
      seen += 1;
      if (MENTION_ONLY.has(rel)) continue;
      if (READERS.some((r) => rel === r || (r.endsWith('/') && rel.startsWith(r)))) continue;
      offenders.push(rel);
    }
    expect(offenders).toEqual([]);
    expect(seen).toBeGreaterThan(0);
  });
  it('le noyau du projet (cockpit, rappels, portefeuille, comptes de projets, charge, dépendances) ne cite jamais la marque', () => {
    const root = process.cwd();
    for (const f of ['src/core/domain/cockpit.ts', 'src/core/domain/dashboard.ts', 'src/core/reminders/compute.ts', 'src/core/portfolio/indicators.ts', 'src/core/portfolio/dependencies.ts', 'src/backend/modules/portfolio/service.ts', 'src/backend/modules/core/projects.ts', 'src/core/finance/workload.ts', 'src/backend/modules/core/items.ts']) {
      expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(/board_done|getDone|setDone|doneAt/);
    }
  });
});
