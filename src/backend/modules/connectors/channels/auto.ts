/**
 * Avis automatiques d'un canal (D-1350) : accord donné d'avance, puis envois groupés, application ouverte.
 *
 * - **Coupés d'office.** L'accord vaut pour un canal, une adresse, des types et des changements nommés, vus avec un exemple. Une adresse
 *   remplacée, un canal retiré ou un Espace de travail changé de dossier le font tomber.
 * - **Jamais deux fois.** Ce qui va partir est marqué comme dit avant l'envoi, et repris seulement si l'outil n'a rien publié. Une issue
 *   inconnue n'est pas rejouée, sauf un service indisponible, trois fois au plus ; ce qui reste sans réponse sûre est compté et dit (D-1488).
 * - **Jamais depuis une copie.** Un jeton, au coffre avec l'adresse et en base, change à chaque message : une sauvegarde restaurée, une copie
 *   de l'espace ou une adresse changée ailleurs ne l'a plus, et les avis s'arrêtent.
 * - Outil injoignable : nouvel essai de plus en plus espacé. Refus de l'outil : les avis s'arrêtent et la personne est prévenue.
 */
import { autoExample, autoInformation, autoMerge, autoMessage, autoNotice, type AutoNotice, type AutoSpec } from '../../../../core/connectors/channels/auto';
import { renderChannelMessage } from '../../../../core/connectors/channels/render';
import { CHANNEL_TOOL_LABELS, type ChannelTool } from '../../../../core/connectors/channels/tools';
import type { ChannelAutoPreview, ChannelSummary } from '../../../../core/contracts/api/connectors-canaux';
import type { Item } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import { toIsoDate } from '../../../../core/domain/dates';
import { newId } from '../../../../core/domain/ids';
import { findType } from '../../../../core/domain/method-model';
import { isVaultLockedError } from '../../../app/secrets';
import { checksumOf } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import { noteFailure, noteOk } from '../health/store';
import { LIVE_PROJECT } from '../trashed';
import { autoPlace, autoRow, dropWaiting, ELSEWHERE, gesturesOf, noteUnsure, revokeAuto, specOf, type AutoRow, type WaitingRow } from './auto-store';
import { postToChannel, type PostOutcome } from './post';
import { NO_ADDRESS, type ChannelRow, type ChannelService } from './service';

const MINUTE_MS = 60_000;
/** Un message part quand plus rien ne change depuis `quiet`, au plus tard `atMost` après le premier geste. `retry` : attente après chaque échec. */
export const AUTO_TIMES = { firstMs: 20_000, tickMs: 20_000, quietMs: 2 * MINUTE_MS, atMostMs: 10 * MINUTE_MS, retryMs: [5, 15, 30, 60].map((m) => m * MINUTE_MS) };
/** Attente d'une fin de lot avant d'écrire la trace. */
const BATCH_WAIT_MS = 50;
/** Éléments d'un même message, au plus ; les suivants partent au message d'après. */
const perMessage = (tool: ChannelTool) => (tool === 'webhook' ? 100 : 20);
/** Messages envoyés à la suite par « Envoyer maintenant ». */
const AT_ONCE_MAX = 25;

/** Ce qui part : les lignes prises, et ce qu'elles disaient avant. */
interface Batch {
  row: ChannelRow;
  auto: AutoRow;
  url: string;
  body: string;
  taken: WaitingRow[];
}

export class ChannelAutoService {
  private readonly sending = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly channels: ChannelService,
  ) {}

  private definition(r: ChannelRow) {
    return this.s.projects.methodOf(this.s.projects.get(r.project_id));
  }

  /** Aperçu ; l'empreinte lie l'accord au canal, à son adresse (révision), au réglage et à l'exemple montré. */
  preview(p: { id: string; spec: AutoSpec }): ChannelAutoPreview {
    const r = this.channels.sendable(p.id);
    const to = this.channels.address(r);
    if (!to) throw new PosError('VALIDATION', NO_ADDRESS);
    const def = this.definition(r);
    if (p.spec.types.some((t) => !findType(def, t))) throw new PosError('VALIDATION', 'Un des types choisis n’existe plus dans ce projet : rouvrez ce réglage.');
    const today = toIsoDate(new Date(this.s.clockNow()));
    const notices = autoExample(def, p.spec, today);
    if (notices.length === 0) throw new PosError('VALIDATION', 'Aucun des types choisis n’a ces informations : choisissez un autre changement.');
    const rendered = renderChannelMessage(r.tool, autoMessage({ projectName: this.s.projects.get(r.project_id).name, today, notices }))!;
    const information = autoInformation(p.spec.events);
    const fingerprint = checksumOf({ kind: 'channel-auto', channel: [r.id, Number(r.rev)], host: to.host, spec: { types: [...p.spec.types].sort(), events: [...p.spec.events].sort() }, information });
    return { channelId: r.id, label: r.label, tool: r.tool, host: to.host, information, readable: rendered.readable, body: rendered.body, fingerprint };
  }

  start(p: { id: string; spec: AutoSpec; fingerprint: string; consent: true }): ChannelSummary {
    const shown = this.preview(p);
    if (shown.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'Le canal ou le réglage a changé depuis l’exemple : revoyez l’exemple. Rien n’a été activé.');
    const r = this.channels.active(p.id);
    const token = newId();
    // Coffre d'abord : si l'écriture en base échoue, l'accord d'avant tombe aussi.
    this.channels.setAutoToken(r, token);
    this.s.tx(() => {
      // Ce qui attendait relevait de l'accord d'avant.
      revokeAuto(this.s, r.id, null);
      const now = this.s.now();
      const { id, name } = this.s.actor;
      this.s.db.run(
        `INSERT INTO connector_channel_autos (channel_id, project_id, spec, active, since, owner_id, owner_name, place, token) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)
         ON CONFLICT (channel_id) DO UPDATE SET spec = excluded.spec, active = 1, since = excluded.since, owner_id = excluded.owner_id, owner_name = excluded.owner_name, place = excluded.place, token = excluded.token, stopped = NULL`,
        r.id, r.project_id, JSON.stringify(p.spec), now, id, name, autoPlace(this.s), token,
      );
      this.channels.record(r, 'auto_started', `Avis automatiques activés vers le canal « ${r.label} » (${CHANNEL_TOOL_LABELS[r.tool]}) : ${shown.information.join(', ')}`, { spec: p.spec });
    });
    return this.channels.toSummary(r);
  }

  stop(p: { id: string }): ChannelSummary {
    const r = this.channels.active(p.id);
    this.s.tx(() => {
      if (revokeAuto(this.s, r.id, null)) this.channels.record(r, 'auto_stopped', `Avis automatiques du canal « ${r.label} » arrêtés`);
      else this.changed(r);
    });
    try {
      this.channels.setAutoToken(r, null);
    } catch {
      /* coffre verrouillé ou adresse absente : la base suffit à ne plus rien envoyer */
    }
    return this.channels.toSummary(r);
  }

  async flush(p: { id: string }): Promise<ChannelSummary> {
    const r = this.channels.sendable(p.id);
    const auto = autoRow(this.s, r.id);
    if (!this.usable(auto)) throw new PosError('VALIDATION', 'Les avis automatiques de ce canal ne sont pas en marche pour vous. Rien n’a été envoyé.');
    if (!this.channels.address(r)) throw new PosError('VALIDATION', NO_ADDRESS);
    for (let i = 0; i < AT_ONCE_MAX; i++) {
      const result = await this.sendOne(r.id, true);
      if (result && result.outcome !== 'sent') throw new PosError('CONFLICT', result.error);
      if (!result || this.s.isClosed) break;
    }
    return this.channels.toSummary(this.channels.active(r.id));
  }

  /** Un passage : chaque canal dont les changements ont assez attendu reçoit un message. */
  async runDue(): Promise<void> {
    const autos = this.s.db.all<AutoRow>(`SELECT * FROM connector_channel_autos WHERE active = 1 AND ${LIVE_PROJECT} AND channel_id IN (SELECT channel_id FROM connector_channel_waiting) ORDER BY channel_id`);
    for (const auto of autos) {
      if (this.s.isClosed) return;
      try {
        await this.sendOne(auto.channel_id, false);
      } catch (e) {
        // Un canal en défaut ne retient pas les autres.
        if (!this.s.isClosed && !isVaultLockedError(e)) console.error('[connectors] avis automatiques', e instanceof Error ? e.message : e);
      }
    }
  }

  private usable(auto: AutoRow | undefined): auto is AutoRow {
    return !!auto?.active && auto.owner_id === this.s.actor.id && auto.place === autoPlace(this.s);
  }

  private due(auto: AutoRow, waiting: readonly WaitingRow[]): boolean {
    const now = Date.parse(this.s.clockNow());
    // Horloge reculée : une date à venir ne retient rien plus longtemps que prévu.
    const age = (iso: string) => Math.abs(now - Date.parse(iso));
    if (auto.retry_at && now < Date.parse(auto.retry_at) && Date.parse(auto.retry_at) - now <= Math.max(...AUTO_TIMES.retryMs)) return false;
    return Math.min(...waiting.map((w) => age(w.last_at))) >= AUTO_TIMES.quietMs || Math.max(...waiting.map((w) => age(w.first_at))) >= AUTO_TIMES.atMostMs;
  }

  private itemOf(id: string): Item | null {
    try {
      return this.s.items.get(id);
    } catch (e) {
      if (PosError.is(e) && e.code === 'NOT_FOUND') return null;
      throw e;
    }
  }

  /** Prend ce qui attend et le marque comme dit ; `null` : rien à envoyer. Tout se fait sans attente, dans une transaction. */
  private take(auto: AutoRow, now: boolean): Batch | null {
    const waiting = this.s.db.all<WaitingRow>('SELECT * FROM connector_channel_waiting WHERE channel_id = ? ORDER BY first_at, rowid', auto.channel_id);
    if (waiting.length === 0 || !(now || this.due(auto, waiting))) return null;
    const row = this.channels.sendable(auto.channel_id);
    const to = this.channels.address(row);
    const spec = specOf(auto);
    if (!to || !spec) return null;
    if (to.auto !== auto.token) {
      this.s.tx(() => {
        revokeAuto(this.s, row.id, ELSEWHERE);
        this.channels.record(row, 'auto_stopped', `Avis automatiques du canal « ${row.label} » arrêtés par Project OS : ${ELSEWHERE}`);
      });
      if (now) throw new PosError('CONFLICT', `${ELSEWHERE} Les avis sont arrêtés, rien n’a été envoyé.`);
      return null;
    }
    const def = this.definition(row);
    const notices: AutoNotice[] = [];
    const taken: Batch['taken'] = [];
    const over: string[] = [];
    for (const w of waiting) {
      if (taken.length === perMessage(row.tool)) break;
      const item = this.itemOf(w.item_id);
      // Supprimé, passé dans un autre projet, ou d'un type que l'accord ne couvre pas.
      const mine = item && !item.deletedAt && item.projectId === row.project_id && spec.types.includes(item.typeKey) ? item : null;
      const notice = mine ? autoNotice(def, spec, mine, gesturesOf(w)) : null;
      if (!notice) over.push(w.item_id);
      else {
        notices.push(notice);
        taken.push(w);
      }
    }
    const today = toIsoDate(new Date(this.s.clockNow()));
    const projectName = this.s.projects.get(row.project_id).name;
    const render = () => (notices.length > 0 ? renderChannelMessage(row.tool, autoMessage({ projectName, today, notices })) : null);
    let rendered = render();
    // Trop long pour l'outil : moins d'éléments, les autres au message suivant. Aucun n'est compté comme dit sans être écrit.
    while (!rendered && notices.length > 1) {
      notices.length = Math.ceil(notices.length / 2);
      rendered = render();
    }
    taken.length = notices.length;
    const token = newId();
    if (rendered) this.channels.setAutoToken(row, token);
    this.s.tx(() => {
      for (const id of over) dropWaiting(this.s, row.id, id);
      // Plus rien à réessayer : la carte ne le promet plus.
      if (over.length === waiting.length) this.s.db.run('UPDATE connector_channel_autos SET failures = 0, retry_at = NULL, last_error = NULL WHERE channel_id = ? AND failures > 0', row.id);
      if (rendered) for (const w of taken) this.s.db.run("UPDATE connector_channel_waiting SET created = 0, before = '{}', after = '{}' WHERE channel_id = ? AND item_id = ?", row.id, w.item_id);
      if (rendered) this.s.db.run('UPDATE connector_channel_autos SET token = ? WHERE channel_id = ?', token, row.id);
      if (over.length > 0) this.changed(row);
    });
    return rendered && { row, auto, url: to.url, body: rendered.body, taken };
  }

  private async sendOne(channelId: string, now: boolean): Promise<PostOutcome | null> {
    // Un geste en plusieurs appels est ouvert : ce qu'il a changé peut encore être annulé.
    if (this.sending.has(channelId) || this.s.inBatch || this.s.db.inTransaction) {
      if (now) throw new PosError('CONFLICT', 'Un envoi ou une modification est en cours : réessayez dans un instant.');
      return null;
    }
    // Relu ici : le réglage a pu changer pendant l'envoi d'un autre canal.
    const auto = autoRow(this.s, channelId);
    if (!this.usable(auto)) return null;
    this.sending.add(channelId);
    try {
      const batch = this.take(auto, now);
      if (!batch) return null;
      const result = await postToChannel(batch.row.tool, batch.url, batch.body);
      while (!this.s.isClosed && (this.s.inBatch || this.s.db.inTransaction)) await new Promise((done) => setTimeout(done, BATCH_WAIT_MS));
      // Espace fermé pendant l'envoi : rien ne s'écrit plus, et rien ne sera redit.
      if (!this.s.isClosed) this.settle(batch, result);
      return result;
    } finally {
      this.sending.delete(channelId);
    }
  }

  /** Essais d'affilée du même message que l'outil a peut-être publiés, d'après la trace. */
  private unsureTries(r: ChannelRow, failures: number): number {
    const last = this.s.db.all<{ outcome: string }>("SELECT outcome FROM connector_channel_sends WHERE channel_id = ? AND kind = 'auto' ORDER BY at DESC, rowid DESC LIMIT 10", r.id);
    const sure = last.findIndex((x) => x.outcome !== 'unknown');
    return Math.min(failures, sure < 0 ? last.length : sure);
  }

  private settle({ row: r, auto, body, taken }: Batch, result: PostOutcome): void {
    const error = result.outcome === 'sent' ? null : result.error;
    this.s.tx(() => {
      const current = autoRow(this.s, r.id);
      // Arrêté ou réglé de nouveau pendant l'envoi : la trace seule compte encore.
      const same = !!current?.active && current.since === auto.since;
      const again = same && (result.outcome === 'failed' || (result.outcome === 'unknown' && this.unsureTries(r, current.failures) < (result.tries ?? 0)));
      if (again) {
        for (const w of taken) {
          const since = this.s.db.get<WaitingRow>('SELECT * FROM connector_channel_waiting WHERE channel_id = ? AND item_id = ?', r.id, w.item_id);
          if (!since) continue; // effacé pendant l'envoi
          const all = autoMerge(gesturesOf(w), gesturesOf(since));
          this.s.db.run('UPDATE connector_channel_waiting SET created = ?, before = ?, after = ? WHERE channel_id = ? AND item_id = ?', all.created ? 1 : 0, JSON.stringify(all.before), JSON.stringify(all.after), r.id, w.item_id);
        }
        if (result.outcome === 'failed' && result.lasting) {
          const lost = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_channel_waiting WHERE channel_id = ?', r.id)!.n);
          const sure = lost - dropWaiting(this.s, r.id);
          revokeAuto(this.s, r.id, [error, sure > 1 ? `${sure} éléments changés n’ont pas été annoncés.` : sure === 1 ? 'Un élément changé n’a pas été annoncé.' : ''].filter(Boolean).join(' '));
          this.channels.record(r, 'auto_stopped', `Avis automatiques du canal « ${r.label} » arrêtés par Project OS : ${error}`);
        } else {
          const wait = AUTO_TIMES.retryMs[Math.min(current.failures, AUTO_TIMES.retryMs.length - 1)]!;
          this.s.db.run('UPDATE connector_channel_autos SET failures = failures + 1, retry_at = ?, last_error = ? WHERE channel_id = ?', new Date(Date.parse(this.s.clockNow()) + wait).toISOString(), error, r.id);
        }
      } else if (same) {
        for (const w of taken) this.s.db.run('DELETE FROM connector_channel_waiting WHERE channel_id = ? AND item_id = ? AND gestures = ?', r.id, w.item_id, w.gestures);
        this.s.db.run('UPDATE connector_channel_autos SET failures = 0, retry_at = NULL, last_error = ? WHERE channel_id = ?', error, r.id);
      }
      if (result.outcome === 'unknown' && !again) noteUnsure(this.s, r.id, taken.length);
      // D'une suite d'essais manqués, la trace ne garde que le premier ; un essai peut-être publié y est toujours.
      if (result.outcome !== 'failed' || !same || result.lasting || current.failures === 0) {
        this.s.db.run(
          'INSERT INTO connector_channel_sends (id, channel_id, project_id, at, by_name, kind, item_id, size, content_sha256, outcome, error) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)',
          newId(), r.id, r.project_id, this.s.now(), auto.owner_name, 'auto', Buffer.byteLength(body, 'utf8'), checksumOf({ kind: 'channel', channel: r.id, body }), result.outcome, error,
        );
      }
      this.changed(r);
    });
    if (error === null) noteOk(this.s, 'channel', r.id);
    else noteFailure(this.s, 'channel', r.id, error);
  }

  private changed(r: ChannelRow): void {
    this.s.notify({ entityKind: 'connector_channel', entityId: r.id, projectId: r.project_id, action: 'connector_channel.waiting' });
  }
}

/** Envoi en tâche de fond, tant que l'Espace de travail est ouvert. */
class AutoSender {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly service: () => ChannelAutoService,
  ) {
    this.plan(AUTO_TIMES.firstMs);
  }

  private plan(ms: number): void {
    this.timer = setTimeout(() => void this.tick(), ms);
    this.timer.unref?.();
  }

  private async tick(): Promise<void> {
    try {
      if (!this.s.isClosed) await this.service().runDue();
    } catch (e) {
      if (!this.s.isClosed) console.error('[connectors] avis automatiques', e instanceof Error ? e.message : e);
    }
    if (this.timer && !this.s.isClosed) this.plan(AUTO_TIMES.tickMs);
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

export const startAutoSender = (s: WorkspaceSession, service: () => ChannelAutoService): void => void s.service('connectors.channels.sender', () => new AutoSender(s, service));
