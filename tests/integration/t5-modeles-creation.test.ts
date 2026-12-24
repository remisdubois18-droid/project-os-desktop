/**
 * T5b, étape 7 (UC-16, UC-37, D-66, D-69) : créer une carte **depuis un modèle de carte** (`runTemplateCard`, sans React, `call` du poste
 * d'essai) contre le vrai module, et le non-effet : un modèle ne change aucun nombre du projet autrement que « +1 carte » par carte créée.
 * Balayage statique : un modèle n'est lu que par le tableau. Aucun import d'un `.tsx` (piège 2). Essai écrit dans la même passe que le
 * code (écart à « essais d'abord », dit au journal de la fiche). Horloge injectée, aucune date du jour.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { runTemplateCard, type CopyCall } from '../../src/renderer/features/projects/views/card-copy-run';
import { montage, type Montage } from './t5-modeles-montage';

let m: Montage | null = null;
afterEach(() => m?.env.cleanup());
const TODAY = '2026-10-29';
const callOf = (app: BackendApp): CopyCall => (method, params) => (app.call as (m: string, p: unknown) => Promise<unknown>)(method, params);
const entriesOf = async (app: BackendApp, id: string) => (await app.call('checklist.list', { itemId: id })).entries.map((e) => e.text);

async function saved(app: BackendApp, projectId: string, over: Record<string, unknown> = {}) {
  const params = { projectId, typeKey: 'action', title: 'Compte rendu', fields: { description: 'À remplir' }, labelNames: ['Urgent', 'Client'], entries: ['Première', 'Seconde', 'Troisième'], ...over };
  const { id } = await app.call('board.saveTemplate', params as never);
  const t = (await app.call('board.getTemplates', { projectId })).templates.find((x) => x.id === id)!;
  return { id, recipe: { typeKey: t.typeKey, fields: t.fields, labelNames: t.labelNames, entries: t.entries } };
}

describe('créer une carte depuis un modèle', () => {
  it('champs repris, étiquettes retrouvées par leur nom, cases dans l’ordre décochées, carte en bas de la colonne ; le modèle ne change pas', async () => {
    m = await montage();
    const { app, libre, doing, todo } = m;
    for (const name of ['Urgent', 'Client']) await app.call('label.create', { projectId: libre.id, name, color: 'rouge' });
    const other = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Déjà là' }))!;
    await app.call('board.placeCard', { itemId: other.id, viewKey: 'kanban', columnId: doing.id, rank: 'a1' });
    const { recipe } = await saved(app, libre.id);
    const before = JSON.stringify((await app.call('board.getTemplates', { projectId: libre.id })).templates);
    const r = await runTemplateCard(callOf(app), libre.id, recipe, 'Mon compte rendu', { viewKey: 'kanban', columnId: doing.id });
    expect(r.failures).toEqual([]);
    expect(r).toMatchObject({ placed: true, missingLabels: [], labelsDone: 2, entriesDone: 3 });
    const card = await app.call('items.get', { id: r.item!.id });
    expect(card).toMatchObject({ title: 'Mon compte rendu', typeKey: 'action', fields: { description: 'À remplir' } });
    expect(await entriesOf(app, card.id)).toEqual(['Première', 'Seconde', 'Troisième']);
    expect((await app.call('checklist.list', { itemId: card.id })).entries.every((e) => e.done === false)).toBe(true);
    const names = (await app.call('label.get', { projectId: libre.id })).assignments.filter((a) => a.itemId === card.id).length;
    expect(names).toBe(2);
    expect(app.requireSession().db.get<{ column_id: string }>('SELECT column_id FROM board_placements WHERE item_id = ?', card.id)?.column_id).toBe(doing.id);
    expect(JSON.stringify((await app.call('board.getTemplates', { projectId: libre.id })).templates)).toBe(before);
    // Première colonne (reçoit les cartes nouvelles) : rien à ranger.
    const r2 = await runTemplateCard(callOf(app), libre.id, recipe, 'Dans la première', { viewKey: 'kanban', columnId: null });
    expect(r2.failures).toEqual([]);
    expect(r2.placed).toBe(true);
    expect(app.requireSession().db.all('SELECT 1 FROM board_placements WHERE item_id = ?', r2.item!.id)).toEqual([]);
    void todo;
  });

  it('étiquette renommée ou retirée entre l’enregistrement et l’usage : non posée, nommée entière ; les autres sont posées', async () => {
    m = await montage();
    const { app, libre, doing } = m;
    const urgent = (await app.call('label.create', { projectId: libre.id, name: 'Urgent', color: 'rouge' })).labels.find((l) => l.name === 'Urgent')!;
    const client = (await app.call('label.create', { projectId: libre.id, name: 'Client', color: 'bleu' })).labels.find((l) => l.name === 'Client')!;
    const { recipe } = await saved(app, libre.id);
    await app.call('label.update', { projectId: libre.id, id: client.id, name: 'Client renommé' });
    const r = await runTemplateCard(callOf(app), libre.id, recipe, 'Titre', { viewKey: 'kanban', columnId: doing.id });
    expect(r.missingLabels).toEqual(['Client']);
    expect(r.labelsDone).toBe(1);
    await app.call('label.remove', { projectId: libre.id, id: urgent.id });
    const r2 = await runTemplateCard(callOf(app), libre.id, recipe, 'Titre 2', { viewKey: 'kanban', columnId: doing.id });
    expect(r2.missingLabels.sort()).toEqual(['Client', 'Urgent']);
    expect(r2.labelsDone).toBe(0);
    // Le modèle n'a pas pendu : il se lit toujours, noms intacts.
    expect((await app.call('board.getTemplates', { projectId: libre.id })).templates[0]!.labelNames.sort()).toEqual(['Client', 'Urgent']);
  });

  it('type à étapes : la carte commence au statut de départ de son type ; type retiré de la méthode entre-temps : rien n’est créé, la raison est dite', async () => {
    m = await montage();
    const { app, libre } = m;
    const fixe = await app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
    const { id, recipe } = await saved(app, fixe.id, { labelNames: [], entries: [] });
    const detail = await app.call('projects.get', { id: fixe.id });
    const initial = detail.method.definition.workflows[0]!.initial;
    const r = await runTemplateCard(callOf(app), fixe.id, recipe, 'À étapes', null);
    expect(r.item!.state).toBe(initial);
    const count = (await app.call('items.list', { projectId: libre.id })).length;
    app.requireSession().db.run('UPDATE board_card_templates SET type_key = ? WHERE id = ?', 'type-disparu', id);
    const t = (await app.call('board.getTemplates', { projectId: fixe.id })).templates[0]!;
    const gone = await runTemplateCard(callOf(app), fixe.id, { typeKey: t.typeKey, fields: t.fields, labelNames: t.labelNames, entries: t.entries }, 'Type disparu', null);
    expect(gone.item).toBeNull();
    expect(gone.failures[0]!.stage).toBe('create');
    expect(gone.failures[0]!.message.length).toBeGreaterThan(0);
    expect((await app.call('items.list', { projectId: libre.id })).length).toBe(count);
  });

  it('une colonne à sa limite n’empêche rien : la limite signale, elle ne bloque jamais', async () => {
    m = await montage();
    const { app, libre, doing } = m;
    await app.call('board.setLimit', { projectId: libre.id, viewKey: 'kanban', columnKey: doing.id, limit: 1 });
    const { recipe } = await saved(app, libre.id, { labelNames: [], entries: [] });
    for (const title of ['Une', 'Deux']) {
      const r = await runTemplateCard(callOf(app), libre.id, recipe, title, { viewKey: 'kanban', columnId: doing.id });
      expect(r.placed).toBe(true);
    }
    expect(app.requireSession().db.all('SELECT 1 FROM board_placements WHERE column_id = ?', doing.id)).toHaveLength(2);
  });

  it('projet clos : la création est refusée, rien n’est écrit', async () => {
    m = await montage();
    const { app, libre, doing } = m;
    const { recipe } = await saved(app, libre.id);
    const p = (await app.call('projects.get', { id: libre.id })).project;
    await app.call('projects.close', { id: libre.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    const r = await runTemplateCard(callOf(app), libre.id, recipe, 'Refusée', { viewKey: 'kanban', columnId: doing.id });
    expect(r.item).toBeNull();
    expect(await app.call('items.list', { projectId: libre.id })).toEqual([]);
  });
});

describe('non-effet (D-66, D-69) : un modèle ne change aucun nombre du projet autrement que « +1 carte »', () => {
  it('enregistrer, archiver et restaurer un modèle : relevé du projet identique à l’octet près ; créer une carte depuis lui : +1 carte, aucun retard, aucune étape, rien d’autre', async () => {
    m = await montage();
    const { app, libre, doing } = m;
    await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'En retard', fields: { echeance: '2026-10-01' } });
    await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'À venir', fields: { echeance: '2026-12-01' } });
    const survey = async () => {
      const detail = await app.call('projects.get', { id: libre.id });
      const items = await app.call('items.list', { projectId: libre.id, includeDeleted: true });
      return {
        project: detail.project,
        items,
        cockpit: computeCockpit(detail.method.definition, items, TODAY),
        closure: await app.call('projects.closureOverview', { id: libre.id }),
        done: (await app.call('board.getDone', { projectId: libre.id })).done,
        archive: (await app.call('board.getArchive', { projectId: libre.id, viewKey: 'kanban' })).cards,
        board: await app.call('board.get', { projectId: libre.id, viewKey: 'kanban' }),
      };
    };
    const before = JSON.stringify(await survey());
    const { id, recipe } = await saved(app, libre.id, { labelNames: [], entries: [], fields: {} });
    await app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' });
    await app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' });
    expect(JSON.stringify(await survey())).toBe(before);
    // Une carte sans date créée depuis le modèle : +1 carte, les retards du cockpit ne bougent pas.
    const overdueBefore = computeCockpit((await app.call('projects.get', { id: libre.id })).method.definition, await app.call('items.list', { projectId: libre.id }), TODAY).overdue.length;
    const r = await runTemplateCard(callOf(app), libre.id, recipe, 'Neuve', { viewKey: 'kanban', columnId: doing.id });
    const after = await survey();
    expect(after.items.length).toBe(JSON.parse(before).items.length + 1);
    expect(after.cockpit.overdue.length).toBe(overdueBefore);
    expect(after.items.filter((i) => i.id !== r.item!.id)).toEqual(JSON.parse(before).items);
    expect(JSON.stringify(after.closure)).toBe(JSON.stringify(JSON.parse(before).closure));
  });
});

/* ----------------------------------------------------------------------------------------- Balayage statique */

// La grille fine des droits (EQUIPE-DROITS G1a) et les profils de droits (S2a) classent chaque méthode du catalogue : simple
// mention, comme le catalogue.
// FDP-08 (D-469) : `everything-labels.ts` nomme les tables où la recherche d'une personne a trouvé une donnée, sans créer de carte.
// `team/changes/sound.ts` (D-532) : dit la forme attendue de leurs valeurs reçues. `team/changes/catalog.ts` : dit de quoi dépend une ligne de ces tables pour l'échanger entre ordinateurs, sans rien en calculer.
// `team/changes/tidy.ts` (D-532) : retire du registre le nom d’une étiquette de modèle quand le projet est effacé pour de bon.
// `team/rights` (D-535) : dit quel droit demande l'écriture de ces tables ; les lignes d'un lot y sont jugées, jamais lues dans la base.
// `team/review/words.ts` (D-537) : le mot montré pour chaque table échangée, quand deux saisies sont à vérifier.
// `projectfile/references.ts` : dit quelle ligne désigne chaque colonne `*_id` du fichier du projet, sans lire ces tables.
const MENTION_ONLY = new Set(['src/backend/modules/projectfile/references.ts', 'src/core/journal/action-labels.ts', 'src/backend/modules/people/everything-labels.ts', 'src/backend/modules/team/changes/catalog.ts', 'src/backend/modules/team/changes/sound.ts', 'src/backend/modules/team/changes/tidy.ts', 'src/backend/modules/team/review/words.ts', 'src/core/team/rights/tables.ts']);
/** Où un modèle de carte se lit : le module `boards`, son contrat, la règle pure, le hook et les écrans des modèles. */
const READERS = [
  // T9b : copie d'un tableau vers un projet neuf et modèles de tableau (lectures du tableau d'origine, écritures sur le projet neuf).
  'src/renderer/features/projects/views/board-copy-run.ts',
  'src/renderer/features/projects/views/use-board-copy.ts',
  'src/renderer/features/projects/NewFromModelDialog.tsx',
  'src/backend/modules/boards/',
  // CAL-i : la copie des jours portés par un prêt nomme les personnes des modèles de carte non archivés (lecture seule).
  'src/backend/modules/workcal/lent.ts',
  // Export sans noms : les personnes des champs d'un modèle y sont relevées, pour les remplacer (lignes déjà exportées).
  'src/backend/modules/backup/anonymize.ts',
  'src/core/contracts/api/boards.ts',
  'src/core/domain/board-templates.ts',
  'src/renderer/features/projects/views/use-templates-state.ts',
  'src/renderer/features/projects/CardReuse.tsx',
  // T11a : un bouton de tableau peut créer une carte depuis un modèle (lecture des modèles, `runTemplateCard` de T5) ; le module vérifie que le modèle est du projet.
  'src/backend/modules/automations/service.ts',
  'src/renderer/features/projects/views/automation-run.ts',
  'src/renderer/features/projects/views/use-automations.ts',
  // T11c : l'ouverture lit les modèles de carte (`board.getTemplates`) pour créer la carte d'une répétition (`runTemplateCard`).
  'src/renderer/features/projects/views/use-open-repeats.ts',
  // D-535 : régler une répétition ou un bouton demande le droit sur le type de carte que son modèle crée.
  'src/core/team/rights/judge.ts',
];
const PATTERN = /board\.getTemplates|board\.saveTemplate|board\.archiveTemplate|board\.restoreTemplate|board_card_template/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

describe('un modèle de carte n’est lu que par le tableau (balayage des sources, jumeau de t4-sans-effet)', () => {
  it('toute occurrence des méthodes ou des tables des modèles est dans le module boards, son contrat, la règle pure, le hook ou la fiche', () => {
    const root = process.cwd();
    const offenders: string[] = [];
    let seen = 0;
    for (const file of walk(join(root, 'src'))) {
      const rel = relative(root, file).split(sep).join('/');
      if (!PATTERN.test(readFileSync(file, 'utf8'))) continue;
      seen += 1;
      if (MENTION_ONLY.has(rel) || READERS.some((r) => rel === r || (r.endsWith('/') && rel.startsWith(r)))) continue;
      offenders.push(rel);
    }
    expect(offenders).toEqual([]);
    expect(seen).toBeGreaterThan(4);
  });
  it('le noyau du projet (cockpit, tableau de bord, rappels, portefeuille) ne cite jamais un modèle de carte', () => {
    for (const f of ['src/core/domain/cockpit.ts', 'src/core/domain/dashboard.ts', 'src/core/reminders/compute.ts', 'src/core/reminders/board-cards.ts', 'src/core/portfolio/indicators.ts', 'src/core/portfolio/dependencies.ts']) {
      expect(readFileSync(join(process.cwd(), f), 'utf8'), f).not.toMatch(/Template|board_card_template|board-templates/);
    }
  });
});
