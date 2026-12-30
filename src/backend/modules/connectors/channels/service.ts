/**
 * Canaux de discussion d'un projet (D-588) : réglage, aperçu exact, envoi confirmé, trace sans le texte.
 *
 * - **Adresse** : coffre du poste seulement (`connectors/channel-<id>`), avec l'outil pour lequel elle a été saisie. Ni la base,
 *   ni le Journal, ni une réponse d'API, ni une erreur ne la portent.
 * - **Accord** : règle commune (`accord.ts`), dix minutes et une seule fois. À l'envoi, le message est refait depuis les données
 *   du projet : s'il a changé depuis l'aperçu, rien ne part.
 * - Un canal n'envoie que ce qui vient de **son** projet.
 */
import { phaseMilestoneLabel } from '../../../../core/domain/phases';
import { itemMessage, minutesMessage, progressMessage, textMessage, type ChannelMessage, type MeetingWords } from '../../../../core/connectors/channels/content';
import { renderChannelMessage, tooLongMessage } from '../../../../core/connectors/channels/render';
import { CHANNEL_TOOL_LABELS, checkChannelAddress, type ChannelTool } from '../../../../core/connectors/channels/tools';
import type { ChannelContent, ChannelContentKind, ChannelPreview, ChannelSend, ChannelSummary } from '../../../../core/contracts/api/connectors-canaux';
import { meetingHoursLabel, meetingHoursOfRow, type MeetingDetail, type MeetingHoursColumns } from '../../../../core/contracts/api/meetings';
import { chosenMinutes } from '../../../../core/meetings/chosen-minutes';
import type { Item } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { newId } from '../../../../core/domain/ids';
import { findType } from '../../../../core/domain/method-model';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import type { SecretStore } from '../../../app/secrets';
import { checksumOf } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import { requireRev } from '../../core/errors';
import { LIVE_PROJECT, assertCanSend } from '../trashed';
import { assertAccord, minuteOf, previewMinute, rememberPreview, reserveAccord, type AccordWords } from '../accord';
import { stationZone } from '../agenda/ports';
import { meetingPlaceField } from '../../../../core/meetings/place';
import { autoSummary, revokeAuto } from './auto-store';
import { postToChannel } from './post';

export const CHANNEL_ENTITY = 'connector_channel';
const ACCORD: AccordWords = { done: 'Ce message vient d’être envoyé', check: 'regardez le canal', again: 'Pour un nouvel envoi' };
const secretKey = (id: string) => `connectors/channel-${id}`;
const KIND_WORDS: Readonly<Record<ChannelContentKind, string>> = { progress: 'Point d’avancement', minutes: 'Compte rendu', item: 'Élément', text: 'Texte', auto: 'Avis automatique' };
export const NO_ADDRESS = 'L’adresse de ce canal n’est pas enregistrée sur ce poste : saisissez-la dans « Connecteurs ». Rien n’a été envoyé.';

/** Lectures demandées au reste du produit, par l'API. */
export interface ChannelPorts {
  meeting(meetingId: string): Promise<MeetingDetail>;
  /** Jours de travail d'une personne (`null` : l'équipe) ; `null` rendu : retards comptés en jours du calendrier. */
  calendarOf(projectId: string, today: string): Promise<((who: string | null) => WorkCalendar) | null>;
}

export interface ChannelRow {
  id: string;
  project_id: string;
  label: string;
  tool: ChannelTool;
  rev: number;
  created_at: string;
  created_by: string;
  archived_at: string | null;
}
type Row = ChannelRow;
interface SendRow {
  id: string;
  channel_id: string;
  at: string;
  by_name: string;
  kind: ChannelContentKind;
  item_id: string | null;
  size: number;
  outcome: ChannelSend['outcome'];
  error: string | null;
}

export class ChannelService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly ports: ChannelPorts,
  ) {}

  private row(id: string): Row {
    const r = this.s.db.get<Row>('SELECT * FROM connector_channels WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Canal introuvable.');
    return r;
  }

  active(id: string): Row {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce canal est retiré.');
    return r;
  }

  /** Adresse du coffre, contrôlée de nouveau pour l'outil du canal. Un coffre verrouillé lève son erreur dédiée. */
  address(r: Row): { url: string; host: string; auto: string | null } | null {
    const stored = this.secrets.get(secretKey(r.id));
    if (stored === null) return null;
    let v: { tool?: unknown; address?: unknown; auto?: unknown };
    try {
      v = JSON.parse(stored) as typeof v;
    } catch {
      return null;
    }
    if (v?.tool !== r.tool || typeof v.address !== 'string') return null;
    const c = checkChannelAddress(r.tool, v.address);
    return c.ok ? { url: c.url, host: c.host, auto: typeof v.auto === 'string' ? v.auto : null } : null;
  }

  /** Accord des avis automatiques, gardé avec l'adresse qu'il couvre : `setAddress` l'efface donc toujours. `null` : retiré. */
  setAutoToken(r: Row, token: string | null): void {
    const to = this.address(r);
    if (!to) throw new PosError('VALIDATION', NO_ADDRESS);
    this.secrets.set(secretKey(r.id), JSON.stringify({ tool: r.tool, address: to.url, ...(token ? { auto: token } : {}) }));
  }

  toSummary(r: Row): ChannelSummary {
    let host: string | null = null;
    let token: string | null | undefined;
    try {
      const to = r.archived_at ? null : this.address(r);
      host = to?.host ?? null;
      token = to?.auto ?? null;
    } catch {
      host = null;
    }
    return { id: r.id, projectId: r.project_id, projectName: this.s.projects.get(r.project_id).name, label: r.label, tool: r.tool, ready: host !== null, host, rev: Number(r.rev), createdAt: r.created_at, createdBy: r.created_by, archivedAt: r.archived_at, auto: r.archived_at ? null : autoSummary(this.s, r.id, token) };
  }

  record(r: Row, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId: r.project_id, entityKind: CHANNEL_ENTITY, entityId: r.id, action, data: { ref: 'Canal', title: r.label, summary, ...data } });
  }

  list(p: { projectId?: string | undefined; includeArchived?: boolean | undefined } = {}): ChannelSummary[] {
    return this.s.db
      .all<Row>(`SELECT * FROM connector_channels WHERE ${LIVE_PROJECT} AND (? IS NULL OR project_id = ?) AND (? = 1 OR archived_at IS NULL) ORDER BY created_at, id`, p.projectId ?? null, p.projectId ?? null, p.includeArchived ? 1 : 0)
      .map((r) => this.toSummary(r));
  }

  create(p: { projectId: string; label: string; tool: ChannelTool; address: string }): ChannelSummary {
    const c = checkChannelAddress(p.tool, p.address);
    if (!c.ok) throw new PosError('VALIDATION', c.problem);
    this.s.projects.assertWritable(this.s.projects.get(p.projectId));
    const id = newId();
    // Coffre d'abord : sans coffre utilisable, rien n'est créé (et la demande peut être rejouée après sa création).
    this.secrets.set(secretKey(id), JSON.stringify({ tool: p.tool, address: c.url }));
    try {
      this.s.tx(() => {
        const now = this.s.now();
        const who = this.s.actor.name;
        this.s.db.run('INSERT INTO connector_channels (id, project_id, label, tool, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)', id, p.projectId, p.label.trim(), p.tool, now, who, now, who);
        this.record(this.row(id), 'created', `Canal « ${p.label.trim()} » relié (${CHANNEL_TOOL_LABELS[p.tool]}) : adresse gardée dans le coffre du poste, rien n’a été envoyé`);
      });
    } catch (e) {
      this.secrets.delete(secretKey(id));
      throw e;
    }
    return this.toSummary(this.row(id));
  }

  setAddress(p: { id: string; address: string }): ChannelSummary {
    const r = this.active(p.id);
    const c = checkChannelAddress(r.tool, p.address);
    if (!c.ok) throw new PosError('VALIDATION', c.problem);
    this.secrets.set(secretKey(r.id), JSON.stringify({ tool: r.tool, address: c.url }));
    this.s.tx(() => {
      // Révision avancée : un aperçu fait pour l'ancienne adresse ne vaut plus.
      this.s.db.run('UPDATE connector_channels SET rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'secret_set', `Adresse du canal « ${r.label} » enregistrée dans le coffre du poste`);
      // L'accord des avis automatiques valait pour l'ancienne adresse.
      if (revokeAuto(this.s, r.id, 'L’adresse du canal a été remplacée.')) this.record(r, 'auto_stopped', `Avis automatiques du canal « ${r.label} » arrêtés : l’adresse a été remplacée`);
    });
    return this.toSummary(this.row(r.id));
  }

  archive(p: { id: string; rev: number }): ChannelSummary {
    this.s.tx(() => {
      const r = this.active(p.id);
      requireRev(Number(r.rev), p.rev);
      this.s.db.run('UPDATE connector_channels SET archived_at = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.now(), this.s.actor.name, r.id);
      revokeAuto(this.s, r.id, null);
      this.record(r, 'archived', `Canal « ${r.label} » retiré : adresse effacée du coffre du poste, trace des envois conservée`);
    });
    try {
      this.secrets.delete(secretKey(p.id));
    } catch {
      /* coffre verrouillé : le canal reste retiré, son adresse ne sert plus */
    }
    return this.toSummary(this.row(p.id));
  }

  /** Élément du projet du canal ; même refus qu'il soit inconnu, supprimé ou d'un autre projet. */
  private ownItem(r: Row, id: string, what: string): Item {
    let item: Item | null = null;
    try {
      item = this.s.items.get(id);
    } catch (e) {
      if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
    }
    if (!item || item.projectId !== r.project_id || item.deletedAt) throw new PosError('VALIDATION', `${what} n’appartient pas au projet de ce canal. Rien n’a été envoyé.`);
    return item;
  }

  /** Heures et lieu d'une réunion, comme dans l'agenda relié ; le fuseau n'est nommé que s'il n'est pas celui du poste. */
  private meetingWords(def: MethodDefinition, item: Item): MeetingWords | undefined {
    const type = findType(def, item.typeKey);
    if (!type?.traits.includes('meeting')) return undefined;
    const hours = meetingHoursOfRow(this.s.db.get<MeetingHoursColumns>('SELECT start_time, end_time, time_zone FROM meeting_details WHERE meeting_id = ?', item.id));
    return { hours: hours && meetingHoursLabel(hours, stationZone()), placeKey: meetingPlaceField(type) };
  }

  private async message(r: Row, content: ChannelContent): Promise<ChannelMessage> {
    const project = this.s.projects.get(r.project_id);
    const def = this.s.projects.methodOf(project);
    switch (content.kind) {
      case 'text':
        return textMessage({ projectName: project.name, text: content.text });
      case 'item': {
        const item = this.ownItem(r, content.itemId, 'Cet élément');
        return itemMessage({ projectName: project.name, def, item, meeting: this.meetingWords(def, item) });
      }
      case 'progress': {
        const today = toIsoDate(new Date(this.s.now()));
        const steps = (def.phases.length ? this.s.phases.overview(project.id).phases : []).map((x) => ({
          label: x.label,
          milestoneLabel: phaseMilestoneLabel(x.label, def.phases.find((d) => d.key === x.key)?.exit?.label),
          plannedEnd: x.plannedEnd,
          passed: x.status === 'passed',
        }));
        return progressMessage({ projectName: project.name, def, steps, items: this.s.items.list({ projectId: project.id }), today, calendarOf: await this.ports.calendarOf(project.id, today) });
      }
      case 'minutes': {
        this.ownItem(r, content.meetingId, 'Cette réunion');
        const d = await this.ports.meeting(content.meetingId);
        const version = chosenMinutes(d.minutesVersions, content);
        if (!version) throw new PosError('VALIDATION', `La version ${content.version} du compte rendu n’est pas publiée. Rien n’a été envoyé.`);
        return minutesMessage({ projectName: project.name, meetingTitle: d.meeting.title, meetingDate: d.date, version });
      }
    }
  }

  sendable(id: string): Row {
    const r = this.active(id);
    assertCanSend(this.s, r.project_id);
    return r;
  }

  private async prepared(p: { id: string; content: ChannelContent }, minute: string): Promise<{ r: Row; url: string; preview: ChannelPreview; content: string }> {
    const message = await this.message(this.sendable(p.id), p.content);
    // Relu après l'attente : un canal retiré, ou un projet supprimé entre-temps, n'envoie rien.
    const r = this.sendable(p.id);
    const to = this.address(r);
    if (!to) throw new PosError('VALIDATION', NO_ADDRESS);
    const rendered = renderChannelMessage(r.tool, message);
    if (!rendered) throw new PosError('VALIDATION', tooLongMessage(r.tool));
    const { body, readable, omitted } = rendered;
    const fingerprint = checksumOf({ kind: 'channel', channel: [r.id, Number(r.rev)], content: p.content, body, minute });
    return {
      r,
      url: to.url,
      preview: { channelId: r.id, label: r.label, tool: r.tool, host: to.host, readable, body, size: Buffer.byteLength(body, 'utf8'), omitted, fingerprint },
      content: checksumOf({ kind: 'channel', channel: r.id, body }),
    };
  }

  async preview(p: { id: string; content: ChannelContent }): Promise<ChannelPreview> {
    const minute = minuteOf(this.s.now());
    const { preview, content } = await this.prepared(p, minute);
    rememberPreview(preview.fingerprint, content, minute, this.s.now());
    return preview;
  }

  async send(p: { id: string; content: ChannelContent; fingerprint: string; consent: true }): Promise<ChannelSend> {
    const minute = previewMinute(p.fingerprint, this.s.now());
    const { r, url, preview, content } = await this.prepared(p, minute ?? minuteOf(this.s.now()));
    assertAccord(p.fingerprint, minute, preview.fingerprint, 'Le message ou le canal');
    const reservation = reserveAccord(p.fingerprint, content, minute, this.s.now(), ACCORD);
    try {
      const result = await postToChannel(r.tool, url, preview.body);
      const at = this.s.now();
      // Accord consommé avant la trace, qui peut échouer : jamais deux envois pour un accord.
      if (result.outcome !== 'failed') reservation.consume(result.outcome, at);
      const error = result.outcome === 'sent' ? null : result.error;
      const id = newId();
      const itemId = p.content.kind === 'item' ? p.content.itemId : p.content.kind === 'minutes' ? p.content.meetingId : null;
      const what = KIND_WORDS[p.content.kind];
      this.s.tx(() => {
        this.s.db.run('INSERT INTO connector_channel_sends (id, channel_id, project_id, at, by_name, kind, item_id, size, content_sha256, outcome, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, r.id, r.project_id, at, this.s.actor.name, p.content.kind, itemId, preview.size, content, result.outcome, error);
        const where = `dans le canal « ${r.label} » (${CHANNEL_TOOL_LABELS[r.tool]})`;
        if (error === null) this.record(r, 'sent', `${what} envoyé ${where}, après aperçu et accord (texte non conservé)`, { sendId: id, ...(itemId ? { itemId } : {}) });
        else this.record(r, 'send_failed', `${what} ${where} : ${error}`, { sendId: id, ...(itemId ? { itemId } : {}) });
      });
      if (error !== null) throw new PosError('CONFLICT', error);
      return this.sends(r.id).find((x) => x.id === id)!;
    } finally {
      reservation.end();
    }
  }

  sends(id: string): ChannelSend[] {
    this.row(id);
    return this.s.db
      .all<SendRow>('SELECT * FROM connector_channel_sends WHERE channel_id = ? ORDER BY at DESC, id DESC LIMIT 100', id)
      .map((x) => ({ id: x.id, channelId: x.channel_id, at: x.at, by: x.by_name, kind: x.kind, itemId: x.item_id, size: Number(x.size), outcome: x.outcome, error: x.error }));
  }
}
