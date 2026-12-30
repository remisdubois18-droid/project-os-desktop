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
 * Aucun serveur n'est hébergé ; rien n'est lu sans source réglée ; aucune version plus ancienne ou égale n'est installée ; un
 * avis périmé, ou plus ancien qu'un avis déjà lu, est refusé (SAP-14).
 * Toutes les entrées-sorties propres à Electron sont des ports (`UpdaterDeps`) : `electron-ports.ts` les fournit.
 */
import { createHash } from 'node:crypto';
import { closeSync, createReadStream, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { UpdateCheck, UpdateInstallResult, UpdateSettings, UpdateSource, UpdateState } from '../../core/contracts/api/shell';
import { compareVersions, installerUrlOf, isSafeInstallerName, manifestUrlOf, parseUpdateEnvelope, UPDATE_MANIFEST_MAX_BYTES, UPDATE_MANIFEST_NAME, type UpdateEdition, type UpdateInstaller, type UpdatePayload } from '../../core/updates/manifest';
import { DownloadCancelled, freeBytes, SILENCE_MS, watched, writeChunks } from './download';
import type { TrustedUpdateKey } from './trusted-keys';
import { ExpiredNoticeError, verifyUpdateManifest } from './verify';
import { sha256File } from '../../backend/util/hash';

/** Réglage stocké du poste (`settings.json`, clé `updates`). */
export interface StoredUpdateSettings extends UpdateSettings {
  lastCheckDay: string | null;
  /** Version la plus haute lue dans un avis signé, quelle que soit la source (SAP-14) ; absente tant qu'aucun avis n'a été lu. */
  highestVersion?: string | undefined;
  /** Clé qui a signé cet avis : le repère ne compte plus quand elle n'est plus reconnue. */
  highestVersionKey?: string | undefined;
}

/** Résultat du contrôle Windows d'un fichier signé (Get-AuthenticodeSignature). */
export interface WindowsSignature {
  /** `Valid` seulement si Windows reconnaît la signature et la chaîne du certificat. */
  status: string;
  /** Empreinte (« Thumbprint ») du certificat de signature, en majuscules ; vide sans signature. */
  thumbprint: string;
}

/** Délai de lecture de l'avis dans un dossier (partage réseau figé). */
const FOLDER_MANIFEST_TIMEOUT_MS = 30_000;
/** Place gardée libre en plus de l'installateur téléchargé (Mo) ; ce qu'il lui faut pour s'installer, il le contrôle lui-même. */
const SPARE_MB = 50;
const MB = 1024 * 1024;

/**
 * Dernière installation lancée par l'application (`problemFile`) : écrite juste avant de lancer l'installateur, relue au lancement suivant.
 * `message` : ce qui a empêché l'installation, `null` tant que l'on n'en sait rien. `said` : déjà dit une fois à l'ouverture.
 */
interface LastInstall {
  to: string;
  message: string | null;
  said: boolean;
}

export interface UpdaterDeps {
  currentVersion: string;
  keys: readonly TrustedUpdateKey[];
  /** Certificats Windows acceptés (`TRUSTED_WINDOWS_CERT_THUMBPRINTS`) ; liste vide : installateur non signé, contrôle sauté. */
  windowsThumbprints: readonly string[];
  /** Plateforme de ce poste, à la forme de l'avis (`win32-x64`). */
  platform: string;
  /** Édition installée sur ce poste (installateur léger ou complet, D-334) : la mise à jour garde la même. */
  edition: UpdateEdition;
  /**
   * `null` : l'installation automatique est possible (application installée pour ce compte sous Windows). Sinon la phrase qui
   * dit pourquoi elle ne l'est pas (sources lancées en développement, installation pour tous les utilisateurs, autre système).
   */
  cannotInstall: string | null;
  read(): StoredUpdateSettings;
  write(next: StoredUpdateSettings): void;
  today(): string;
  now(): Date;
  /** Lit une adresse https (avis de version) : au plus `maxBytes` octets, sinon erreur. Redirections https suivies. */
  fetchText(url: string, maxBytes: number): Promise<string>;
  /** Flux d'octets d'une adresse https (installateur) ; `signal` levé : la connexion est fermée. */
  openUrl(url: string, signal: AbortSignal): AsyncIterable<Uint8Array>;
  /** Dossier de travail des téléchargements, propre au poste (sous le dossier des réglages). */
  downloadsDir(): string;
  /** Place libre du disque d'un dossier (essais). */
  freeBytes?(dir: string): Promise<number | null>;
  /** Attente sans une donnée avant de tenir la source pour figée (essais). */
  silenceMs?: number;
  /**
   * Fichier où l'installation lancée à la fermeture est notée, avec son échec (dit au lancement suivant). Écrit par ce processus, hors de
   * `downloadsDir` : à la fermeture, la partie locale qui tient les réglages est déjà arrêtée.
   */
  problemFile(): string;
  /**
   * Confirmation native d'une nouvelle source (chemin ou adresse montré en entier) : un écran compromis ne peut pas faire lire
   * au poste un partage ou une adresse de son choix (authentification automatique de Windows) sans un clic de la personne.
   */
  confirmSource(description: string): Promise<boolean>;
  /** Confirmation posée par le processus principal ; vrai = « Installer et redémarrer ». */
  confirm(info: { version: string; notes: string; windowsSigned: boolean }): Promise<boolean>;
  /** Contrôle de la signature Windows (exigé seulement si `windowsThumbprints` n'est pas vide). */
  windowsSignatureOf?(path: string): Promise<WindowsSignature>;
  /** Demande la fermeture normale de l'application (garde des modifications comprise). */
  requestQuit(): void;
  /** Lance l'installateur, détaché, au moment où l'application se termine. */
  launchInstaller(path: string): void;
}

/** Refus dit à la personne (réglage refusé, source illisible…) : distinct d'une panne. */
export class UpdateError extends Error {}

/** Avis signé mais plus ancien qu'un avis déjà lu sur ce poste (SAP-14) : signalé dès le lancement, pas seulement sur demande. */
export class OlderNoticeError extends UpdateError {}

/** Empreinte sha256 d'un fichier, lue par morceaux, sans rendre la main (fin de l'application). */
export function sha256OfFileSync(path: string): string {
  const h = createHash('sha256');
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      const n = readSync(fd, buf, 0, buf.length, null);
      if (n === 0) break;
      h.update(buf.subarray(0, n));
    }
  } finally {
    closeSync(fd);
  }
  return h.digest('hex');
}

/** Lit au plus `max` octets d'un fichier ordinaire (ni dossier, ni tube, ni périphérique), sinon refus. */
async function readSmallRegularFile(path: string, max: number): Promise<string> {
  const fh = await open(path, 'r');
  try {
    const st = await fh.stat();
    if (!st.isFile()) throw new UpdateError('L’avis de version n’est pas un fichier ordinaire : il est refusé.');
    const buf = Buffer.alloc(max + 1);
    let size = 0;
    for (;;) {
      const { bytesRead } = await fh.read(buf, size, buf.length - size, null);
      if (bytesRead === 0) break;
      size += bytesRead;
      if (size > max) throw new UpdateError('L’avis de version est trop gros : il est refusé.');
    }
    return buf.subarray(0, size).toString('utf8');
  } finally {
    await fh.close();
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([p, new Promise<T>((_, reject) => (timer = setTimeout(() => reject(new UpdateError(message)), ms)))]).finally(() => clearTimeout(timer));
}

/** Renommage avec quelques nouvelles tentatives : sous Windows, l'antivirus garde souvent un .exe tout juste écrit. */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (attempt >= 9 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw e;
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
}

/** Refuse un dossier de travail qui serait un lien (jonction) : le nettoyage n'efface jamais hors de lui. */
function assertRealDirectory(path: string): void {
  if (!existsSync(path)) return;
  const st = lstatSync(path);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new UpdateError(`Le dossier des téléchargements « ${path} » n’est pas un vrai dossier : mise à jour refusée.`);
}

/** Copie des morceaux dans `dest` en comptant et en calculant l'empreinte ; refuse dès qu'on dépasse la taille annoncée. */
async function saveChecked(chunks: AsyncIterable<Uint8Array>, dest: string, expected: { size: number; sha256: string }, onReceived: (bytes: number) => void): Promise<void> {
  const h = createHash('sha256');
  let size = 0;
  const counted = async function* () {
    for await (const chunk of chunks) {
      size += chunk.byteLength;
      if (size > expected.size) throw new UpdateError('L’installateur est plus gros que ce qu’annonce l’avis de version : il est refusé.');
      h.update(chunk);
      yield chunk;
      onReceived(size);
    }
  };
  await writeChunks(counted(), dest);
  if (size !== expected.size) throw new UpdateError('L’installateur est incomplet (taille différente de celle annoncée) : il est refusé.');
  if (h.digest('hex') !== expected.sha256) throw new UpdateError('L’empreinte de l’installateur ne correspond pas à l’avis de version signé : il est refusé.');
}

const EDITION_LABEL: Record<UpdateEdition, string> = { leger: 'léger', complet: 'complet' };

/** Installateur de l'édition de ce poste, ou refus dit en clair. */
function installerOf(p: UpdatePayload, edition: UpdateEdition): UpdateInstaller {
  const i = p.installers[edition];
  if (!i) throw new UpdateError(`La version ${p.version} n’est pas publiée en installateur ${EDITION_LABEL[edition]} (celui de ce poste) : installez-la à la main si vous voulez changer d’installateur.`);
  return i;
}

/** Phrase d'une erreur, sans pile. */
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const codeOf = (e: unknown) => (e as NodeJS.ErrnoException | null)?.code;
const missing = (e: unknown) => codeOf(e) === 'ENOENT' || codeOf(e) === 'ENOTDIR';
const inMb = (bytes: number) => Math.ceil(bytes / MB).toLocaleString('fr-FR');

export class AppUpdater {
  private lastCheck: UpdateCheck | null = null;
  private busy = false;
  /** Installateur contrôlé, à lancer quand l'application se termine (`launchPendingAtQuit`). */
  private pending: { path: string; sha256: string; version: string } | null = null;
  /** Téléchargement en cours : ce qui est arrivé, et de quoi l'arrêter. */
  private download: { received: number; total: number; stop: AbortController } | null = null;
  /** Échec de la dernière installation, pas encore dit : le bandeau le montre à ce lancement seulement. */
  private problemIsNew = false;
  /** La mise à jour lancée avant ce lancement est faite. */
  private justUpdated = false;

  constructor(private readonly deps: UpdaterDeps) {
    this.dropPartial();
    this.judgeLastInstall();
  }

  /** Application fermée pendant un téléchargement : le fichier entamé ne garde pas sa place sur le disque. */
  private dropPartial(): void {
    try {
      const root = this.deps.downloadsDir();
      if (!existsSync(root)) return;
      assertRealDirectory(root);
      for (const version of readdirSync(root, { withFileTypes: true })) {
        if (!version.isDirectory()) continue;
        for (const name of readdirSync(join(root, version.name))) if (name.endsWith('.part')) rmSync(join(root, version.name, name), { force: true });
      }
    } catch {
      // Dossier refusé ou fichier tenu : le prochain téléchargement le retirera.
    }
  }

  /** L'installateur de `version` tourne-t-il encore ? Un programme en marche ne s'ouvre pas en écriture. */
  private installerRuns(version: string): boolean {
    try {
      const dir = join(this.deps.downloadsDir(), version);
      for (const name of readdirSync(dir)) {
        if (!name.endsWith('.exe')) continue;
        try {
          closeSync(openSync(join(dir, name), 'r+'));
        } catch (e) {
          if (codeOf(e) === 'EBUSY' || codeOf(e) === 'ETXTBSY') return true;
        }
      }
    } catch {
      // Plus de téléchargement gardé : rien ne tourne.
    }
    return false;
  }

  private readLastInstall(): LastInstall | null {
    try {
      const o = JSON.parse(readFileSync(this.deps.problemFile(), 'utf8').slice(0, 5000)) as Partial<LastInstall>;
      return typeof o.to === 'string' && /^\d{1,5}(\.\d{1,5}){2}$/.test(o.to) ? { to: o.to, message: typeof o.message === 'string' ? o.message.slice(0, 1000) : null, said: o.said === true } : null;
    } catch {
      return null;
    }
  }

  private noteLastInstall(note: LastInstall): void {
    try {
      writeFileSync(this.deps.problemFile(), JSON.stringify(note));
    } catch {
      // Dossier des réglages inaccessible : rien de plus à faire.
    }
  }

  private forgetLastInstall(): void {
    this.problemIsNew = false;
    try {
      rmSync(this.deps.problemFile(), { force: true });
    } catch {
      // Tenu par un autre logiciel : la note sera jugée de nouveau au prochain lancement.
    }
  }

  /** Au lancement : la version attendue est-elle là ? L'installateur travaille sans fenêtre, lui seul ne pourrait pas le dire. */
  private judgeLastInstall(): void {
    const last = this.readLastInstall();
    if (!last) return;
    if (compareVersions(last.to, this.deps.currentVersion) <= 0) {
      this.justUpdated = true;
      return this.forgetLastInstall();
    }
    if (this.installerRuns(last.to)) return; // Rouverte à la main trop tôt : l'installateur va la fermer, le lancement suivant jugera.
    this.problemIsNew = !last.said;
    this.noteLastInstall({
      to: last.to,
      message:
        last.message ??
        `La mise à jour vers la version ${last.to} n’a pas abouti : la version ${this.deps.currentVersion} est toujours là, et vos données sont intactes. Un autre logiciel tenait peut-être un fichier, ou la place manquait sur le disque. Redémarrez l’ordinateur, puis recommencez depuis « Mises à jour ».`,
      said: true,
    });
  }

  private get enabled(): boolean {
    return this.deps.keys.length > 0;
  }

  state(): UpdateState {
    const s = this.deps.read();
    return {
      currentVersion: this.deps.currentVersion,
      enabled: this.enabled,
      settings: { source: s.source, autoCheck: s.autoCheck },
      canInstall: this.deps.cannotInstall === null,
      ...(this.deps.cannotInstall !== null ? { cannotInstallReason: this.deps.cannotInstall } : {}),
      windowsSignature: this.deps.windowsThumbprints.length > 0 ? 'required' : 'not_yet',
      lastCheck: this.lastCheck,
      installProblem: this.readLastInstall()?.message ?? null,
      installProblemIsNew: this.problemIsNew,
      justUpdated: this.justUpdated,
      download: this.download && { received: this.download.received, total: this.download.total },
    };
  }

  /**
   * Règle la source et/ou la vérification au lancement ; une source refusée (chemin relatif, adresse non https) lève une erreur.
   * Une source nouvelle n'est gardée qu'après la confirmation native ; « Annuler » laisse tout comme avant.
   */
  async setSettings(patch: { source?: UpdateSource | null; autoCheck?: boolean }): Promise<UpdateState> {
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
    const changed = JSON.stringify(source) !== JSON.stringify(cur.source);
    if (changed && source && !(await this.deps.confirmSource(source.kind === 'folder' ? source.path : source.url))) return this.state();
    // Changer de source oublie la dernière vérification (elle portait sur l'ancienne).
    if (changed) this.lastCheck = null;
    // Réglages relus : une vérification a pu noter une version pendant la confirmation.
    const now = this.deps.read();
    this.deps.write({ ...now, source, autoCheck: patch.autoCheck ?? now.autoCheck });
    return this.state();
  }

  /** Lit et vérifie l'avis de la source réglée. */
  private async readManifest(source: UpdateSource): Promise<UpdatePayload> {
    let text: string;
    if (source.kind === 'folder') {
      // Aucune lecture bloquante (`existsSync`) : un partage injoignable figerait la fenêtre une vingtaine de secondes.
      const reading = readSmallRegularFile(join(source.path, UPDATE_MANIFEST_NAME), UPDATE_MANIFEST_MAX_BYTES).catch((e: unknown) => {
        if (e instanceof UpdateError) throw e;
        throw new UpdateError(`Aucun avis de version « ${UPDATE_MANIFEST_NAME} » lisible dans le dossier « ${source.path} » (dossier absent, débranché ou vide).`);
      });
      text = await withTimeout(reading, FOLDER_MANIFEST_TIMEOUT_MS, `Le dossier « ${source.path} » ne répond pas (partage réseau injoignable ?).`);
    } else {
      const url = manifestUrlOf(source.url);
      if (!url) throw new UpdateError('Adresse de mise à jour refusée (https exigé).');
      try {
        text = await this.deps.fetchText(url, UPDATE_MANIFEST_MAX_BYTES);
      } catch (e) {
        throw new UpdateError(`Impossible de lire l’avis de version à l’adresse réglée : ${messageOf(e)}`);
      }
    }
    const p = verifyUpdateManifest(text, this.deps.keys, this.deps.now());
    this.refuseOlderNotice(p.version, parseUpdateEnvelope(text).keyId);
    return p;
  }

  /**
   * SAP-14 (audit du 21/12/2026) : la plus haute version annoncée est gardée sur le poste ; un avis qui en annonce une plus
   * ancienne est refusé et signalé (source remise en arrière, ou dossier qui n'est plus tenu à jour). La même version reste
   * acceptée : c'est l'avis renouvelé. Changer de source n'efface pas ce repère.
   *
   * Clé volée : un faux avis au numéro démesuré ne doit pas bloquer la version de remplacement. Un avis signé par la clé de
   * secours remplace donc le repère, et un repère laissé par une clé retirée de l'application ne compte plus.
   */
  private refuseOlderNotice(version: string, keyId: string): void {
    const s = this.deps.read();
    const rescue = this.deps.keys.find((k) => k.id === keyId)?.role === 'secours';
    const highest = !rescue && this.deps.keys.some((k) => k.id === s.highestVersionKey) ? s.highestVersion : undefined;
    const order = highest === undefined ? 1 : compareVersions(version, highest);
    if (order < 0) {
      throw new OlderNoticeError(
        `L’avis lu annonce la version ${version}, alors que ce poste a déjà lu un avis pour la version ${highest} : il est refusé. La source des mises à jour a été remise en arrière ou n’est plus tenue à jour ; prévenez l’éditeur.`,
      );
    }
    if (order > 0) this.deps.write({ ...s, highestVersion: version, highestVersionKey: keyId });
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
          ? { outcome: 'available', currentVersion, checkedAt, available: { version: p.version, publishedAt: p.publishedAt, notes: p.notes, size: installerOf(p, this.deps.edition).size } }
          : {
              outcome: 'up_to_date',
              currentVersion,
              checkedAt,
              // Avis plus ancien que l'application (installée à la main) : la source n'est peut-être plus tenue à jour.
              ...(compareVersions(p.version, currentVersion) < 0 ? { message: `La source annonce encore la version ${p.version}, plus ancienne que celle-ci : elle n’est peut-être plus tenue à jour.` } : {}),
            };
    } catch (e) {
      result = { outcome: 'failed', currentVersion, checkedAt, message: messageOf(e), ...(e instanceof OlderNoticeError || e instanceof ExpiredNoticeError ? { alert: true as const } : {}) };
    }
    this.lastCheck = result;
    return result;
  }

  async install(version: string): Promise<UpdateInstallResult> {
    if (!this.enabled) return { outcome: 'failed', message: 'Les mises à jour ne sont pas encore activées pour cette version de Project OS.' };
    if (this.deps.cannotInstall !== null) return { outcome: 'failed', message: this.deps.cannotInstall };
    if (this.busy || this.pending) return { outcome: 'failed', message: 'Une installation est déjà en cours.' };
    this.busy = true;
    try {
      const s = this.deps.read();
      if (!s.source) return { outcome: 'failed', message: 'Aucune source de mise à jour n’est réglée.' };
      const p = await this.readManifest(s.source);
      if (p.version !== version) return { outcome: 'failed', message: `L’avis de version a changé (version ${p.version} au lieu de ${version}) : vérifiez de nouveau.` };
      if (compareVersions(p.version, this.deps.currentVersion) <= 0) return { outcome: 'failed', message: `La version ${p.version} n’est pas plus récente que celle-ci (${this.deps.currentVersion}) : rien n’est installé.` };
      const inst = installerOf(p, this.deps.edition);
      if (!isSafeInstallerName(inst.file)) return { outcome: 'failed', message: 'Nom d’installateur refusé.' };
      if (p.platform !== this.deps.platform) return { outcome: 'failed', message: `Cette version est prévue pour ${p.platform}, ce poste est ${this.deps.platform} : rien n’est installé.` };

      const root = this.deps.downloadsDir();
      const dir = join(root, p.version);
      assertRealDirectory(root);
      // Les téléchargements d'autres versions sont retirés : un seul installateur gardé (un lien enfant est retiré sans être suivi).
      if (existsSync(root)) {
        for (const name of readdirSync(root)) if (name !== p.version) rmSync(join(root, name), { recursive: true, force: true });
      }
      mkdirSync(dir, { recursive: true });
      assertRealDirectory(dir);
      const dest = join(dir, inst.file);
      const part = `${dest}.part`;
      const already = existsSync(dest) && statSync(dest).size === inst.size && (await sha256File(dest)) === inst.sha256;
      if (!already) {
        rmSync(dest, { force: true });
        rmSync(part, { force: true });
        const free = await (this.deps.freeBytes ?? freeBytes)(dir);
        const needed = inst.size + SPARE_MB * MB;
        if (free !== null && free < needed) {
          return { outcome: 'failed', message: `Il n’y a pas assez de place sur ce poste pour télécharger la nouvelle version : il faut ${inMb(needed)} Mo libres, il en reste ${inMb(free)}. Libérez de la place, puis recommencez. Rien n’a changé.` };
        }
        const refused = await this.fetchInstaller(s.source, inst, part);
        if (refused !== null) return refused;
        await renameWithRetry(part, dest);
      }

      let windowsSigned = false;
      if (this.deps.windowsThumbprints.length > 0) {
        if (!this.deps.windowsSignatureOf) return { outcome: 'failed', message: 'Le contrôle de la signature Windows n’est pas disponible ici : rien n’est installé.' };
        const sig = await this.deps.windowsSignatureOf(dest);
        const accepted = this.deps.windowsThumbprints.map((t) => t.toUpperCase());
        if (sig.status !== 'Valid' || !accepted.includes(sig.thumbprint.toUpperCase())) {
          rmSync(dest, { force: true });
          return { outcome: 'failed', message: `L’installateur n’est pas signé par le certificat attendu de l’éditeur (Windows indique : ${sig.status || 'aucune signature'}). Rien n’est installé.` };
        }
        windowsSigned = true;
      }

      if (!(await this.deps.confirm({ version: p.version, notes: p.notes, windowsSigned }))) return { outcome: 'cancelled' };
      this.pending = { path: dest, sha256: inst.sha256, version: p.version };
      this.forgetLastInstall();
      this.deps.requestQuit();
      return { outcome: 'restarting' };
    } catch (e) {
      return { outcome: 'failed', message: messageOf(e) };
    } finally {
      this.busy = false;
    }
  }

  /**
   * Copie l'installateur dans `part`, contrôlé au passage. `null` : fait. Un échec ou « Annuler » ne laisse ni fichier entamé, ni connexion
   * ouverte, ni installation « déjà en cours ».
   */
  private async fetchInstaller(source: UpdateSource, inst: UpdateInstaller, part: string): Promise<UpdateInstallResult | null> {
    const stop = new AbortController();
    let chunks: AsyncIterable<Uint8Array>;
    if (source.kind === 'folder') chunks = createReadStream(join(source.path, inst.file), { signal: stop.signal });
    else {
      const url = installerUrlOf(manifestUrlOf(source.url)!, inst.file);
      if (!url) return { outcome: 'failed', message: 'Adresse de l’installateur refusée (https exigé).' };
      chunks = this.deps.openUrl(url, stop.signal);
    }
    const download = { received: 0, total: inst.size, stop };
    this.download = download;
    const silent = () => new UpdateError('La source des mises à jour ne répond plus : le téléchargement est arrêté. Vérifiez la connexion, puis recommencez.');
    try {
      await saveChecked(watched(chunks, this.deps.silenceMs ?? SILENCE_MS, silent, stop.signal), part, inst, (bytes) => void (download.received = bytes));
      return null;
    } catch (e) {
      try {
        rmSync(part, { force: true });
      } catch {
        // Tenu un instant par l'antivirus : retiré au prochain essai.
      }
      if (e instanceof DownloadCancelled) return { outcome: 'cancelled' };
      if (source.kind === 'folder' && missing(e)) return { outcome: 'failed', message: `L’installateur « ${inst.file} » est absent du dossier de mise à jour.` };
      if (codeOf(e) === 'ENOSPC') return { outcome: 'failed', message: 'Le disque de ce poste est plein : le téléchargement est arrêté. Libérez de la place, puis recommencez. Rien n’a changé.' };
      throw e;
    } finally {
      this.download = null;
      stop.abort(new DownloadCancelled('téléchargement terminé')); // Ferme la connexion ou le fichier, même figés.
    }
  }

  /** « Annuler » pendant le téléchargement ; sans effet quand il est fini. */
  cancelDownload(): void {
    this.download?.stop.abort(new DownloadCancelled('téléchargement annulé'));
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
   * est intact. Rend vrai s'il a été lancé ; sinon la raison est gardée et montrée au lancement suivant.
   *
   * Limite connue (comme tout programme de mise à jour qui lance un fichier du profil) : un programme qui tourne déjà sous le
   * même compte peut remplacer le fichier entre ce contrôle et son lancement. Il a de toute façon déjà la main sur ce compte.
   */
  launchPendingAtQuit(hashOf: (path: string) => string = sha256OfFileSync): boolean {
    const p = this.pending;
    this.pending = null;
    if (!p) return false;
    const fail = (why: string) => {
      this.noteLastInstall({ to: p.version, message: why, said: false });
      return false;
    };
    let hash: string;
    try {
      hash = hashOf(p.path);
    } catch {
      return fail('La mise à jour n’a pas été installée : l’installateur téléchargé a disparu avant d’être lancé. Recommencez depuis « Mises à jour ».');
    }
    if (hash !== p.sha256) return fail('La mise à jour n’a pas été installée : l’installateur téléchargé a été modifié avant d’être lancé. Recommencez depuis « Mises à jour ».');
    this.noteLastInstall({ to: p.version, message: null, said: false });
    try {
      this.deps.launchInstaller(p.path);
    } catch (e) {
      return fail(`La mise à jour n’a pas été installée : l’installateur n’a pas pu être lancé (${messageOf(e)}).`);
    }
    return true;
  }
}

/** Réglage lu, avec ses valeurs par défaut : aucune source, vérification au lancement activée dès qu'une source est réglée. */
export function storedUpdateSettingsOf(raw: StoredUpdateSettings | undefined): StoredUpdateSettings {
  return raw ?? { source: null, autoCheck: true, lastCheckDay: null };
}
