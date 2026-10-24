/**
 * SEC-2g — D-SEC-6 : l'hôte du processus principal (`src/main/extension-host/probe.ts` : `PLATFORM_ACTIVATION`,
 * `platformStatus`) lit la MÊME règle de plateforme que le module (`src/core/extensions/platform.ts`, tranche SEC-2d) :
 * une seule liste, un seul texte de refus. Ces essais échouent si l'une des deux sources change sans l'autre, si l'hôte
 * reprend une liste propre, ou si une plateforme inconnue s'ouvre.
 *
 * Linux reste strictement inchangé (texte et ordre des contrôles : `tests/unit/extensions-code.test.ts`).
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CODE_EXTENSIONS_DISABLED_PLATFORMS,
  CODE_EXTENSIONS_SUPPORTED_PLATFORMS,
  codeExtensionsDisabledMessage,
} from '../../src/core/extensions/platform';
import { PLATFORM_ACTIVATION, platformStatus } from '../../src/main/extension-host/probe';

const env = (platform: string) => ({ platform, noSandboxSwitch: false, weakeningSwitches: [], uid: platform === 'win32' ? undefined : 1001 });

/** Plateformes de Node, valeurs inattendues et clés héritées d'un objet : toutes passées aux deux sources. */
const PLATFORMS = [
  'linux', 'win32', 'darwin', 'aix', 'android', 'freebsd', 'haiku', 'openbsd', 'netbsd', 'sunos', 'cygwin',
  '', 'Linux', 'linux ', 'inconnue', '__proto__', 'constructor', 'hasOwnProperty', 'toString',
];

const LINUX_REASON = 'Linux : bac à sable Chromium (seccomp-bpf, espaces de noms), vérifié sur le processus avant chaque exécution.';

describe('SEC-2g — une seule règle de plateforme pour l’hôte et le module (D-SEC-6)', () => {
  it('les plateformes connues de l’hôte sont exactement celles de la règle ; actives = admises par la règle', () => {
    const known = [...CODE_EXTENSIONS_SUPPORTED_PLATFORMS, ...Object.keys(CODE_EXTENSIONS_DISABLED_PLATFORMS)].sort();
    expect(Object.keys(PLATFORM_ACTIVATION).sort()).toEqual(known);
    const active = Object.entries(PLATFORM_ACTIVATION).filter(([, a]) => a.active).map(([p]) => p).sort();
    expect(active).toEqual([...CODE_EXTENSIONS_SUPPORTED_PLATFORMS].sort());
    expect(Object.isFrozen(PLATFORM_ACTIVATION)).toBe(true);
  });

  it('pour chaque plateforme, l’hôte admet si et seulement si la règle admet ; le refus reprend le texte de la règle à l’identique', () => {
    for (const p of PLATFORMS) {
      const rule = codeExtensionsDisabledMessage(p);
      const status = platformStatus(env(p));
      expect(status.available, JSON.stringify(p)).toBe(rule === null);
      if (rule !== null) {
        expect(status.mechanism, p).toBeNull();
        // Le texte de la règle ouvre le motif, mot pour mot ; l'hôte n'y ajoute que sa mention « aucun repli ».
        expect(status.reason.startsWith(rule), `${JSON.stringify(p)} : ${status.reason}`).toBe(true);
        expect(status.reason, p).toMatch(/aucun repli\.$/);
        expect(status.reason, p).not.toMatch(/lot X|\(lot |X4/);
        expect(`Exécution impossible : ${status.reason}`).toMatch(/^Exécution impossible : .*aucun repli/);
      }
    }
  });

  it('Windows et macOS : désactivés, texte nommé du propriétaire ; plateforme inconnue : fermée, texte général de la règle', () => {
    for (const [p, label] of Object.entries(CODE_EXTENSIONS_DISABLED_PLATFORMS)) {
      expect(PLATFORM_ACTIVATION[p]!.active, p).toBe(false);
      expect(platformStatus(env(p)).reason, p).toContain(`Les extensions qui exécutent du code sont désactivées sous ${label}. Les extensions de contenu (méthodes, modèles) restent utilisables.`);
    }
    expect(PLATFORM_ACTIVATION.win32!.reason).toBe(platformStatus(env('win32')).reason);
    for (const p of ['freebsd', 'inconnue', '__proto__', 'constructor']) {
      const s = platformStatus(env(p));
      expect([s.available, s.mechanism], p).toEqual([false, null]);
      expect(s.reason, p).toMatch(/ne sont pas prises en charge sur ce système/);
    }
  });

  it('Linux inchangé : actif, même motif, mêmes refus momentanés (--no-sandbox, root)', () => {
    expect(PLATFORM_ACTIVATION.linux).toEqual({ active: true, reason: LINUX_REASON });
    expect(platformStatus(env('linux'))).toMatchObject({ available: true, platform: 'linux', reason: LINUX_REASON });
    expect(platformStatus({ ...env('linux'), noSandboxSwitch: true })).toMatchObject({ available: false, reason: expect.stringContaining('--no-sandbox') });
    expect(platformStatus({ ...env('linux'), uid: 0 })).toMatchObject({ available: false, reason: expect.stringContaining('root') });
    // Une isolation momentanément indisponible n'emprunte pas le texte de la règle (distinction REV-IA-5 a).
    expect(platformStatus({ ...env('linux'), noSandboxSwitch: true }).reason).not.toMatch(/désactivées sous|pas prises en charge/);
  });

  it('source de l’hôte : lit `src/core/extensions/platform.ts`, ne nomme aucune plateforme refusée, ne recopie aucun texte de refus', () => {
    const src = readFileSync('src/main/extension-host/probe.ts', 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    expect(code).toMatch(/from '\.\.\/\.\.\/core\/extensions\/platform'/);
    expect(code).not.toMatch(/['"`](win32|darwin|macOS|Windows)['"`]|\b(win32|darwin)\s*:/);
    expect(code).not.toMatch(/désactivées sous|pas prises en charge|lot X4|recette Windows \(/);
    // Une seule table de l'hôte : la description de sa sonde (pas une liste d'admission).
    expect([...code.matchAll(/\blinux\s*:/g)]).toHaveLength(1);
  });
});

describe('SEC-2g — l’hôte suit la règle quand elle change (une seule source, éprouvée par substitution du module)', () => {
  afterEach(() => {
    vi.doUnmock('../../src/core/extensions/platform');
    vi.resetModules();
  });

  async function probeWith(over: Record<string, unknown>) {
    vi.resetModules();
    vi.doMock('../../src/core/extensions/platform', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), ...over }));
    return import('../../src/main/extension-host/probe');
  }

  it('règle sans Linux : l’hôte ferme Linux avec le texte de la règle', async () => {
    const real = await import('../../src/core/extensions/platform');
    const supported: readonly string[] = [];
    const message = (p: string) => (supported.includes(p) ? null : real.codeExtensionsDisabledMessage(p === 'linux' ? 'inconnue' : p));
    const probe = await probeWith({ CODE_EXTENSIONS_SUPPORTED_PLATFORMS: supported, codeExtensionsDisabledMessage: message });
    const s = probe.platformStatus(env('linux'));
    expect(s.available).toBe(false);
    expect(s.reason.startsWith(real.codeExtensionsDisabledMessage('inconnue')!)).toBe(true);
    expect(probe.PLATFORM_ACTIVATION.linux).toBeUndefined();
  });

  it('règle qui ajoute une plateforme sans sonde de l’hôte : l’hôte la connaît mais la garde fermée', async () => {
    const real = await import('../../src/core/extensions/platform');
    const supported = ['linux', 'darwin'];
    const disabled = { win32: 'Windows' };
    const message = (p: string) => (supported.includes(p) ? null : real.codeExtensionsDisabledMessage(p));
    const probe = await probeWith({ CODE_EXTENSIONS_SUPPORTED_PLATFORMS: supported, CODE_EXTENSIONS_DISABLED_PLATFORMS: disabled, codeExtensionsDisabledMessage: message });
    expect(Object.keys(probe.PLATFORM_ACTIVATION).sort()).toEqual(['darwin', 'linux', 'win32']);
    expect(probe.PLATFORM_ACTIVATION.darwin!.active).toBe(false);
    expect(probe.platformStatus(env('darwin'))).toMatchObject({ available: false, mechanism: null, reason: expect.stringMatching(/aucune sonde.*aucun repli\.$/) });
    expect(probe.platformStatus(env('linux')).available).toBe(true);
  });

  it('texte de la règle changé : l’hôte rend le nouveau texte, sans copie ancienne', async () => {
    const real = await import('../../src/core/extensions/platform');
    const message = (p: string) => (p === 'linux' ? null : `Texte de règle modifié pour ${p}.`);
    const probe = await probeWith({ codeExtensionsDisabledMessage: message });
    expect(probe.platformStatus(env('darwin')).reason.startsWith('Texte de règle modifié pour darwin.')).toBe(true);
    expect(probe.PLATFORM_ACTIVATION.win32!.reason.startsWith('Texte de règle modifié pour win32.')).toBe(true);
    expect(probe.platformStatus(env('darwin')).reason).not.toContain(real.codeExtensionsDisabledMessage('darwin')!);
  });
});
