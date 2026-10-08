/**
 * Contenus partagés hors du journal, côté poste (lot K-14, `docs/CONTRACTS.md` §9.1 points 4 à 6, §9.3 point 2) :
 * lecture générique de `sharedContent` de tous les modules.
 * - **Dépôt** : lignes `published` de la table des contenus **dont le partage est `active`**, condition lue dans la même
 *   lecture que la ligne (règle 2 de MC34, MC35-KR-5 : un contenu arrêté ou purgé n'est jamais redéposé) ; présence au
 *   point contrôlée par `HEAD` à chaque cycle, dépôt (`PUT`) si absent (chemin (4) de K14-10 : seul « canal » vers
 *   l'origine) ; état du dépôt tenu par K hors de la table du module (`sync_content_deposits`).
 * - **Réception** : copie `received` attendue pour le titulaire confirmé du jeton, pour chaque partage `active` d'un
 *   projet qu'il lit d'après l'état d'accès répliqué ; contenu reçu (`GET`), empreinte et taille vérifiées.
 * - **État des copies** : d'abord la ligne répliquée (K14-1) — partage arrêté ou accord retiré : copie gardée et
 *   signalée ; purgé ou retiré : copie supprimée —, puis `HEAD` par copie détenue ; jeton refusé : copies masquées et
 *   arrêt des `HEAD` du cycle.
 * Écrivain unique des lignes `received` (K14-7) ; les lignes `published` ne sont jamais modifiées ici.
 */
import { createHash } from 'node:crypto';
import { SHARED_CONTENT_STATE_EFFECTS, SHARED_CONTENT_STATES, type SharedContentState } from '../../../core/contracts/capture';
import { CONTENT_GONE_STATUS, CONTENT_ROUTE_PREFIX, contentKeySchema, POS_ERROR_HEADER, SHARED_CONTENT_MAX_BYTES } from '../../../core/sync';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, SharedContentDeclaration } from '../types';

/**
 * Réception branchée dans le cycle de synchronisation : oui (réponse K-20, option (a), choix réversible de la
 * coordination) ; un lecteur du projet, compte choisi et titulaire confirmé du jeton, reçoit sa copie.
 */
export const CONTENT_RECEPTION_IN_CYCLE = true;

/** Intervalle du contrôle de présence d'un partage déjà accepté (revue MC37-KF-10 ; choix réversible de K). */
export const PRESENCE_CHECK_MS = 60 * 60 * 1000;

/** Délai après lequel une copie jamais reçue (`pending`) est annoncée (chemin (4) de K14-10 ; choix réversible de K). */
export const PENDING_NOTICE_MS = 24 * 60 * 60 * 1000;

export const NOTICES = {
  pending: 'Contenu jamais déposé au point : en attente du poste qui l’a partagé (nouvel essai à chaque synchronisation).',
  absent: 'Contenu absent du point (point recréé ou contenu perdu) : copie gardée ; le poste qui l’a partagé le déposera de nouveau.',
  stopped: 'Partage arrêté : copie gardée sur ce poste, plus servie par le point.',
  consent_withdrawn: 'Accord retiré : copie gardée sur ce poste ; sa suppression est proposée à l’auteur.',
  masked: 'Jeton de ce poste refusé par le point : copie masquée jusqu’à un jeton valable.',
} as const;

const SQL_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
function q(name: string): string {
  if (!SQL_NAME.test(name)) throw new Error(`Nom SQL de déclaration refusé : « ${name} ».`);
  return `"${name}"`;
}

export interface ContentResponse {
  status: number;
  headers: { get(name: string): string | null };
  body: Uint8Array;
}

/** Requête au point pour un contenu (transport épinglé ou non choisi par le service) ; erreur de transport : rejet. */
export type ContentRequest = (method: 'GET' | 'HEAD' | 'PUT', sha256: string, projectId: string, body?: Uint8Array) => Promise<ContentResponse>;

export interface ContentCycle {
  /**
   * Partages dont le contenu publié n'est pas (encore) au point pour une raison passagère : la publication attend.
   * Limite écrite (revue MC38-K37-4) : après un refus **définitif** du dépôt (contenu local absent ou altéré, `413`,
   * `400` codé, `403 no_*`), la publication part sans son contenu ; le point la refuse si le droit d'écriture manque,
   * sinon le partage est accepté sans contenu (copies en attente, annoncées après le délai).
   */
  notDeposited: Set<string>;
  /** Dépôt à refaire après l'envoi des opérations qui précèdent (projet encore inconnu du point). */
  retryAfterPush: boolean;
  deposited: number;
  /** Partages dont le dépôt a été refusé définitivement pendant ce cycle (comptés une fois). */
  depositRefused: Set<string>;
  received: number;
  removed: number;
  /** Jeton refusé pendant le cycle : `HEAD` arrêtés, copies masquées. */
  tokenRefused: boolean;
}

function declarations(modules: readonly BackendModule[]): SharedContentDeclaration[] {
  return modules.flatMap((m) => (m.replication?.sharedContent ? [m.replication.sharedContent] : []));
}

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const refused = (status: number) => status === 401 || status === 403;
const goneCode = (r: ContentResponse) => (r.status === CONTENT_GONE_STATUS ? r.headers.get(POS_ERROR_HEADER) : null);

export class ContentFlows {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly modules: readonly BackendModule[],
    private readonly request: ContentRequest,
    /** Le compte lit-il le projet d'après l'état d'accès répliqué de ce poste ? */
    private readonly reads: (accountId: string, projectId: string) => Promise<boolean>,
    private readonly clock: () => number = () => Date.now(),
  ) {}

  /**
   * Dépôt des contenus publiés par ce poste (avant l'envoi des opérations), sous le **titulaire du coffre** seulement
   * (`holder`, revue MC37-KD-3 : rien si inconnu). Seules les lignes `published` de ce titulaire, d'un partage `active`
   * de même empreinte et de même projet, sont lues (jointure complète, une seule requête, MC35-KR-5, MC37-KD-11).
   * Présence au point contrôlée par `HEAD` ; dépôt si `404`. Un `410` ne mène à un dépôt que pour un partage dont la
   * publication n'est **pas encore acceptée** par le point (`unsent` : nouveau partage d'un texte déjà retiré) ; sinon
   * l'arrêt ou la purge viennent d'ailleurs et ne sont jamais défaits (revue MC37-KD-1). Refus définitif (`no_*`,
   * `413`, empreinte, contenu local absent ou altéré) : présenté, la publication n'attend pas (MC37-KD-2) ; `404
   * unknown_project` : refait après l'envoi des opérations qui précèdent (projet créé hors ligne) ; `429`, `5xx`,
   * transport : nouvel essai (MC37-KD-9). Présence d'un partage déjà accepté contrôlée au plus une fois par heure
   * (MC37-KF-10).
   */
  async deposit(cycle: ContentCycle, opts: { holder: string | null; unsent: ReadonlySet<string>; refused?: ReadonlySet<string>; only?: ReadonlySet<string> }): Promise<void> {
    if (!opts.holder) return;
    const live = new Set<string>();
    for (const d of declarations(this.modules)) {
      const rows = this.s.db.all<{ share_id: string; project_id: string; sha256: string; content: Uint8Array | null }>(
        `SELECT c.share_id, c.project_id, c.sha256, c.content FROM ${q(d.contentTable)} c
           JOIN ${q(d.sharesTable)} s ON s.id = c.share_id AND s.sha256 = c.sha256 AND s.project_id = c.project_id
          WHERE c.direction = 'published' AND c.account_id = ? AND s.state = 'active' ORDER BY c.share_id`,
        opts.holder,
      );
      for (const r of rows) {
        live.add(r.share_id);
        if (opts.only && !opts.only.has(r.share_id)) continue;
        // Publication refusée par le point : plus aucun dépôt (le texte ne retransite pas, revue MC38-K37-3).
        if (opts.refused?.has(r.share_id)) continue;
        const pending = opts.unsent.has(r.share_id);
        const hold = () => pending && cycle.notDeposited.add(r.share_id);
        if (cycle.tokenRefused) {
          hold();
          continue;
        }
        if (!pending && this.recentlyPresent(r.share_id)) continue;
        if (!contentKeySchema.safeParse(r.sha256).success) {
          this.noteDeposit(r.share_id, 'refused', 'Empreinte du contenu publié illisible sur ce poste : dépôt impossible.');
          cycle.depositRefused.add(r.share_id);
          continue;
        }
        try {
          const head = await this.request('HEAD', r.sha256, r.project_id);
          if (head.status === 200) {
            this.noteDeposit(r.share_id, 'present', null);
            continue;
          }
          if (refused(head.status)) {
            cycle.tokenRefused = true;
            hold();
            continue;
          }
          // `410` d'un partage déjà accepté : retiré ailleurs (arrêt, purge, retrait) ; jamais redéposé (MC37-KD-1).
          if (head.status === CONTENT_GONE_STATUS && !pending) continue;
          if (head.status !== 404 && head.status !== CONTENT_GONE_STATUS) {
            this.noteDeposit(r.share_id, 'retry', `Point indisponible (HTTP ${head.status}) : nouvel essai.`);
            hold();
            continue;
          }
          if (!r.content || r.content.length > SHARED_CONTENT_MAX_BYTES || sha(r.content) !== r.sha256) {
            this.noteDeposit(r.share_id, 'refused', 'Contenu publié absent ou altéré sur ce poste : dépôt impossible.');
            cycle.depositRefused.add(r.share_id);
            continue;
          }
          const put = await this.request('PUT', r.sha256, r.project_id, r.content);
          const code = put.headers.get(POS_ERROR_HEADER) ?? '';
          if (put.status === 200) {
            this.noteDeposit(r.share_id, 'present', null);
            cycle.deposited += 1;
          } else if (put.status === 404 && code === 'unknown_project') {
            this.noteDeposit(r.share_id, 'retry', 'Projet pas encore connu du point : dépôt refait après l’envoi des opérations qui précèdent.');
            hold();
            cycle.retryAfterPush = true;
          } else if ((put.status === 403 && code.startsWith('no_')) || put.status === 413 || (put.status === 400 && code !== '')) {
            this.noteDeposit(r.share_id, 'refused', messageOf(put) ?? `Dépôt refusé par le point (HTTP ${put.status}).`);
            cycle.depositRefused.add(r.share_id);
          } else if (refused(put.status)) {
            cycle.tokenRefused = true;
            hold();
          } else {
            this.noteDeposit(r.share_id, 'retry', messageOf(put) ?? `Point indisponible (HTTP ${put.status}) : nouvel essai.`);
            hold();
          }
        } catch (e) {
          this.noteDeposit(r.share_id, 'retry', e instanceof Error ? e.message : 'Point injoignable.');
          hold();
        }
      }
    }
    // Lignes devenues sans objet (partage arrêté, ligne publiée retirée) : retirées (MC37-KD-11).
    if (opts.only) return;
    this.s.tx(() => {
      for (const r of this.s.db.all<{ share_id: string }>('SELECT share_id FROM sync_content_deposits')) {
        if (!live.has(r.share_id)) this.s.db.run('DELETE FROM sync_content_deposits WHERE share_id = ?', r.share_id);
      }
    });
  }

  /** Présence au point vérifiée il y a moins d'une heure (contrôle espacé d'un partage déjà accepté, MC37-KF-10). */
  private recentlyPresent(shareId: string): boolean {
    const r = this.s.db.get<{ state: string; tried_at: string }>('SELECT state, tried_at FROM sync_content_deposits WHERE share_id = ?', shareId);
    return !!r && r.state === 'present' && this.clock() - Date.parse(r.tried_at) < PRESENCE_CHECK_MS;
  }

  private noteDeposit(shareId: string, state: 'present' | 'refused' | 'retry', error: string | null): void {
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO sync_content_deposits (share_id, state, error, tried_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (share_id) DO UPDATE SET state = excluded.state, error = excluded.error, tried_at = excluded.tried_at`,
        shareId,
        state,
        error,
        new Date(this.clock()).toISOString(),
      ),
    );
  }

  /**
   * Réception et état des copies. L'état d'après la ligne répliquée vaut pour **toutes** les copies reçues, quel que
   * soit leur compte, même sans titulaire confirmé (décision locale ; revue MC37-KD-5). La réception et les contrôles au
   * point ne se font que si le compte choisi est le titulaire confirmé du jeton (`holder === chosen`) : jamais une
   * décision prise sur les droits d'un autre compte (MC37-KD-4).
   */
  async receive(holder: string | null, chosen: string | null, cycle: ContentCycle): Promise<void> {
    for (const d of declarations(this.modules)) {
      // 1. Ligne répliquée d'abord (K14-1) : copies d'un partage qui n'est plus actif.
      for (const c of this.s.db.all<{ share_id: string; account_id: string; state: string; line: string | null; held: number }>(
        `SELECT c.share_id, c.account_id, c.state, s.state AS line, c.content IS NOT NULL AS held FROM ${q(d.contentTable)} c
           LEFT JOIN ${q(d.sharesTable)} s ON s.id = c.share_id
          WHERE c.direction = 'received'`,
      )) {
        if (c.line === 'active') continue;
        if (c.line === null) {
          // Partage absent de la copie (projet perdu au réalignement, ou écart plus ancien — L2-f, arbitrage 4) :
          // la copie orpheline est retirée, jamais gardée — sa ligne reçue et son suivi sont supprimés.
          this.s.tx(() => {
            this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE share_id = ? AND direction = 'received' AND account_id = ?`, c.share_id, c.account_id);
            this.s.db.run('DELETE FROM sync_content_copies WHERE share_id = ? AND account_id = ?', c.share_id, c.account_id);
          });
          cycle.removed += 1;
          continue;
        }
        const effect = SHARED_CONTENT_STATE_EFFECTS[(SHARED_CONTENT_STATES as readonly string[]).includes(c.line) ? (c.line as SharedContentState) : 'purged'];
        // Copie jamais reçue (sans contenu) d'un partage qui n'est plus actif : rien à garder (MC37-KD-8).
        if (effect.copies === 'deleted' || !c.held) {
          this.s.tx(() => {
            this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE share_id = ? AND direction = 'received' AND account_id = ?`, c.share_id, c.account_id);
            this.s.db.run('DELETE FROM sync_content_copies WHERE share_id = ? AND account_id = ?', c.share_id, c.account_id);
          });
          cycle.removed += 1;
        } else if (effect.copyState && c.state !== effect.copyState) {
          this.setCopy(d, c.share_id, c.account_id, { state: effect.copyState, notice: NOTICES[effect.copyState as 'stopped' | 'consent_withdrawn'] ?? null });
        }
      }
      if (!holder || holder !== chosen) continue;
      // 2. Copies attendues : partages actifs d'un projet lu par le titulaire, publiés ailleurs. Jamais un partage créé
      // par une publication locale refusée au point (revue MC44-M-4 (a), choix R-42) : ce poste ne reçoit pas de copie
      // de sa propre publication refusée, même après le retrait de sa ligne `published`. Sous-requête **non corrélée**,
      // évaluée une fois par cycle (revue MC45-K-1 : la forme corrélée coûtait candidats × opérations refusées).
      for (const s of this.s.db.all<{ id: string; project_id: string; kind: string; sha256: string; size: number }>(
        `SELECT s.id, s.project_id, s.kind, s.sha256, s.size FROM ${q(d.sharesTable)} s
          WHERE s.state = 'active'
            AND NOT EXISTS (SELECT 1 FROM ${q(d.contentTable)} c WHERE c.share_id = s.id AND c.direction = 'published')
            AND NOT EXISTS (SELECT 1 FROM ${q(d.contentTable)} c WHERE c.share_id = s.id AND c.direction = 'received' AND c.account_id = ?)
            AND s.id NOT IN (
              SELECT j.value FROM sync_ops o, json_each(o.created_ids) j
               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL
            )`,
        holder,
        JSON.stringify(d.methods.publish),
      )) {
        if (!(await this.reads(holder, s.project_id))) continue;
        this.s.tx(() =>
          this.s.db.run(
            `INSERT INTO ${q(d.contentTable)} (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice)
             VALUES (?, 'received', ?, ?, ?, ?, ?, NULL, 'pending', NULL, NULL)`,
            s.id,
            holder,
            s.project_id,
            s.kind,
            s.sha256,
            s.size,
          ),
        );
        this.firstSeen(s.id, holder);
      }
      // 3. Copies d'un partage actif : réception (`pending`) ou contrôle (`held`, `masked`) au point.
      for (const c of this.s.db.all<{ share_id: string; project_id: string; sha256: string; size: number; state: string; notice: string | null }>(
        `SELECT c.share_id, c.project_id, c.sha256, c.size, c.state, c.notice FROM ${q(d.contentTable)} c JOIN ${q(d.sharesTable)} s ON s.id = c.share_id
          WHERE c.direction = 'received' AND c.account_id = ? AND s.state = 'active' AND c.state IN ('pending', 'held', 'masked') ORDER BY c.share_id`,
        holder,
      )) {
        if (cycle.tokenRefused) {
          if (c.state === 'held') this.setCopy(d, c.share_id, holder, { state: 'masked', notice: NOTICES.masked });
          continue;
        }
        // Empreinte de la ligne répliquée contrôlée avant d'entrer dans l'adresse (revue MC37-KD-12).
        if (!contentKeySchema.safeParse(c.sha256).success) continue;
        let res: ContentResponse;
        try {
          res = await this.request(c.state === 'pending' ? 'GET' : 'HEAD', c.sha256, c.project_id);
        } catch {
          continue; // Point injoignable : nouvel essai au cycle suivant, rien ne change.
        }
        if (refused(res.status)) {
          cycle.tokenRefused = true;
          if (c.state === 'held') this.setCopy(d, c.share_id, holder, { state: 'masked', notice: NOTICES.masked });
          continue;
        }
        // `410` : le point confirme un retrait que la ligne répliquée de ce poste ne dit pas encore ; elle décidera de
        // l'effet à sa réception (K14-1). Rien ne change ici.
        if (goneCode(res)) continue;
        if (res.status === 404) {
          if (c.state === 'pending') {
            const announce = this.clock() - this.firstSeen(c.share_id, holder) >= PENDING_NOTICE_MS;
            if (announce && c.notice !== NOTICES.pending) this.setCopy(d, c.share_id, holder, { state: 'pending', notice: NOTICES.pending });
            continue;
          }
          // Copie détenue : retirée seulement si le compte ne lit plus le projet ; sinon « contenu absent du point ».
          if (!(await this.reads(holder, c.project_id))) {
            this.s.tx(() => {
              this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE share_id = ? AND direction = 'received' AND account_id = ?`, c.share_id, holder);
              this.s.db.run('DELETE FROM sync_content_copies WHERE share_id = ? AND account_id = ?', c.share_id, holder);
            });
            cycle.removed += 1;
          } else if (c.notice !== NOTICES.absent) this.setCopy(d, c.share_id, holder, { state: c.state === 'masked' ? 'held' : c.state, notice: NOTICES.absent });
          continue;
        }
        if (res.status !== 200) continue;
        if (c.state === 'pending') {
          if (res.body.length !== c.size || sha(res.body) !== c.sha256) continue; // contenu non conforme : jamais gardé
          this.setCopy(d, c.share_id, holder, { state: 'held', notice: null, content: res.body, receivedAt: new Date(this.clock()).toISOString() });
          cycle.received += 1;
        } else if (c.state === 'masked' || c.notice) this.setCopy(d, c.share_id, holder, { state: 'held', notice: null });
      }
    }
  }

  /** Jeton refusé (revue MC38-K37-5) : copies détenues masquées, contenu gardé, jamais montré. Rend leur nombre. */
  maskHeld(): number {
    let n = 0;
    this.s.tx(() => {
      for (const d of declarations(this.modules)) {
        n += this.s.db.run(`UPDATE ${q(d.contentTable)} SET state = 'masked', notice = ? WHERE direction = 'received' AND state = 'held'`, NOTICES.masked).changes;
      }
    });
    return n;
  }

  /** Sortie de l'équipe (chemin (3) de K14-10) : toutes les copies reçues retirées du poste. Rend leur nombre. */
  removeReceived(): number {
    let n = 0;
    this.s.tx(() => {
      for (const d of declarations(this.modules)) n += this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE direction = 'received'`).changes;
      this.s.db.run('DELETE FROM sync_content_copies');
    });
    return n;
  }

  private setCopy(d: SharedContentDeclaration, shareId: string, account: string, v: { state: string; notice: string | null; content?: Uint8Array; receivedAt?: string }): void {
    this.s.tx(() =>
      v.content
        ? this.s.db.run(
            `UPDATE ${q(d.contentTable)} SET state = ?, notice = ?, content = ?, received_at = ? WHERE share_id = ? AND direction = 'received' AND account_id = ?`,
            v.state,
            v.notice,
            v.content,
            v.receivedAt ?? null,
            shareId,
            account,
          )
        : this.s.db.run(`UPDATE ${q(d.contentTable)} SET state = ?, notice = ? WHERE share_id = ? AND direction = 'received' AND account_id = ?`, v.state, v.notice, shareId, account),
    );
  }

  /** Première fois qu'une copie a été attendue (heure gardée par K, hors de la table du module). */
  private firstSeen(shareId: string, account: string): number {
    const now = new Date(this.clock()).toISOString();
    this.s.tx(() => this.s.db.run('INSERT INTO sync_content_copies (share_id, account_id, first_seen_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', shareId, account, now));
    return Date.parse(this.s.db.get<{ at: string }>('SELECT first_seen_at AS at FROM sync_content_copies WHERE share_id = ? AND account_id = ?', shareId, account)!.at);
  }
}

function messageOf(r: ContentResponse): string | null {
  try {
    const j = JSON.parse(new TextDecoder().decode(r.body)) as { message?: unknown };
    return typeof j.message === 'string' ? j.message : null;
  } catch {
    return null;
  }
}

/** Chemin d'un contenu au point. */
export function contentPath(sha256: string, projectId: string): string {
  return `${CONTENT_ROUTE_PREFIX}${sha256}?projectId=${encodeURIComponent(projectId)}`;
}
