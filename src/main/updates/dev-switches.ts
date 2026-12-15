/**
 * Aiguillages de développement de la mise à jour (D-338), **ignorés dans l'application empaquetée** (comme
 * `PROJECT_OS_FAKE_NOTIFICATION`) : ils servent aux essais de bout en bout, qui ne peuvent ni connaître la clé privée de
 * publication ni lancer un installateur.
 *
 * - `PROJECT_OS_UPDATE_TEST_KEY=<fichier PEM>` : clé publique Ed25519 d'essai, ajoutée aux clés de publication ;
 * - `PROJECT_OS_UPDATE_TEST_INSTALL=<fichier>` : installation simulée. L'installation est permise hors Windows (le poste se
 *   présente comme le Windows 64 bits de l'installateur), la confirmation
 *   est acceptée sans fenêtre native et, à la fin de l'application, une ligne JSON `{ installer, args }` est ajoutée au fichier
 *   au lieu de lancer l'installateur.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { NSIS_UPDATE_ARGS } from './electron-ports';
import type { TrustedUpdateKey } from './trusted-keys';
import { updateKeyIdOf } from './verify';

export interface UpdateDevSwitches {
  extraKeys: TrustedUpdateKey[];
  /** Fichier où l'installation simulée est notée ; `null` : installation réelle. */
  fakeInstallLog: string | null;
}

export function updateDevSwitches(env: NodeJS.ProcessEnv, isPackaged: boolean): UpdateDevSwitches {
  if (isPackaged) return { extraKeys: [], fakeInstallLog: null };
  const keyFile = env.PROJECT_OS_UPDATE_TEST_KEY;
  const extraKeys: TrustedUpdateKey[] = [];
  if (keyFile) {
    try {
      const publicKeyPem = readFileSync(keyFile, 'utf8');
      extraKeys.push({ id: updateKeyIdOf(publicKeyPem), publicKeyPem, label: 'clé d’essai (développement)' });
    } catch (e) {
      console.error(`[mise-a-jour] clé d’essai illisible (${keyFile}) : ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { extraKeys, fakeInstallLog: env.PROJECT_OS_UPDATE_TEST_INSTALL || null };
}

/** Installation simulée : note l'installateur qui aurait été lancé. */
export function recordFakeInstall(log: string, installer: string): void {
  appendFileSync(log, `${JSON.stringify({ installer, args: NSIS_UPDATE_ARGS })}\n`);
}
