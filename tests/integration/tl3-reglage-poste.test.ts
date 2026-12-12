/**
 * TL3, étape 4b (UC-16) — réglage « Touches f et x » du poste : lecture au départ = activé, écriture puis relecture après un
 * redémarrage, valeur illisible sans perte du profil ni des espaces récents.
 * Que le réglage ne soit ni dans la sauvegarde de l'espace ni répliqué est prouvé par `recovery-fields-inventory.test.ts` (rejoué).
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { readShortcutSettings, writeShortcutSettings } from '../../src/main/key-shortcuts';

const dir = () => mkdtempSync(join(tmpdir(), 'pos-reglage-touches-'));

it('lecture au départ = activé ; écriture puis relecture après un redémarrage', () => {
  const d = dir();
  expect(readShortcutSettings(new AppSettingsStore(d))).toEqual({ enabled: true });
  writeShortcutSettings(new AppSettingsStore(d), { enabled: false });
  expect(readShortcutSettings(new AppSettingsStore(d))).toEqual({ enabled: false });
  expect(JSON.parse(readFileSync(join(d, 'settings.json'), 'utf8')).keyShortcuts).toBe(false);
});

it('une valeur illisible ne fait perdre ni le profil ni les espaces récents ; elle vaut « activé »', () => {
  const d = dir();
  const s = new AppSettingsStore(d);
  s.update((x) => {
    x.profile = { id: 'p1', name: 'Camille' };
    x.recent = [{ directory: '/tmp/e', name: 'Équipe', lastOpenedAt: '2026-10-30T10:00:00.000Z' }];
  });
  const file = JSON.parse(readFileSync(join(d, 'settings.json'), 'utf8'));
  writeFileSync(join(d, 'settings.json'), JSON.stringify({ ...file, keyShortcuts: 'oui' }));
  const r = new AppSettingsStore(d);
  expect(r.get().profile).toEqual({ id: 'p1', name: 'Camille' });
  expect(r.get().recent).toHaveLength(1);
  expect(readShortcutSettings(r)).toEqual({ enabled: true });
});
