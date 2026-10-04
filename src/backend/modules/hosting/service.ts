/**
 * Service du module « hosting » (chantier O, UC-42, lot C6) : point de synchronisation lancé sur ce poste.
 * Le point est le processus du chantier K (lu seulement), lancé par l'entrée empaquetée de O (`point-admin/launcher.ts`).
 * Choix réversibles (ADR-O1 à O4 de la fiche) : jeton d'amorçage dans le coffre du poste, rendu une seule fois ; état
 * dans une table propre au poste ; un point par espace et par poste.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import type { HostingBootstrapResult, HostingLocalPoint, HostingLocalState, HostingLocalStatus, HostingPointArchive } from '../../../core/contracts/api/hosting';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { LOCAL_TESTED_LABEL } from '../../../core/providers/status';
import { assertPointStopped, backupPointDirectory, restorePointDirectory } from '../../point-admin/archive';
import { heldPointLock, POINT_LOCK, POINT_STOP, requestPointStop } from '../../point-admin/lock';
import { isWithinDirectory, refuseInsideDirectory } from '../../util/paths';
import { checkCertificatePair } from '../../point-admin/certificate';
import { defaultPointEntry, LocalPointProcess } from '../../point-admin/process';
import type { ModuleContext } from '../types';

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

/** Chemins réels, liens symboliques résolus (règle commune EC-32 ; revue MC10-O-2). */
const inside = (parent: string, child: string) => isWithinDirectory(parent, child);
/**
 * Ancien emplacement de l'état initial dans le dossier du point (versions intégrées jusqu'à `a951ff8`) : toléré à la
 * reprise d'un dossier, jamais relu ni sauvegardé (MC11-O-1).
 */
const LEGACY_INITIAL_ARCHIVE = 'etat-initial.posbackup';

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
    } catch {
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

  status(): HostingLocalStatus {
    this.ctx.requireSession();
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
      status: 'simulated',
      statusLabel: `${LOCAL_TESTED_LABEL} ; Windows et installation chez un exploitant : non vérifiés`,
    };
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

    const host = (p.host ?? '127.0.0.1').trim();
    const loopback = LOOPBACK.has(host);
    if (!!p.certificatePath !== !!p.keyPath) throw new PosError('VALIDATION', 'Le certificat et sa clé vont ensemble.');
    if (!loopback && !p.certificatePath) throw new PosError('VALIDATION', 'Hors de ce poste, le point exige un certificat et sa clé (HTTPS) : le jeton ne circule jamais en clair.');
    const sha = p.certificatePath && p.keyPath ? checkCertificatePair(p.certificatePath, p.keyPath) : null;

    // Dossier : vide ou absent (nouveau point), ou dossier d'un point existant de cet espace (repris tel quel).
    let existing = false;
    if (existsSync(directory)) {
      if (!statSync(directory).isDirectory()) throw new PosError('VALIDATION', 'Le chemin du point n’est pas un dossier.');
      const entries = readdirSync(directory).filter((e) => e !== POINT_LOCK && e !== POINT_STOP);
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
      } else if (entries.some((e) => e !== 'reglages' && e !== 'jetons-des-comptes.json' && e !== LEGACY_INITIAL_ARCHIVE)) {
        throw new PosError('VALIDATION', 'Le dossier du point doit être vide, absent, ou le dossier d’un point existant.');
      }
    }

    const id = newId();
    const token = newToken();
    this.keepToken(id, token);
    session.db.run(
      `INSERT INTO hosting_local_point (id, directory, host, port, tls, certificate_path, key_path, certificate_sha256, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, directory, host, p.port ?? 0, sha ? 1 : 0, p.certificatePath ?? null, p.keyPath ?? null, sha, session.now(), session.actor.name,
    );
    try {
      let archive: string | undefined;
      if (!existing) {
        mkdirSync(directory, { recursive: true });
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
    const lock = heldPointLock(row.directory);
    return lock && deadNonces.get(row.id) === lock.nonce ? null : lock;
  }

  /** Archive de l'état initial de ce point, dans les réglages de ce poste (propre au poste). */
  private initialArchivePath(pointId: string): string {
    return join(this.ctx.app.opts.settingsDir, 'hosting', `etat-initial-${pointId}.posbackup`);
  }

  private async launch(row: PointRow, token: string, archive?: string): Promise<void> {
    const entry = defaultPointEntry();
    if (!entry) throw new PosError('UNSUPPORTED', 'Entrée du point absente de cette installation.');
    const proc = new LocalPointProcess();
    const running: Running = { proc, startedAt: new Date().toISOString(), state: 'starting' };
    processes.set(row.id, running);
    lastErrors.delete(row.id);
    proc.onUnexpectedExit = (e) => {
      if (running.nonce) deadNonces.set(row.id, running.nonce);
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
      running.nonce = heldPointLock(row.directory)?.nonce;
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
    this.ctx.requireSession();
    this.requireAvailable();
    const row = this.requireRow();
    const r = processes.get(row.id);
    if (r?.proc.running || heldPointLock(row.directory)) throw new PosError('CONFLICT', 'Le point est déjà en marche.');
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
    return restorePointDirectory(p.path, p.directory);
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
