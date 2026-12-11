/**
 * SAV-FINALISATION, tranche C0 (contrat, D-282) : champ facultatif `trackedCount?` de `ScheduleView` (nombre de sauvegardes
 * programmées présentes et suivies, calculé par T-C, SAV-5b) et commentaire de `backup.create` (« sans mot de passe : appels
 * internes seulement », SAV-1b). Aucun comportement changé : les anciens appels et les anciennes vues restent valides.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { backupParams, type ScheduleView } from '../../src/core/contracts/api/backup';

const CONTRACT = join(__dirname, '../../src/core/contracts/api/backup.ts');

/** Vue minimale telle que l'écrivaient les appelants avant C0 (sans `trackedCount`). */
const oldView: ScheduleView = {
  status: 'ready',
  statusMessage: null,
  settings: { destination: 'D:/Sauvegardes', rhythm: { kind: 'daily', time: '12:00' }, keep: 5, configuredAt: '2026-12-05T10:00:00.000Z' },
  passwordSet: true,
  vault: 'usable',
  nextSlotAt: null,
  due: false,
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: null,
  failureStreak: 0,
  lastFileName: null,
  automatic: true,
  synced: null,
  localAlternative: null,
};

/** Déclaration de `trackedCount` dans l'interface `ScheduleView`, lue dans la source du contrat. */
function trackedCountLine(): string | undefined {
  const text = readFileSync(CONTRACT, 'utf8');
  const start = text.indexOf('export interface ScheduleView {');
  if (start < 0) return undefined;
  const block = text.slice(start, text.indexOf('\n}', start));
  return block.split('\n').find((l) => /^\s*trackedCount\b/.test(l));
}

describe('SAV-FINALISATION C0 : ScheduleView.trackedCount', () => {
  it('est déclaré, facultatif et numérique', () => {
    const line = trackedCountLine();
    expect(line, 'ScheduleView.trackedCount absent du contrat').toBeDefined();
    expect(line!.trim()).toBe('trackedCount?: number;');
    expectTypeOf<ScheduleView['trackedCount']>().toEqualTypeOf<number | undefined>();
  });

  it('une vue avec trackedCount est acceptée', () => {
    const view: ScheduleView = { ...oldView, trackedCount: 5 };
    expect(view.trackedCount).toBe(5);
  });

  it('une vue sans trackedCount reste valide (anciens producteurs inchangés)', () => {
    expect(oldView.trackedCount).toBeUndefined();
    expect('trackedCount' in oldView).toBe(false);
  });
});

describe('SAV-FINALISATION C0 : backup.create inchangé', () => {
  const schema = backupParams['backup.create'];

  it('le commentaire dit que l’appel sans mot de passe est réservé aux appels internes', () => {
    const text = readFileSync(CONTRACT, 'utf8');
    const at = text.indexOf("'backup.create':");
    const doc = text.slice(text.lastIndexOf('/**', at), at);
    expect(doc).toContain('sans mot de passe : appels internes seulement');
  });

  it('anciens appels acceptés : avec mot de passe, et sans mot de passe vers un .zip', () => {
    expect(schema.safeParse({ destination: 'D:/s/espace.posbackup', password: 'motdepasse-long' }).success).toBe(true);
    expect(schema.safeParse({ destination: 'D:/s/etat-initial.zip' }).success).toBe(true);
  });

  it('refus inchangés : mot de passe trop court, champ inconnu, destination vide', () => {
    expect(schema.safeParse({ destination: 'D:/s/a.posbackup', password: 'court' }).success).toBe(false);
    expect(schema.safeParse({ destination: 'D:/s/a.posbackup', password: 'motdepasse-long', plain: true }).success).toBe(false);
    expect(schema.safeParse({ destination: '' }).success).toBe(false);
  });
});
