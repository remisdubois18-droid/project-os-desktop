/**
 * TL3, étape 4b (UC-16) — réglage du poste « Touches f et x » : contrat strict, service `key-shortcuts.ts` (activé au départ,
 * écrit puis relu, valeur illisible = activé), catalogue (méthodes toujours permises, réglage de ce poste), réponses du poste et
 * bouchons `unsupported`.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { shellParams } from '../../src/core/contracts/api/shell';
import { buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { KeyShortcuts, readShortcutSettings, writeShortcutSettings } from '../../src/main/key-shortcuts';
import { SecretClipboard } from '../../src/main/secret-clipboard';
import { createShellHandlers } from '../../src/main/shell-handlers';

const RULES = buildRules(API_MODULE_PARAMS);
const store = () => new AppSettingsStore(mkdtempSync(join(tmpdir(), 'pos-touches-')));

describe('contrat', () => {
  it('lecture sans paramètre ; écriture : un booléen, rien d’autre', () => {
    expect(shellParams['shell.getShortcutSettings'].safeParse({}).success).toBe(true);
    const set = shellParams['shell.setShortcutSettings'];
    expect(set.safeParse({ enabled: true }).success).toBe(true);
    expect(set.safeParse({ enabled: false }).success).toBe(true);
    for (const bad of [{ enabled: 'oui' }, { enabled: 1 }, { enabled: true, extra: 1 }, {}, [], null, 'x', undefined]) expect(set.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });
});

describe('service', () => {
  it('activé au départ ; écrit puis relu ; un autre réglage n’est pas touché', () => {
    const s = store();
    expect(readShortcutSettings(s)).toEqual({ enabled: true });
    expect(writeShortcutSettings(s, { enabled: false })).toEqual({ enabled: false });
    expect(readShortcutSettings(s)).toEqual({ enabled: false });
    expect(s.get().desktopReminders).toBe(true);
    expect(writeShortcutSettings(s, { enabled: true })).toEqual({ enabled: true });
  });
  it('KeyShortcuts délègue à la lecture et à l’écriture', () => {
    const s = store();
    const k = new KeyShortcuts({ read: () => readShortcutSettings(s), write: (p) => writeShortcutSettings(s, p) });
    expect(k.getSettings()).toEqual({ enabled: true });
    expect(k.setSettings({ enabled: false })).toEqual({ enabled: false });
    expect(k.getSettings()).toEqual({ enabled: false });
  });
});

describe('catalogue', () => {
  it('deux méthodes toujours permises, réglage de ce poste', () => {
    for (const [m, nature] of [['shell.getShortcutSettings', 'read'], ['shell.setShortcutSettings', 'write']] as const) {
      const r = RULES.get(m);
      expect(r, m).toBeDefined();
      expect([r!.status, r!.nature, r!.target.kind], m).toEqual(['always', nature, 'workspace']);
      expect(r!.always, m).toMatch(/poste/);
    }
  });
});

describe('réponses du poste', () => {
  const handlers = (keys?: KeyShortcuts) => createShellHandlers(() => null, () => null, new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined }), undefined, () => null, undefined, keys);
  it('délèguent au service', async () => {
    const s = store();
    const h = handlers(new KeyShortcuts({ read: () => readShortcutSettings(s), write: (p) => writeShortcutSettings(s, p) }));
    expect(await h['shell.getShortcutSettings']!(undefined)).toEqual({ enabled: true });
    expect(await h['shell.setShortcutSettings']!({ enabled: false })).toEqual({ enabled: false });
    expect(await h['shell.getShortcutSettings']!(undefined)).toEqual({ enabled: false });
  });
  it('sans service : UNSUPPORTED', () => {
    const h = handlers();
    expect(() => h['shell.getShortcutSettings']!(undefined)).toThrow(/pas disponible/);
    expect(() => h['shell.setShortcutSettings']!({ enabled: true })).toThrow(/pas disponible/);
  });
});
