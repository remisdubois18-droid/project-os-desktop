/**
 * Mise à jour de l'application (audit du 2026-12-11, SEC-04, US-006 ; décision D-338), côté processus principal.
 *
 * Parcours : la personne règle une source (dossier ou adresse https) ; au lancement (une fois par jour au plus, si elle le
 * veut) ou sur « Vérifier maintenant », l'avis de version est lu, sa signature vérifiée par une clé compilée dans
 * l'application, sa version comparée. Sur « Installer », l'avis est relu et revérifié, l'installateur copié dans le dossier
 * du poste puis contrôlé (taille, empreinte sha256 signée dans l'avis, et signature Windows de l'éditeur quand elle sera
 * exigée), la confirmation est posée ici même (elle tient si l'écran est compromis), puis l'application se ferme normalement
 * et l'installateur s'exécute à la toute fin, après un dernier contrôle de l'empreinte.
 *
 * Aucun serveur n'est hébergé ; rien n'est lu sans source réglée ; aucune version plus ancienne ou égale n'est installée.
 * Toutes les entrées-sorties propres à Electron sont des ports (`UpdaterDeps`) : `electron-ports.ts` les fournit.
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, type WriteStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { UpdateCheck, UpdateInstallResult, UpdateSettings, UpdateSource, UpdateState } from '../../core/contracts/api/shell';
import { compareVersions, installerUrlOf, isSafeInstallerName, manifestUrlOf, UPDATE_MANIFEST_MAX_BYTES, UPDATE_MANIFEST_NAME, type UpdatePayload } from '../../core/updates/manifest';
import type { TrustedUpdateKey } from './trusted-keys';
import { verifyUpdateManifest } from './verify';

/** Réglage stocké du poste (`settings.json`, clé `updates`). */
export interface StoredUpdateSettings extends UpdateSettings {
  lastCheckDay: string | null;
}

/** Résultat du contrôle Windows d'un fichier signé (Get-AuthenticodeSignature). */
export interface WindowsSignature {
  /** `Valid` seulement si Windows reconnaît la signature et la chaîne du certificat. */
  status: string;
  /** Éditeur du certificat (champ « Subject »). */
  subject: string;
}

export interface UpdaterDeps {
  currentVersion: string;
  keys: readonly TrustedUpdateKey[];
  /** Éditeur Windows exigé (`TRUSTED_WINDOWS_PUBLISHER`) ; `null` : installateur non signé, contrôle sauté. */
  windowsPublisher: string | null;
  /** Vrai seulement dans l'application installée sous Windows (installateur NSIS). */
  canInstall: boolean;
  read(): StoredUpdateSettings;
  write(next: StoredUpdateSettings): void;
  today(): string;
  now(): Date;
  /** Lit une adresse https (avis de version) : au plus `maxBytes` octets, sinon erreur. Redirections https suivies. */
  fetchText(url: string, maxBytes: number): Promise<string>;
  /** Flux d'octets d'une adresse https (installateur). */
  openUrl(url: string): AsyncIterable<Uint8Array>;
  /** Dossier de travail des téléchargements, propre au poste (sous le dossier des réglages). */
  downloadsDir(): string;
  /** Confirmation posée par le processus principal ; vrai = « Installer et redémarrer ». */
  confirm(info: { version: string; notes: string; windowsSigned: boolean }): Promise<boolean>;
  /** Contrôle de la signature Windows (exigé seulement si `windowsPublisher` est posé). */
  windowsSignatureOf?(path: string): Promise<WindowsSignature>;
  /** Demande la fermeture normale de l'application (garde des modifications comprise). */
  requestQuit(): void;
  /** Lance l'installateur, détaché, au moment où l'application se termine. */
  launchInstaller(path: string): void;
}

class UpdateError extends Error {}

/** Empreinte sha256 d'un fichier, lue par morceaux. */
async function sha256OfFile(path: string): Promise<string> {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(path)) h.update(chunk as Buffer);
  return h.digest('hex');
}

function endStream(out: WriteStream): Promise<void> {
  return new Promise((resolve, reject) => {
    out.once('error', reject);
    out.end(() => resolve());
  });
}

/** Copie des morceaux dans `dest` en comptant et en calculant l'empreinte ; refuse dès qu'on dépasse la taille annoncée. */
async function saveChecked(chunks: AsyncIterable<Uint8Array>, dest: string, expected: { size: number; sha256: string }): Promise<void> {
  const h = createHash('sha256');
  let size = 0;
  const out = createWriteStream(dest, { flags: 'w' });
  try {
    for await (const chunk of chunks) {
      size += chunk.byteLength;
      if (size > expected.size) throw new UpdateError('L’installateur est plus gros que ce qu’annonce l’avis de version : il est refusé.');
      h.update(chunk);
      if (!out.write(chunk)) await new Promise<void>((resolve) => out.once('drain', () => resolve()));
    }
    await endStream(out);
  } catch (e) {
    out.destroy();
    throw e;
  }
  if (size !== expected.size) throw new UpdateError('L’installateur est incomplet (taille différente de celle annoncée) : il est refusé.');
  if (h.digest('hex') !== expected.sha256) throw new UpdateError('L’empreinte de l’installateur ne correspond pas à l’avis de version signé : il est refusé.');
}

/** Phrase d'une erreur, sans pile. */
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class AppUpdater {
  private lastCheck: UpdateCheck | null = null;
  private busy = false;
  /** Installateur contrôlé, à lancer quand l'application se termine (`launchPendingAtQuit`). */
  private pending: { path: string; sha256: string } | null = null;

  constructor(private readonly deps: UpdaterDeps) {}

  private get enabled(): boolean {
    return this.deps.keys.length > 0;
  }

  state(): UpdateState {
    const s = this.deps.read();
    return {
      currentVersion: this.deps.currentVersion,
      enabled: this.enabled,
      settings: { source: s.source, autoCheck: s.autoCheck },
      canInstall: this.deps.canInstall,
      windowsSignature: this.deps.windowsPublisher ? 'required' : 'not_yet',
      lastCheck: this.lastCheck,
    };
  }

  /** Règle la source et/ou la vérification au lancement ; une source refusée (chemin relatif, adresse non https) lève une erreur. */
  setSettings(patch: { source?: UpdateSource | null; autoCheck?: boolean }): UpdateState {
    const cur = this.deps.read();
    let source = cur.source;
    if (patch.source !== undefined) {
      if (patch.source === null) source = null;
      else if (patch.source.kind === 'folder') {
        const path = patch.source.path.trim();
        if (!isAbsolute(path)) throw new UpdateError('Choisissez un dossier complet (par exemple « D:\\Versions » ou « \\\\serveur\\partage\\ProjectOS »).');
        source = { kind: 'folder', path };
      } else {
        const url = patch.source.url.trim();
        if (!manifestUrlOf(url)) throw new UpdateError('Adresse refusée : seule une adresse « https:// » sans identifiant est acceptée.');
        source = { kind: 'url', url };
      }
    }
    // Changer de source oublie la dernière vérification (elle portait sur l'ancienne).
    if (patch.source !== undefined) this.lastCheck = null;
    this.deps.write({ source, autoCheck: patch.autoCheck ?? cur.autoCheck, lastCheckDay: cur.lastCheckDay });
    return this.state();
  }

  /** Lit et vérifie l'avis de la source réglée. */
  private async readManifest(source: UpdateSource): Promise<UpdatePayload> {
    let text: string;
    if (source.kind === 'folder') {
      const path = join(source.path, UPDATE_MANIFEST_NAME);
      let size: number;
      try {
        size = statSync(path).size;
      } catch {
        throw new UpdateError(`Aucun avis de version « ${UPDATE_MANIFEST_NAME} » dans le dossier « ${source.path} » (dossier absent, débranché ou vide).`);
      }
      if (size > UPDATE_MANIFEST_MAX_BYTES) throw new UpdateError('L’avis de version est trop gros : il est refusé.');
      text = await readFile(path, 'utf8');
    } else {
      const url = manifestUrlOf(source.url);
      if (!url) throw new UpdateError('Adresse de mise à jour refusée (https exigé).');
      try {
        text = await this.deps.fetchText(url, UPDATE_MANIFEST_MAX_BYTES);
      } catch (e) {
        throw new UpdateError(`Impossible de lire l’avis de version à l’adresse réglée : ${messageOf(e)}`);
      }
    }
    return verifyUpdateManifest(text, this.deps.keys);
  }

  async check(trigger: 'manual' | 'startup'): Promise<UpdateCheck> {
    const currentVersion = this.deps.currentVersion;
    if (!this.enabled) return { outcome: 'disabled', currentVersion, message: 'Les mises à jour ne sont pas encore activées pour cette version de Project OS.' };
    const s = this.deps.read();
    if (!s.source) return { outcome: 'no_source', currentVersion };
    if (trigger === 'startup') {
      const today = this.deps.today();
      if (!s.autoCheck || s.lastCheckDay === today) return { outcome: 'skipped', currentVersion };
      // Noté avant la lecture : une source injoignable n'est pas réessayée à chaque lancement de la journée.
      this.deps.write({ ...s, lastCheckDay: today });
    }
    const checkedAt = this.deps.now().toISOString();
    let result: UpdateCheck;
    try {
      const p = await this.readManifest(s.source);
      result =
        compareVersions(p.version, currentVersion) > 0
          ? { outcome: 'available', currentVersion, checkedAt, available: { version: p.version, publishedAt: p.publishedAt, notes: p.notes, size: p.installer.size } }
          : { outcome: 'up_to_date', currentVersion, checkedAt };
    } catch (e) {
      result = { outcome: 'failed', currentVersion, checkedAt, message: messageOf(e) };
    }
    this.lastCheck = result;
    return result;
  }

  async install(version: string): Promise<UpdateInstallResult> {
    if (!this.enabled) return { outcome: 'failed', message: 'Les mises à jour ne sont pas encore activées pour cette version de Project OS.' };
    if (!this.deps.canInstall) return { outcome: 'failed', message: 'L’installation automatique n’est possible que dans l’application installée sous Windows. Lancez l’installateur à la main.' };
    if (this.busy || this.pending) return { outcome: 'failed', message: 'Une installation est déjà en cours.' };
    this.busy = true;
    try {
      const s = this.deps.read();
      if (!s.source) return { outcome: 'failed', message: 'Aucune source de mise à jour n’est réglée.' };
      const p = await this.readManifest(s.source);
      if (p.version !== version) return { outcome: 'failed', message: `L’avis de version a changé (version ${p.version} au lieu de ${version}) : vérifiez de nouveau.` };
      if (compareVersions(p.version, this.deps.currentVersion) <= 0) return { outcome: 'failed', message: `La version ${p.version} n’est pas plus récente que celle-ci (${this.deps.currentVersion}) : rien n’est installé.` };
      if (!isSafeInstallerName(p.installer.file)) return { outcome: 'failed', message: 'Nom d’installateur refusé.' };

      const dir = join(this.deps.downloadsDir(), p.version);
      // Les téléchargements d'autres versions sont retirés : un seul installateur gardé.
      if (existsSync(this.deps.downloadsDir())) {
        for (const name of readdirSync(this.deps.downloadsDir())) if (name !== p.version) rmSync(join(this.deps.downloadsDir(), name), { recursive: true, force: true });
      }
      mkdirSync(dir, { recursive: true });
      const dest = join(dir, p.installer.file);
      const part = `${dest}.part`;
      const already = existsSync(dest) && statSync(dest).size === p.installer.size && (await sha256OfFile(dest)) === p.installer.sha256;
      if (!already) {
        rmSync(dest, { force: true });
        let chunks: AsyncIterable<Uint8Array>;
        if (s.source.kind === 'folder') {
          const src = join(s.source.path, p.installer.file);
          if (!existsSync(src)) return { outcome: 'failed', message: `L’installateur « ${p.installer.file} » est absent du dossier de mise à jour.` };
          chunks = createReadStream(src);
        } else {
          const url = installerUrlOf(manifestUrlOf(s.source.url)!, p.installer.file);
          if (!url) return { outcome: 'failed', message: 'Adresse de l’installateur refusée (https exigé).' };
          chunks = this.deps.openUrl(url);
        }
        try {
          await saveChecked(chunks, part, p.installer);
        } catch (e) {
          rmSync(part, { force: true });
          throw e;
        }
        renameSync(part, dest);
      }

      let windowsSigned = false;
      if (this.deps.windowsPublisher) {
        if (!this.deps.windowsSignatureOf) return { outcome: 'failed', message: 'Le contrôle de la signature Windows n’est pas disponible ici : rien n’est installé.' };
        const sig = await this.deps.windowsSignatureOf(dest);
        if (sig.status !== 'Valid' || sig.subject !== this.deps.windowsPublisher) {
          rmSync(dest, { force: true });
          return { outcome: 'failed', message: `L’installateur n’est pas signé par l’éditeur attendu (Windows indique : ${sig.status || 'aucune signature'}${sig.subject ? `, ${sig.subject}` : ''}). Rien n’est installé.` };
        }
        windowsSigned = true;
      }

      if (!(await this.deps.confirm({ version: p.version, notes: p.notes, windowsSigned }))) return { outcome: 'cancelled' };
      this.pending = { path: dest, sha256: p.installer.sha256 };
      this.deps.requestQuit();
      return { outcome: 'restarting' };
    } catch (e) {
      return { outcome: 'failed', message: messageOf(e) };
    } finally {
      this.busy = false;
    }
  }

  /** La personne a répondu « pas maintenant » à la fermeture : l'installation prévue est oubliée. */
  cancelPending(): void {
    this.pending = null;
  }

  /** Vrai si un installateur contrôlé attend la fin de l'application. */
  hasPending(): boolean {
    return this.pending !== null;
  }

  /**
   * À la fin de l'application : relit l'empreinte de l'installateur gardé (il a pu être remplacé entre-temps) et le lance s'il
   * est intact. Rend vrai s'il a été lancé.
   */
  launchPendingAtQuit(readBytes: (path: string) => Uint8Array): boolean {
    const p = this.pending;
    this.pending = null;
    if (!p) return false;
    let bytes: Uint8Array;
    try {
      bytes = readBytes(p.path);
    } catch {
      return false;
    }
    if (createHash('sha256').update(bytes).digest('hex') !== p.sha256) return false;
    this.deps.launchInstaller(p.path);
    return true;
  }
}

/** Réglage lu, avec ses valeurs par défaut : aucune source, vérification au lancement activée dès qu'une source est réglée. */
export function storedUpdateSettingsOf(raw: StoredUpdateSettings | undefined): StoredUpdateSettings {
  return raw ?? { source: null, autoCheck: true, lastCheckDay: null };
}
