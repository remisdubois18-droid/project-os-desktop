/**
 * BAO-27 (D-259, « Sans motif, sur un poste ») — écran « Demander une absence et la faire valider » : phrases obligatoires (facultative, reste
 * sur ce poste, aucun motif), gestes offerts à chacun (la personne retire et inscrit ; qui valide décide ; seul l'Administrateur inscrit pour
 * autrui), rien en espace individuel, aucun champ de texte libre, aucune lecture « pour voir ». Markup statique, dates écrites en dur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WorkcalLeave, WorkcalLeaves } from '../../src/core/contracts/api/workcal';
import { LeaveRequestsView, type LeaveRequestsViewProps } from '../../src/renderer/features/workdays/leave/LeaveRequests';
import {
  LEAVE_NOBODY_NOTE,
  LEAVE_OPTIONAL_NOTE,
  LEAVE_STATION_NOTE,
  actionsOf,
  emptyLeaveDraft,
  leaveDraftProblem,
  pendingText,
  requestText,
  spanOfDraft,
  stageText,
} from '../../src/renderer/features/workdays/leave/leave-messages';
import apiFile from '../../src/renderer/features/workdays/leave/leave-api.ts?raw';
import viewFile from '../../src/renderer/features/workdays/leave/LeaveRequests.tsx?raw';
import indexFile from '../../src/renderer/features/workdays/index.tsx?raw';
import guide13File from '../../docs/guide/13-comptes-equipe.md?raw';

const leave = (over: Partial<WorkcalLeave>): WorkcalLeave => ({
  id: 'd-1', account: 'acc-marie', accountName: 'Marie', from: '2031-03-10', to: '2031-03-14', part: 'day', status: 'pending', recorded: false, nameLine: false,
  decidedBy: null, decidedByName: null, decidedAt: null, rev: 1, createdAt: '2026-11-19T10:00:00.000Z', mine: true, canDecide: false, ...over,
});
const decided = { decidedBy: 'acc-paul', decidedByName: 'Paul', decidedAt: '2026-11-20T12:00:00.000Z', rev: 2 };
const leaves = (requests: WorkcalLeave[], over: Partial<WorkcalLeaves> = {}): WorkcalLeaves => ({ team: true, accountId: 'acc-marie', admin: false, hasManager: true, requests, ...over });
const props = (l: WorkcalLeaves, over: Partial<LeaveRequestsViewProps> = {}): LeaveRequestsViewProps => ({
  leaves: l, draft: emptyLeaveDraft(), busy: false, error: null, problem: null, message: null,
  onDraft: () => undefined, onAsk: () => undefined, onWithdraw: () => undefined, onDecide: () => undefined, onRecord: () => undefined, ...over,
});
const html = (l: WorkcalLeaves, over: Partial<LeaveRequestsViewProps> = {}) => renderToStaticMarkup(createElement(LeaveRequestsView, props(l, over)));
const buttons = (markup: string): string[] => [...markup.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]!);

describe('BAO-27 : phrases de l’écran', () => {
  it('dit que la demande est facultative, qu’elle reste sur ce poste, et qu’aucun motif n’est demandé', () => {
    const m = html(leaves([]));
    expect(LEAVE_OPTIONAL_NOTE).toContain('La validation est une aide ; elle n’est pas exigée');
    expect(LEAVE_STATION_NOTE).toContain('Cette demande reste sur ce poste');
    expect(m).toContain('La validation est une aide ; elle n’est pas exigée');
    expect(m).toContain('Cette demande reste sur ce poste');
    expect(m).toContain('la personne qui valide doit ouvrir son compte sur ce poste');
    expect(m).toContain('Aucun motif n’est demandé ni gardé');
    expect(m).toContain('jamais par vous-même, et jamais automatiquement');
    expect(m).toContain('Aucune demande.');
  });
  it('aucun champ de texte libre : deux dates, une partie de journée, des boutons', () => {
    const m = html(leaves([leave({}), leave({ id: 'd-2', mine: false, canDecide: true, account: 'acc-zoe', accountName: 'Zoé' })], { admin: true }));
    expect(m).not.toMatch(/<textarea|type="text"|contenteditable/i);
    expect([...m.matchAll(/<input[^>]*type="([a-z]+)"/g)].map((x) => x[1])).toEqual(['date', 'date']);
    expect((m.match(/<select/g) ?? []).length).toBe(1);
    // Chaque commande a un nom lisible au clavier et au lecteur d'écran.
    expect(m).toContain('aria-label="Demande d’absence : premier jour"');
    expect(m).toContain('aria-label="Valider : Zoé, du 10 mars 2031 au 14 mars 2031"');
    expect(m).toContain('aria-label="Refuser : Zoé, du 10 mars 2031 au 14 mars 2031"');
    expect(m).toContain('aria-label="Retirer la demande : du 10 mars 2031 au 14 mars 2031"');
  });
  it('espace individuel, ou aucun compte : rien n’est montré', () => {
    expect(html({ team: false, accountId: null, admin: false, hasManager: false, requests: [] })).toBe('');
    expect(html({ team: true, accountId: null, admin: false, hasManager: false, requests: [] })).toBe('');
  });
  it('un Administrateur sans responsable lit que personne ne validera peut-être sa demande ; les autres non', () => {
    expect(html(leaves([], { admin: true, hasManager: false }))).toContain(LEAVE_NOBODY_NOTE);
    expect(html(leaves([], { admin: true, hasManager: true }))).not.toContain(LEAVE_NOBODY_NOTE);
    expect(html(leaves([], { admin: false, hasManager: false }))).not.toContain(LEAVE_NOBODY_NOTE);
  });
});

describe('BAO-27 : états et gestes', () => {
  it('la personne lit l’état de sa demande, avec qui a décidé et quand, sans aucun motif', () => {
    expect(requestText(leave({}))).toBe('du 10 mars 2031 au 14 mars 2031 : en attente de validation');
    expect(stageText(leave({ status: 'approved', ...decided }))).toBe('validée par Paul le 20 novembre 2026 — à inscrire dans mes jours (elle ne compte pas encore)');
    expect(stageText(leave({ status: 'approved', recorded: true, ...decided }))).toBe('validée par Paul le 20 novembre 2026 et inscrite');
    expect(stageText(leave({ status: 'refused', ...decided }))).toBe('refusée par Paul le 20 novembre 2026');
    expect(stageText(leave({ status: 'withdrawn', rev: 2 }))).toBe('retirée');
    expect(requestText(leave({ mine: false, from: '2031-04-07', to: '2031-04-07', part: 'am' }))).toBe('Marie — le 7 avril 2031 (matin) : en attente de validation');
  });
  it('gestes : la personne retire tant que rien n’est décidé, puis inscrit elle-même l’absence validée', () => {
    expect(actionsOf(leave({}), { admin: false })).toEqual({ withdraw: true, decide: false, record: false });
    expect(actionsOf(leave({ status: 'approved', ...decided }), { admin: false })).toEqual({ withdraw: false, decide: false, record: true });
    for (const over of [{ status: 'approved' as const, recorded: true, ...decided }, { status: 'refused' as const, ...decided }, { status: 'withdrawn' as const }]) {
      expect(actionsOf(leave(over), { admin: true })).toEqual({ withdraw: false, decide: false, record: false });
    }
    expect(buttons(html(leaves([leave({})])))).toEqual(['Demander', 'Retirer la demande']);
    expect(buttons(html(leaves([leave({ status: 'approved', ...decided })])))).toEqual(['Demander', 'Inscrire dans mes jours']);
    expect(buttons(html(leaves([leave({ status: 'refused', ...decided })])))).toEqual(['Demander']);
  });
  it('qui valide : « Valider » et « Refuser » sur une demande en attente d’autrui ; seul l’Administrateur a « Inscrire dans ses jours »', () => {
    const other = leave({ mine: false, canDecide: true });
    expect(actionsOf(other, { admin: false })).toEqual({ withdraw: false, decide: true, record: false });
    const approved = leave({ mine: false, status: 'approved', ...decided });
    expect(actionsOf(approved, { admin: false }).record).toBe(false);
    expect(actionsOf(approved, { admin: true }).record).toBe(true);
    const asManager = html(leaves([other, approved], { accountId: 'acc-remi' }));
    expect(buttons(asManager)).toEqual(['Demander', 'Valider', 'Refuser']);
    expect(asManager).toContain('1 demande en attente.');
    expect(asManager).toContain('Demandes à valider');
    expect(buttons(html(leaves([approved], { accountId: 'acc-paul', admin: true })))).toEqual(['Demander', 'Inscrire dans ses jours']);
    // Sans demande d'autrui, la section « à valider » n'existe pas.
    expect(html(leaves([leave({})]))).not.toContain('Demandes à valider');
    expect([pendingText(0), pendingText(1), pendingText(3)]).toEqual(['Aucune demande en attente.', '1 demande en attente.', '3 demandes en attente.']);
  });
  it('brouillon : le dernier jour vide vaut le premier ; une demande impossible est dite avant tout appel', () => {
    expect(spanOfDraft({ from: '2031-03-10', to: '', part: 'am' })).toEqual({ from: '2031-03-10', to: '2031-03-10', part: 'am' });
    expect(leaveDraftProblem({ from: '', to: '', part: 'day' })).toBe('Indiquez le premier jour de l’absence.');
    expect(leaveDraftProblem({ from: '2031-03-14', to: '2031-03-10', part: 'day' })).toContain('ne peut pas précéder');
    expect(leaveDraftProblem({ from: '2031-03-10', to: '2031-03-14', part: 'day' })).toBeNull();
    const m = html(leaves([]), { problem: 'Indiquez le premier jour de l’absence.', message: 'Demande enregistrée sur ce poste.' });
    expect(m).toContain('role="alert"');
    expect(m).toContain('role="status"');
  });
});

describe('BAO-27 : câblage de l’écran', () => {
  it('aucune lecture « pour voir » ; tout appel est épinglé au compte lu ; l’inscription passe par l’écrivain d’aujourd’hui après relecture', () => {
    for (const text of [apiFile, viewFile]) expect(text).not.toMatch(/callIfAllowed|callOrIfAllowed|permissionFor|isAllowed\(/);
    // Aucun appel non épinglé (espace individuel, D-313 : le compte n'est plus lu).
    expect([...apiFile.matchAll(/\bcall\(([^)]*)\)/g)].map((m) => m[1])).toEqual([]);
    expect([...apiFile.matchAll(/callFor\(view\.account, '([a-zA-Z.]+)'/g)].map((m) => m[1])).toEqual(['workcal.leaveRequest', 'workcal.leaveWithdraw', 'workcal.leaveDecide', 'workcal.get', 'workcal.setPerson', 'workcal.leaves']);
    expect(apiFile.indexOf("'workcal.get'")).toBeLessThan(apiFile.indexOf("'workcal.setPerson'"));
    expect(apiFile).toContain('recordParamsWithLeave(');
    // Jours saisis par le nom avant le compte : l'écran n'inscrit pas d'office (il le dit), et le contrôle précède l'écriture.
    expect(apiFile.indexOf('leaveRecordBlocked(')).toBeGreaterThan(apiFile.indexOf("'workcal.get'"));
    expect(apiFile.lastIndexOf('leaveRecordBlocked(')).toBeLessThan(apiFile.indexOf("'workcal.setPerson'"));
    // Une relecture en échec ne laisse pas les demandes lues avant à l'écran.
    expect(viewFile).toContain('if (q.error) return <ErrorBanner error={q.error} />;');
    // L'écran n'écrit jamais les jours autrement, et ne lit aucune horloge.
    expect(viewFile).not.toMatch(/workcal\.setPerson'|Date\.now|new Date\(/);
  });
  it('la rubrique « Mes jours de travail » reçoit le composant entre les jours de la personne et ceux de l’équipe, sans rubrique nouvelle', () => {
    const order = ['<MyWorkDaysPage />', '<LeaveRequests />', '<WorkDaysPage />'].map((t) => indexFile.indexOf(t));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect((indexFile.match(/key:/g) ?? []).length).toBe(1);
  });
});

describe('BAO-27 : guide', () => {
  const guide = guide13File.replace(/\r\n/g, '\n');
  const start = guide.indexOf('### Demander une absence et la faire valider (sur ce poste)');
  const end = guide.indexOf('## Refus et aperçu des permissions');
  it('la section est à sa place et dit les limites', () => {
    expect(start).toBeGreaterThan(guide.indexOf('Jours de travail de l’équipe'));
    expect(end).toBeGreaterThan(start);
    const section = guide.slice(start, end).replace(/\n/g, ' ').replace(/ {2,}/g, ' ');
    for (const phrase of [
      'Aucun motif',
      'reste sur ce poste',
      'La validation est une aide ; elle n’est pas exigée',
      'Personne ne valide sa propre demande',
      'jamais automatiquement',
      'Inscrire dans mes jours',
      'ne compte dans aucun calcul',
      'sauvegarde complète',
      'sans authentification',
    ]) expect(section, phrase).toContain(phrase);
  });
  it('relance 1 : la section dit vrai sur la sauvegarde complète, et dit les deux limites de l’inscription', () => {
    const section = guide.slice(start, end).replace(/\n/g, ' ').replace(/ {2,}/g, ' ');
    // La sauvegarde complète porte les demandes : « copiée sur aucun autre ordinateur » était trop affirmatif, au guide comme à l'écran.
    expect(section).not.toContain('copiée sur aucun autre ordinateur');
    expect(LEAVE_STATION_NOTE).not.toContain('copiée sur aucun autre ordinateur');
    for (const phrase of [
      'n’est pas envoyée aux autres postes par la synchronisation',
      'dates et états, sans motif',
      'restaurée sur un autre ordinateur',
      'état initial d’un point',
      'le point vide la table des demandes à son chargement',
      'ne figure ni dans l’export',
      'deux demandes en attente qui se chevauchent',
      'déjà couverte par une absence plus large',
      'saisis à son nom',
      'demandes en attente sont toujours montrées',
    ]) expect(section, phrase).toContain(phrase);
    expect(LEAVE_STATION_NOTE).toContain('Cette demande reste sur ce poste');
    expect(LEAVE_STATION_NOTE).toContain('sauvegarde complète');
  });
  it('« aucun motif » reste vrai dans la section d’avant, inchangée', () => {
    expect(guide).toContain('et les **jours travaillés quand même**. Aucun motif d’absence n’est demandé ni gardé.');
  });
});
