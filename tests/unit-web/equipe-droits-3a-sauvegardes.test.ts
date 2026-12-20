/**
 * EQUIPE-DROITS, étape 3a, point 1 (SAV-8, inventaire n° 16 ; UC-03, UC-36) : écran « Sauvegarde et restauration ». En V1 locale
 * sans comptes ni droits (D-313, D-428), `useBackupAccess` répond « permis » pour chaque carte : « Sauvegarder » (`backup.create`),
 * « Restaurer » (`backup.restore`, y compris « Restaurer… » d'une sauvegarde automatique), « Exporter » (`backup.exportData`) et
 * « Vérifier » (`backup.inspect`) sont toutes montrées, sans phrase de carte manquante. `BackupResult` garde son paramètre
 * `canRestore` : « Restaurer cette sauvegarde… » n'est proposé que s'il est vrai.
 *
 * Rendu statique (`react-dom/server`, les effets ne s'exécutent pas) ; `call` ne répond jamais, `useQuery` simulé : la liste des
 * sauvegardes automatiques en contient une.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import backupPageSource from '../../src/renderer/features/backup/BackupPage.tsx?raw';

const AUTO = { path: '/espace/files/backup/auto/a.posbackup', createdAt: '2026-11-20T10:00:00.000Z', valid: true, appVersion: '1.0.0', pendingMigrations: ['m1'], size: 1024 };

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: () => new Promise(() => undefined),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => {
    if (String(fn).includes('backup.listAutomatic')) return { data: [AUTO], error: null, loading: false, reload: () => undefined };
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
const REASON = 'data-testid="backup-actions-reserved"';

describe('cartes des sauvegardes (SAV-8)', () => {
  it('V1 : les quatre cartes et les deux gestes d’une sauvegarde automatique, aucune phrase', () => {
    const html = page();
    for (const needle of [SAVE, RESTORE, EXPORT, CHECK, AUTO_RESTORE, AUTO_CHECK]) expect(html, needle).toContain(needle);
    expect(html).not.toContain(REASON);
  });
});

describe('audit du 18/12/2026 (C3, GES-11) : restaurer sans déplier « Autres gestes »', () => {
  it('« Restaurer une sauvegarde… » vient avant la partie repliée, sous « Sauvegarder cet espace »', () => {
    const html = page();
    const folded = html.indexOf('data-testid="backup-other-actions"');
    expect(folded).toBeGreaterThan(0);
    expect(html.indexOf(SAVE)).toBeLessThan(html.indexOf(RESTORE));
    expect(html.indexOf(RESTORE)).toBeLessThan(folded);
    expect(html.indexOf('data-testid="backup-quick"')).toBeLessThan(folded);
  });
});

describe('« Restaurer cette sauvegarde… » après une vérification (l. 427)', () => {
  const inspected = { kind: 'inspected', info: { path: '/clé/s.posbackup', workspace: { name: 'Équipe' }, createdAt: '2026-11-20T10:00:00.000Z', createdBy: null, appVersion: '1.0.0', checks: ['Empreintes'], summary: { projects: 1, items: 1, links: 0, proposals: 0, methods: 1, events: 1, files: 0 } } } as never;
  const render = (canRestore: boolean) => renderToStaticMarkup(createElement(BackupResult, { result: inspected, canRestore, onRestore: () => undefined }));

  it('montré si `canRestore` est vrai, absent sinon (b1) ; le résultat de la vérification reste', () => {
    expect(render(true)).toContain('Restaurer cette sauvegarde…');
    const html = render(false);
    expect(html).not.toContain('Restaurer cette sauvegarde…');
    expect(html).toContain('Sauvegarde valide');
  });

  // Réserve R1 du moment C (coordination, D-274) : le résultat d'une vérification reçoit le droit de restaurer lu, jamais une valeur fixe.
  it('branchement : le résultat d’une vérification reçoit `canRestore={canRestore.allowed}`', () => {
    const page = backupPageSource;
    expect(page).toMatch(/<BackupResult result=\{result\} canRestore=\{canRestore\.allowed\}/);
    expect(page).not.toMatch(/canRestore=\{true\}/);
  });
});
