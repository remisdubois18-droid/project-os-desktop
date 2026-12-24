/**
 * Colonnes d'un tableau Kanban après un changement de version de la méthode (studio-1, UC-14, UC-16), sur l'API réelle : chaque statut
 * a sa colonne liée (`startColumnId`), les réglages de la personne restent, et le retour à l'ancienne version remet l'état d'avant.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { boardsModule } from '../../src/backend/modules/boards';
import { startColumnId } from '../../src/backend/modules/boards/migrations';
import type { MethodDefinition, WorkflowDef } from '../../src/core/contracts/method';
import { compareFreeColumns, freeBoardColumns } from '../../src/core/domain/board';
import { intakeColumnId } from '../../src/core/domain/board-archive';
import { effectivePlacements, followsStatusOf } from '../../src/core/domain/board-status';
import { rankBetween } from '../../src/core/domain/rank';
import { testEnv, type TestEnv } from '../helpers/backend';
import { creer, echanger, etat, fermerPostes, postes, suivre } from '../helpers/postes';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
  fermerPostes();
});

type Edit = (def: MethodDefinition, flow: WorkflowDef) => void;
const KEY = 'org.chantier';
const VIEW = 'kanban';
const DEPART = ['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée'];

/** Publie une version de la méthode d'essai : la première part de la méthode simple, les suivantes de la version d'avant. */
async function publier(app: BackendApp, edit: Edit = () => undefined, from?: string): Promise<string> {
  const draft = await app.call('methods.createDraft', from ? { from: { key: KEY, version: from } } : { from: { key: 'builtin.simple', version: '1.6.0' }, key: KEY, name: 'Chantier type' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  edit(def, def.workflows.find((w) => w.key === 'action')!);
  await app.call('methods.updateDraft', { key: KEY, version: draft.version, definition: def });
  await app.call('methods.publish', { key: KEY, version: draft.version });
  return draft.version;
}
/** « Bloquée » remplacée par « En attente », au même endroit ; « En cours » s'appelle « En traitement ». */
const REMPLACE: Edit = (def, flow) => {
  flow.states = flow.states.map((s) => (s.key === 'bloquee' ? { key: 'en_attente', label: 'En attente', category: 'active' } : s.key === 'en_cours' ? { ...s, label: 'En traitement' } : s));
  for (const r of def.objectTypes.find((t) => t.key === 'action')!.rules ?? []) {
    if (r.key === 'responsable_si_en_cours') r.condition = { op: 'any', conditions: [{ op: 'neq', field: 'state', value: 'en_cours' }, { op: 'filled', field: 'responsable' }] };
  }
};
const EN_ATTENTE = { action: { bloquee: 'en_attente' } };

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const v1 = await publier(app);
  const projectId = (await app.call('projects.create', { name: 'Chantier A', methodKey: KEY })).id;
  return { app, v1, projectId, ...gestes(app, projectId) };
}
function gestes(app: BackendApp, projectId: string) {
  const etatDe = (viewKey = VIEW) => app.call('board.get', { projectId, viewKey });
  const colonne = async (label: string, viewKey = VIEW) => (await etatDe(viewKey)).columns.find((c) => c.label === label)!;
  return {
    etatDe,
    colonne,
    carte: async (title: string, to?: string, viewKey = VIEW) => {
      const item = await app.call('items.create', { projectId, typeKey: 'action', title, fields: { responsable: 'Camille' } });
      if (!to) return item.id;
      // Comme à l'écran : la carte change de statut, puis se range dans la colonne de ce statut.
      await app.call('items.transition', { id: item.id, rev: item.rev, to });
      await app.call('board.placeCard', { itemId: item.id, viewKey, columnId: startColumnId(projectId, viewKey, to) });
      return item.id;
    },
    passer: async (toVersion: string, stateMappings?: Record<string, Record<string, string>>) => {
      const { project } = await app.call('projects.get', { id: projectId });
      return (await app.call('projects.migrate', { id: projectId, rev: project.rev, toVersion, acceptDataLoss: true, ...(stateMappings ? { stateMappings } : {}) })).migration.id;
    },
    revenir: async (migrationId: string) => {
      const { project } = await app.call('projects.get', { id: projectId });
      await app.call('projects.revertMigration', { id: projectId, rev: project.rev, migrationId });
    },
    /** Ce que montre le tableau : colonnes visibles, dans l'ordre, et leurs cartes. */
    vu: async (viewKey = VIEW): Promise<Record<string, string[]>> => {
      const s = await etatDe(viewKey);
      const archive = await app.call('board.getArchive', { projectId, viewKey });
      const archived = new Set(archive.columns.map((c) => c.columnId));
      const columns = s.columns.filter((c) => !archived.has(c.id)).sort(compareFreeColumns);
      const cards = (await app.call('items.list', { projectId })).filter((i) => i.typeKey === 'action');
      const statusColumns = (s.statusColumns ?? []).filter((c) => !archived.has(c.columnId));
      const placed = effectivePlacements(cards, s.placements, { follows: followsStatusOf(s.statusChoice ?? null), statusColumns, archivedStatusColumns: (s.statusColumns ?? []).filter((c) => archived.has(c.columnId)), visibleIds: new Set(columns.map((c) => c.id)), knownIds: new Set(s.columns.map((c) => c.id)) });
      const shown = freeBoardColumns(columns, cards.filter((c) => !archived.has(placed.find((p) => p.itemId === c.id)?.columnId ?? '')), placed, undefined, intakeColumnId(s.columns, archived, archive.intakeColumnId ?? null));
      return Object.fromEntries(shown.columns.map((c) => [c.label, c.cardIds.map((id) => cards.find((x) => x.id === id)!.title).sort()]));
    },
    lignes: () => {
      const db = app.requireSession().db;
      return Object.fromEntries(['board_columns', 'board_placements', 'board_archived_columns', 'board_intake', 'board_limits'].map((t) => [t, db.all(`SELECT * FROM ${t} WHERE project_id = ? ORDER BY 1, 2`, projectId)]));
    },
    journal: async () => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.entityKind === 'board').map((e) => [e.action, (e.data as { summary: string }).summary]),
  };
}

describe('studio-1 : un statut ajouté ou remplacé a sa colonne', () => {
  it('la carte passée à « En attente » est dans « En attente », à la place de « Bloquée » ; la colonne vide de l’ancien statut est archivée ; le nom suit', async () => {
    const t = await setup();
    await t.carte('Commander les écrans', 'bloquee');
    await t.carte('Préparer la maquette');
    const v2 = await publier(t.app, REMPLACE, t.v1);
    await t.passer(v2, EN_ATTENTE);
    expect(await t.vu()).toEqual({ 'À faire': ['Préparer la maquette'], 'En traitement': [], 'En attente': ['Commander les écrans'], Terminée: [], Annulée: [] });
    expect((await t.colonne('En attente')).id).toBe(startColumnId(t.projectId, VIEW, 'en_attente'));
    expect((await t.app.call('board.getArchive', { projectId: t.projectId, viewKey: VIEW })).columns.map((c) => c.columnId)).toEqual([startColumnId(t.projectId, VIEW, 'bloquee')]);
    expect(await t.journal()).toContainEqual(['board.methodFollowed', 'Tableau « Kanban », version 1.1.0. Colonne « En attente » ajoutée. Colonne « En cours » renommée « En traitement ». Colonne « Bloquée » archivée : ce statut n’existe plus.']);
  });

  it('le nouveau statut se met à sa place parmi des colonnes déplacées, renommées ou ajoutées par la personne', async () => {
    const t = await setup();
    const { id } = await t.colonne('En cours');
    await t.app.call('board.updateColumn', { projectId: t.projectId, id, label: 'En route' });
    await t.app.call('board.updateColumn', { projectId: t.projectId, id: (await t.colonne('Terminée')).id, rank: rankBetween(null, (await t.colonne('À faire')).rank) });
    await t.app.call('board.createColumn', { projectId: t.projectId, viewKey: VIEW, label: 'À trier', rank: 'z' });
    const avant = (await t.etatDe()).columns.map((c) => c.label);
    expect(avant).toEqual(['Terminée', 'À faire', 'En route', 'Bloquée', 'Annulée', 'À trier']);
    const v2 = await publier(t.app, (def, flow) => {
      flow.states.splice(2, 0, { key: 'en_recette', label: 'En recette', category: 'active' });
      flow.states.push({ key: 'classee', label: 'Classée', category: 'done' });
      flow.states.find((s) => s.key === 'en_cours')!.label = 'En traitement';
      expect(def.views.some((v) => v.key === VIEW)).toBe(true);
    }, t.v1);
    await t.passer(v2);
    // « En route » est un nom de la personne : il reste.
    expect(Object.keys(await t.vu())).toEqual(['Terminée', 'À faire', 'En route', 'En recette', 'Bloquée', 'Annulée', 'Classée', 'À trier']);
  });

  it('une vue Kanban nouvelle s’ouvre avec toutes ses colonnes, les cartes au bon endroit', async () => {
    const t = await setup();
    await t.carte('Commander les écrans', 'terminee');
    await t.carte('Préparer la maquette');
    const v2 = await publier(t.app, (def) => def.views.push({ key: 'neuf', label: 'Tableau neuf', kind: 'kanban', typeKeys: ['action'] }), t.v1);
    await t.passer(v2);
    expect(await t.vu('neuf')).toEqual({ 'À faire': ['Préparer la maquette'], 'En cours': [], Bloquée: [], Terminée: ['Commander les écrans'], Annulée: [] });
    const neuf = await t.app.call('projects.create', { name: 'Neuf', methodKey: KEY });
    const voisin = gestes(t.app, neuf.id);
    expect((await t.etatDe('neuf')).columns.map((c) => [c.label, c.rank])).toEqual((await voisin.etatDe('neuf')).columns.map((c) => [c.label, c.rank]));
  });

  it('un passage qui ne change aucun statut n’écrit rien dans les tableaux', async () => {
    const t = await setup();
    await t.carte('Commander les écrans', 'bloquee');
    const avant = t.lignes();
    const v2 = await publier(t.app, (def) => void (def.objectTypes.find((x) => x.key === 'action')!.fields[0]!.label = 'Autre nom'), t.v1);
    await t.passer(v2);
    expect(t.lignes()).toEqual(avant);
    expect(await t.journal()).toHaveLength(1);
  });

  it('un projet passé avant la correction : les colonnes manquantes viennent au passage suivant', async () => {
    const t = await setup();
    const v2 = await publier(t.app, REMPLACE, t.v1);
    await t.passer(v2, EN_ATTENTE);
    const db = t.app.requireSession().db;
    db.run('DELETE FROM board_columns WHERE id = ?', startColumnId(t.projectId, VIEW, 'en_attente'));
    const v3 = await publier(t.app, (_def, flow) => void flow.states.push({ key: 'classee', label: 'Classée', category: 'done' }), v2);
    await t.passer(v3);
    expect(Object.keys(await t.vu())).toEqual(['À faire', 'En traitement', 'En attente', 'Terminée', 'Annulée', 'Classée']);
  });
});

describe('studio-1 : rien de ce que la personne a rangé n’est perdu', () => {
  it('colonne d’un statut retiré renommée par la personne, ou choisie pour les cartes nouvelles : elle reste, visible', async () => {
    const t = await setup();
    const bloquee = await t.colonne('Bloquée');
    await t.app.call('board.updateColumn', { projectId: t.projectId, id: bloquee.id, label: 'Chez le fournisseur' });
    const v2 = await publier(t.app, REMPLACE, t.v1);
    await t.carte('Commander les écrans', 'bloquee');
    await t.passer(v2, EN_ATTENTE);
    // La carte suit son nouveau statut ; la colonne de la personne reste, vide.
    expect(await t.vu()).toMatchObject({ 'Chez le fournisseur': [], 'En attente': ['Commander les écrans'] });
  });

  it('colonne citée par une règle : elle reste, et la règle agit toujours', async () => {
    const t = await setup();
    const { id } = await t.colonne('Bloquée');
    await t.app.call('rule.create', { projectId: t.projectId, viewKey: VIEW, name: 'Blocage', spec: { when: { kind: 'arrives', column: id }, only: [], then: [{ kind: 'move', column: (await t.colonne('À faire')).id }] }, enabled: true });
    await t.passer(await publier(t.app, REMPLACE, t.v1), EN_ATTENTE);
    expect(Object.keys(await t.vu())).toContain('Bloquée');
    expect((await t.app.call('rule.list', { projectId: t.projectId })).rules.map((r) => r.problem)).toEqual([null]);
  });

  it('colonne de la carte nouvelle archivée par la personne : la carte reste visible dans l’ancienne colonne, qui n’est pas archivée', async () => {
    const t = await setup();
    await t.carte('Commander les écrans', 'bloquee');
    await t.app.call('board.archiveColumn', { projectId: t.projectId, viewKey: VIEW, id: (await t.colonne('Terminée')).id });
    const v2 = await publier(t.app, (def, flow) => {
      REMPLACE(def, flow);
      flow.states = flow.states.filter((s) => s.key !== 'en_attente');
    }, t.v1);
    await t.passer(v2, { action: { bloquee: 'terminee' } });
    expect(await t.vu()).toEqual({ 'À faire': [], 'En traitement': [], Bloquée: ['Commander les écrans'], Annulée: [] });
  });

  it('colonne archivée par la personne : elle reste archivée avec ses cartes, et son nom suit celui du statut', async () => {
    const t = await setup();
    await t.carte('Relire le contrat', 'en_cours');
    const { id } = await t.colonne('En cours');
    await t.app.call('board.archiveColumn', { projectId: t.projectId, viewKey: VIEW, id });
    const v2 = await publier(t.app, REMPLACE, t.v1);
    await t.passer(v2);
    expect(Object.keys(await t.vu())).toEqual(['À faire', 'En attente', 'Terminée', 'Annulée']);
    expect((await t.etatDe()).columns.find((c) => c.id === id)!.label).toBe('En traitement');
  });

  it('en « Non », aucune carte ne bouge et l’ancienne colonne reste ; un premier statut nouveau ne prend pas les cartes nouvelles', async () => {
    const t = await setup();
    await t.app.call('board.setStatusChoice', { projectId: t.projectId, followsStatus: false });
    await t.carte('Préparer la maquette');
    await t.carte('Commander les écrans', 'bloquee');
    const v2 = await publier(t.app, (def, flow) => {
      REMPLACE(def, flow);
      flow.states.unshift({ key: 'a_trier', label: 'À trier', category: 'todo' });
    }, t.v1);
    await t.passer(v2, EN_ATTENTE);
    expect(await t.vu()).toEqual({ 'À faire': ['Préparer la maquette'], 'À trier': [], 'En traitement': [], 'En attente': [], Bloquée: ['Commander les écrans'], Terminée: [], Annulée: [] });
  });

  it('au-delà de trente colonnes, le statut a quand même la sienne', async () => {
    const t = await setup();
    for (let lot = 0; lot < 3; lot++) {
      const n = lot === 2 ? 5 : 10;
      await t.app.call('board.createColumns', { projectId: t.projectId, viewKey: VIEW, columns: Array.from({ length: n }, (_, i) => ({ label: `Libre ${lot}-${i}`, rank: `y${lot}${i + 1}` })) });
    }
    const v2 = await publier(t.app, (_def, flow) => void flow.states.push({ key: 'classee', label: 'Classée', category: 'done' }), t.v1);
    await t.passer(v2);
    expect((await t.etatDe()).columns).toHaveLength(31);
    expect(Object.keys(await t.vu()).slice(0, 6)).toEqual([...DEPART, 'Classée']);
  });
});

describe('studio-1 : tableaux ajoutés au projet', () => {
  it('avec les colonnes des statuts : complétés, retirés du menu compris ; sans elles : laissés tels quels', async () => {
    const t = await setup();
    const add = (name: string, statusColumns: boolean) => t.app.call('board.addBoard', { projectId: t.projectId, name, typeKeys: ['action'], labelId: null, statusColumns });
    const [semaine, retire, libre] = [await add('Semaine', true), await add('Ancien', true), await add('Libre', false)];
    await t.app.call('board.createColumn', { projectId: t.projectId, viewKey: libre.viewKey, label: 'À moi', rank: 'h' });
    await t.app.call('board.retireBoard', { projectId: t.projectId, id: retire.id });
    const v2 = await publier(t.app, REMPLACE, t.v1);
    await t.passer(v2);
    await t.app.call('board.restoreBoard', { projectId: t.projectId, id: retire.id });
    for (const b of [semaine, retire]) expect(Object.keys(await t.vu(b.viewKey))).toEqual(['À faire', 'En traitement', 'En attente', 'Terminée', 'Annulée']);
    expect((await t.etatDe(libre.viewKey)).columns.map((c) => c.label)).toEqual(['À moi']);
  });
});

describe('studio-1 : retour à l’ancienne version', () => {
  it('remet les colonnes, les places et l’archive d’avant ; un nouveau passage redonne le même tableau', async () => {
    const t = await setup();
    await t.carte('Commander les écrans', 'bloquee');
    await t.carte('Préparer la maquette');
    const [avant, montre] = [t.lignes(), await t.vu()];
    const v2 = await publier(t.app, REMPLACE, t.v1);
    const id = await t.passer(v2, EN_ATTENTE);
    const apres = await t.vu();
    await t.revenir(id);
    expect(await t.vu()).toEqual(montre);
    const sansTrace = (l: Record<string, unknown[]>) => JSON.parse(JSON.stringify(l, (k, v: unknown) => (k.startsWith('updated_') ? undefined : v))) as unknown;
    expect(sansTrace(t.lignes())).toEqual(sansTrace(avant));
    expect((await t.journal())[0]).toEqual(['board.methodFollowUndone', 'Tableau « Kanban » : colonnes remises comme avant le changement de version']);
    await t.passer(v2, EN_ATTENTE);
    expect(await t.vu()).toEqual(apres);
  });

  it('ne défait pas ce que la personne a changé depuis : nom, place, carte rangée, colonne restaurée', async () => {
    const t = await setup();
    const deux = [await t.carte('Commander les écrans', 'bloquee'), await t.carte('Préparer la maquette', 'bloquee')];
    const v2 = await publier(t.app, (def, flow) => {
      REMPLACE(def, flow);
      flow.states.push({ key: 'classee', label: 'Classée', category: 'done' }, { key: 'perdue', label: 'Perdue', category: 'done' });
    }, t.v1);
    await t.passer(v2, EN_ATTENTE);
    const s = t.app.requireSession();
    const row = s.db.get<{ id: string; snapshot: string }>('SELECT id, snapshot FROM project_migrations WHERE project_id = ?', t.projectId)!;
    const place = async (itemId: string, label: string) => t.app.call('board.placeCard', { itemId, viewKey: VIEW, columnId: (await t.colonne(label)).id });
    await place(deux[1]!, 'Terminée');
    await t.app.call('board.updateColumn', { projectId: t.projectId, id: (await t.colonne('En traitement')).id, label: 'En route' });
    await t.app.call('board.updateColumn', { projectId: t.projectId, id: (await t.colonne('Classée')).id, label: 'Au dossier' });
    // Le service refuse le retour après une modification ; le crochet, appelé quand même, n'efface rien de la personne.
    s.tx(() => boardsModule.afterProjectMigrationRevert!(s, { projectId: t.projectId, migrationId: row.id, now: s.now(), saved: (JSON.parse(row.snapshot) as { modules: Record<string, unknown> }).modules.boards }));
    const columns = (await t.etatDe()).columns;
    expect(columns.map((c) => c.label)).toEqual(['À faire', 'En route', 'Bloquée', 'Terminée', 'Annulée', 'Au dossier']);
    const at = new Map((await t.etatDe()).placements.map((p) => [p.itemId, columns.find((c) => c.id === p.columnId)!.label]));
    expect(deux.map((id) => at.get(id))).toEqual(['Bloquée', 'Terminée']);
    for (const saved of [null, undefined, 'x', { at: 1 }, { boards: 'x' }]) expect(() => boardsModule.afterProjectMigrationRevert!(s, { projectId: t.projectId, migrationId: row.id, now: s.now(), saved })).not.toThrow();
  });

  it('un statut revenu sous un autre nom donne ce nom à sa colonne ; le retour rend l’ancien', async () => {
    const t = await setup();
    const v2 = await publier(t.app, REMPLACE, t.v1);
    await t.passer(v2, EN_ATTENTE);
    const v3 = await publier(t.app, (_, flow) => void flow.states.splice(3, 0, { key: 'bloquee', label: 'En pause', category: 'active' }), v2);
    const avant = t.lignes();
    const m = await t.passer(v3);
    expect(Object.keys(await t.vu())).toContain('En pause');
    await t.revenir(m);
    const nommees = (x: Record<string, unknown[]>) => (x.board_columns as { id: string; label: string }[]).map((c) => [c.id, c.label]);
    expect(nommees(t.lignes())).toEqual(nommees(avant));
    expect(Object.keys(await t.vu())).not.toContain('Bloquée');
  });

  it('un statut revenu retrouve sa colonne archivée', async () => {
    const t = await setup();
    const v2 = await publier(t.app, REMPLACE, t.v1);
    await t.passer(v2);
    const v3 = await publier(t.app, (_def, flow) => void flow.states.splice(3, 0, { key: 'bloquee', label: 'Bloquée', category: 'active' }), v2);
    const avant = t.lignes();
    const id = await t.passer(v3);
    expect(Object.keys(await t.vu())).toEqual(['À faire', 'En traitement', 'En attente', 'Bloquée', 'Terminée', 'Annulée']);
    await t.revenir(id);
    expect(t.lignes().board_archived_columns).toEqual(avant.board_archived_columns);
  });
});

describe('studio-1 : « Commencer avec les statuts de la méthode »', () => {
  it('crée les colonnes liées aux statuts : les cartes vont où dit leur statut', async () => {
    const t = await setup();
    const b = await t.app.call('board.addBoard', { projectId: t.projectId, name: 'Vide', typeKeys: ['action'], labelId: null, statusColumns: false });
    await t.carte('Commander les écrans', 'terminee');
    const at = { projectId: t.projectId, viewKey: b.viewKey };
    const s = await t.app.call('board.addStatusColumns', at);
    expect(s.statusColumns).toHaveLength(5);
    expect(await t.vu(b.viewKey)).toEqual({ 'À faire': [], 'En cours': [], Bloquée: [], Terminée: ['Commander les écrans'], Annulée: [] });
    const n = (await t.journal()).length;
    expect((await t.journal())[0]).toEqual(['board.columnsAdded', 'Colonnes « À faire », « En cours », « Bloquée », « Terminée » et « Annulée » ajoutées']);
    expect(await t.app.call('board.addStatusColumns', at)).toEqual(s);
    expect(await t.journal()).toHaveLength(n);
  });

  it('refusé avec une phrase claire sur un tableau dont les cartes n’ont pas de statuts', async () => {
    const t = await setup();
    const libre = await t.app.call('projects.create', { name: 'Libre', methodKey: 'builtin.board' });
    await expect(t.app.call('board.addStatusColumns', { projectId: libre.id, viewKey: VIEW })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('statuts communs') });
  });
});

describe('studio-1 : en équipe', () => {
  it('le passage, le retour puis un nouveau passage donnent les mêmes lignes à tous les ordinateurs', async () => {
    const [ana, bao] = await postes('Ana', 'Bao');
    const v1 = await publier(ana!.app);
    const projectId = (await ana!.app.call('projects.create', { name: 'Chantier A', code: 'CHA', methodKey: KEY })).id;
    await creer(ana!, projectId, 'Préparer la maquette');
    const t = gestes(ana!.app, projectId);
    await t.carte('Commander les écrans', 'bloquee');
    const scope = ana!.changes.shareProject(projectId);
    suivre([bao!], scope);
    echanger([ana!, bao!]);
    const v2 = await publier(ana!.app, REMPLACE, v1);
    const chezBao = gestes(bao!.app, projectId);
    const pareil = async (attendu: string[]) => {
      echanger([ana!, bao!]);
      expect(etat(bao!, scope)).toEqual(etat(ana!, scope));
      expect(Object.keys(await chezBao.vu())).toEqual(attendu);
    };
    const apres = ['À faire', 'En traitement', 'En attente', 'Terminée', 'Annulée'];
    const id = await t.passer(v2, EN_ATTENTE);
    await pareil(apres);
    await t.revenir(id);
    await pareil(DEPART);
    await t.passer(v2, EN_ATTENTE);
    await pareil(apres);
    expect(await chezBao.vu()).toEqual(await t.vu());
  });
});
