/**
 * Fiche SAV § 4.A 6 (D-252) — pendant un passage de la sauvegarde programmée, l'avancement porte la mention « Sauvegarde
 * programmée » à toute étape (la phase change en cours de copie : « Instantané de la base », « Copie et compression »,
 * « Relecture de contrôle ») ; une opération hors programmation (Créer, Vérifier, Restaurer, Exporter) ne la porte jamais.
 * La barre la dit aussi aux lecteurs d'écran ; étape et mention restent groupées. Rendu réel du composant `OperationProgress` (sans DOM, rendu statique).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BackupProgress } from '../../src/core/contracts/api/backup';
import { OperationProgress } from '../../src/renderer/features/backup/common';

const progress = (scheduled: boolean): BackupProgress => ({
  operation: 'create',
  phase: 'Copie et compression',
  doneBytes: 50,
  totalBytes: 100,
  currentEntry: 'files/note.docx',
  startedAt: '2026-11-18T01:00:00.000Z',
  cancelling: false,
  scheduled,
  workspaceId: scheduled ? 'ws-courant' : null,
});

const html = (p: BackupProgress | null) => renderToStaticMarkup(createElement(OperationProgress, { label: 'Sauvegarde', progress: p }));

describe('mention « Sauvegarde programmée » dans l’avancement', () => {
  it('passage programmé : la mention est là, à côté de l’étape en cours', () => {
    const out = html(progress(true));
    expect(out).toContain('data-testid="backup-progress-scheduled"');
    expect(out).toContain('Sauvegarde programmée');
    expect(out).toContain('Copie et compression');
    expect(out).toContain('50 %');
    expect(out).toContain('aria-label="Copie et compression (sauvegarde programmée)"');
    // Étape et mention dans le même groupe, avant le pourcentage.
    expect(out).toMatch(/<span class="backup-progress-title"><strong[^>]*>Copie et compression<\/strong><span class="badge badge-info" data-testid="backup-progress-scheduled">Sauvegarde programmée<\/span><\/span><span>50 %<\/span>/);
  });

  it('opération hors programmation : aucune mention, ni à l’écran ni pour les lecteurs d’écran', () => {
    expect(html(progress(false))).not.toContain('backup-progress-scheduled');
    expect(html(progress(false))).not.toMatch(/sauvegarde programmée/i);
    expect(html(progress(false))).toContain('aria-label="Copie et compression"');
  });

  it('avancement pas encore connu : aucune mention', () => {
    expect(html(null)).not.toContain('backup-progress-scheduled');
  });
});
