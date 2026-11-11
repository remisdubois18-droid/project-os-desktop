/**
 * SM-17 — documents attendus exécutés par le moteur (UC-20, UC-22 ; critères (2), (3), (6), (7) du plan ; D-139 Q-FOURNI, ARB-I-09,
 * ARB-R-05). Application réelle sur un dossier temporaire. `items.create` reçoit `methodElement` (contrat neuf, commit (b) de l'étape 2) :
 * paramètres et réponses lus en forme libre.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { checksumOf } from '../../src/backend/util/hash';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string; details?: unknown };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const CHECK_NOM = 'Documents obligatoires fournis';

/** v2 : « cadrage » (deux points dont un sans exception, sortie avec exception), « realisation » (sortie sans exception), fin de projet avec exception. */
function methode(key = 'user.sm17_docs'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode à documents';
  d.formatVersion = 2;
  d.views.push({ ...d.views.find((v: Souple) => v.key === 'kanban'), key: 'kanban_livrables', label: 'Kanban des livrables', typeKeys: ['livrable'] });
  d.phases = [
    {
      key: 'cadrage',
      label: 'Cadrage',
      exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] },
      points: [
        { id: 'pt_recette', label: 'Recette prononcée', level: 'required', derogable: true, checks: [] },
        { id: 'pt_strict', label: 'Revue stricte', level: 'required', checks: [] },
        { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
      ],
    },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.closure = { id: 'fin_projet', derogable: true, checks: [] };
  d.deliverableCategories = [{ id: 'cat_pilotage', label: 'Pilotage' }];
  d.deliverables = [
    { id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'cadrage', point: 'pt_recette', category: 'cat_pilotage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_strict', label: 'Compte rendu de revue', phase: 'cadrage', point: 'pt_strict', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_plan', label: 'Planning', phase: 'cadrage', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_real', label: 'Dossier de livraison', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_bilan', label: 'Bilan du projet', phase: null, typeKey: 'livrable', obligation: 'required' },
  ];
  return d as MethodDefinition;
}
/** v2 à une étape dont le seul document attendu est une « pièce » (sorte sans cycle d'états : la coche « Terminé » du Kanban y existe). */
function methodePiece(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm17_piece';
  d.version = '1.0.0';
  d.formatVersion = 2;
  d.objectTypes.push({ key: 'piece', label: 'Pièce', pluralLabel: 'Pièces', refPrefix: 'PIE', traits: ['document'], fields: [] });
  d.views = d.views.map((v: Souple) => (v.key === 'kanban' ? { ...v, typeKeys: ['piece'] } : v));
  d.phases = [{ key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } }];
  d.deliverables = [{ id: 'doc_piece', label: 'Pièce de livraison', phase: 'cadrage', typeKey: 'piece', obligation: 'required' }];
  return d as MethodDefinition;
}
/**
 * `ecrite` : la version est posée directement, comme une version enregistrée avant SM-24 (ARB-I-08 (b) : une sorte sans état « fait »
 * pour un document obligatoire est refusée à l'import et à la publication, mais une version déjà enregistrée reste lisible et utilisable).
 */
async function projet(def: MethodDefinition = methode(), ecrite = false): Promise<string> {
  if (ecrite) {
    app.requireSession().db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-10-01T00:00:00.000Z', 'test', '2026-10-01T00:00:00.000Z', 'test')`,
      def.key, def.version, def.name, def.description, JSON.stringify(def), checksumOf(def),
    );
  } else await app.call('methods.importDefinition', { definition: def });
  return (await app.call('projects.create', { name: 'Projet à documents', methodKey: def.key })).id;
}
const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev as number;
const decider = async (id: string, phaseKey: string, params: Json): Promise<Json> => (await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, ...params } as never)) as Json;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const point = (o: Json, key: string): Json => o.points.find((p: Json) => p.key === key);
const docCheck = (checks: Json[]): Json | undefined => checks.find((c) => c.message === CHECK_NOM);
/** Crée l'élément qui porte le document ; `etat` : clé d'état à atteindre (le cycle des livrables n'impose pas d'ordre). */
async function fournir(id: string, methodElement: string, titre: string, etat?: string, typeKey = 'livrable'): Promise<Json> {
  const it = (await app.call('items.create', { projectId: id, typeKey, title: titre, methodElement } as never)) as Json;
  if (!etat) return it;
  return (await app.call('items.transition', { id: it.id, rev: it.rev, to: etat })) as Json;
}

describe('SM-17 (2) — « Recette prononcée » : refusée sans procès-verbal fourni, sauf exception permise', () => {
  it('la vue du point porte le prérequis « Documents obligatoires fournis », non rempli, avec le nom du document', async () => {
    const id = await projet();
    const o = await vue(id);
    const c = docCheck(point(o, 'pt_recette').checks)!;
    expect(c).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « Procès-verbal de recette ».' });
    expect(point(o, 'pt_recette').canApprove).toBe(false);
    expect(docCheck(point(o, 'pt_info').checks)).toBeUndefined();
    expect(docCheck(o.checks)?.detail).toBe('0 sur 1 fourni. Manquant : « Note de cadrage ».'); // la sortie : documents sans point
  });

  it('« Validé » refusé tant que le procès-verbal n’est pas fourni ; la phrase de refus offre l’exception parce que le point la permet', async () => {
    const id = await projet();
    const r = await refus(decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'approved' }));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toMatch(/exception justifiée/);
    expect(JSON.stringify(r.details)).toContain('Documents obligatoires fournis');
  });

  it('un procès-verbal « À produire », « En rédaction » ou « Abandonné » n’est pas fourni ; « Validé » l’est (état de catégorie « fait »)', async () => {
    const id = await projet();
    await fournir(id, 'doc_pv', 'Procès-verbal brouillon');
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'approved' }))).code).toBe('VALIDATION');
    const abandonne = await fournir(id, 'doc_pv', 'Procès-verbal abandonné', 'abandonne');
    expect(abandonne.state).toBe('abandonne');
    expect(docCheck(point(await vue(id), 'pt_recette').checks)).toMatchObject({ ok: false });
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'approved' }))).code).toBe('VALIDATION');
    await fournir(id, 'doc_pv', 'Procès-verbal signé', 'valide');
    expect(docCheck(point(await vue(id), 'pt_recette').checks)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    const apres = await decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'approved' });
    expect(point(apres, 'pt_recette').state).toBe('approved');
  });

  it('exception justifiée (point qui la permet) : motif obligatoire, gardé avec la décision ; le prérequis non rempli y est consigné', async () => {
    const id = await projet();
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'derogation' }))).message).toMatch(/motif/);
    const apres = await decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'derogation', comment: 'Recette orale, document en retard' });
    expect(point(apres, 'pt_recette').state).toBe('derogated');
    const ligne = app.requireSession().db.get<Json>('SELECT comment, checks, point_key FROM milestone_decisions WHERE project_id = ? AND point_key = ?', id, 'pt_recette')!;
    expect(ligne.comment).toBe('Recette orale, document en retard');
    expect(docCheck(JSON.parse(ligne.checks))).toMatchObject({ ok: false });
  });

  it('point sans exception : ni « Validé » ni exception sans le document', async () => {
    const id = await projet();
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_strict', kind: 'approved' }))).code).toBe('VALIDATION');
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_strict', kind: 'derogation', comment: 'Urgence' }))).code).toBe('FORBIDDEN');
    await fournir(id, 'doc_strict', 'Compte rendu', 'valide');
    expect(point(await decider(id, 'cadrage', { pointKey: 'pt_strict', kind: 'approved' }), 'pt_strict').state).toBe('approved');
  });

  it('point « pour information » : n’arrête rien, aucun prérequis de document', async () => {
    const id = await projet();
    expect(point(await decider(id, 'cadrage', { pointKey: 'pt_info', kind: 'approved' }), 'pt_info').state).toBe('approved');
  });
});

describe('SM-17 — sortie d’étape et clôture', () => {
  async function pointsDecides(id: string) {
    await fournir(id, 'doc_pv', 'PV', 'valide');
    await fournir(id, 'doc_strict', 'CR', 'valide');
    await decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'approved' });
    await decider(id, 'cadrage', { pointKey: 'pt_strict', kind: 'approved' });
  }

  it('document sans point : contrôlé à la sortie ; refusé ; exception de la sortie (permise) avec motif ; sinon passage dès que fourni', async () => {
    const id = await projet();
    await pointsDecides(id);
    const o = await vue(id);
    expect(o.canApprove).toBe(false);
    expect(docCheck(o.checks)).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « Note de cadrage ».' });
    expect((await refus(decider(id, 'cadrage', { kind: 'approved' }))).code).toBe('VALIDATION');
    await fournir(id, 'doc_note', 'Note', 'valide');
    const apres = await decider(id, 'cadrage', { kind: 'approved' });
    expect(apres.current).toBe('realisation');
  });

  it('exception de la sortie permise : passe avec motif, sans le document', async () => {
    const id = await projet();
    await pointsDecides(id);
    const apres = await decider(id, 'cadrage', { kind: 'derogation', comment: 'Note à venir' });
    expect(apres.current).toBe('realisation');
  });

  it('sortie sans exception : le document manquant arrête le passage, l’exception est refusée ; fourni, le passage est permis', async () => {
    const id = await projet();
    await pointsDecides(id);
    await decider(id, 'cadrage', { kind: 'derogation', comment: 'Passage' });
    expect((await refus(decider(id, 'realisation', { kind: 'approved' }))).code).toBe('VALIDATION');
    expect((await refus(decider(id, 'realisation', { kind: 'derogation', comment: 'Urgence' }))).code).toBe('FORBIDDEN');
    await fournir(id, 'doc_real', 'Dossier', 'valide');
    expect((await decider(id, 'realisation', { kind: 'approved' })).current).toBeNull();
  });

  it('fin de projet (phase nulle) : contrôlée à la clôture ; refusée sans le document, exception permise avec motif', async () => {
    const id = await projet();
    await pointsDecides(id);
    await decider(id, 'cadrage', { kind: 'derogation', comment: 'Passage' });
    await fournir(id, 'doc_real', 'Dossier', 'valide');
    await decider(id, 'realisation', { kind: 'approved' });
    const clot = (await app.call('projects.closureOverview', { id } as never)) as Json;
    expect(docCheck(clot.checks)).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « Bilan du projet ».' });
    expect(clot.canClose).toBe(false);
    const clore = async (params: Json) => app.call('projects.close', { id, rev: await rev(id), ...params } as never);
    expect((await refus(clore({ kind: 'approved', comment: 'Bilan fait' }))).code).toBe('VALIDATION');
    expect((await refus(clore({ kind: 'derogation', comment: '' }))).code).toBe('VALIDATION');
    const ferme = (await clore({ kind: 'derogation', comment: 'Bilan remis la semaine prochaine' })) as Json;
    expect(ferme.status).toBe('closed');
  });

  it('fin de projet : le bilan fourni permet la clôture sans exception', async () => {
    const id = await projet();
    await pointsDecides(id);
    await decider(id, 'cadrage', { kind: 'derogation', comment: 'Passage' });
    await fournir(id, 'doc_real', 'Dossier', 'valide');
    await decider(id, 'realisation', { kind: 'approved' });
    await fournir(id, 'doc_bilan', 'Bilan', 'valide');
    expect(((await app.call('projects.closureOverview', { id } as never)) as Json).canClose).toBe(true);
    const ferme = (await app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Bilan' } as never)) as Json;
    expect(ferme.status).toBe('closed');
  });
});

describe('SM-17 (3) — « Terminé », archivage, Règle automatique : sans effet', () => {
  it('cocher « Terminé » une pièce, la ranger : aucun document n’est fourni (une pièce n’a pas d’état) ; le passage reste refusé', async () => {
    const id = await projet(methodePiece(), true);
    const avant = JSON.stringify(docCheck((await vue(id)).checks));
    const carte = await fournir(id, 'doc_piece', 'Pièce cochée', undefined, 'piece');
    await app.call('board.setDone', { itemId: carte.id, done: true });
    await app.call('board.archiveCards', { projectId: id, viewKey: 'kanban', itemIds: [carte.id] });
    const apres = await vue(id);
    expect(JSON.stringify(docCheck(apres.checks))).toBe(avant);
    expect(docCheck(apres.checks)).toMatchObject({ ok: false });
    expect((await refus(decider(id, 'cadrage', { kind: 'approved' }))).code).toBe('VALIDATION');
  });

  it('archiver la carte d’un document à cycle d’états (« À produire »), puis le déplacer : toujours pas fourni', async () => {
    const id = await projet();
    const carte = await fournir(id, 'doc_pv', 'Procès-verbal archivé');
    await app.call('board.archiveCards', { projectId: id, viewKey: 'kanban_livrables', itemIds: [carte.id] });
    expect(docCheck(point(await vue(id), 'pt_recette').checks)).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « Procès-verbal de recette ».' });
    expect((await refus(decider(id, 'cadrage', { pointKey: 'pt_recette', kind: 'approved' }))).code).toBe('VALIDATION');
  });
});

describe('SM-17 — « Créer ce document » : l’élément ne porte qu’un document que la méthode demande', () => {
  it('document inconnu, ou sorte différente : refusé ; sans document : comme avant', async () => {
    const id = await projet();
    expect((await refus(app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'X', methodElement: 'doc_inconnu' } as never))).code).toBe('VALIDATION');
    expect((await refus(app.call('items.create', { projectId: id, typeKey: 'action', title: 'X', methodElement: 'doc_pv' } as never))).code).toBe('VALIDATION');
    const libre = (await app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'Libre' })) as Json;
    expect(libre.methodElement ?? null).toBeNull();
    const lie = await fournir(id, 'doc_pv', 'Lié');
    expect(lie.methodElement).toBe('doc_pv');
    expect(((await app.call('items.get', { id: lie.id })) as Json).methodElement).toBe('doc_pv');
  });

  it('méthode du format 1 : aucun document attendu, `methodElement` refusé, vue de l’étape inchangée (critères (6) et (7))', async () => {
    const id = (await app.call('projects.create', { name: 'Projet v1', methodKey: 'builtin.phases' })).id;
    const o = await vue(id);
    expect(o.checks.every((c: Json) => c.message !== CHECK_NOM)).toBe(true);
    expect(o.points ?? []).toEqual([]);
    expect((await refus(app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'X', methodElement: 'doc_pv' } as never))).code).toBe('VALIDATION');
  });

  it('la création du projet ne crée aucun document (ARB-R-05)', async () => {
    const id = await projet();
    expect(((await app.call('items.list', { projectId: id })) as Json[]).length).toBe(0);
  });
});
