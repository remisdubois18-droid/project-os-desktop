/**
 * Fiche SAV § 4.A 6 (décision du propriétaire du 2026-11-18) — pendant un passage de la sauvegarde programmée, une barre
 * d'avancement avec « Annuler » est posée **en tête de tout écran de l'espace** (emplacement `moduleBanners`), sauf sur
 * « Sauvegarde et restauration », qui a déjà la sienne : jamais deux barres ni deux « Annuler » sur un même écran. Rien pour
 * une opération lancée à la main (Créer, Vérifier, Restaurer, Exporter), ni quand rien ne tourne.
 * Rendu réel des composants (sans DOM, rendu statique) ; l'écran de sauvegarde est signalé par l'aide que `BackupPage` appelle
 * à son montage. Annonce aux lecteurs d'écran (relecture adverse, point 1) : une zone `role="status"` masquée, toujours montée,
 * reçoit une phrase quand la barre paraît et quand le passage cesse (`headAnnouncement`, essayée directement : le rendu
 * statique n'exécute pas les effets) ; l'étape de la barre de tête n'est pas une région vivante ; le fichier en cours de copie
 * n'y est pas affiché (point 4).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BackupProgress } from '../../src/core/contracts/api/backup';
import { backupFeature } from '../../src/renderer/features/backup';
import { markBackupPageShown, OperationProgress } from '../../src/renderer/features/backup/common';
import { headAnnouncement, SCHEDULED_ANNOUNCE, ScheduledProgressBanner, ScheduledProgressBar } from '../../src/renderer/features/backup/ScheduledBanner';

const progress = (scheduled: boolean, over: Partial<BackupProgress> = {}): BackupProgress => ({
  operation: 'create',
  phase: 'Copie et compression',
  doneBytes: 50,
  totalBytes: 100,
  currentEntry: 'files/note.docx',
  startedAt: '2026-11-18T01:00:00.000Z',
  cancelling: false,
  scheduled,
  workspaceId: scheduled ? 'ws-courant' : null,
  ...over,
});

const bar = (p: BackupProgress | null, workspaceId: string | null = 'ws-courant') => renderToStaticMarkup(createElement(ScheduledProgressBar, { progress: p, workspaceId }));

/** Zone d'état permanente (masquée visuellement, vide au montage) ; seule sortie quand aucune barre n'est montrée. */
const ZONE = '<p class="sr-only" role="status" data-testid="backup-scheduled-announce"></p>';
const NOTHING = `<div class="backup-scheduled-head">${ZONE}</div>`;

describe('barre de tête d’un passage programmé', () => {
  it('passage programmé : barre, mention « Sauvegarde programmée » et « Annuler », dans un groupe nommé pour les lecteurs d’écran', () => {
    const out = bar(progress(true));
    expect(out).toContain('data-testid="backup-scheduled-banner"');
    expect(out).toContain('class="backup-progress" role="group" aria-label="Sauvegarde programmée en cours"');
    expect(out).toContain('data-testid="backup-progress-scheduled"');
    expect(out).toContain('Copie et compression');
    expect(out).toContain('50 %');
    expect(out).toContain('aria-label="Copie et compression (sauvegarde programmée)"');
    expect(out).toMatch(/<button[^>]*>Annuler<\/button>/);
    // Une seule barre, un seul « Annuler ».
    expect(out.match(/<progress/g)).toHaveLength(1);
    expect(out.match(/>Annuler</g)).toHaveLength(1);
    // Aucune prise du focus.
    expect(out).not.toMatch(/autofocus|tabindex/i);
  });

  it('annulation demandée : le bouton dit « Annulation… » et reste inactif', () => {
    const out = bar(progress(true, { cancelling: true }));
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Annulation…<\/button>/);
  });

  it('opération lancée à la main : aucune barre (la zone d’état seule)', () => {
    for (const operation of ['create', 'inspect', 'restore', 'export'] as const) expect(bar(progress(false, { operation }))).toBe(NOTHING);
  });

  it('rien en cours : aucune barre (la zone d’état seule)', () => {
    expect(bar(null)).toBe(NOTHING);
  });

  it('écran « Sauvegarde et restauration » affiché : rien (il a sa propre barre), puis la barre revient quand il est quitté', () => {
    const release = markBackupPageShown();
    try {
      expect(bar(progress(true))).toBe(NOTHING);
      // Deux montages superposés (double montage du mode strict) : rien tant qu'un seul reste.
      const second = markBackupPageShown();
      second();
      expect(bar(progress(true))).toBe(NOTHING);
    } finally {
      release();
    }
    expect(bar(progress(true))).toContain('data-testid="backup-scheduled-banner"');
  });

  it('la barre de l’écran de sauvegarde garde son nom « Opération en cours »', () => {
    const out = renderToStaticMarkup(createElement(OperationProgress, { label: 'Sauvegarde en cours…', progress: progress(false) }));
    expect(out).toContain('class="backup-progress" role="group" aria-label="Opération en cours"');
  });
});

describe('inscription dans l’emplacement de tête', () => {
  const banners = backupFeature.moduleBanners ?? [];
  const entry = banners.find((b) => b.key === 'backup-scheduled-progress');

  it('inscrite dans `moduleBanners`, avant le rappel de fraîcheur', () => {
    expect(entry).toBeDefined();
    const freshness = banners.find((b) => b.key === 'backup-freshness')!;
    expect(freshness.order).toBe(10);
    expect(entry!.order).toBeLessThan(10);
    expect((entry!.render() as ReactElement).type).toBe(ScheduledProgressBanner);
  });

  it('au montage, avant toute lecture : aucune barre, mais la zone d’état est déjà là', () => {
    expect(renderToStaticMarkup(createElement(ScheduledProgressBanner))).toBe(NOTHING);
  });
});

describe('passage d’un autre espace (D-253)', () => {
  it('un passage programmé d’un autre espace, resté en cours après l’ouverture de celui-ci, n’est pas montré', () => {
    expect(bar(progress(true, { workspaceId: 'ws-autre' }))).toBe(NOTHING);
    expect(bar(progress(true), null)).toBe(NOTHING);
    expect(bar(progress(true))).toContain('data-testid="backup-scheduled-banner"');
  });
});

describe('annonce aux lecteurs d’écran (relecture adverse, point 1)', () => {
  it('zone `role="status"` masquée visuellement, toujours montée : avec ou sans barre, une seule', () => {
    for (const out of [bar(null), bar(progress(false)), bar(progress(true)), bar(progress(true, { workspaceId: 'ws-autre' })), renderToStaticMarkup(createElement(ScheduledProgressBanner))]) {
      expect(out.startsWith(`<div class="backup-scheduled-head">${ZONE}`)).toBe(true);
      expect(out.match(/role="status"/g)).toHaveLength(1);
    }
  });

  it('la barre n’est pas une région d’état : la zone est sa sœur, pas son ancêtre ; l’étape n’est pas une région vivante', () => {
    const out = bar(progress(true));
    expect(out).toContain(`<div class="backup-scheduled-head">${ZONE}<div class="backup-scheduled-banner" data-testid="backup-scheduled-banner"><div class="backup-progress" role="group"`);
    expect(out).not.toContain('aria-live');
    expect(out).toContain('<strong>Copie et compression</strong>');
  });

  it('la barre de l’écran de sauvegarde garde son étape annoncée (région vivante polie)', () => {
    const out = renderToStaticMarkup(createElement(OperationProgress, { label: 'Sauvegarde en cours…', progress: progress(true) }));
    expect(out).toContain('<strong aria-live="polite">Copie et compression</strong>');
  });

  it('phrases : début (avancement en tête), fin, fin après une annulation acceptée', () => {
    expect(SCHEDULED_ANNOUNCE).toEqual({
      start: 'Sauvegarde programmée en cours : son avancement et le bouton Annuler sont en tête de l’écran.',
      done: 'Sauvegarde programmée terminée.',
      cancelled: 'Sauvegarde programmée annulée : elle sera refaite à l’échéance suivante.',
    });
  });

  it('la barre paraît : phrase de début ; elle reste : rien de nouveau', () => {
    expect(headAnnouncement({ wasShown: false, shown: true, pageShown: false, cancelled: false })).toBe(SCHEDULED_ANNOUNCE.start);
    expect(headAnnouncement({ wasShown: false, shown: true, pageShown: false, cancelled: true })).toBe(SCHEDULED_ANNOUNCE.start);
    expect(headAnnouncement({ wasShown: true, shown: true, pageShown: false, cancelled: false })).toBeNull();
    expect(headAnnouncement({ wasShown: false, shown: false, pageShown: false, cancelled: false })).toBeNull();
    expect(headAnnouncement({ wasShown: false, shown: false, pageShown: true, cancelled: false })).toBeNull();
  });

  it('le passage cesse : « terminée », ou « annulée » après une annulation acceptée', () => {
    expect(headAnnouncement({ wasShown: true, shown: false, pageShown: false, cancelled: false })).toBe(SCHEDULED_ANNOUNCE.done);
    expect(headAnnouncement({ wasShown: true, shown: false, pageShown: false, cancelled: true })).toBe(SCHEDULED_ANNOUNCE.cancelled);
  });

  it('la barre se retire parce que l’écran de sauvegarde s’ouvre (le passage continue) : la zone est vidée, rien n’est dit', () => {
    expect(headAnnouncement({ wasShown: true, shown: false, pageShown: true, cancelled: false })).toBe('');
    expect(headAnnouncement({ wasShown: true, shown: false, pageShown: true, cancelled: true })).toBe('');
  });
});

describe('fichier en cours de copie (relecture adverse, point 4, choix d’ORCH)', () => {
  it('barre de tête : le chemin du fichier en cours n’est pas affiché ; octets et « Annuler » restent', () => {
    const out = bar(progress(true));
    expect(out).not.toContain('files/note.docx');
    expect(out).not.toContain(' · ');
    expect(out).toContain('<span class="muted small">50 o sur 100 o</span>');
  });

  it('écran « Sauvegarde et restauration » : le chemin du fichier en cours reste affiché', () => {
    const out = renderToStaticMarkup(createElement(OperationProgress, { label: 'Sauvegarde en cours…', progress: progress(true) }));
    expect(out).toContain('<span class="muted small">50 o sur 100 o · files/note.docx</span>');
  });
});
