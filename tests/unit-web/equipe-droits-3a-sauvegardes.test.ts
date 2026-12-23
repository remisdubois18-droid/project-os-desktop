/**
 * Écran « Sauvegarde et restauration » (SAV-8 ; UC-03, UC-36) : « Sauvegarder », « Restaurer » (y compris « Restaurer… » d'une
 * sauvegarde automatique), « Exporter » et « Vérifier » sont toutes montrées ; après une vérification, « Restaurer cette
 * sauvegarde… » est proposé.
 *
 * Rendu statique (`react-dom/server`, les effets ne s'exécutent pas) ; `call` ne répond jamais, `useQuery` simulé : la liste des
 * sauvegardes automatiques en contient une.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const AUTO = { path: '/espace/files/backup/auto/a.posbackup', createdAt: '2026-11-20T10:00:00.000Z', valid: true, appVersion: '1.0.0', pendingMigrations: ['m1'], size: 1024 };

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: () => new Promise(() => undefined),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => {
    if (String(fn).includes('backup.listAutomatic')) return { data: [AUTO], error: null, loading: false, reload: () => undefined };
    if (String(fn).includes('backup.uncitedFiles')) return { data: null, error: null, loading: false, reload: () => undefined };
    return { data: { name: 'Équipe' }, error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

const { BackupPage, BackupResult } = await import('../../src/renderer/features/backup/BackupPage');

const page = () => renderToStaticMarkup(createElement(BackupPage));

const SAVE = 'id="backup-save"';
const RESTORE = 'id="backup-restore"';
const EXPORT = 'id="backup-export"';
const CHECK = 'id="backup-check"';
const AUTO_RESTORE = 'aria-label="Restaurer la sauvegarde automatique';
const AUTO_CHECK = 'aria-label="Vérifier la sauvegarde automatique';

describe('cartes des sauvegardes (SAV-8)', () => {
  it('V1 : les quatre cartes et les deux gestes d’une sauvegarde automatique', () => {
    const html = page();
    for (const needle of [SAVE, RESTORE, EXPORT, CHECK, AUTO_RESTORE, AUTO_CHECK]) expect(html, needle).toContain(needle);
  });
});

describe('« Restaurer cette sauvegarde… » après une vérification (l. 427)', () => {
  const inspected = { kind: 'inspected', info: { path: '/clé/s.posbackup', workspace: { name: 'Équipe' }, createdAt: '2026-11-20T10:00:00.000Z', createdBy: null, appVersion: '1.0.0', checks: ['Empreintes'], summary: { projects: 1, items: 1, links: 0, proposals: 0, methods: 1, events: 1, files: 0 } } } as never;
  it('le résultat et le bouton sont montrés', () => {
    const html = renderToStaticMarkup(createElement(BackupResult, { result: inspected, onRestore: () => undefined }));
    expect(html).toContain('Sauvegarde valide');
    expect(html).toContain('Restaurer cette sauvegarde…');
  });
});
