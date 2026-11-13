/**
 * Service du module « hosting » (chantier O, UC-42, lot C6) : point de synchronisation lancé sur ce poste.
 * Le point est le processus du chantier K (lu seulement), lancé par l'entrée empaquetée de O (`point-admin/launcher.ts`).
 * Choix réversibles (ADR-O1 à O4 de la fiche) : jeton d'amorçage dans le coffre du poste, rendu une seule fois ; état
 * dans une table propre au poste ; un point par espace et par poste.
 * Lot L6 (mission 4 de K, R-48 ; arbitrage `REP-20261008-1700-O-L6.md`) : refus de lancement sous un compte non
 * réservé (L6-b, Q-17) et sauvegarde du point planifiée par le produit (L6-c, Q-20) — tick interne du module, jamais
 * de tâche planifiée du système.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import type { HostingBootstrapResult, HostingLocalPoint, HostingLocalState, HostingLocalStatus, HostingPointArchive } from '../../../core/contracts/api/hosting';
import { PosError } from '../../../core/contracts/errors';
import type { WorkspaceInfo } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import { LOCAL_TESTED_LABEL } from '../../../core/providers/status';
import type { BackendApp } from '../../app/backend-app';
import type { WorkspaceSession } from '../../workspace/session';
import { assertPointStopped, backupPointDirectory, restorePointDirectory } from '../../point-admin/archive';
import { heldPointLock, ownPointLock, POINT_LOCK, POINT_STOP, requestPointStop } from '../../point-admin/lock';
import { ACL_MARKER_FILE, aclJournalAction, aclStatusMessage, hardenDirectory } from '../../util/acl';
import { isWithinDirectory, refuseInsideDirectory } from '../../util/paths';
import { checkCertificatePair } from '../../point-admin/certificate';
import { defaultPointEntry, LocalPointProcess } from '../../point-admin/process';
import { MANIFEST_FILE } from '../../workspace/layout';
import type { ModuleContext } from '../types';
import { isVaultLockedError } from '../../app/secrets';

interface PointRow {
  id: string;
  directory: string;
  host: string;
  port: number | null;
  tls: number;
  certificate_path: string | null;
  key_path: string | null;
  certificate_sha256: string | null;
  created_at: string;
  created_by: string;
  /** Sauvegarde planifiée (hosting.0002, L6-c) : `null` sur les lignes d'avant la migration. */
  backup_due_at: string | null;
  backup_attempt_at: string | null;
  backup_last_at: string | null;
  backup_last_path: string | null;
  backup_last_sha256: string | null;
  backup_last_error: string | null;
}

interface Running {
  proc: LocalPointProcess;
  startedAt: string;
  state: 'starting' | 'running';
  /** Nonce du verrou écrit par ce point (lu après le démarrage). */
  nonce?: string;
}

/** Processus des points de ce poste, par identifiant de point (survivent à la fermeture de l'espace). */
const processes = new Map<string, Running>();
/** Jetons d'amorçage gardés en mémoire seulement (coffre sans chiffrement réel : jamais écrits en clair). */
const memoryTokens = new Map<string, string>();
/**
 * Nonce du verrou d'un point lancé ici puis arrêté brutalement : son verrou, encore frais, n'est plus tenu (un pid
 * réattribué pourrait le faire paraître vivant jusqu'à sa péremption ; MC11-O-7).
 */
const deadNonces = new Map<string, string>();
/** Dernier refus ou arrêt inattendu, par point (mémoire du processus seulement). */
const lastErrors = new Map<string, string>();
/** Une sauvegarde planifiée en cours (un seul passage à la fois, tous points confondus). */
let scheduledBackupRunning = false;

/** Verrou tenu par un point en marche, sauf celui de notre point mort (MC11-O-7). */
function liveLockOf(row: PointRow) {
  const lock = heldPointLock(row.directory);
  return lock && deadNonces.get(row.id) === lock.nonce ? null : lock;
}

const STATE_LABELS: Record<HostingLocalState, string> = {
  absent: 'aucun point sur ce poste',
  stopped: 'arrêté',
  starting: 'démarrage en cours',
  running: 'en marche',
  failed: 'arrêté sur une erreur',
};

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const secretKey = (pointId: string) => `hosting/bootstrap-${pointId}`;
const newToken = () => randomBytes(32).toString('base64url');

/**
 * Périodicité de la sauvegarde planifiée du point (lot L6-c, §G de K : le point peut être la seule copie complète de
 * l'espace) : toutes les 24 heures, fixée par le produit. L'exécution reste subordonnée au point arrêté.
 */
export const HOSTING_BACKUP_EVERY_MS = 24 * 60 * 60 * 1000;
/**
 * Après un échec de la sauvegarde planifiée, nouvelle tentative espacée d'une heure ; l'échéance reste dépassée et
 * affichée « en retard » jusqu'à une sauvegarde réussie.
 */
export const HOSTING_BACKUP_RETRY_MS = 60 * 60 * 1000;
const isoPlus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();

/** Dossier des archives planifiées : voisin du dossier du point (jamais dedans, jamais dans l'espace ouvert). */
export const scheduledBackupDir = (pointDirectory: string) => join(dirname(pointDirectory), 'sauvegardes-du-point');
/** Archive roulante de la sauvegarde planifiée : une seule par point, écrasée à chaque passage. */
export const scheduledBackupPath = (row: { id: string; directory: string }) => join(scheduledBackupDir(row.directory), `point-${row.id}.zip`);

/** Chemins réels, liens symboliques résolus (règle commune EC-32 ; revue MC10-O-2). */
const inside = (parent: string, child: string) => isWithinDirectory(parent, child);
/** Même dossier, sur les chemins réels (liens résolus, casse ignorée sous Windows — EC-32). */
const sameDirectory = (a: string, b: string) => inside(a, b) && inside(b, a);
/**
 * Ancien emplacement de l'état initial dans le dossier du point (versions intégrées jusqu'à `a951ff8`) : toléré à la
 * reprise d'un dossier, jamais relu ni sauvegardé (MC11-O-1).
 */
const LEGACY_INITIAL_ARCHIVE = 'etat-initial.posbackup';

/**
 * SEC-D-5 (CH-102) : le dossier du point contient une copie de l'espace, ses réglages et les jetons des
 * comptes — même protection que l'espace : ACL NTFS « compte courant + SYSTEM » sous Windows, tracée au
 * journal de l'espace (`security.acl.*`), jamais bloquante (le point fonctionne aussi sur un partage où
 * la DACL ne peut être réécrite).
 */
function aclHardenPointDir(session: WorkspaceSession, directory: string): void {
  const status = hardenDirectory(directory);
  const action = aclJournalAction(status);
  if (!action) return;
  try {
    session.tx(() =>
      session.record({ projectId: null, entityKind: 'workspace', entityId: session.info.id, action, data: { summary: aclStatusMessage(directory, status), path: directory } }),
    );
  } catch {
    // Espace fermé entre-temps : le durcissement est fait, mais l'événement est perdu. L'anomalie est déjà tenue pour
    // dite (`aclJournalAction`) : elle n'est redite qu'au processus suivant, si elle subsiste (limite écrite dans SEC102).
  }
}

function urlOf(row: PointRow): string | null {
  if (row.port === null) return null;
  const tls = !!row.tls;
  let host = row.host.replace(/^\[(.*)\]$/, '$1');
  if (host === '0.0.0.0' || host === '::') host = hostname();
  else if (host === 'localhost') host = '127.0.0.1';
  const shown = host.includes(':') ? `[${host}]` : host;
  return `${tls ? 'https' : 'http'}://${shown}:${row.port}`;
}

/** Messages du point sans chemin local (les messages de K n'en portent pas ; garde-fou). */
const clean = (m: string) => m.replace(/(?:[A-Za-z]:)?[\\/][^\s«»"']+/g, '…').slice(0, 300);

/** État de la sauvegarde planifiée du point (lot L6-c), joint au résultat de `hosting.localStatus`. */
export interface HostingBackupState {
  /** Périodicité fixée par le produit, en heures. */
  everyHours: number;
  /** Dossier voisin du dossier du point où l'archive planifiée est écrite (une seule archive roulante par point). */
  destinationDir: string;
  /** Dernière sauvegarde planifiée réussie : date, chemin de l'archive et empreinte ; `null` tant qu'il n'y en a pas. */
  lastAt: string | null;
  lastPath: string | null;
  lastSha256: string | null;
  /** Prochaine échéance prévue ; `overdue` si elle est dépassée (point en marche ou dernier essai en échec). */
  nextDueAt: string | null;
  overdue: boolean;
  /** Message lisible du dernier échec de la sauvegarde planifiée, sinon `null`. */
  lastError: string | null;
}

/**
 * `HostingLocalStatus` enrichi par l'état de la sauvegarde planifiée (lot L6-c). Le contrat
 * `src/core/contracts/api/hosting.ts` n'est pas modifié (hors du périmètre du lot L6) : le champ `backup` est joint
 * au résultat rendu par le module ; l'écran d'hébergement et les essais le déclarent de leur côté.
 */
export interface HostingStatusWithBackup extends HostingLocalStatus {
  backup: HostingBackupState | null;
}

/** Identifiant du manifeste d'un dossier, s'il en porte un lisible ; `null` sinon (pas une preuve, L6-b). */
function manifestIdOf(directory: string): string | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(directory, MANIFEST_FILE), 'utf8'));
    const id = (raw as { id?: unknown } | null)?.id;
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}

export class HostingService {
  constructor(private readonly ctx: ModuleContext) {}

  private row(): PointRow | null {
    return this.ctx.requireSession().db.get<PointRow>('SELECT * FROM hosting_local_point LIMIT 1') ?? null;
  }

  private tokenState(row: PointRow | null): HostingLocalStatus['bootstrapToken'] {
    if (!row) return 'absent';
    if (memoryTokens.has(row.id)) return 'memory';
    try {
      return this.ctx.secrets.get(secretKey(row.id)) ? 'present' : 'absent';
    } catch {
      return 'unreadable';
    }
  }

  /** Garde le jeton : coffre chiffré, sinon mémoire seulement (ADR-O1). */
  private keepToken(pointId: string, token: string): void {
    memoryTokens.delete(pointId);
    if (this.ctx.secrets.available()) this.ctx.secrets.set(secretKey(pointId), token);
    else memoryTokens.set(pointId, token);
  }

  private readToken(pointId: string): string | null {
    const m = memoryTokens.get(pointId);
    if (m) return m;
    try {
      return this.ctx.secrets.get(secretKey(pointId));
    } catch (e) {
      // Coffre verrouillé : l'erreur dédiée remonte (invite de déverrouillage puis nouvel essai), pas un jeton à renouveler.
      if (isVaultLockedError(e)) throw e;
      throw new PosError('UNSUPPORTED', 'Coffre de ce poste illisible : jeton d’amorçage indisponible. Renouvelez le jeton d’amorçage.');
    }
  }

  private dropToken(pointId: string): void {
    memoryTokens.delete(pointId);
    try {
      this.ctx.secrets.delete(secretKey(pointId));
    } catch {
      // Coffre illisible : la clé restera orpheline, sans effet.
    }
  }

  private unavailableReason(): string | null {
    if (!defaultPointEntry()) return 'Le point de synchronisation n’est pas inclus dans cette installation (entrée du point absente).';
    return null;
  }

  status(): HostingStatusWithBackup {
    const session = this.ctx.requireSession();
    const row = this.row();
    const reason = this.unavailableReason();
    let state: HostingLocalState = 'absent';
    let startedAt: string | null = null;
    if (row) {
      const r = processes.get(row.id);
      if (r && r.proc.running) {
        state = r.state;
        startedAt = r.startedAt;
      } else if (this.liveLock(row)) {
        state = 'running';
      } else {
        state = lastErrors.has(row.id) ? 'failed' : 'stopped';
      }
    }
    return {
      available: reason === null,
      reason,
      state,
      stateLabel: STATE_LABELS[state],
      point: row ? this.pointOf(row) : null,
      bootstrapToken: this.tokenState(row),
      startedAt,
      lastError: row ? (lastErrors.get(row.id) ?? null) : null,
      backup: row ? this.backupState(row, session.clockNow()) : null,
      status: 'simulated',
      statusLabel: `${LOCAL_TESTED_LABEL} ; Windows et installation chez un exploitant : non vérifiés`,
    };
  }

  /** État de la sauvegarde planifiée de ce point, tel que l'écran le dit (L6-c). */
  private backupState(row: PointRow, now: string): HostingBackupState {
    const nextDueAt = row.backup_due_at ?? isoPlus(row.created_at, HOSTING_BACKUP_EVERY_MS);
    return {
      everyHours: HOSTING_BACKUP_EVERY_MS / 3_600_000,
      destinationDir: scheduledBackupDir(row.directory),
      lastAt: row.backup_last_at,
      lastPath: row.backup_last_path,
      lastSha256: row.backup_last_sha256,
      nextDueAt,
      overdue: nextDueAt <= now,
      lastError: row.backup_last_error,
    };
  }

  /**
   * L6-b (Q-17, arbitrage `REP-20261008-1700-O-L6.md`) : le point ne se lance que depuis un poste ou un compte
   * réservé à l'équipe. Le compte n'est pas réservé s'il a ouvert **un autre exemplaire du même espace** : la preuve
   * détectable est un autre dossier des espaces récents du poste (réglages propres à ce compte système) portant
   * l'identifiant du même manifeste. Lecture stricte (i) du dossier de conception, aux deux points de contrôle (iii) :
   * `createLocal` et `startLocal` (`recent` évolue). Limites consignées : « machine réservée » n'est pas vérifiable —
   * le contrôle ne voit que ce compte système ; la mémoire est la liste des espaces récents (10 derniers ouverts,
   * l'espace ouvert excepté) ; un manifeste absent ou illisible n'est pas une preuve (entrée ignorée, sinon un dossier
   * supprimé bloquerait le lancement). Le dossier `espace/` du point n'est jamais ouvert comme espace : s'il l'était
   * par l'utilisateur, il compterait comme un autre exemplaire — refus voulu.
   */
  private requireReservedAccount(info: WorkspaceInfo): void {
    for (const r of this.ctx.app.settings.get().recent) {
      if (sameDirectory(r.directory, info.directory)) continue;
      if (manifestIdOf(r.directory) !== info.id) continue;
      throw new PosError(
        'CONFLICT',
        `Lancement refusé : ce compte a ouvert un autre exemplaire de cet espace (« ${r.name} »). Le point ne se lance que sur un poste ou un compte réservé à l’équipe. Supprimez l’autre exemplaire de ce poste, ou utilisez un poste réservé.`,
      );
    }
  }

  private pointOf(row: PointRow): HostingLocalPoint {
    return {
      pointId: row.id,
      directory: row.directory,
      host: row.host,
      port: row.port,
      url: urlOf(row),
      tls: !!row.tls,
      certificateSha256: row.certificate_sha256,
      createdAt: row.created_at,
      createdBy: row.created_by,
    };
  }

  private requireAvailable(): void {
    const reason = this.unavailableReason();
    if (reason) throw new PosError('UNSUPPORTED', reason);
  }

  private requireRow(): PointRow {
    const row = this.row();
    if (!row) throw new PosError('NOT_FOUND', 'Aucun point de synchronisation n’est créé sur ce poste pour cet espace.');
    return row;
  }

  private requireStopped(row: PointRow): void {
    const r = processes.get(row.id);
    if (r?.proc.running) throw new PosError('CONFLICT', 'Le point est en marche : arrêtez-le d’abord.');
    assertPointStopped(row.directory);
  }

  async createLocal(p: { directory: string; host?: string; port?: number; certificatePath?: string; keyPath?: string }): Promise<HostingBootstrapResult> {
    const session = this.ctx.requireSession();
    this.requireAvailable();
    if (this.row()) throw new PosError('CONFLICT', 'Un point de synchronisation existe déjà sur ce poste pour cet espace : démarrez-le, ou oubliez-le d’abord.');
    const directory = p.directory;
    if (!isAbsolute(directory)) throw new PosError('VALIDATION', 'Le dossier du point doit être un chemin absolu.');
    const ws = session.info.directory;
    if (inside(ws, directory) || inside(directory, ws)) throw new PosError('VALIDATION', 'Le dossier du point doit être hors du dossier de l’espace (et ne pas le contenir).');
    const access = await this.ctx.app.call('access.status');
    if (!access.team) throw new PosError('VALIDATION', 'Passez d’abord l’espace en équipe : le point sert un espace d’équipe.');
    // L6-b : la création lance le point — le compte de ce poste doit être réservé à l'équipe (Q-17).
    this.requireReservedAccount(session.info);

    const host = (p.host ?? '127.0.0.1').trim();
    const loopback = LOOPBACK.has(host);
    if (!!p.certificatePath !== !!p.keyPath) throw new PosError('VALIDATION', 'Le certificat et sa clé vont ensemble.');
    if (!loopback && !p.certificatePath) throw new PosError('VALIDATION', 'Hors de ce poste, le point exige un certificat et sa clé (HTTPS) : le jeton ne circule jamais en clair.');
    const sha = p.certificatePath && p.keyPath ? checkCertificatePair(p.certificatePath, p.keyPath) : null;

    // Dossier : vide ou absent (nouveau point), ou dossier d'un point existant de cet espace (repris tel quel).
    let existing = false;
    if (existsSync(directory)) {
      if (!statSync(directory).isDirectory()) throw new PosError('VALIDATION', 'Le chemin du point n’est pas un dossier.');
      const entries = readdirSync(directory).filter((e) => e !== POINT_LOCK && e !== POINT_STOP && e !== ACL_MARKER_FILE);
      if (entries.includes('espace')) {
        existing = true;
        const { readManifest } = await import('../../workspace/layout');
        let id: string;
        try {
          id = readManifest(join(directory, 'espace')).id;
        } catch {
          throw new PosError('VALIDATION', 'Le dossier contient un espace du point illisible.');
        }
        if (id !== session.info.id) throw new PosError('VALIDATION', 'Ce dossier est le point d’un autre espace.');
        assertPointStopped(directory);
        aclHardenPointDir(session, directory);
      } else if (entries.some((e) => e !== 'reglages' && e !== 'jetons-des-comptes.json' && e !== LEGACY_INITIAL_ARCHIVE)) {
        throw new PosError('VALIDATION', 'Le dossier du point doit être vide, absent, ou le dossier d’un point existant.');
      }
    }

    const id = newId();
    const token = newToken();
    this.keepToken(id, token);
    const createdAt = session.now();
    session.db.run(
      `INSERT INTO hosting_local_point (id, directory, host, port, tls, certificate_path, key_path, certificate_sha256, created_at, created_by, backup_due_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, directory, host, p.port ?? 0, sha ? 1 : 0, p.certificatePath ?? null, p.keyPath ?? null, sha, createdAt, session.actor.name, isoPlus(session.clockNow(), HOSTING_BACKUP_EVERY_MS),
    );
    try {
      let archive: string | undefined;
      if (!existing) {
        mkdirSync(directory, { recursive: true });
        aclHardenPointDir(session, directory);
        // État initial : archive de l'espace, produite à chaque création sous un nom propre à ce point (jamais une
        // archive trouvée sur place, MC11-O-2), gardée dans les réglages de ce poste, **hors du dossier du point et de
        // ses sauvegardes** : elle contient aussi les données propres au poste (enregistrements, transcriptions ;
        // R-35, EC-52 ; MC11-O-1). L'événement « sauvegarde créée » désigne ce fichier réel (MC10-O-6).
        archive = this.initialArchivePath(id);
        mkdirSync(dirname(archive), { recursive: true });
        rmSync(archive, { force: true });
        await this.ctx.app.call('backup.create', { destination: archive });
      }
      await this.launch(this.requireRow(), token, archive);
    } catch (e) {
      // Rien n'est gardé d'une création échouée (le dossier, lui, n'est jamais supprimé).
      session.db.run('DELETE FROM hosting_local_point WHERE id = ?', id);
      this.dropToken(id);
      lastErrors.delete(id);
      rmSync(this.initialArchivePath(id), { force: true });
      throw e;
    }
    return { status: this.status(), bootstrapToken: token };
  }

  /** Verrou tenu par un point en marche, sauf celui de notre point mort (MC11-O-7). */
  private liveLock(row: PointRow) {
    return liveLockOf(row);
  }

  /** Archive de l'état initial de ce point, dans les réglages de ce poste (propre au poste). Transport interne en clair : jamais un nom `.posbackup` (réservé aux archives chiffrées, SEC-01). */
  private initialArchivePath(pointId: string): string {
    return join(this.ctx.app.opts.settingsDir, 'hosting', `etat-initial-${pointId}.zip`);
  }

  private async launch(row: PointRow, token: string, archive?: string): Promise<void> {
    const entry = defaultPointEntry();
    if (!entry) throw new PosError('UNSUPPORTED', 'Entrée du point absente de cette installation.');
    const proc = new LocalPointProcess();
    const running: Running = { proc, startedAt: new Date().toISOString(), state: 'starting' };
    processes.set(row.id, running);
    lastErrors.delete(row.id);
    proc.onUnexpectedExit = (e) => {
      // Nonce retenu au démarrage, sinon relu dans le verrou écrit par ce processus (jamais celui d'un autre).
      const nonce = running.nonce ?? (proc.pid !== null ? ownPointLock(row.directory, proc.pid)?.nonce : undefined);
      if (nonce) deadNonces.set(row.id, nonce);
      lastErrors.set(row.id, clean(e.signal || !e.message ? `Le point s’est arrêté de façon inattendue (${e.signal ?? `code ${e.code ?? '?'}`}).` : `Le point s’est arrêté : ${e.message}`));
      processes.delete(row.id);
    };
    try {
      const port = await proc.start({
        entry,
        dataDir: row.directory,
        bootstrapToken: token,
        host: row.host,
        port: row.port ?? 0,
        ...(archive ? { archive } : {}),
        ...(row.certificate_path && row.key_path ? { certificatePath: row.certificate_path, keyPath: row.key_path } : {}),
      });
      running.state = 'running';
      // Verrou de CE processus, quel que soit son âge (`ownPointLock`) : un démarrage lent sous Windows le laissait
      // paraître périmé à l'annonce de l'écoute, et le nonce n'était pas retenu (recette Windows 38973630195).
      running.nonce = proc.pid !== null ? ownPointLock(row.directory, proc.pid)?.nonce : undefined;
      deadNonces.delete(row.id);
      if (row.port !== port) {
        // Adresse stable : le port choisi au premier démarrage est retenu.
        this.ctx.requireSession().db.run('UPDATE hosting_local_point SET port = ? WHERE id = ?', port, row.id);
      }
    } catch (e) {
      processes.delete(row.id);
      const message = clean(e instanceof Error ? e.message : String(e));
      lastErrors.set(row.id, message);
      throw new PosError('VALIDATION', `Le point n’a pas démarré : ${message}`);
    }
  }

  async startLocal(): Promise<HostingLocalStatus> {
    const session = this.ctx.requireSession();
    this.requireAvailable();
    const row = this.requireRow();
    const r = processes.get(row.id);
    if (r?.proc.running || heldPointLock(row.directory)) throw new PosError('CONFLICT', 'Le point est déjà en marche.');
    // L6-b : re-détection à chaque lancement, les espaces récents du compte évoluent (Q-17). Le refus est gardé comme
    // dernier événement lisible du point (`lastError`), comme tout refus ou arrêt inattendu.
    try {
      this.requireReservedAccount(session.info);
    } catch (e) {
      if (e instanceof PosError) lastErrors.set(row.id, e.message);
      throw e;
    }
    aclHardenPointDir(session, row.directory);
    const token = this.readToken(row.id);
    if (!token) throw new PosError('NOT_FOUND', 'Jeton d’amorçage absent de ce poste (coffre sans chiffrement : il n’est gardé que pendant la session de l’application) : renouvelez-le.');
    if (row.certificate_path && row.key_path) {
      const sha = checkCertificatePair(row.certificate_path, row.key_path);
      if (sha !== row.certificate_sha256) {
        // Certificat remplacé sur le disque : l'empreinte affichée suit (nouvelle empreinte à épingler sur chaque poste).
        this.ctx.requireSession().db.run('UPDATE hosting_local_point SET certificate_sha256 = ? WHERE id = ?', sha, row.id);
      }
    }
    await this.launch(row, token);
    return this.status();
  }

  async stopLocal(): Promise<HostingLocalStatus> {
    this.ctx.requireSession();
    const row = this.requireRow();
    const r = processes.get(row.id);
    if (r?.proc.running) {
      await r.proc.stop();
      processes.delete(row.id);
    } else {
      // Point lancé par une autre instance de l'application : demande d'arrêt portant le nonce du verrou, jamais un
      // signal à un pid lu sur le disque (MC10-O-1).
      const lock = this.liveLock(row);
      if (lock) {
        requestPointStop(row.directory, lock.nonce);
        for (let i = 0; i < 200 && heldPointLock(row.directory)?.nonce === lock.nonce; i++) await new Promise((res) => setTimeout(res, 100));
        if (heldPointLock(row.directory)?.nonce === lock.nonce) throw new PosError('CONFLICT', 'Le point ne s’est pas arrêté dans le délai prévu.');
      }
    }
    lastErrors.delete(row.id);
    return this.status();
  }

  renewBootstrapToken(): HostingBootstrapResult {
    this.ctx.requireSession();
    this.requireAvailable();
    const row = this.requireRow();
    this.requireStopped(row);
    const token = newToken();
    this.keepToken(row.id, token);
    return { status: this.status(), bootstrapToken: token };
  }

  forgetLocal(): HostingLocalStatus {
    const session = this.ctx.requireSession();
    const row = this.requireRow();
    this.requireStopped(row);
    session.db.run('DELETE FROM hosting_local_point WHERE id = ?', row.id);
    this.dropToken(row.id);
    rmSync(this.initialArchivePath(row.id), { force: true });
    lastErrors.delete(row.id);
    processes.delete(row.id);
    return this.status();
  }

  async backupPoint(p: { destination: string; overwrite?: boolean }): Promise<HostingPointArchive> {
    this.ctx.requireSession();
    const row = this.requireRow();
    this.requireStopped(row);
    refuseInsideDirectory(this.ctx.requireSession().info.directory, p.destination, 'L’archive du point');
    return backupPointDirectory(row.directory, p.destination, p.overwrite ? { overwrite: true } : {});
  }

  async restorePoint(p: { path: string; directory: string }): Promise<HostingPointArchive> {
    const session = this.ctx.requireSession();
    refuseInsideDirectory(session.info.directory, p.directory, 'Le dossier restauré du point');
    const restored = await restorePointDirectory(p.path, p.directory);
    // Dossier restauré : les ACL de l'archive ne sont pas transportées ; durci comme à la création (CH-102).
    aclHardenPointDir(session, p.directory);
    return restored;
  }
}

/** Arrête tous les points lancés par ce processus (tests ; l'application s'appuie sur la fermeture de l'entrée standard). */
export async function stopAllLocalPoints(): Promise<void> {
  await Promise.all([...processes.values()].map((r) => r.proc.stop()));
  processes.clear();
  lastErrors.clear();
  deadNonces.clear();
  memoryTokens.clear();
}

/** Résultat d'un passage du planificateur de sauvegarde du point (L6-c ; essais, journal). */
export interface HostingBackupTickResult {
  /** Une archive planifiée a été écrite pendant ce passage. */
  ran: boolean;
  /** Échéance dépassée mais sauvegarde impossible pour l'instant (point en marche) : affichée « en retard ». */
  overdue: boolean;
  /** Message du dernier échec en date, s'il y en a un. */
  error: string | null;
}

/**
 * Tick de la sauvegarde planifiée du point (lot L6-c, §G de K ; appelé par `backup-schedule.ts`, et par les essais).
 * Agit seulement sur le point de l'espace **actuellement ouvert** (la ligne `hosting_local_point` vit dans la base de
 * l'espace) : un point d'un autre espace, même encore en marche, attend la réouverture de son espace — jamais de
 * rattrapage hors application ouverte, jamais de tâche planifiée du système.
 *
 * - échéance dépassée **et** point arrêté : archive écrite dans `sauvegardes-du-point/` à côté du dossier du point
 *   (archive roulante unique, réécrite en entier puis renommée) ; échéance suivante dans `HOSTING_BACKUP_EVERY_MS` ;
 * - échéance dépassée **et** point en marche : report — jamais d'arrêt automatique du point (cela couperait la
 *   synchronisation de l'équipe ; décision produit du dossier L6) ; l'échéance reste dépassée, affichée « en retard » ;
 * - échec : message gardé dans `backup_last_error`, nouvelle tentative espacée de `HOSTING_BACKUP_RETRY_MS`, échéance
 *   inchangée (« en retard » jusqu'à une sauvegarde réussie).
 */
export async function hostingBackupTick(app: BackendApp): Promise<HostingBackupTickResult> {
  const session = app.currentSession;
  if (!session || session.isClosed) return { ran: false, overdue: false, error: null };
  let row: PointRow | null;
  try {
    row = session.db.get<PointRow>('SELECT * FROM hosting_local_point LIMIT 1') ?? null;
  } catch {
    return { ran: false, overdue: false, error: null };
  }
  if (!row) return { ran: false, overdue: false, error: null };
  const now = session.clockNow();
  const dueAt = row.backup_due_at ?? isoPlus(row.created_at, HOSTING_BACKUP_EVERY_MS);
  if (dueAt > now) return { ran: false, overdue: false, error: null };
  if (processes.get(row.id)?.proc.running || liveLockOf(row)) return { ran: false, overdue: true, error: null };
  // Échec récent : nouvelle tentative espacée, l'échéance reste dépassée.
  if (row.backup_last_error && row.backup_attempt_at && isoPlus(row.backup_attempt_at, HOSTING_BACKUP_RETRY_MS) > now) {
    return { ran: false, overdue: true, error: row.backup_last_error };
  }
  if (scheduledBackupRunning) return { ran: false, overdue: true, error: null };
  scheduledBackupRunning = true;
  try {
    session.db.run('UPDATE hosting_local_point SET backup_attempt_at = ? WHERE id = ?', now, row.id);
    const destination = scheduledBackupPath(row);
    mkdirSync(dirname(destination), { recursive: true });
    // `sauvegardes-du-point/` est voisin du dossier du point (hors de lui) : durci à part (CH-102).
    aclHardenPointDir(session, dirname(destination));
    const archive = await backupPointDirectory(row.directory, destination, { overwrite: true });
    session.db.run(
      'UPDATE hosting_local_point SET backup_last_at = ?, backup_last_path = ?, backup_last_sha256 = ?, backup_last_error = NULL, backup_due_at = ? WHERE id = ?',
      now, destination, archive.sha256, isoPlus(now, HOSTING_BACKUP_EVERY_MS), row.id,
    );
    return { ran: true, overdue: false, error: null };
  } catch (e) {
    const message = clean(e instanceof Error ? e.message : String(e));
    try {
      session.db.run('UPDATE hosting_local_point SET backup_last_error = ? WHERE id = ?', message, row.id);
    } catch {
      // Espace fermé entre-temps : l'échec sera redit à la prochaine ouverture.
    }
    return { ran: false, overdue: true, error: message };
  } finally {
    scheduledBackupRunning = false;
  }
}
