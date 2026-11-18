/**
 * Fiche SAV § 4.A 6 (décision du propriétaire du 2026-11-18) — pendant un passage de la sauvegarde programmée, une barre
 * d'avancement avec « Annuler » est posée **en tête de tout écran de l'espace** (emplacement `moduleBanners`), sauf sur
 * « Sauvegarde et restauration », qui a déjà la sienne : jamais deux barres ni deux « Annuler » sur un même écran. Rien pour
 * une opération lancée à la main (Créer, Vérifier, Restaurer, Exporter), ni quand rien ne tourne.
 * Rendu réel des composants (sans DOM, rendu statique) ; l'écran de sauvegarde est signalé par l'aide que `BackupPage` appelle
 * à son montage.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BackupProgress } from '../../src/core/contracts/api/backup';
import { backupFeature } from '../../src/renderer/features/backup';
import { markBackupPageShown, OperationProgress } from '../../src/renderer/features/backup/common';
import { ScheduledProgressBanner, ScheduledProgressBar } from '../../src/renderer/features/backup/ScheduledBanner';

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

  it('opération lancée à la main : rien', () => {
    for (const operation of ['create', 'inspect', 'restore', 'export'] as const) expect(bar(progress(false, { operation }))).toBe('');
  });

  it('rien en cours : rien', () => {
    expect(bar(null)).toBe('');
  });

  it('écran « Sauvegarde et restauration » affiché : rien (il a sa propre barre), puis la barre revient quand il est quitté', () => {
    const release = markBackupPageShown();
    try {
      expect(bar(progress(true))).toBe('');
      // Deux montages superposés (double montage du mode strict) : rien tant qu'un seul reste.
      const second = markBackupPageShown();
      second();
      expect(bar(progress(true))).toBe('');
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

  it('au montage, avant toute lecture : rien', () => {
    expect(renderToStaticMarkup(createElement(ScheduledProgressBanner))).toBe('');
  });
});

describe('passage d’un autre espace (D-253)', () => {
  it('un passage programmé d’un autre espace, resté en cours après l’ouverture de celui-ci, n’est pas montré', () => {
    expect(bar(progress(true, { workspaceId: 'ws-autre' }))).toBe('');
    expect(bar(progress(true), null)).toBe('');
    expect(bar(progress(true))).toContain('data-testid="backup-scheduled-banner"');
  });
});
