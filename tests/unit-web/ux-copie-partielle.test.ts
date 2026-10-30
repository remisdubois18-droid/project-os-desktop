/**
 * Lot L5-3b — vue « copie partielle » (arbitrage REP-20261009-2200-K-U-VUE-PARTIELLE) : bandeau permanent,
 * lecture seule complète, champs neutres (« — », jamais « Invalid Date » ni « 1970 »), compteurs du périmètre,
 * méthode inconnue dite ainsi, historique du poste distingué et récupération auprès du point relue
 * défensivement. Rendu par `react-dom/server`, comme `portfolio-extremite-remplacement.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, Item, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { ApiError } from '../../src/renderer/api/client';
import type { ProjectContext } from '../../src/renderer/features/types';
import { CopyBanner, CopyItemsTable, CopyItemView, CopyProjectSheet } from '../../src/renderer/features/projects/copy';
import { COPY_EMPTY_TITLE, COPY_HISTORY_NOTE, copyScopeCount, isCopy, methodBadgeLabel, neutralDateTime } from '../../src/renderer/features/projects/copy-text';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { parseRemoteHistoryReply, remoteHistoryReason, remoteHistorySuccessText, RemoteHistoryStatus } from '../../src/renderer/features/projects/remote-history';

/* ------------------------------------------------------------------ jeux d'essai */

const def = (over?: Partial<MethodDefinition>): MethodDefinition => ({
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.simple',
  version: '1.3.0',
  name: 'Méthode simple',
  description: '',
  projectFields: [],
  objectTypes: [
    {
      key: 'action',
      label: 'Action',
      pluralLabel: 'Actions',
      refPrefix: 'A',
      traits: ['action'],
      fields: [{ key: 'note', label: 'Note', type: 'text' }],
      workflow: 'wf',
    },
  ],
  workflows: [{ key: 'wf', label: 'Cycle', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fait', label: 'Fait', category: 'done' }] }],
  phases: [],
  views: [],
  ...over,
});

const method = (over?: Partial<MethodVersionRecord>): MethodVersionRecord => ({
  key: 'builtin.simple',
  version: '1.3.0',
  name: 'Méthode simple',
  description: '',
  status: 'published',
  origin: 'builtin',
  createdAt: '2026-01-01T00:00:00Z',
  publishedAt: '2026-01-01T00:00:00Z',
  projectCount: 0,
  deprecation: null,
  definition: def(),
  checksum: 'x',
  ...over,
});

/** Projet rendu d'une copie partielle : nom présent, méthode repérée, aucune date ni auteur, `code: null`. */
const copyProject = (over?: Partial<Project>): Project => ({
  id: 'p-copie',
  code: null,
  name: 'Chantier nord',
  description: '',
  methodKey: 'builtin.simple',
  methodVersion: '1.3.0',
  status: 'active',
  fields: {},
  currentPhase: null,
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  rev: 1,
  copy: true,
  ...over,
});

const copyItem = (over?: Partial<Item>): Item => ({
  id: 'i-1',
  projectId: 'p-copie',
  typeKey: 'action',
  ref: 'A-1',
  title: 'Poser la première pierre',
  state: null,
  fields: { note: 'Sous réserve de météo' },
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  rev: 1,
  deletedAt: null,
  copy: true,
  ...over,
});

const ctx = (items: Item[]): ProjectContext => ({
  project: copyProject(),
  method: method(),
  items,
  moduleData: {},
  openItem: () => undefined,
  createItem: () => undefined,
  showTab: () => undefined,
  showView: () => undefined,
});

const ev = (over?: Partial<HistoryEvent>): HistoryEvent => ({
  seq: 1,
  id: 'ev-1',
  at: '2026-10-09T10:00:00Z',
  actorId: 'u',
  actorName: 'Lou',
  projectId: 'p-copie',
  entityKind: 'item',
  entityId: 'i-1',
  action: 'created',
  changes: [],
  data: null,
  correlationId: null,
  ...over,
});

const html = (el: ReactElement) => renderToStaticMarkup(el);

/* ------------------------------------------------------------------ aides de texte */

describe('copie partielle : aides de texte', () => {
  it('isCopy : `copy === true` seulement', () => {
    expect(isCopy(copyProject())).toBe(true);
    expect(isCopy(copyProject({ copy: undefined }))).toBe(false);
    expect(isCopy(null)).toBe(false);
    expect(isCopy(copyItem())).toBe(true);
  });

  it('copyScopeCount parle du périmètre, jamais d’un total', () => {
    expect(copyScopeCount(0)).toBe('Aucun élément visible dans votre périmètre');
    expect(copyScopeCount(1)).toBe('1 élément visible dans votre périmètre');
    expect(copyScopeCount(3)).toBe('3 éléments visibles dans votre périmètre');
  });

  it('neutralDateTime : vide ou invalide → rien, valide → date française', () => {
    expect(neutralDateTime('')).toBeNull();
    expect(neutralDateTime('   ')).toBeNull();
    expect(neutralDateTime('pas-une-date')).toBeNull();
    expect(neutralDateTime(null)).toBeNull();
    const d = neutralDateTime('2026-10-09T10:00:00Z');
    expect(d).toBeTruthy();
    expect(d).not.toContain('1970');
    expect(d).not.toContain('Invalid');
  });

  it('methodBadgeLabel : nom de méthode résolu, sinon « Méthode inconnue sur ce poste »', () => {
    expect(methodBadgeLabel(method(), copyProject())).toBe('Méthode simple · v1.3.0');
    expect(methodBadgeLabel(method({ name: ' ' }), copyProject())).toBe('Méthode inconnue sur ce poste');
    // Version repérée par le projet plutôt que par l'enregistrement.
    expect(methodBadgeLabel(method(), copyProject({ methodVersion: '9.9.9' }))).toBe('Méthode simple · v9.9.9');
  });
});

/* ------------------------------------------------------------------ écrans */

describe('copie partielle : bandeau et fiches', () => {
  it('bandeau permanent : formulation exacte, nom du projet, role="note", aria-label', () => {
    const h = html(createElement(CopyBanner, { projectName: 'Chantier nord' }));
    expect(h).toContain('role="note"');
    expect(h).toContain('aria-label="Vue partielle"');
    expect(h).toContain('Copie partielle — lecture seule');
    expect(h).toContain('Chantier nord');
    expect(h).toContain('Vous ne voyez que les éléments que votre compte est autorisé à lire');
    expect(h).toContain('l’absence d’un élément ne veut pas dire qu’il n’existe pas');
  });

  it('fiche projet d’une copie : lecture seule, champs neutres, méthode inconnue dite ainsi', () => {
    const h = html(createElement(CopyProjectSheet, { project: copyProject(), method: method({ name: '' }) }));
    expect(h).toContain('Chantier nord');
    expect(h).toContain('Méthode inconnue sur ce poste');
    expect(h).toContain('—');
    expect(h).not.toContain('Invalid');
    expect(h).not.toContain('1970');
    expect(h).not.toContain('null');
    expect(h).not.toContain('<form');
    expect(h).not.toContain('<input');
    expect(h).not.toContain('<button');
  });

  it('liste « Éléments » : compteur du périmètre, état absent « — », aucune colonne d’actions, ouverture conservée', () => {
    const h = html(createElement(CopyItemsTable, { ctx: ctx([copyItem(), copyItem({ id: 'i-2', ref: 'A-2', title: 'Coulage' })]) }));
    expect(h).toContain('2 éléments visibles dans votre périmètre');
    expect(h).toContain('A-1');
    expect(h).toContain('Poser la première pierre');
    expect(h).toContain('—'); // état et dates absents
    expect(h).toContain('link-button'); // la fiche reste ouvrable
    expect(h).not.toContain('Actions</th>');
    expect(h).not.toContain('<input');
    expect(h).not.toContain('Invalid');
  });

  it('liste « Éléments » vide : le périmètre, jamais une consigne de création', () => {
    const h = html(createElement(CopyItemsTable, { ctx: ctx([]) }));
    expect(h).toContain(COPY_EMPTY_TITLE);
    expect(h).toContain('D’autres éléments peuvent exister');
    expect(h).not.toContain('commencer');
    expect(h).not.toContain('Créer');
  });

  it('fiche d’un élément de copie : badge, champs reçus, statut « — », aucune écriture ni transition', () => {
    const h = html(createElement(CopyItemView, { item: copyItem(), method: method(), projectId: 'p-copie', onClose: () => undefined }));
    expect(h).toContain('Copie partielle — lecture seule');
    expect(h).toContain('Sous réserve de météo'); // champ reçu affiché
    expect(h).toContain('—'); // statut, provenance vides
    expect(h).toContain(COPY_HISTORY_NOTE);
    expect(h).toContain('Historique disponible sur ce poste');
    expect(h).toContain('Récupérer auprès du point');
    expect(h).not.toContain('<form');
    expect(h).not.toContain('<input');
    expect(h).not.toContain('Exception justifiée');
    expect(h).not.toContain('Enregistrer');
  });

  it('fiche d’un élément de copie, méthode inconnue : champs affichés tels que reçus, dit simplement', () => {
    const h = html(createElement(CopyItemView, { item: copyItem({ typeKey: 'inconnu' }), method: method({ name: '' }), projectId: 'p-copie', onClose: () => undefined }));
    expect(h).toContain('La méthode de ce projet est inconnue sur ce poste');
    expect(h).toContain('note'); // clé de champ reçue, en discret
    expect(h).not.toContain('<form');
  });
});

/* ------------------------------------------------------------------ historique */

describe('copie partielle : historique du point', () => {
  it('libellés d’événements de fiche (déplacés dans history-text)', () => {
    expect(describeItemEvent(ev(), undefined, method(), 'action')).toBe('Création');
    const t = ev({ action: 'transitioned', changes: [{ field: 'state', before: 'a_faire', after: 'fait' }] });
    expect(describeItemEvent(t, undefined, method(), 'action')).toBe('Statut : À faire → Fait');
  });

  it('parseRemoteHistoryReply : formes attendues relues, inattendues dites indisponibles', () => {
    expect(parseRemoteHistoryReply({ source: 'point', fetchedAt: '2026-10-09T12:00:00Z', events: [ev()] })).toEqual({
      source: 'point',
      fetchedAt: '2026-10-09T12:00:00Z',
      events: [ev()],
    });
    expect(parseRemoteHistoryReply({ source: 'unavailable', reason: 'pas de point' })).toEqual({ source: 'unavailable', reason: 'pas de point' });
    expect(parseRemoteHistoryReply({ source: 'unavailable' })).toEqual({ source: 'unavailable', reason: 'le point n’a pas rendu d’historique' });
    for (const odd of [null, undefined, 42, 'point', { source: 'point' }, { source: 'point', events: 'non' }]) {
      const r = parseRemoteHistoryReply(odd);
      expect(r.source).toBe('unavailable');
      if (r.source === 'unavailable') expect(r.reason).toBeTruthy();
    }
  });

  it('remoteHistoryReason : méthode inconnue dite simplement, autres erreurs reprises lisiblement', () => {
    expect(remoteHistoryReason(new ApiError('UNSUPPORTED', 'Opération inconnue : sync.remoteHistory.'))).toContain('ne la propose pas encore');
    expect(remoteHistoryReason(new ApiError('FORBIDDEN', 'Refusé pour ce compte.'))).toBe('Refusé pour ce compte.');
  });

  it('remoteHistorySuccessText : date affichée, absente → phrase complète sans « le »', () => {
    expect(remoteHistorySuccessText('2026-10-09T12:00:00Z')).toContain('Historique complet autorisé, récupéré du point le');
    expect(remoteHistorySuccessText('')).toBe('Historique complet autorisé, récupéré du point.');
    expect(remoteHistorySuccessText('')).not.toContain('Invalid');
  });

  const statusProps = { method: method(), byId: new Map<string, Item>(), projectName: new Map<string, string>(), projectId: 'p-copie' };

  it('panneau « Récupérer auprès du point » : bouton, échec lisible, indisponible lisible', () => {
    const idle = html(createElement(RemoteHistoryStatus, { ...statusProps, state: { status: 'idle' }, onFetch: () => undefined }));
    expect(idle).toContain('Récupérer auprès du point');

    const failed = html(createElement(RemoteHistoryStatus, { ...statusProps, state: { status: 'failed', reason: 'cette version de l’application ne la propose pas encore' }, onFetch: () => undefined }));
    expect(failed).toContain('Historique non disponible : cette version de l’application ne la propose pas encore');
    expect(failed).not.toContain('UNSUPPORTED');

    const unavail = html(createElement(RemoteHistoryStatus, { ...statusProps, state: { status: 'done', result: { source: 'unavailable', reason: 'aucun point configuré' } }, onFetch: () => undefined }));
    expect(unavail).toContain('Historique non disponible : aucun point configuré');
  });

  it('panneau « Récupérer auprès du point » : succès, événements rendus sans bouton de secours', () => {
    const h = html(
      createElement(RemoteHistoryStatus, {
        ...statusProps,
        state: { status: 'done', result: { source: 'point', fetchedAt: '2026-10-09T12:00:00Z', events: [ev({ action: 'updated', changes: [{ field: 'title', before: 'a', after: 'b' }] })] } },
        onFetch: () => undefined,
      }),
    );
    expect(h).toContain('Historique complet autorisé, récupéré du point le');
    expect(h).toContain('Titre : a → b');
    expect(h).not.toContain('Récupérer auprès du point</button>');
    expect(h).not.toContain('Invalid');
  });
});
