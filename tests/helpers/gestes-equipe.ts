/** Gestes d'une équipe tirés au hasard (D-532, D-542) : chacun passe par la même porte que l'écran. Sans Vitest : un processus à part peut s'en servir. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../src/core/contracts/errors';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import type { Hasard } from './hasard';

/** Ce qu'un geste demande d'un poste. */
export interface PosteDeGestes {
  nom: string;
  app: Pick<BackendApp, 'call'>;
  s: WorkspaceSession;
}
type Geste = (p: PosteDeGestes, h: Hasard, projet: string) => Promise<unknown> | unknown;
export type Gestes = readonly (readonly [poids: number, nom: string, faire: Geste])[];
/** Rien à prendre : le geste n'a pas d'objet sur ce poste, à ce moment. */
class Rien extends Error {}
const pris = <T>(x: T | undefined): T => {
  if (x === undefined) throw new Rien('Rien à prendre.');
  return x;
};
const un = <T>(p: PosteDeGestes, h: Hasard, sql: string, ...params: unknown[]): T => pris(h.parmi(p.s.db.all<T>(sql, ...params)));
const fiche = (p: PosteDeGestes, h: Hasard, projet: string) => un<{ id: string; rev: number; type_key: string; state: string }>(p, h, 'SELECT id, rev, type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY id', projet);
const appel = (p: PosteDeGestes, methode: string, params: unknown): Promise<unknown> => (p.app.call as (m: string, x: unknown) => Promise<unknown>)(methode, params);

/** Chaque geste passe par la même porte que l'écran ; un refus normal (fiche disparue, boucle) ou une liste vide ne comptent pas. */
export const GESTES_DU_PROJET: Gestes = [
  [14, 'créer', (p, h, projectId) => appel(p, 'items.create', { projectId, typeKey: h.parmi(['action', 'risk', 'decision']), title: `Fiche ${h.nombre(1000)} de ${p.nom}` })],
  [12, 'renommer', (p, h, projet) => { const f = fiche(p, h, projet); return appel(p, 'items.update', { id: f.id, rev: f.rev, title: `Titre ${h.nombre(1000)} de ${p.nom}` }); }],
  [12, 'remplir', (p, h, projet) => { const f = fiche(p, h, projet); return appel(p, 'items.update', { id: f.id, rev: f.rev, fields: { [h.parmi(['description', 'echeance'])!]: h.parmi([null, `2027-0${1 + h.nombre(9)}-15`])! } }); }],
  [8, 'avancer', async (p, h, projet) => { const f = fiche(p, h, projet); const t = pris(h.parmi((await appel(p, 'items.availableTransitions', { id: f.id })) as { to: string }[])); await appel(p, 'items.transition', { id: f.id, rev: f.rev, to: t.to }); }],
  [8, 'ranger', (p, h, projet) => appel(p, 'items.setParent', { id: fiche(p, h, projet).id, parentId: h.nombre(4) === 0 ? null : fiche(p, h, projet).id })],
  [8, 'relier', (p, h, projet) => appel(p, 'links.create', { projectId: projet, fromId: fiche(p, h, projet).id, toId: fiche(p, h, projet).id, kind: h.parmi(['depends_on', 'relates_to']) })],
  [4, 'délier', (p, h, projet) => appel(p, 'links.delete', { id: un<{ id: string }>(p, h, 'SELECT id FROM links WHERE project_id = ? ORDER BY id', projet).id })],
  [6, 'commenter', (p, h, projet) => appel(p, 'comment.add', { itemId: fiche(p, h, projet).id, text: `Mot ${h.nombre(1000)}` })],
  [3, 'retirer un mot', (p, h, projet) => appel(p, 'comment.remove', { id: un<{ id: string }>(p, h, 'SELECT id FROM card_comments WHERE project_id = ? ORDER BY id', projet).id })],
  [3, 'étiquette', (p, h, projet) => appel(p, 'label.create', { projectId: projet, name: `Lot ${h.nombre(6)}`, color: h.parmi(['bleu', 'vert', 'rouge']) })],
  [6, 'étiqueter', (p, h, projet) => appel(p, h.nombre(3) === 0 ? 'label.detach' : 'label.attach', { itemId: fiche(p, h, projet).id, labelId: un<{ id: string }>(p, h, 'SELECT id FROM labels WHERE project_id = ? ORDER BY id', projet).id })],
  [2, 'retirer une étiquette', (p, h, projet) => appel(p, 'label.remove', { projectId: projet, id: un<{ id: string }>(p, h, 'SELECT id FROM labels WHERE project_id = ? ORDER BY id', projet).id })],
  [5, 'liste', (p, h, projet) => appel(p, 'checklist.add', { itemId: fiche(p, h, projet).id, text: `À voir ${h.nombre(100)}` })],
  [5, 'cocher', (p, h, projet) => { const c = un<{ id: string; done: number }>(p, h, 'SELECT id, done FROM checklist_items WHERE project_id = ? ORDER BY id', projet); return appel(p, 'checklist.toggle', { id: c.id, done: c.done === 0 }); }],
  [2, 'décocher et retirer', (p, h, projet) => appel(p, 'checklist.remove', { id: un<{ id: string }>(p, h, 'SELECT id FROM checklist_items WHERE project_id = ? ORDER BY id', projet).id })],
  [5, 'supprimer', (p, h, projet) => { const f = fiche(p, h, projet); return appel(p, 'items.delete', { id: f.id, rev: f.rev }); }],
  [2, 'restaurer', (p, h, projet) => { const f = un<{ id: string; rev: number }>(p, h, 'SELECT id, rev FROM items WHERE project_id = ? AND deleted_at IS NOT NULL ORDER BY id', projet); return appel(p, 'items.restore', { id: f.id, rev: f.rev }); }],
  [2, 'effacer pour de bon', (p, h, projet) => appel(p, 'trash.purge', { projectId: projet, targets: [{ kind: 'item', id: un<{ id: string }>(p, h, 'SELECT id FROM items WHERE project_id = ? AND deleted_at IS NOT NULL ORDER BY id', projet).id }] })],
  [3, 'point d’avancement', (p, h, projet) => appel(p, 'report.create', { projectId: projet, reportDate: `2027-01-${10 + h.nombre(10)}`, weather: h.parmi(['good', 'bad']), weatherNote: '' })],
  [2, 'retirer un point', (p, h, projet) => appel(p, 'report.remove', { id: un<{ id: string }>(p, h, 'SELECT id FROM progress_reports WHERE project_id = ? AND deleted_at IS NULL ORDER BY id', projet).id })],
  [2, 'référence du planning', (p, h, projet) => appel(p, 'baselines.capture', { projectId: projet, label: `Référence ${h.nombre(100)}` })],
  [3, 'date d’étape', async (p, h, projet) => { const { phases } = (await appel(p, 'phases.overview', { projectId: projet })) as { phases: { key: string; plannedEnd: string | null }[] }; const e = pris(h.parmi(phases)); return appel(p, 'phases.plan', { projectId: projet, phaseKey: e.key, previousPlannedEnd: e.plannedEnd, plannedEnd: `2027-03-${10 + h.nombre(10)}` }); }],
  [3, 'réunion', (p, h, projet) => appel(p, 'meetings.schedule', { projectId: projet, title: `Réunion ${h.nombre(100)}`, date: '2027-02-10' })],
  [4, 'participant', (p, h, projet) => appel(p, 'meetings.addParticipant', { meetingId: un<{ id: string }>(p, h, 'SELECT meeting_id AS id FROM meeting_details WHERE project_id = ? ORDER BY meeting_id', projet).id, name: `Personne ${h.nombre(20)}` })],
  [3, 'compte rendu', async (p, h, projet) => { const meetingId = un<{ id: string }>(p, h, 'SELECT meeting_id AS id FROM meeting_details WHERE project_id = ? ORDER BY meeting_id', projet).id; await appel(p, 'meetings.generateMinutes', { meetingId }); return appel(p, 'meetings.publishMinutes', { meetingId, reason: 'Correction' }); }],
  [2, 'colonne', (p, h, projet) => appel(p, 'board.createColumn', { projectId: projet, viewKey: 'kanban', label: `Colonne ${h.nombre(50)}`, rank: 'M' })],
  [4, 'placer', (p, h, projet) => appel(p, 'board.placeCard', { itemId: fiche(p, h, projet).id, viewKey: 'kanban', columnId: un<{ id: string }>(p, h, 'SELECT id FROM board_columns WHERE project_id = ? ORDER BY id', projet).id })],
  [2, 'renommer le projet', (p, h, projet) => appel(p, 'projects.update', { id: projet, rev: p.s.projects.get(projet).rev, name: `Projet ${h.nombre(100)}` })],
  [4, 'répondre', (p, h, projet) => { const c = un<{ id: string; item_id: string }>(p, h, 'SELECT id, item_id FROM card_comments WHERE project_id = ? ORDER BY id', projet); return appel(p, 'comment.add', { itemId: c.item_id, text: `Réponse ${h.nombre(1000)}`, replyTo: c.id }); }],
  [4, 'régler ou rouvrir un fil', (p, h, projet) => appel(p, 'comment.settle', { id: un<{ id: string }>(p, h, 'SELECT id FROM card_comments WHERE project_id = ? ORDER BY id', projet).id, settled: h.nombre(3) !== 0 })],
];

/** D-539 : temps, visas et affectations, mêlés aux gestes d'au-dessus (éléments effacés pour de bon, projets renommés) dans une autre portée. */
const LUNDIS = ['2026-11-09', '2026-11-16', '2026-11-23'] as const;
const plus = (jour: string, n: number): string => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const personne = (p: PosteDeGestes, h: Hasard): string => un<{ id: string }>(p, h, 'SELECT id FROM people ORDER BY id').id;
const periode = (p: PosteDeGestes, h: Hasard, projectId: string) => {
  const start = h.parmi(LUNDIS)!;
  return { projectId, personId: personne(p, h), start, end: plus(start, 6) };
};
export const GESTES_DE_TEMPS: Gestes = [
  [30, 'saisir un temps', (p, h, projet) => appel(p, 'timesheets.setFor', { projectId: projet, personId: personne(p, h), entries: [{ itemId: fiche(p, h, projet).id, day: plus(h.parmi(LUNDIS)!, h.nombre(5)), quantity: h.parmi([null, 0.5, 1, 1.5])! }] })],
  [14, 'viser', (p, h, projet) => appel(p, 'timesheets.approve', periode(p, h, projet))],
  [5, 'ôter un visa', (p, h, projet) => { const v = un<{ person_id: string; period_start: string; period_end: string }>(p, h, 'SELECT person_id, period_start, period_end FROM timesheets_visas WHERE project_id = ? ORDER BY person_id, period_start', projet); return appel(p, 'timesheets.unapprove', { projectId: projet, personId: v.person_id, start: v.period_start, end: v.period_end }); }],
  [5, 'refuser une période', (p, h, projet) => appel(p, 'timesheets.refuse', { ...periode(p, h, projet), reason: `Motif ${h.nombre(50)}` })],
  [2, 'régler les visas', (p, h, projet) => appel(p, 'timesheets.setReviewSettings', { projectId: projet, mode: h.nombre(4) === 0 ? 'none' : 'visa', period: 'week' })],
  [6, 'affecter', (p, h, projet) => appel(p, 'resources.assign', { projectId: projet, itemId: fiche(p, h, projet).id, parts: h.nombre(4) === 0 ? [] : [{ personId: personne(p, h), percent: 10 * (1 + h.nombre(10)) }] })],
  [4, 'reste à faire', (p, h, projet) => appel(p, 'timesheets.setRemaining', { projectId: projet, itemId: fiche(p, h, projet).id, remaining: h.parmi([null, 2, 5])! })],
];

/** D-543 : demandes, programmes, essais et arbitrages des administrateurs ; chacun a aussi des projets à lui, que les autres n'ont pas. */
const dem = (p: PosteDeGestes, h: Hasard, ou = '1') => un<{ id: string; rev: number }>(p, h, `SELECT id, rev FROM portfolio_requests WHERE ${ou} ORDER BY id`);
const projets = (p: PosteDeGestes): { id: string; name: string; rev: number }[] => p.s.db.all('SELECT id, name, rev FROM projects WHERE deleted_at IS NULL ORDER BY id');
const MONTANTS = [null, 1_000, 25_000.5] as const;
export const GESTES_DU_PORTEFEUILLE: Gestes = [
  [10, 'demander', (p, h) => appel(p, 'portfolio.createRequest', { title: `Demande ${h.nombre(1000)} de ${p.nom}`, cost: h.parmi(MONTANTS)!, ...(h.nombre(3) === 0 ? { need: `Besoin ${h.nombre(50)} `.repeat(300) } : {}) })],
  [12, 'corriger une demande', (p, h) => { const d = dem(p, h, "status IN ('new', 'qualifying', 'postponed')"); return appel(p, 'portfolio.updateRequest', { id: d.id, rev: d.rev, [h.parmi(['title', 'sponsor', 'need'])!]: `Texte ${h.nombre(1000)} de ${p.nom}` }); }],
  [4, 'classer une demande', (p, h) => { const d = dem(p, h, "status IN ('new', 'qualifying', 'postponed')"); return appel(p, 'portfolio.updateRequest', { id: d.id, rev: d.rev, programId: h.parmi([null, ...p.s.db.all<{ id: string }>('SELECT id FROM portfolio_programs WHERE archived_at IS NULL ORDER BY id').map((x) => x.id)])! }); }],
  [10, 'noter une demande', (p, h) => appel(p, 'portfolio.setRequestScore', { id: dem(p, h, "status <> 'converted'").id, criterionId: un<{ id: string }>(p, h, 'SELECT id FROM portfolio_criteria WHERE archived_at IS NULL ORDER BY id').id, score: h.parmi([null, 1, 3, 5])! })],
  [8, 'décider', (p, h) => { const d = dem(p, h, "status IN ('new', 'qualifying', 'postponed')"); return appel(p, 'portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: h.parmi(['accepted', 'accepted', 'rejected', 'postponed', 'simple'])!, note: `Raison ${h.nombre(100)}` }); }],
  [3, 'revenir sur une décision', (p, h) => { const d = dem(p, h, "status IN ('accepted', 'rejected', 'postponed', 'simple')"); return appel(p, 'portfolio.reopenRequest', { id: d.id, rev: d.rev }); }],
  [4, 'faire un projet d’une demande', (p, h) => { const d = dem(p, h, "status = 'accepted'"); return appel(p, 'portfolio.convertRequest', { id: d.id, rev: d.rev, projectId: pris(h.parmi(projets(p))).id }); }],
  // D-1170 : objectifs, mesures, gains, périodes interdites et types comptés.
  [6, 'poser un objectif', (p, h) => {
    const x = h.nombre(2) === 0 ? undefined : h.parmi(p.s.db.all<{ id: string; rev: number }>('SELECT id, rev FROM portfolio_goals WHERE archived_at IS NULL ORDER BY id'));
    const kind = h.parmi(['number', 'number', 'fact'])!;
    const programId = h.parmi([null, ...p.s.db.all<{ id: string }>('SELECT id FROM portfolio_programs WHERE archived_at IS NULL ORDER BY id').map((y) => y.id)])!;
    return appel(p, 'portfolio.saveGoal', { ...(x ? { id: x.id, rev: x.rev } : {}), programId, title: `Objectif ${h.nombre(100)} de ${p.nom}`, owner: '', kind, unit: '%', start: 0, target: 1 + h.nombre(90), startsOn: null, dueOn: h.parmi([null, '2027-06-30'])!, gainPlanned: h.parmi(MONTANTS)!, projectIds: h.melanger(projets(p)).slice(0, 2).map((y) => y.id), ...(kind === 'number' && h.nombre(4) === 0 ? { source: 'projects' } : {}) });
  }],
  [8, 'mesurer', (p, h) => appel(p, 'portfolio.measureGoal', { id: un<{ id: string }>(p, h, "SELECT id FROM portfolio_goals WHERE archived_at IS NULL AND source = 'measures' ORDER BY id").id, on: `2026-11-0${1 + h.nombre(4)}`, value: h.parmi([null, 0, 1])!, note: `Relevé ${h.nombre(20)}` })],
  [6, 'noter un gain', (p, h) => appel(p, 'portfolio.recordGain', { id: un<{ id: string }>(p, h, 'SELECT id FROM portfolio_goals WHERE archived_at IS NULL ORDER BY id').id, on: `2026-11-0${1 + h.nombre(4)}`, amount: h.parmi([null, 100, -20])! })],
  [2, 'ranger un objectif', (p, h) => appel(p, 'portfolio.archiveGoal', { id: un<{ id: string }>(p, h, 'SELECT id FROM portfolio_goals ORDER BY id').id, archived: h.nombre(2) === 0 })],
  [5, 'interdire une période', (p, h) => {
    const x = h.nombre(2) === 0 ? undefined : h.parmi(p.s.db.all<{ id: string; rev: number }>('SELECT id, rev FROM portfolio_freezes WHERE archived_at IS NULL ORDER BY id'));
    const jour = 1 + h.nombre(20);
    const deux = (n: number): string => String(n).padStart(2, '0');
    return appel(p, 'portfolio.saveFreeze', { ...(x ? { id: x.id, rev: x.rev } : {}), title: `Période ${h.nombre(50)}`, reason: '', startsOn: `2026-12-${deux(jour)}`, endsOn: `2026-12-${deux(jour + h.nombre(8))}`, projectIds: h.nombre(3) === 0 ? null : [pris(h.parmi(projets(p))).id] });
  }],
  [2, 'supprimer une période', (p, h) => { const x = un<{ id: string; rev: number }>(p, h, 'SELECT id, rev FROM portfolio_freezes WHERE archived_at IS NULL ORDER BY id'); return appel(p, 'portfolio.removeFreeze', { id: x.id, rev: x.rev }); }],
  [2, 'compter un type', (p, h) => appel(p, 'portfolio.setReleaseTypes', { types: [{ key: h.parmi(['action', 'jalon', 'mise_en_production'])!, counted: h.nombre(2) === 0 }] })],
  [3, 'programme', (p, h) => appel(p, 'portfolio.saveProgram', { name: `Programme ${h.nombre(8)}`, envelope: h.parmi(MONTANTS)! })],
  [3, 'changer un programme', (p, h) => { const x = un<{ id: string; rev: number }>(p, h, 'SELECT id, rev FROM portfolio_programs WHERE archived_at IS NULL ORDER BY id'); return appel(p, 'portfolio.saveProgram', { id: x.id, rev: x.rev, name: `Programme ${h.nombre(8)}`, sponsor: `Personne ${h.nombre(9)}` }); }],
  [2, 'ranger un programme', (p, h) => appel(p, 'portfolio.archiveProgram', { id: un<{ id: string }>(p, h, 'SELECT id FROM portfolio_programs ORDER BY id').id, archived: h.nombre(3) > 0 })],
  [2, 'classer un projet', (p, h) => appel(p, 'portfolio.classifyProject', { projectId: pris(h.parmi(projets(p))).id, programId: un<{ id: string }>(p, h, 'SELECT id FROM portfolio_programs WHERE archived_at IS NULL ORDER BY id').id, direction: null })],
  [5, 'essai de choix', (p, h) => {
    const x = h.nombre(2) === 0 ? undefined : h.parmi(p.s.db.all<{ id: string; rev: number }>('SELECT id, rev FROM portfolio_selections WHERE archived_at IS NULL ORDER BY id'));
    const cites = [...projets(p).map((y) => ({ kind: 'project', id: y.id })), ...p.s.db.all<{ id: string }>('SELECT id FROM portfolio_requests ORDER BY id').map((y) => ({ kind: 'request', id: y.id }))];
    return appel(p, 'portfolio.saveSelection', { ...(x ? { id: x.id, rev: x.rev } : {}), name: `Essai ${h.nombre(20)}`, budget: h.parmi(MONTANTS)!, currency: '€', loadDays: null, entries: h.melanger(cites).slice(0, 4).map((c) => ({ ...c, mode: h.parmi(['auto', 'in', 'out'])!, cost: h.parmi(MONTANTS)!, loadDays: null })) });
  }],
  [1, 'ranger un essai', (p, h) => appel(p, 'portfolio.archiveSelection', { id: un<{ id: string }>(p, h, 'SELECT id FROM portfolio_selections ORDER BY id').id, archived: h.nombre(2) === 0 })],
  [5, 'arbitrer', (p, h) => {
    const essai = h.nombre(2) === 0 ? h.parmi(p.s.db.all<{ id: string }>('SELECT id FROM portfolio_selections WHERE archived_at IS NULL ORDER BY id')) : undefined;
    return appel(p, 'portfolio.recordArbitration', { title: `Arbitrage ${h.nombre(100)}`, decidedOn: '2026-11-09', decision: 'On garde.', projects: h.melanger(projets(p)).slice(0, 3).map((x) => ({ projectId: x.id, note: `Effet ${h.nombre(20)}` })), ...(essai ? { selection: { id: essai.id, today: '2026-11-09' } } : {}) });
  }],
  [4, 'projet à soi', (p, h) => appel(p, 'projects.create', { name: `Projet ${h.nombre(1000)} de ${p.nom}`, methodKey: 'builtin.simple' })],
  [2, 'effacer un projet à soi', async (p, h, commun) => {
    const x = pris(h.parmi(projets(p).filter((y) => y.id !== commun)));
    await appel(p, 'projects.delete', { id: x.id, rev: x.rev });
    return appel(p, 'trash.purgeProject', { projectId: x.id, confirmName: x.name });
  }],
];

/** D-538 : documents et leurs versions, fichiers joints. Leur contenu passe à part : à jouer là où il voyage (`tests/equipe/`). */
const depose = (p: PosteDeGestes, h: Hasard): string => {
  const dossier = join(p.s.info.directory, '..', `${p.nom}-depot`);
  mkdirSync(dossier, { recursive: true });
  const chemin = join(dossier, `Note ${h.nombre(20)}.txt`);
  writeFileSync(chemin, `Dépôt ${h.nombre(1e9)} de ${p.nom}`);
  return chemin;
};
const unDocument = (p: PosteDeGestes, h: Hasard, projet: string): string => un<{ id: string }>(p, h, "SELECT id FROM items WHERE project_id = ? AND type_key = 'document' AND deleted_at IS NULL ORDER BY id", projet).id;
export const GESTES_DE_FICHIERS: Gestes = [
  [5, 'importer un document', (p, h, projectId) => appel(p, 'documents.importFile', { projectId, typeKey: 'document', title: `Note ${h.nombre(100)} de ${p.nom}`, sourcePath: depose(p, h) })],
  [30, 'écrire dans un document', async (p, h, projet) => {
    const documentId = unDocument(p, h, projet);
    const { path } = (await appel(p, 'documents.pathToOpen', { documentId })) as { path: string };
    writeFileSync(path, `Texte ${h.nombre(1e9)} de ${p.nom}`);
    await appel(p, 'documents.syncExternal', { documentId });
  }],
  [4, 'garder la version en cours', async (p, h, projet) => {
    const documentId = unDocument(p, h, projet);
    const { versions, apart } = (await appel(p, 'documents.get', { documentId })) as { versions: { id: string }[]; apart?: { id: string }[] };
    const seen = pris(apart).map((v) => v.id);
    await appel(p, 'documents.keepCurrentVersion', { documentId, versionId: pris(versions.at(-1)).id, seen });
  }],
  [8, 'joindre un fichier', (p, h, projet) => appel(p, 'cardfile.add', { itemId: fiche(p, h, projet).id, sourcePath: depose(p, h) })],
  [3, 'retirer un fichier joint', (p, h, projet) => appel(p, 'cardfile.remove', { id: un<{ id: string }>(p, h, 'SELECT id FROM card_files WHERE project_id = ? ORDER BY id', projet).id })],
];

/** Un projet dont la méthode suit les temps et a des documents, avec deux personnes de plus et leurs premières heures, à viser chaque semaine. */
export async function preparerTemps(appeler: (methode: string, params: unknown) => Promise<unknown>): Promise<string> {
  await appeler('methods.importDefinition', { definition: withRecommendedDocuments(pilotageSimpleMethod()) });
  const { id: projectId } = (await appeler('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })) as { id: string };
  const { id: itemId } = (await appeler('items.create', { projectId, typeKey: 'action', title: 'Écrire le cahier des charges' })) as { id: string };
  await appeler('people.add', { name: 'Marie' });
  const { people } = (await appeler('people.add', { name: 'Noé' })) as { people: { id: string }[] };
  for (const { id: personId } of people) await appeler('timesheets.setFor', { projectId, personId, entries: LUNDIS.map((day) => ({ itemId, day, quantity: 1 })) });
  await appeler('timesheets.setReviewSettings', { projectId, mode: 'visa', period: 'week' });
  return projectId;
}

export const faits = new Map<string, number>();
export const refus = new Map<string, string>();
export async function geste(p: PosteDeGestes, h: Hasard, projet: string, possibles: Gestes = GESTES_DU_PROJET): Promise<void> {
  let n = h.nombre(possibles.reduce((t, [poids]) => t + poids, 0));
  await faireGeste(p, h, projet, possibles.find(([poids]) => (n -= poids) < 0)!);
}
/** Faux si ce geste est refusé ou sans objet. */
export async function faireGeste(p: PosteDeGestes, h: Hasard, projet: string, [, nom, faire]: Gestes[number]): Promise<boolean> {
  try {
    await faire(p, h, projet);
    faits.set(nom, (faits.get(nom) ?? 0) + 1);
    return true;
  } catch (e) {
    if (!(e instanceof PosError && e.code !== 'INTERNAL') && !(e instanceof Rien)) throw e;
    refus.set(nom, e.message);
    return false;
  }
}
