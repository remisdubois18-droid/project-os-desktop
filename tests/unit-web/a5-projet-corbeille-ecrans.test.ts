/**
 * A5, étape 4 — rendu statique des écrans de « Supprimer un projet » (UC-37) : la section de la « Fiche projet », la fenêtre
 * de confirmation, la puce « Supprimés (N) », la liste, l'avis d'un projet supprimé. Accessibilité vérifiée au rendu statique
 * (le lecteur d'écran lui-même n'est pas essayé) : régions `role="status"` présentes avant le message, titre de l'avis,
 * boutons désactivés atteignables au clavier, puce dans l'ordre de tabulation avec le nombre dans son nom.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { DeleteProjectDialogView, ProjectTrashSectionView } from '../../src/renderer/features/projects/ProjectTrashPanel';
import { ProjectsNoticeRegion, TrashedProjectsTable } from '../../src/renderer/features/projects/TrashedProjects';
import { TrashedProjectNoticeView } from '../../src/renderer/features/projects/TrashedProjectNotice';
import { TrashedChip } from '../../src/renderer/features/projects/ProjectsPage';

const project = { id: 'p1', name: 'Alpha — déménagement du service', status: 'active' as const };
const noop = () => undefined;
const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);

function summary(over: Partial<ProjectSummary> & { id: string; name: string }): ProjectSummary {
  return {
    code: null,
    description: '',
    methodKey: 'builtin.simple',
    methodVersion: '1.3.0',
    status: 'active',
    fields: {},
    currentPhase: null,
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Camille',
    rev: 2,
    methodName: 'Méthode simple',
    counts: { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 },
    ...over,
  };
}

describe('section « Supprimer ce projet » de la fiche projet', () => {
  it('bouton nommé avec le projet, offerte aussi pour un projet clôturé ou archivé', () => {
    for (const status of ['active', 'closed', 'archived'] as const) {
      const out = html(createElement(ProjectTrashSectionView, { project: { ...project, status }, can: true, onAsk: noop }));
      expect(out).toContain('Supprimer ce projet');
      expect(out).toContain('aria-label="Supprimer le projet « Alpha — déménagement du service »"');
      expect(out).toContain('Supprimer le projet…');
    }
  });

  it('sans droit : une note à la place du bouton ; droits pas encore lus : rien', () => {
    const none = html(createElement(ProjectTrashSectionView, { project, can: false, onAsk: noop }));
    expect(none).toContain('Vous n’avez pas le droit de supprimer ce projet.');
    expect(none).toContain('role="note"');
    expect(none).not.toContain('<button');
    expect(html(createElement(ProjectTrashSectionView, { project, can: null, onAsk: noop }))).toBe('');
  });
});

describe('fenêtre de confirmation', () => {
  const out = html(createElement(DeleteProjectDialogView, { project, itemCount: 3, busy: false, error: null, onCancel: noop, onConfirm: noop }));
  it('titre avec le nom entier, phrases, focus initial sur « Annuler », bouton au même verbe que l’écran', () => {
    expect(out).toContain('Supprimer le projet « Alpha — déménagement du service » ?');
    expect(out).toContain('3 éléments');
    expect(out).toContain('Rien n’est effacé');
    expect(out).toMatch(/<button[^>]*data-autofocus[^>]*>Annuler<\/button>/);
    expect(out).not.toMatch(/data-autofocus[^>]*>Supprimer le projet</);
    expect(out).toContain('>Supprimer le projet</button>');
  });
  it('en cours : le bouton reste atteignable au clavier (aria-disabled, pas disabled)', () => {
    const busy = html(createElement(DeleteProjectDialogView, { project, itemCount: 3, busy: true, error: null, onCancel: noop, onConfirm: noop }));
    expect(busy).toContain('aria-disabled="true"');
    expect(busy).not.toMatch(/<button[^>]*\sdisabled/);
    expect(busy).toContain('Suppression…');
  });
});

describe('puce « Supprimés (N) »', () => {
  it('absente si N = 0 ; sinon un bouton dont le nom porte le nombre', () => {
    expect(html(createElement(TrashedChip, { count: 0, pressed: false, onClick: noop }))).toBe('');
    const out = html(createElement(TrashedChip, { count: 2, pressed: false, onClick: noop }));
    expect(out).toContain('Supprimés (2)');
    expect(out).toContain('aria-pressed="false"');
  });
});

describe('liste « Projets supprimés »', () => {
  const list = [summary({ id: 'p1', name: 'Alpha', deletedAt: '2026-10-05T10:00:00.000Z', updatedBy: 'Camille' }), summary({ id: 'p2', name: 'Bêta', status: 'closed', deletedAt: '2026-10-04T10:00:00.000Z', updatedBy: 'Alex' })];
  it('colonnes, bouton « Restaurer {nom} », date et personne, statut conservé dit en mots', () => {
    const out = html(createElement(TrashedProjectsTable, { projects: list, canRestore: () => true, busyId: null, onRestore: noop }));
    for (const col of ['Projet', 'Supprimé', 'Action']) expect(out).toContain(`>${col}</th>`);
    expect(out).toContain('aria-label="Restaurer Alpha"');
    expect(out).toContain('aria-label="Restaurer Bêta"');
    expect(out).toMatch(/le .* par Camille/);
    expect(out).toContain('Clôturé'); // le mot, pas seulement une couleur
    expect(out).toContain('Projets supprimés');
  });
  it('état vide et phrase sans droit', () => {
    expect(html(createElement(TrashedProjectsTable, { projects: [], canRestore: () => true, busyId: null, onRestore: noop }))).toContain('Aucun projet supprimé.');
    const out = html(createElement(TrashedProjectsTable, { projects: list, canRestore: (id: string) => id !== 'p1', busyId: null, onRestore: noop }));
    expect(out).toContain('Votre compte ne peut pas restaurer ce projet.');
    expect(out).not.toContain('aria-label="Restaurer Alpha"');
    expect(out).toContain('aria-label="Restaurer Bêta"');
  });
  it('en cours : atteignable au clavier', () => {
    const out = html(createElement(TrashedProjectsTable, { projects: list, canRestore: () => true, busyId: 'p1', onRestore: noop }));
    expect(out).toMatch(/aria-label="Restaurer Alpha"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Restaurer Alpha"/);
  });
});

describe('région d’annonce', () => {
  it('présente avant le message (vide), puis le message dedans', () => {
    const empty = html(createElement(ProjectsNoticeRegion, { message: '' }));
    expect(empty).toContain('role="status"');
    expect(empty).toContain('aria-live="polite"');
    const full = html(createElement(ProjectsNoticeRegion, { message: '« Alpha » a été supprimé.' }));
    expect(full).toMatch(/role="status"[^>]*>.*« Alpha » a été supprimé\./);
  });
});

describe('avis d’un projet supprimé', () => {
  const deleted = summary({ id: 'p1', name: 'Alpha', deletedAt: '2026-10-05T10:00:00.000Z', updatedBy: 'Camille' });
  it('titre de niveau propre relié, date, personne, « Restaurer le projet » et « Retour aux projets » ; aucun onglet', () => {
    const out = html(createElement(TrashedProjectNoticeView, { project: deleted, canRestore: true, busy: false, error: null, onRestore: noop, onBack: noop }));
    expect(out).toMatch(/aria-labelledby="([^"]+)"/);
    const id = /aria-labelledby="([^"]+)"/.exec(out)![1]!;
    expect(out).toContain(`id="${id}"`);
    expect(out).toMatch(/<h1[^>]*>« Alpha » est supprimé<\/h1>/);
    expect(out).toContain('tabindex="-1"');
    expect(out).toMatch(/le .* par Camille/);
    expect(out).toContain('>Restaurer le projet</button>');
    expect(out).toContain('>Retour aux projets</button>');
    expect(out).not.toContain('role="tab"');
  });
  it('sans droit : la phrase, pas de bouton « Restaurer le projet » ; droits non lus : ni l’un ni l’autre', () => {
    const none = html(createElement(TrashedProjectNoticeView, { project: deleted, canRestore: false, busy: false, error: null, onRestore: noop, onBack: noop }));
    expect(none).toContain('Votre compte ne peut pas restaurer ce projet.');
    expect(none).not.toContain('Restaurer le projet');
    expect(none).toContain('Retour aux projets');
    const unknown = html(createElement(TrashedProjectNoticeView, { project: deleted, canRestore: null, busy: false, error: null, onRestore: noop, onBack: noop }));
    expect(unknown).not.toContain('Restaurer le projet');
    expect(unknown).toContain('Retour aux projets');
  });
  it('en cours : atteignable au clavier', () => {
    const busy = html(createElement(TrashedProjectNoticeView, { project: deleted, canRestore: true, busy: true, error: null, onRestore: noop, onBack: noop }));
    expect(busy).toContain('aria-disabled="true"');
    expect(busy).not.toMatch(/<button[^>]*\sdisabled/);
  });
});
