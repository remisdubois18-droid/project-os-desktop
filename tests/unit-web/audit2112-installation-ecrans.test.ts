/**
 * Audit du 21/12/2026, chantier « Installation » — écrans (rendu statique, API simulée) :
 * - RCD-09 / FSE-11 : la carte « Sauvegardes automatiques » dit la règle des 3 copies et qu'elles restent sur ce PC ;
 *   chaque copie a « Supprimer… », qui ouvre une confirmation ;
 * - FSE-02 : le bandeau « Sauvegarde programmée en retard » dit l'échéance manquée, le rattrapage ou sa raison, et l'âge
 *   de la dernière sauvegarde réussie ; la carte de la programmation donne l'âge de la dernière réussite.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AutomaticBackup, BackupFreshness } from '../../src/core/contracts/api/backup';

const state: { autos: unknown } = { autos: [] };

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: () => undefined,
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => {
    const name = String(fn);
    if (name.includes('backup.listAutomatic')) return { data: state.autos, error: null, loading: false, reload: () => undefined };
    if (name.includes('backup.uncitedFiles')) return { data: null, error: null, loading: false, reload: () => undefined };
    return { data: { info: { name: 'Équipe', directory: '/espace' } }, error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, info: () => undefined, error: () => undefined }) }));

const auto: AutomaticBackup = {
  reason: 'update',
  path: '/espace/files/backup/auto/avant-migration-2026-12-18T10-00-00-000Z.posbackup',
  fileName: 'avant-migration-2026-12-18T10-00-00-000Z.posbackup',
  size: 2 * 1024 * 1024,
  createdAt: '2026-12-18T10:00:00.000Z',
  appVersion: '0.9.1',
  pendingMigrations: ['demo.0001'],
  valid: true,
  error: null,
  encrypted: true,
};

const fresh = (over: Partial<BackupFreshness> = {}): BackupFreshness => ({
  configured: true,
  lastSuccessAt: '2026-12-12T12:00:00.000Z',
  daysSince: 9,
  thresholdDays: 7,
  stale: true,
  offer: false,
  unscheduled: null,
  ...over,
});

describe('RCD-09 / FSE-11 : carte des sauvegardes automatiques', () => {
  it('règle des 3 copies, copies propres à ce PC, geste « Supprimer… » sur chaque ligne', async () => {
    const { BackupPage } = await import('../../src/renderer/features/backup/BackupPage');
    state.autos = [auto];
    const html = renderToStaticMarkup(createElement(BackupPage));
    expect(html).toContain('Les 3 plus récentes sont gardées : les plus anciennes sont effacées après une mise à jour réussie.');
    expect(html).toContain('data-testid="backup-autos-local"');
    expect(html).toContain('elles ne remplacent pas une sauvegarde gardée hors du PC');
    expect(html).toMatch(/aria-label="Supprimer la sauvegarde automatique du [^"]+">Supprimer…</);
  });

  it('la confirmation dit ce qui est effacé, sans corbeille', async () => {
    const { DeleteAutomaticConfirm } = await import('../../src/renderer/features/backup/BackupPage');
    const html = renderToStaticMarkup(createElement(DeleteAutomaticConfirm, { backup: auto, busy: false, onCancel: () => undefined, onConfirm: () => undefined }));
    expect(html).toContain('Supprimer cette sauvegarde de sécurité ?');
    expect(html).toContain('sera effacée de ce PC, sans corbeille');
    expect(html).toContain('Supprimer définitivement');
  });
});

describe('Décision du propriétaire du 21/12/2026 (FSE-02 b) : nouveau réglage, « garder les 10 dernières »', () => {
  it('premier réglage : 10 proposé, coché, et la règle d’effacement dite en clair', async () => {
    const { ScheduleCard, DEFAULT_KEEP } = await import('../../src/renderer/features/backup/BackupPage');
    expect(DEFAULT_KEEP).toBe(10);
    const html = renderToStaticMarkup(createElement(ScheduleCard, { busy: false, onRunning: () => undefined }));
    expect(html).toMatch(/<input type="number"[^>]*value="10"/);
    expect(html).toMatch(/name="backup-schedule-keep" checked=""\/> Garder seulement les/);
    expect(html).toContain('Dès que 10 sauvegardes sont dans le dossier, la plus ancienne est effacée à chaque nouvelle sauvegarde.');
  });
});

describe('FSE-02 : sauvegarde programmée en retard', () => {
  it('rattrapage automatique : échéance, promesse du rattrapage, âge de la dernière sauvegarde', async () => {
    const { MissedBanner } = await import('../../src/renderer/features/backup/ReminderBanner');
    const f = fresh({ missed: { slotAt: '2026-12-18T11:00:00.000Z', automatic: true, blockedMessage: null } });
    const html = renderToStaticMarkup(createElement(MissedBanner, { f, missed: f.missed! }));
    expect(html).toContain('role="status"');
    expect(html).toContain('Sauvegarde programmée en retard.');
    expect(html).toContain('n’a pas été faite');
    expect(html).toContain('Elle est faite d’elle-même dans les minutes qui suivent');
    expect(html).toContain('Dernière sauvegarde réussie il y a 9 jours');
  });

  it('rattrapage impossible : la raison est dite, rien n’est promis', async () => {
    const { MissedBanner } = await import('../../src/renderer/features/backup/ReminderBanner');
    const f = fresh({ lastSuccessAt: null, missed: { slotAt: '2026-12-18T11:00:00.000Z', automatic: false, blockedMessage: 'Le coffre du poste est verrouillé.' } });
    const html = renderToStaticMarkup(createElement(MissedBanner, { f, missed: f.missed! }));
    expect(html).toContain('Le coffre du poste est verrouillé.');
    expect(html).not.toContain('dans les minutes qui suivent');
    expect(html).toContain('Aucune sauvegarde n’a encore réussi depuis le réglage de la programmation.');
  });

  it('âge en mots : moins d’un jour, un jour, plusieurs jours', async () => {
    const { lastCopyAge } = await import('../../src/renderer/features/backup/ReminderBanner');
    const { sinceWords } = await import('../../src/renderer/features/backup/BackupPage');
    expect(lastCopyAge({ lastSuccessAt: '2026-12-21T08:00:00.000Z', daysSince: 0 })).toMatch(/^Dernière sauvegarde réussie il y a moins d’un jour \(/);
    expect(lastCopyAge({ lastSuccessAt: '2026-12-20T08:00:00.000Z', daysSince: 1 })).toMatch(/il y a 1 jour \(/);
    const now = Date.parse('2026-12-21T12:00:00.000Z');
    expect(sinceWords('2026-12-21T09:00:00.000Z', now)).toBe('il y a moins d’un jour');
    expect(sinceWords('2026-12-18T09:00:00.000Z', now)).toBe('il y a 3 jours');
  });
});
