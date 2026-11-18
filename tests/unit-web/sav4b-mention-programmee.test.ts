/**
 * Fiche SAV § 4.A 6 (D-252) — pendant un passage de la sauvegarde programmée, l'avancement porte la mention « Sauvegarde
 * programmée » à toute étape (la phase change en cours de copie : « Copie de la base », « Copie des fichiers »…) ; une
 * opération lancée à la main ne la porte jamais. Rendu réel du composant `OperationProgress` (sans DOM, rendu statique).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BackupProgress } from '../../src/core/contracts/api/backup';
import { OperationProgress } from '../../src/renderer/features/backup/common';

const progress = (scheduled: boolean): BackupProgress => ({
  operation: 'create',
  phase: 'Copie des fichiers',
  doneBytes: 50,
  totalBytes: 100,
  currentEntry: 'files/note.docx',
  startedAt: '2026-11-18T01:00:00.000Z',
  cancelling: false,
  scheduled,
});

const html = (p: BackupProgress | null) => renderToStaticMarkup(createElement(OperationProgress, { label: 'Sauvegarde', progress: p }));

describe('mention « Sauvegarde programmée » dans l’avancement', () => {
  it('passage programmé : la mention est là, à côté de l’étape en cours', () => {
    const out = html(progress(true));
    expect(out).toContain('data-testid="backup-progress-scheduled"');
    expect(out).toContain('Sauvegarde programmée');
    expect(out).toContain('Copie des fichiers');
    expect(out).toContain('50 %');
  });

  it('opération lancée à la main : aucune mention', () => {
    expect(html(progress(false))).not.toContain('backup-progress-scheduled');
    expect(html(progress(false))).not.toContain('Sauvegarde programmée');
  });

  it('avancement pas encore connu : aucune mention', () => {
    expect(html(null)).not.toContain('backup-progress-scheduled');
  });
});
