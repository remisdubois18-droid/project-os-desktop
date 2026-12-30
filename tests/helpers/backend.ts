/** Outils de test : application backend réelle sur un dossier temporaire. */
import { sharedFolders } from '../../src/backend/shared/folders';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { BackendApp, type BackendAppOptions } from '../../src/backend/app/backend-app';
import { recordConnectorPlace } from '../../src/backend/modules/connectors/places';
import { removeTreeSync } from '../../src/backend/util/files';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { STATION_KEYS_FILE, StationKeyStore, openKeyFile, readKeyFile, type WorkspaceKeyFile } from '../../src/backend/workspace/keys';
import { SEAL_PACE } from '../../src/backend/workspace/seal-existing';

/**
 * Travail de fond de l'application, quelques secondes après l'ouverture : jamais de lui-même dans un essai. Il ne tombait au milieu d'un essai
 * que sur une machine lente (passage Windows du 24/12). Un essai qui le veut règle son rythme ; `app.call` ne passe pas par la porte des
 * appels de l'écran (`app.invoke`), qui le retient dans l'application.
 */
SEAL_PACE.startMs = 24 * 3600_000;
COPY_TIMES.tickMs = 24 * 3600_000;

export interface TestEnv {
  root: string;
  settingsDir: string;
  workspacesDir: string;
  makeApp(overrides?: Partial<BackendAppOptions>): BackendApp;
  cleanup(): void;
}

export function testEnv(): TestEnv {
  const root = mkdtempSync(join(tmpdir(), 'pos-test-'));
  const apps: BackendApp[] = [];
  return {
    root,
    settingsDir: join(root, 'settings'),
    workspacesDir: join(root, 'workspaces'),
    makeApp(overrides = {}) {
      const app = new BackendApp({
        settingsDir: join(root, 'settings'),
        appName: 'Project OS',
        appVersion: '0.0.0-test',
        platform: process.platform,
        desktop: false,
        defaultWorkspacesDir: join(root, 'workspaces'),
        defaultUserName: 'Testeur',
        // Harnais seulement (D-396, SEC-N10) : sans trousseau (essais), « Se souvenir sur ce poste » reste permis ; le produit le refuse.
        rememberWithoutProtection: true,
        ...overrides,
      });
      apps.push(app);
      return app;
    },
    cleanup() {
      for (const a of apps) a.dispose();
      sharedFolders.stopAll();
      // Pas de rmSync : sous le Node d'Electron (Windows, rejeu de la recette), il refuse les fichiers en lecture seule
      // que l'espace contient (magasin, versions). Reprises bornées pour un verrou passager (antivirus, indexation).
      retirerAvecReprises(root);
    },
  };
}

/**
 * Marque une connexion comme choisie sur ce poste (D-1200), pour son adresse actuelle. À utiliser dans un essai qui change
 * `file_path` ou `remote` directement en base (sans passer par `connectors.create`/`update`), afin de simuler une connexion
 * déjà réglée sur ce poste plutôt qu'une connexion reçue d'un autre poste.
 */
export function chooseConnectorHere(app: BackendApp, id: string): void {
  const s = app.currentSession;
  if (!s) throw new Error('aucun Espace de travail ouvert');
  const r = s.db.get<{ transport: 'file' | 'webdav'; file_path: string; remote: string | null }>('SELECT transport, file_path, remote FROM connector_connections WHERE id = ?', id);
  if (r) recordConnectorPlace(app.settings, s.info.id, id, r, s.now());
}

/** Essais de retrait d'un espace d'essai : 4 hors Windows (comportement d'avant) ; 8 sous Windows (D228-PORT-0, verrous plus longs). */
const ESSAIS_RETRAIT: Readonly<Record<'win32' | 'autre', number>> = { win32: 8, autre: 4 };

export interface OptionsRetrait {
  plateforme?: NodeJS.Platform;
  retirer?: (chemin: string) => void;
  /** Pause en millisecondes (blocante) ; injectable pour les essais. */
  attendre?: (ms: number) => void;
}

/**
 * Au-delà de ce nombre d'essais (le maximum d'avant, hors Windows), un retrait réussi est écrit sur la sortie d'erreur : le
 * journal de la recette Windows montre ainsi si les essais 5 à 8 servent (D-229).
 */
const ESSAIS_SANS_JOURNAL = ESSAIS_RETRAIT.autre;

/**
 * Retire le dossier d'un espace d'essai (`removeTreeSync`, qui lève les attributs de lecture seule), avec des reprises
 * bornées : pause de 100 ms × numéro d'essai. Sous Windows, un verrou passager (antivirus, indexation) sur les fichiers
 * SQLite tout juste fermés peut durer plus longtemps que les 0,6 s d'avant : huit essais ; ailleurs, quatre (comportement
 * d'avant). Un retrait qui n'a réussi qu'après plus de quatre essais laisse une ligne « [essai] retrait de l'espace après N
 * essais (…) » sur la sortie d'erreur.
 */
export function retirerAvecReprises(root: string, options: OptionsRetrait = {}): void {
  const max = (options.plateforme ?? process.platform) === 'win32' ? ESSAIS_RETRAIT.win32 : ESSAIS_RETRAIT.autre;
  const retirer = options.retirer ?? removeTreeSync;
  const attendre = options.attendre ?? ((ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms));
  let dernierRefus = '';
  for (let attempt = 1; ; attempt++) {
    try {
      retirer(root);
      if (attempt > ESSAIS_SANS_JOURNAL) process.stderr.write(`[essai] retrait de l'espace après ${attempt} essais (${root} ; dernier refus : ${dernierRefus})\n`);
      return;
    } catch (e) {
      if (attempt >= max) throw e;
      dernierRefus = (e as NodeJS.ErrnoException).code ?? (e instanceof Error ? e.message : String(e));
      attendre(100 * attempt);
    }
  }
}

/**
 * Base d'un espace ouverte directement (hors application), avec la clé gardée sur le poste de réglages `settingsDir`
 * (D-315 : `workspace.sqlite` est chiffrée). Espace sans fichier de clé (base en clair d'avant le chiffrement) : sans clé.
 */
export function openWorkspaceDb(directory: string, settingsDir: string, options: { readOnly?: boolean } = {}): SqliteDb {
  const file = readKeyFile(directory);
  const kept = file ? new StationKeyStore(settingsDir, null).get(file.keyId) : null;
  if (file && !kept) throw new Error(`clé de l’espace ${directory} absente du poste ${settingsDir}`);
  return new SqliteDb(join(directory, 'workspace.sqlite'), { ...options, ...(kept ? { key: kept.key } : {}) });
}

/**
 * Résolveur de la clé de base d'une sauvegarde (D-315), pour les essais qui appellent `inspectArchive`/`restoreArchive`
 * directement : clé jointe à une sauvegarde chiffrée, sinon clé gardée sur l'un des postes d'essai trouvés dans `roots`
 * (le dossier lui-même ou ses sous-dossiers directs qui contiennent `workspace-keys.json`).
 */
export function keptDbKey(roots: readonly string[]): (file: WorkspaceKeyFile, archived: Uint8Array | undefined) => Uint8Array {
  return (file, archived) => {
    if (archived) return archived;
    for (const r of roots) {
      const candidates = [r, ...(existsSync(r) ? readdirSync(r).map((n) => join(r, n)) : [])];
      for (const dir of candidates) {
        if (!existsSync(join(dir, STATION_KEYS_FILE))) continue;
        const kept = new StationKeyStore(dir, null).get(file.keyId);
        if (kept) return kept.key;
      }
    }
    throw new Error(`clé ${file.keyId} absente des postes d’essai`);
  };
}

/**
 * Base `dbPath` d'un espace ouverte directement, avec la clé gardée sur l'un des postes d'essai trouvés sous `root`
 * (`keptDbKey`) ; espace sans fichier de clé (base en clair) : sans clé.
 */
export function openWorkspaceDbFile(dbPath: string, root: string, options: { readOnly?: boolean } = {}): SqliteDb {
  const file = readKeyFile(dirname(dbPath));
  return new SqliteDb(dbPath, { ...options, ...(file ? { key: keptDbKey([root])(file, undefined) } : {}) });
}

/** Base d'un espace ouverte directement avec le mot de passe de l'espace (D-315), sans passer par un poste. */
export function openWorkspaceDbWithPassword(directory: string, password: string, options: { readOnly?: boolean } = {}): SqliteDb {
  const file = readKeyFile(directory);
  const key = file ? openKeyFile(file, password) : null;
  if (!key) throw new Error(`mot de passe de l’espace ${directory} refusé`);
  return new SqliteDb(join(directory, 'workspace.sqlite'), { ...options, key });
}
