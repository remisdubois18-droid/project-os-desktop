/**
 * Enregistrements — socle du service : réglages, avis, conservation, consentement, résumés des enregistrements et des transcriptions (US-053).
 */
import { formatDateFr, formatDateTime, localDay } from '../../../core/domain/dates';
import { RECORDING_AUDIO_TYPES, type CaptureAudioSource, RECORDING_MAX_BYTES, type RecordingConsent, type RecordingConsentState, type RecordingNotice, type RecordingSettings, type RecordingSummary, type RetentionDue, type RetentionKind, type RetentionNoticeToShow, type RetentionPreview, type RetentionRule, type RetentionRun, type RetentionSetup, type RetentionStart, type TranscriptDetail, type TranscriptSummary } from '../../../core/contracts/api/recordings';
import { PosError } from '../../../core/contracts/errors';
import { plural } from '../../../core/domain/text';
import { newId } from '../../../core/domain/ids';
import { TRANSCRIPTION_MAX_UPLOAD_BYTES } from '../../../core/providers/transcription';
import { RECORDING_NOTES, RETENTION_DEFAULT_DAYS, RETENTION_DEFAULT_LABEL, RETENTION_LABELS, noticeDurationSentence, retentionCandidates, retentionChoicePending, retentionDueAt, retentionRuleProblems, retentionStartOf } from '../../../core/recordings/retention';
import { eraseDay, keptNotices, noticeCount, noticeDates, noticeServed, toAnnounce, type NoticeItem, type ShownNotices } from '../../../core/recordings/retention-notice';
import { parseGaps } from '../../../core/recordings/collection-gaps';
import { RETENTION_HOLDS_PORT, type RetentionHolds } from '../../../core/retention/port';
import type { MediaGate } from '../../app/media-gate';
import type { AppendWriter } from '../../util/files';
import { checksumOf } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { audioPurgePending, retryAudioPurges } from './purge';
import type { StationNotice, StationNotices } from './retention-notices';
import type { TranscriptionMeasure } from '../../../core/contracts/api/recordings';
import { MEASURE_MAX_ROWS, appendMeasure, buildMeasure, type MeasureInput } from '../../../core/recordings/transcription-measure';
import { NOTICE_FIELD_LABELS, noticePlaceholders } from '../../../core/recordings/notice-default';
import { type Call, type CaptureRow, type ConsentRow, NO_SOUND_MESSAGE, RECORDING_CONSENT_ENTITY, RECORDING_RETENTION_ENTITY, REMOVED_BY_HAND, type RecordingRow, type SendStop, type StoredRule, type TranscriptRow, isTranscriptSource, textGoneBy } from './service-support';

/** Réglage qui porte la marque des annonces d'effacement montrées sur ce poste (D-1441). */
const NOTICE_MARK = 'retention.notices';
const MARKED_STATIONS = 20;

/** Socle commun des couches du service des enregistrements (voir `service.ts`). */
export abstract class RecordingServiceBase {
  /** Écrivains en flux des captures en cours (perdus à la fermeture : la capture devient « interrompue »). */
  protected readonly writers = new Map<string, AppendWriter>();
  /** Heure de la pause de chaque capture en pause (fenêtre des morceaux tardifs, LM4-3). */
  protected readonly pausedAt = new Map<string, number>();
  /**
   * Source du son des captures ouvertes pendant cette session (rd-0e) : redite à chaque armement du micro ; oubliée à la
   * fin de la capture. Pas gardée en base (aucune migration) : le journal la dit au démarrage et à la conservation.
   */
  protected readonly sources = new Map<string, CaptureAudioSource>();

  /** Ce que le dernier bandeau de cette session a annoncé (D-1441). */
  private justShown: ReadonlySet<string> = new Set();

  /** Armement d'une capture : le son du poste suit la source choisie au démarrage. */
  protected armOptions(captureId: string): { systemAudio: boolean } {
    return { systemAudio: this.sources.get(captureId) === 'microphone+system' };
  }
  /** File d'attente par capture : les opérations d'une même capture s'exécutent une à une. */
  protected readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    protected readonly s: WorkspaceSession,
    protected readonly call: Call,
    protected readonly media: MediaGate | null = null,
    /** Annonces montrées sur ce poste (D-1441) ; sans elles, rien ne s'efface tout seul. */
    private readonly notices: StationNotices | null = null,
  ) {}

  /* --------------------------------------------------------------------------------- Réglages */

  protected setting<T>(key: string): { value: T; at: string; by: string } | null {
    const r = this.s.db.get<{ value: string; updated_at: string; updated_by: string }>('SELECT * FROM recording_settings WHERE key = ?', key);
    return r ? { value: parseJson<T>(r.value, null as T), at: r.updated_at, by: r.updated_by } : null;
  }

  protected putSetting(key: string, value: unknown): void {
    this.s.db.run(
      `INSERT INTO recording_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      key,
      JSON.stringify(value),
      this.s.now(),
      this.s.actor.name,
    );
  }

  protected rule(kind: RetentionKind): RetentionRule {
    const r = this.setting<StoredRule>(`retention.${kind}`);
    return {
      kind,
      days: r?.value.days ?? null,
      // Une durée déjà choisie garde son départ d'alors (D-1251) ; sans durée, le compte rendu est proposé.
      from: r?.value.from ?? (typeof r?.value.days === 'number' ? 'created' : 'minutes'),
      justification: r?.value.justification ?? null,
      setBy: r?.value.setBy ?? r?.by ?? null,
      setAt: r?.value.setAt ?? r?.at ?? null,
      auto: r?.value.auto ?? null,
      lastAutoRun: r?.value.lastAutoRun ?? null,
    };
  }

  protected putRule(kind: RetentionKind, rule: RetentionRule): void {
    const v: StoredRule = { days: rule.days, from: rule.from, justification: rule.justification, setBy: rule.setBy, setAt: rule.setAt, auto: rule.auto, lastAutoRun: rule.lastAutoRun };
    this.putSetting(`retention.${kind}`, v);
  }

  protected notice(): RecordingNotice | null {
    return this.setting<RecordingNotice>('notice')?.value ?? null;
  }

  /** Durée dite aux participants, d'après les règles en vigueur (D-1247). */
  protected noticeDuration(): string {
    return noticeDurationSentence({ audio: this.rule('audio'), transcript: this.rule('transcript') });
  }

  settings(): RecordingSettings {
    return {
      notice: this.notice(),
      retention: { audio: this.rule('audio'), transcript: this.rule('transcript') },
      limits: { maxBytes: RECORDING_MAX_BYTES, extensions: Object.keys(RECORDING_AUDIO_TYPES), maxUploadBytes: TRANSCRIPTION_MAX_UPLOAD_BYTES },
      notes: [
        ...RECORDING_NOTES,
        ...((this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_audio_purges WHERE completed_at IS NULL')?.n ?? 0) > 0
          ? ['Des fichiers audio sont encore présents ou leur absence reste à vérifier : suppression physique en attente. Réappliquez la règle ou rouvrez l’Espace de travail pour réessayer ; consultez l’historique pour la cause.'] : []),
      ],
    };
  }

  protected record(projectId: string | null, entityKind: string, entityId: string, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId, entityKind, entityId, action, data: { ref: 'Enregistrement', summary, ...data } });
  }

  setNotice(notice: RecordingNotice): RecordingSettings {
    if (!notice.purpose.trim() || !notice.controller.trim() || !notice.contact.trim()) {
      throw new PosError('VALIDATION', 'La notice aux participants doit dire au moins la finalité, le responsable et à qui s’adresser (texte rédigé par votre organisation).');
    }
    // Brouillon proposé (`notice-default.ts`) : un passage « [à compléter : … ] » encore présent n'est pas une notice.
    const todo = noticePlaceholders(notice);
    if (todo.length) {
      throw new PosError('VALIDATION', `La notice garde un passage « [à compléter : … ] » dans : ${todo.map((k) => NOTICE_FIELD_LABELS[k]).join(', ')}. Remplacez-le par le texte de votre organisation avant d’enregistrer.`);
    }
    this.s.tx(() => {
      this.putSetting('notice', notice);
      this.record(null, RECORDING_CONSENT_ENTITY, 'notice', 'notice_set', 'Notice aux participants des enregistrements modifiée');
    });
    return this.settings();
  }

  setRetention(p: { kind: RetentionKind; days: number | null; justification?: string | undefined; from?: RetentionStart | undefined }): RecordingSettings {
    const problems = retentionRuleProblems(p.days, p.justification);
    if (problems.length) throw new PosError('VALIDATION', 'Règle de conservation incomplète.', problems.map((message) => ({ message })));
    const before = this.rule(p.kind);
    // Un départ non dit ne change pas celui d'une règle déjà réglée (D-1251).
    const from = p.from ?? before.from;
    this.s.tx(() => {
      // Changer la règle désactive l'application automatique : elle se réactive avec un nouvel aperçu.
      this.putRule(p.kind, { ...before, days: p.days, from, justification: p.days === null ? null : p.justification!.trim(), setBy: this.s.actor.name, setAt: this.s.now(), auto: null });
      if (before.auto) this.record(null, RECORDING_RETENTION_ENTITY, p.kind, 'auto_disabled', `Conservation — ${RETENTION_LABELS[p.kind]} : application automatique désactivée (règle modifiée)`);
      this.record(
        null,
        RECORDING_RETENTION_ENTITY,
        p.kind,
        'rule_set',
        p.days === null
          ? `Conservation — ${RETENTION_LABELS[p.kind]} : aucune règle (rien n’est supprimé)`
          : `Conservation — ${RETENTION_LABELS[p.kind]} : ${this.span(p.days, from)} — justification : « ${p.justification!.trim()} »`,
        { days: p.days, ...(p.days === null ? {} : { from }) },
      );
    });
    return this.settings();
  }

  /**
   * Mise en route de la conservation (D-421, SEC-N15) : une durée pour le son et la transcription, validée par la
   * personne (6 mois après le compte rendu, proposés par l'écran, D-1251). Jamais par-dessus un choix déjà fait ; aucun effacement ici. L'effacement
   * automatique n'est activé que pour un genre dont rien ne dépasse déjà la durée (l'aperçu vide vaut aperçu vu).
   */
  setupRetention(p: { days: number | null; justification?: string | undefined; auto: boolean }): RetentionSetup {
    const before = { audio: this.rule('audio'), transcript: this.rule('transcript') };
    if (!retentionChoicePending(before)) {
      throw new PosError('CONFLICT', 'Une durée de conservation a déjà été choisie pour cet Espace de travail : changez-la dans Portefeuille, Réunions, affichage « Enregistrements », règle par règle. Rien n’a été modifié.');
    }
    const problems = retentionRuleProblems(p.days, p.justification);
    if (problems.length) throw new PosError('VALIDATION', 'Règle de conservation incomplète.', problems.map((message) => ({ message })));
    if (p.auto && p.days === null) throw new PosError('VALIDATION', 'Sans limite de durée, rien n’est effacé : l’effacement automatique ne s’active pas.');
    const autoEnabled: RetentionKind[] = [];
    const overdue: RetentionSetup['overdue'] = [];
    const proposed = p.days === RETENTION_DEFAULT_DAYS ? 'durée proposée, acceptée' : `durée proposée : ${RETENTION_DEFAULT_LABEL}, non retenue`;
    this.s.tx(() => {
      for (const kind of ['audio', 'transcript'] as const) {
        const now = this.s.now();
        this.putRule(kind, { ...before[kind], days: p.days, from: 'minutes', justification: p.days === null ? null : p.justification!.trim(), setBy: this.s.actor.name, setAt: now, auto: null });
        this.record(
          null,
          RECORDING_RETENTION_ENTITY,
          kind,
          'rule_set',
          p.days === null
            ? `Conservation — ${RETENTION_LABELS[kind]} : sans limite (rien n’est supprimé) — mise en route des enregistrements (${proposed})`
            : `Conservation — ${RETENTION_LABELS[kind]} : ${this.span(p.days, 'minutes')} — justification : « ${p.justification!.trim()} » — mise en route des enregistrements (${proposed})`,
          { days: p.days, ...(p.days === null ? {} : { from: 'minutes' }), setup: true, proposedDays: RETENTION_DEFAULT_DAYS },
        );
        if (!p.auto || p.days === null) continue;
        const preview = this.previewRetention(kind);
        if (preview.candidates.length > 0) {
          overdue.push({ kind, count: preview.candidates.length });
          continue;
        }
        this.putRule(kind, { ...this.rule(kind), auto: { enabledBy: this.s.actor.name, enabledAt: now } });
        this.record(
          null,
          RECORDING_RETENTION_ENTITY,
          kind,
          'auto_enabled',
          `Conservation — ${RETENTION_LABELS[kind]} : application automatique activée à la mise en route (règle de ${this.span(p.days, 'minutes')}, à chaque ouverture de l’Espace de travail ; rien ne dépassait la durée)`,
          { days: p.days, previewed: 0, setup: true },
        );
        autoEnabled.push(kind);
      }
    });
    return { settings: this.settings(), autoEnabled, overdue };
  }

  /** Durée d'une règle dite au Journal : « 180 jours après le compte rendu ». */
  private span(days: number, from: RetentionStart): string {
    return `${plural(days, 'jour', 'jours')}${from === 'minutes' ? ' après le compte rendu' : ''}`;
  }

  /** Première publication du compte rendu d'une réunion (D-1251) ; `null` : aucun compte rendu publié. */
  private minutesAt(meetingId: string): string | null {
    return this.s.db.get<{ at: string | null }>('SELECT MIN(published_at) AS at FROM meeting_minutes WHERE meeting_id = ?', meetingId)?.at ?? null;
  }

  /** Première version du texte d'un enregistrement encore gardée (D-1251). */
  private firstTextAt(recordingId: string): string | null {
    return this.s.db.get<{ at: string | null }>('SELECT MIN(created_at) AS at FROM recording_transcripts WHERE recording_id = ? AND deleted_at IS NULL', recordingId)?.at ?? null;
  }

  /** Motif du gel d'un projet (D-1440) ; `null` : il n'est pas gelé. */
  protected holdOf(projectId: string): string | null {
    return this.s.service<RetentionHolds>(RETENTION_HOLDS_PORT, () => ({ reason: () => null })).reason(projectId);
  }

  /** Création de la réunion, que ses enregistrements suivent toujours (D-1441) ; une date du futur ne compte pas. */
  private knownAt(meetingId: string): string | null {
    const at = this.s.db.get<{ at: string }>('SELECT created_at AS at FROM items WHERE id = ?', meetingId)?.at ?? null;
    return at !== null && Date.parse(at) <= Date.parse(this.s.now()) ? at : null;
  }

  /** Échéance d'un élément selon la règle en vigueur (D-421) ; `null` sans durée ou élément déjà supprimé. */
  protected dueOf(kind: RetentionKind, item: { meetingId: string; projectId: string; createdAt: string; recordedAt: string; firstTextAt?: string | null; deletedAt: string | null }): RetentionDue | null {
    if (item.deletedAt) return null;
    const rule = this.rule(kind);
    if (rule.days === null) return null;
    const start = retentionStartOf(rule, { ...item, minutesAt: rule.from === 'minutes' ? this.minutesAt(item.meetingId) : null, knownAt: this.knownAt(item.meetingId) });
    const dueAt = retentionDueAt(start.at, rule.days);
    return dueAt === null ? null : { dueAt, days: rule.days, since: start.since, automatic: rule.auto !== null, ...(this.holdOf(item.projectId) === null ? {} : { held: true as const }) };
  }

  protected retentionItems(kind: RetentionKind): { id: string; meetingId: string; meetingTitle: string; label: string; createdAt: string; startAt: string; deletedAt: string | null; held: boolean }[] {
    const rule = this.rule(kind);
    const published = new Map(
      rule.from === 'minutes' ? this.s.db.all<{ meeting_id: string; at: string }>('SELECT meeting_id, MIN(published_at) AS at FROM meeting_minutes GROUP BY meeting_id').map((m) => [m.meeting_id, m.at]) : [],
    );
    const startAt = (meetingId: string, item: { createdAt: string; recordedAt: string; firstTextAt?: string | null }) => retentionStartOf(rule, { ...item, minutesAt: published.get(meetingId) ?? null, knownAt: this.knownAt(meetingId) }).at;
    const title = (meetingId: string) => {
      try {
        return this.s.items.get(meetingId).title;
      } catch {
        return meetingId;
      }
    };
    const holds = new Map<string, boolean>();
    const held = (projectId: string) => {
      const known = holds.get(projectId) ?? this.holdOf(projectId) !== null;
      holds.set(projectId, known);
      return known;
    };
    if (kind === 'audio') {
      // Une transcription importée n'a pas de son : jamais candidate (aucune purge à réessayer pour elle, RD-1e).
      return this.s.db
        .all<RecordingRow>("SELECT * FROM recordings WHERE source_kind IS NULL OR source_kind <> 'transcript' ORDER BY created_at")
        .map((r) => ({ id: r.id, meetingId: r.meeting_id, meetingTitle: title(r.meeting_id), label: r.file_name, createdAt: r.created_at, startAt: startAt(r.meeting_id, { createdAt: r.created_at, recordedAt: r.created_at }), deletedAt: r.audio_deleted_at, held: held(r.project_id) }));
    }
    return this.s.db
      .all<Pick<TranscriptRow, 'id' | 'meeting_id' | 'project_id' | 'version' | 'characters' | 'created_at' | 'deleted_at'> & { recorded_at: string; first_text_at: string | null }>(
        `SELECT t.id, t.meeting_id, t.project_id, t.version, t.characters, t.created_at, t.deleted_at, r.created_at AS recorded_at, f.at AS first_text_at FROM recording_transcripts t JOIN recordings r ON r.id = t.recording_id
         LEFT JOIN (SELECT recording_id, MIN(created_at) AS at FROM recording_transcripts WHERE deleted_at IS NULL GROUP BY recording_id) f ON f.recording_id = t.recording_id ORDER BY t.created_at`,
      )
      .map((t) => ({ id: t.id, meetingId: t.meeting_id, meetingTitle: title(t.meeting_id), label: `Transcription v${t.version} (${t.characters} caractères)`, createdAt: t.created_at, startAt: startAt(t.meeting_id, { createdAt: t.created_at, recordedAt: t.recorded_at, firstTextAt: t.first_text_at }), deletedAt: t.deleted_at, held: held(t.project_id) }));
  }

  previewRetention(kind: RetentionKind): RetentionPreview {
    const rule = this.rule(kind);
    const over = retentionCandidates(this.retentionItems(kind), rule.days, new Date(this.s.now()));
    // Un projet gelé garde tout (D-1440), que la règle s'applique seule ou à la main.
    const candidates = over.filter((c) => !c.held).map(({ id, meetingTitle, label, createdAt }) => ({ id, meetingTitle, label, createdAt }));
    return { kind, rule, candidates, held: over.length - candidates.length, fingerprint: checksumOf({ kind, days: rule.days, ids: candidates.map((c) => c.id) }) };
  }

  /* ------------------------------------------------------------------ annonce avant l'effacement automatique (D-1441) */

  /** Tout ce que l'application automatique effacera un jour, avec son échéance. */
  private automaticItems(): (NoticeItem & { kind: RetentionKind; meetingId: string })[] {
    return (['audio', 'transcript'] as const).flatMap((kind) => {
      const rule = this.rule(kind);
      if (!rule.auto || rule.days === null) return [];
      return this.retentionItems(kind).flatMap((i) => {
        const dueAt = i.deletedAt || i.held ? null : retentionDueAt(i.startAt, rule.days);
        return dueAt === null ? [] : [{ id: i.id, kind, meetingId: i.meetingId, dueAt }];
      });
    });
  }

  /** Annonces qui comptent encore : celles de ce poste, pour cet espace et non pour une copie (même marque des deux côtés). */
  private announced(): ShownNotices {
    const entry = this.notices?.get(this.s.info);
    return entry && entry.mark === this.noticeMarks()[entry.station] ? entry.shown : {};
  }

  /** Une marque par ordinateur : un espace ouvert tour à tour sur deux postes garde les annonces de chacun. */
  private noticeMarks(): Readonly<Record<string, string>> {
    return this.setting<Record<string, string>>(NOTICE_MARK)?.value ?? {};
  }

  /** Nouvelle marque : le poste d'abord, puis l'espace. Un arrêt entre les deux vaut « copie » : tout est annoncé de nouveau, rien ne part. */
  private noteNotices(entry: Omit<StationNotice, 'mark' | 'station'>): void {
    const mark = newId();
    const station = this.notices!.get(this.s.info)?.station ?? newId();
    this.notices!.set(this.s.info, { station, mark, ...entry });
    this.s.tx(() => {
      // Les postes les plus récents seulement : un ordinateur oublié annonce de nouveau.
      const { [station]: _was, ...others } = this.noticeMarks();
      this.putSetting(NOTICE_MARK, Object.fromEntries([...Object.entries(others), [station, mark] as const].slice(-MARKED_STATIONS)));
    });
  }

  /** Projet dégelé (`RECORDING_NOTICES_PORT`), effacement automatique activé de nouveau : aucune annonce d'avant ne compte plus. */
  restartNotices(): void {
    this.s.db.run('DELETE FROM recording_settings WHERE key = ?', NOTICE_MARK);
  }

  /** À annoncer ; sinon, ce qui vient de l'être et attend encore (`noted`), tel qu'il est maintenant : un gel ou une durée changée l'en retire. */
  retentionNotice(): RetentionNoticeToShow | null {
    if (!this.notices) return null;
    const today = this.s.today();
    const items = this.automaticItems();
    const shown = this.announced();
    const kept = keptNotices(items, shown, today);
    return this.noticeOf(toAnnounce(items, shown, today), {}, false) ?? this.noticeOf(items.filter((i) => this.justShown.has(i.id) && Object.hasOwn(kept, i.id)), kept, true);
  }

  private noticeOf(items: readonly (NoticeItem & { kind: RetentionKind; meetingId: string })[], shown: ShownNotices, noted: boolean): RetentionNoticeToShow | null {
    if (items.length === 0) return null;
    const days = items.map((i) => eraseDay(i, shown, this.s.today())).sort();
    return {
      sounds: items.filter((i) => i.kind === 'audio').length,
      transcripts: items.filter((i) => i.kind === 'transcript').length,
      meetings: new Set(items.map((i) => i.meetingId)).size,
      eraseOn: days[0]!,
      lastOn: days.at(-1)!,
      noted,
    };
  }

  /** L'annonce est à l'écran : elle est datée d'aujourd'hui. Ce qui n'y figure pas n'est pas annoncé. */
  retentionNoticeShown(): RetentionNoticeToShow | null {
    if (!this.notices || this.s.inBatch) return null;
    const today = this.s.today();
    const items = this.automaticItems();
    const shown = this.announced();
    const fresh = toAnnounce(items, shown, today);
    const notice = this.noticeOf(fresh, {}, true);
    if (!notice) return null;
    const { last, before } = this.notices.get(this.s.info) ?? { last: today, before: null };
    this.noteNotices({ last, before, shown: { ...keptNotices(items, shown, today), ...Object.fromEntries(fresh.map((i) => [i.id, today])) } });
    this.justShown = new Set(fresh.map((i) => i.id));
    this.s.tx(() => this.record(null, RECORDING_RETENTION_ENTITY, 'auto', 'auto_announced', `Effacement automatique annoncé à l’écran : ${noticeCount(notice)}, ${noticeDates(notice)}`, { sounds: notice.sounds, transcripts: notice.transcripts }));
    return notice;
  }

  /**
   * Activation (avec l'empreinte de l'aperçu courant) ou désactivation de l'application automatique d'une règle ;
   * jamais activée par défaut (R-31).
   */
  setAutoRetention(p: { kind: RetentionKind; enabled: boolean; fingerprint?: string | undefined }): RecordingSettings {
    const rule = this.rule(p.kind);
    if (p.enabled) {
      if (rule.days === null) throw new PosError('VALIDATION', `Aucune règle de conservation n’est réglée pour « ${RETENTION_LABELS[p.kind]} » : rien à appliquer automatiquement.`);
      const preview = this.previewRetention(p.kind);
      if (!p.fingerprint || preview.fingerprint !== p.fingerprint) {
        throw new PosError('CONFLICT', 'Revoyez l’aperçu de ce qui serait supprimé maintenant avant d’activer l’application automatique : rien n’a été modifié.');
      }
      this.s.tx(() => {
        this.putRule(p.kind, { ...rule, auto: { enabledBy: this.s.actor.name, enabledAt: this.s.now() } });
        this.restartNotices();
        this.record(
          null,
          RECORDING_RETENTION_ENTITY,
          p.kind,
          'auto_enabled',
          `Conservation — ${RETENTION_LABELS[p.kind]} : application automatique activée (règle de ${this.span(rule.days ?? 0, rule.from)}, à chaque ouverture de l’Espace de travail ; aperçu vu : ${plural(preview.candidates.length, 'élément', 'éléments')})`,
          { days: rule.days, previewed: preview.candidates.length },
        );
      });
    } else if (rule.auto) {
      this.s.tx(() => {
        this.putRule(p.kind, { ...rule, auto: null });
        this.record(null, RECORDING_RETENTION_ENTITY, p.kind, 'auto_disabled', `Conservation — ${RETENTION_LABELS[p.kind]} : application automatique désactivée`);
      });
    }
    return this.settings();
  }

  /**
   * Application automatique des règles activées (à l'ouverture de l'espace) : même suppression et même trace qu'une
   * application confirmée, auteur « Conservation automatique (activée par …) ». Rien si aucune règle n'est activée, ni ce qui n'a pas été
   * annoncé à l'écran depuis assez longtemps (D-1441).
   */
  applyAutomaticRetention(): RetentionRun[] {
    const kinds = (['audio', 'transcript'] as const).filter((kind) => this.rule(kind).auto && this.rule(kind).days !== null);
    if (!this.notices || kinds.length === 0) return [];
    const today = this.s.today();
    const items = this.automaticItems();
    const shown = keptNotices(items, this.announced(), today);
    const passed = this.notices.get(this.s.info);
    const before = !passed || passed.last > today ? null : passed.last === today ? passed.before : passed.last;
    // Noté avant d'effacer : si le poste ou l'espace refuse l'écriture, rien ne part.
    this.noteNotices({ last: today, before, shown });
    const served = new Set(items.filter((i) => noticeServed(i, shown, today, before)).map((i) => i.id));
    return kinds.flatMap((kind) => {
      const preview = this.previewRetention(kind);
      const candidates = preview.candidates.filter((c) => served.has(c.id));
      const auto = preview.rule.auto!;
      return candidates.length > 0 ? [this.performRetention(kind, { ...preview, candidates }, `Conservation automatique (activée par ${auto.enabledBy} le ${formatDateFr(localDay(auto.enabledAt))})`, true)] : [];
    });
  }

  retryAudioPurges(): void {
    retryAudioPurges(this.s);
  }

  applyRetention(p: { kind: RetentionKind; fingerprint: string }): RetentionRun {
    const preview = this.previewRetention(p.kind);
    if (preview.rule.days === null) throw new PosError('VALIDATION', `Aucune règle de conservation n’est réglée pour « ${RETENTION_LABELS[p.kind]} » : rien n’est supprimé.`);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'Les éléments concernés ont changé depuis l’aperçu : rien n’a été supprimé. Revoyez l’aperçu.');
    return this.performRetention(p.kind, preview, this.s.actor.name, false);
  }

  /** Mots d'une transcription effacés de la base ; `run` : règle de conservation qui le demande, `null` : geste d'une personne (D-1246). */
  protected eraseText(transcriptId: string, at: string, who: string, run: string | null): void {
    this.s.db.run("UPDATE recording_transcripts SET text = '', segments = '[]', deleted_at = ?, deleted_by = ?, retention_run_id = ? WHERE id = ?", at, who, run, transcriptId);
    // Citations des actions extraites, dérivées du texte : retirées avec lui (R-31, MC30-M-2, choix prudent de la
    // coordination, réversible), même transaction et même trace.
    for (const proposalId of this.extractedProposalIds(transcriptId)) this.s.db.run('DELETE FROM recording_excerpts WHERE proposal_id = ?', proposalId);
  }

  protected performRetention(kind: RetentionKind, preview: RetentionPreview, who: string, automatic: boolean): RetentionRun {
    const p = { kind };
    const id = newId();
    const now = this.s.now();
    const days = preview.rule.days!;
    this.s.tx(() => {
      for (const c of preview.candidates) {
        if (p.kind === 'audio') {
          this.s.db.run('INSERT INTO recording_audio_purges (recording_id, run_id, requested_at) VALUES (?, ?, ?)', c.id, id, now);
          this.s.db.run('UPDATE recordings SET audio_deleted_at = ?, audio_deleted_by = ?, retention_run_id = ? WHERE id = ?', now, who, id, c.id);
        } else {
          this.eraseText(c.id, now, who, id);
        }
      }
      this.s.db.run(
        'INSERT INTO recording_retention_runs (id, kind, days, justification, deleted_ids, at, by_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id,
        p.kind,
        days,
        preview.rule.justification ?? '',
        JSON.stringify(kind === 'audio' ? [] : preview.candidates.map((c) => c.id)),
        now,
        who,
      );
      if (kind === 'audio') {
        this.record(null, RECORDING_RETENTION_ENTITY, id, 'purge_requested',
          `Conservation audio : ${plural(preview.candidates.length, 'retrait demandé', 'retraits demandés')} ; suppression physique à vérifier`,
          { kind, requested: preview.candidates.length, automatic });
      } else {
        this.record(null, RECORDING_RETENTION_ENTITY, id, automatic ? 'applied_auto' : 'applied',
          `Conservation appliquée${automatic ? ' automatiquement' : ''} — ${RETENTION_LABELS[kind]} : ${plural(preview.candidates.length, 'élément supprimé', 'éléments supprimés')} (règle de ${this.span(days, preview.rule.from)}) ; les sauvegardes déjà faites ne sont pas modifiées`,
          { kind, deleted: preview.candidates.length, automatic });
        if (automatic) this.putRule(kind, { ...this.rule(kind), lastAutoRun: { at: now, deleted: preview.candidates.length } });
      }
    });
    if (kind === 'transcript') return { id, kind, days, at: now, by: who, deleted: preview.candidates.length };
    // La décision est durable avant le retrait des fichiers. Toute panne laisse une entrée à reprendre.
    // Réessayer aussi les décisions antérieures, même si l'aperçu courant n'a plus de candidat.
    this.retryAudioPurges();
    const pending = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_audio_purges WHERE completed_at IS NULL')!.n);
    const deleted = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_audio_purges WHERE run_id = ? AND completed_at IS NOT NULL', id)!.n);
    this.s.tx(() => {
      this.record(null, RECORDING_RETENTION_ENTITY, id, automatic ? 'applied_auto' : 'applied',
        `Conservation appliquée${automatic ? ' automatiquement' : ''} — ${RETENTION_LABELS[kind]} : ${plural(deleted, 'élément supprimé', 'éléments supprimés')} (règle de ${this.span(days, preview.rule.from)})${pending ? ` ; ${plural(pending, 'suppression physique encore en attente', 'suppressions physiques encore en attente')} sur ce poste` : ''} ; les sauvegardes déjà faites ne sont pas modifiées`,
        { kind, deleted, pending, automatic });
      if (automatic) this.putRule(kind, { ...this.rule(kind), lastAutoRun: { at: now, deleted } });
    });
    return { id, kind, days, at: now, by: who, deleted, pending };
  }

  /* ---------------------------------------------------------------------------------- Réunion */

  /** Réunion lue par le dispatcher (contrôles compris) : projet, titre, date, participants. */
  /** Un projet clôturé ou archivé est en lecture seule, enregistrements compris (UC-22) : même refus que les autres modules. */
  protected assertProjectWritable(projectId: string): void {
    this.s.projects.assertWritable(this.s.projects.get(projectId));
  }

  protected async meetingInfo(meetingId: string) {
    const m = await this.call('meetings.get', { meetingId });
    return {
      id: m.meeting.id,
      title: m.meeting.title,
      projectId: m.meeting.projectId,
      date: m.date,
      participants: m.participants.map((x) => ({ name: x.name, role: x.role })),
    };
  }

  protected toConsent(r: ConsentRow): RecordingConsent {
    return {
      id: r.id,
      meetingId: r.meeting_id,
      kind: r.kind,
      decision: r.decision,
      participantsInformed: r.participants_informed === 1,
      note: r.note,
      recordingId: r.recording_id,
      configId: r.config_id,
      destination: r.destination,
      dataSent: parseJson(r.data_sent, []),
      used: !!r.used_at,
      at: r.at,
      by: r.by_name,
    };
  }

  /**
   * Dernière décision d'enregistrement de la réunion, dans l'ordre d'enregistrement (`rowid`), jamais selon l'heure du
   * poste, qui peut reculer (M2R1-M-5).
   */
  protected lastRecordingDecision(meetingId: string): ConsentRow | null {
    return this.s.db.get<ConsentRow>("SELECT * FROM recording_consents WHERE meeting_id = ? AND kind = 'recording' ORDER BY rowid DESC LIMIT 1", meetingId) ?? null;
  }

  /** Accord d'enregistrement en vigueur : la dernière décision de la réunion, si elle est « accordé ». */
  protected currentRecordingConsent(meetingId: string): ConsentRow | null {
    const last = this.lastRecordingDecision(meetingId);
    return last && last.decision === 'granted' ? last : null;
  }

  /** État de l'accord d'enregistrement de la réunion (dernière décision), affiché dans les aperçus d'envoi. */
  protected recordingConsentState(meetingId: string): RecordingConsentState {
    const last = this.lastRecordingDecision(meetingId);
    return { inForce: last?.decision === 'granted', decision: last?.decision ?? null, at: last?.at ?? null, by: last?.by_name ?? null };
  }

  /**
   * Décision M2-M-5 (coordination, suite de R-31) : tant que l'accord d'enregistrement de la réunion n'est pas en
   * vigueur (retiré, ou refusé ensuite), aucun envoi de son audio ni de sa transcription, même avec un accord d'envoi,
   * et quel que soit le moteur ou l'assistant (même sur ce poste).
   */
  protected requireRecordingConsent(meetingId: string): void {
    const stop = this.sendRefusal(meetingId);
    if (stop) throw new PosError('VALIDATION', stop.message, { cause: stop.cause });
  }

  protected sendRefusal(meetingId: string): SendStop | null {
    const st = this.recordingConsentState(meetingId);
    if (st.inForce) return null;
    const why = st.decision === 'withdrawn' ? 'retiré' : st.decision === 'refused' ? 'refusé' : 'absent';
    return {
      cause: st.decision === 'withdrawn' ? 'accord d’enregistrement retiré' : st.decision === 'refused' ? 'accord d’enregistrement refusé' : 'accord d’enregistrement absent',
      message: `L’accord d’enregistrement de cette réunion est ${why}${st.at ? ` (${formatDateTime(st.at)}, ${st.by})` : ''} : aucun envoi de son audio ni de sa transcription tant qu’il n’est pas de nouveau accordé.`,
    };
  }

  /**
   * Retrait (ou refus) de l'accord d'enregistrement enregistré après la décision ou l'accord d'envoi `markerId`, dans
   * l'ordre d'enregistrement : même redonné ensuite, le résultat d'un envoi commencé avant n'est pas conservé
   * (décision M2R2-M-2) ; le nouvel accord vaut pour les envois suivants.
   */
  protected withdrawnSince(meetingId: string, markerId: string): SendStop | null {
    // Repère inconnu ou pris dans une autre réunion : refus, jamais « permis » (M2R3-M-1).
    // Le repère doit être un accord (d'enregistrement ou d'envoi) « accordé » de cette réunion (M2R3-M-1, M2R4-M-3).
    const marker = this.s.db.get<{ meeting_id: string; decision: string }>('SELECT meeting_id, decision FROM recording_consents WHERE id = ?', markerId);
    if (!marker || marker.meeting_id !== meetingId || marker.decision !== 'granted') return { cause: 'repère de l’envoi introuvable', message: 'Repère de l’envoi introuvable pour cette réunion.' };
    const w = this.s.db.get<ConsentRow>(
      `SELECT * FROM recording_consents WHERE meeting_id = ? AND kind = 'recording' AND decision <> 'granted'
         AND rowid > (SELECT rowid FROM recording_consents WHERE id = ?) ORDER BY rowid LIMIT 1`,
      meetingId,
      markerId,
    );
    if (!w) return null;
    return {
      cause: w.decision === 'withdrawn' ? 'accord d’enregistrement retiré pendant l’envoi' : 'accord d’enregistrement refusé pendant l’envoi',
      message: `L’accord d’enregistrement de cette réunion a été ${w.decision === 'withdrawn' ? 'retiré' : 'refusé'} (${formatDateTime(w.at)}, ${w.by_name}) pendant l’envoi : même redonné depuis, il ne couvre que les envois suivants.`,
    };
  }

  /** Relu par `providers.run` avant chaque partie d'une extraction et avant de conserver les propositions. */
  sendAllowed(p: { transcriptId: string; consentId: string }): { allowed: boolean; reason: string | null } {
    const t = this.transcriptRow(p.transcriptId);
    // Transcription supprimée pendant l'envoi : arrêt (M2R2-M-3).
    const stop = t.deleted_at
      ? { cause: textGoneBy(t).cause, message: `La transcription a été supprimée ${textGoneBy(t).words} le ${formatDateTime(t.deleted_at)} pendant l’envoi.` }
      : (this.sendRefusal(t.meeting_id) ?? this.withdrawnSince(t.meeting_id, p.consentId));
    return { allowed: !stop, reason: stop?.message ?? null };
  }

  protected transcripts(recordingId: string): TranscriptSummary[] {
    return this.s.db
      .all<TranscriptRow>('SELECT * FROM recording_transcripts WHERE recording_id = ? ORDER BY version', recordingId)
      .map((t) => this.toTranscriptSummary(t));
  }

  protected toTranscriptSummary(t: TranscriptRow): TranscriptSummary {
    const extractions = this.s.db
      .all<{ id: string; at: string; by_name: string; proposal_ids: string }>('SELECT * FROM recording_extractions WHERE transcript_id = ? AND text_sha256 = ? ORDER BY at', t.id, t.text_sha256)
      .map((e) => ({
        id: e.id,
        at: e.at,
        by: e.by_name,
        proposals: parseJson<string[]>(e.proposal_ids, []).length,
      }));
    return {
      id: t.id,
      recordingId: t.recording_id,
      version: Number(t.version),
      language: t.language,
      providerLabel: t.provider_label,
      model: t.model,
      destination: t.destination,
      characters: Number(t.characters),
      textSha256: t.text_sha256,
      createdAt: t.created_at,
      createdBy: t.created_by,
      deletedAt: t.deleted_at,
      deletedBy: !t.deleted_at ? null : t.retention_run_id ? 'retention' : 'by_hand',
      correctedFrom: t.corrected_from === null || t.corrected_from === undefined ? null : Number(t.corrected_from),
      extractions,
      ...this.partialOf(t),
      retention: this.dueOf('transcript', { meetingId: t.meeting_id, projectId: t.project_id, createdAt: t.created_at, recordedAt: this.row(t.recording_id).created_at, firstTextAt: this.firstTextAt(t.recording_id), deletedAt: t.deleted_at }),
    };
  }

  protected toSummary(r: RecordingRow, meetingTitle?: string): RecordingSummary {
    let title = meetingTitle;
    if (title === undefined) {
      try {
        title = this.s.items.get(r.meeting_id).title;
      } catch {
        title = r.meeting_id;
      }
    }
    return {
      id: r.id,
      meetingId: r.meeting_id,
      meetingTitle: title,
      projectId: r.project_id,
      fileName: r.file_name,
      mimeType: r.mime_type,
      size: Number(r.size),
      sha256: r.sha256,
      createdAt: r.created_at,
      createdBy: r.created_by,
      audioDeletedAt: isTranscriptSource(r) ? null : r.audio_deleted_at,
      audioPurgePending: audioPurgePending(this.s, r.id),
      transcripts: this.transcripts(r.id),
      source: isTranscriptSource(r) ? 'transcript' : 'audio',
      gaps: this.recordingGaps(r.id),
      audioDeletedBy: isTranscriptSource(r) || !r.audio_deleted_at ? null : r.retention_run_id ? 'retention' : r.audio_deleted_cause === REMOVED_BY_HAND ? 'by_hand' : 'after_transcription',
      audioRetention: isTranscriptSource(r) ? null : this.dueOf('audio', { meetingId: r.meeting_id, projectId: r.project_id, createdAt: r.created_at, recordedAt: r.created_at, deletedAt: r.audio_deleted_at }),
      provenance: isTranscriptSource(r) ? { platform: r.source_platform ?? '', authorizedBy: r.authorized_by ?? '', authorizedOn: r.authorized_on ?? null } : null,
    };
  }

  /** Intervalles non recueillis de la capture qui a produit l'enregistrement (`null` : aucune capture ou aucun relevé). */
  protected recordingGaps(recordingId: string): RecordingSummary['gaps'] {
    const c = this.s.db.get<{ gaps: string | null }>('SELECT gaps FROM recording_captures WHERE recording_id = ? LIMIT 1', recordingId);
    return c ? parseGaps(c.gaps) : null;
  }

  /** Relevé des intervalles d'une capture, réécrit seulement s'il existe (une capture ancienne sans relevé reste `NULL`). */
  protected writeGaps(c: CaptureRow, change: (gaps: NonNullable<ReturnType<typeof parseGaps>>) => ReturnType<typeof parseGaps>): void {
    const gaps = parseGaps(c.gaps);
    if (gaps === null) return;
    this.s.db.run('UPDATE recording_captures SET gaps = ? WHERE id = ?', JSON.stringify(change(gaps)), c.id);
  }

  /** Chemins du son (envoi, lecture, remise, partage) : refusés pour une transcription importée (RD-1e). */
  protected assertHasSound(r: RecordingRow, cause = false): void {
    if (isTranscriptSource(r)) throw new PosError('VALIDATION', NO_SOUND_MESSAGE, cause ? { cause: 'source sans son' } : undefined);
  }

  protected row(id: string): RecordingRow {
    const r = this.s.db.get<RecordingRow>('SELECT * FROM recordings WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Enregistrement introuvable : ${id}`);
    return r;
  }

  /** Mandat D-288, rd-4g : fin de la partielle et version complète plus récente qui la remplace (aucune pour une complète). */
  protected partialOf(t: TranscriptRow): { partialUntilMs: number | null; replacedBy: number | null; replacedByPartial: boolean } {
    if (t.partial_until_ms === null || t.partial_until_ms === undefined) return { partialUntilMs: null, replacedBy: null, replacedByPartial: false };
    // Remplaçante : la première version plus récente, non supprimée, rendue par le moteur (pas une correction), complète ou
    // partielle allant au moins aussi loin (relance 2).
    const next = this.s.db.get<{ version: number; partial_until_ms: number | null }>(
      'SELECT version, partial_until_ms FROM recording_transcripts WHERE recording_id = ? AND version > ? AND deleted_at IS NULL AND corrected_from IS NULL AND (partial_until_ms IS NULL OR partial_until_ms >= ?) ORDER BY version LIMIT 1',
      t.recording_id,
      t.version,
      t.partial_until_ms,
    );
    return { partialUntilMs: Number(t.partial_until_ms), replacedBy: next ? Number(next.version) : null, replacedByPartial: !!next && next.partial_until_ms !== null };
  }

  protected measureState(): { enabled: boolean; rows: TranscriptionMeasure[] } {
    const v = this.setting<{ enabled?: boolean; rows?: TranscriptionMeasure[] }>('transcription_measures')?.value;
    return { enabled: v?.enabled === true, rows: Array.isArray(v?.rows) ? v!.rows!.slice(-MEASURE_MAX_ROWS) : [] };
  }

  /** Une ligne par transcription quand la mesure est activée ; une erreur d'écriture ne gêne jamais la transcription. */
  protected recordMeasure(input: MeasureInput): void {
    try {
      const st = this.measureState();
      if (!st.enabled) return;
      this.s.tx(() => this.putSetting('transcription_measures', { enabled: true, rows: appendMeasure(st.rows, buildMeasure(input)) }));
    } catch {
      /* la mesure est facultative : aucune erreur ne remonte */
    }
  }

  /** Propositions de toutes les extractions d'une transcription (citations propres au poste, Q3, ADK9-6). */
  protected extractedProposalIds(transcriptId: string): string[] {
    return this.s.db
      .all<{ proposal_ids: string }>('SELECT proposal_ids FROM recording_extractions WHERE transcript_id = ? ORDER BY at', transcriptId)
      .flatMap((e) => parseJson<string[]>(e.proposal_ids, []));
  }

  /** Citations propres au poste des actions extraites (rendues seulement avec la transcription, MC30-M-1). */
  protected excerptsOf(transcriptId: string): TranscriptDetail['excerpts'] {
    return this.extractedProposalIds(transcriptId).flatMap((id) => {
      const x = this.s.db.get<{ proposal_id: string; excerpt: string; created_at: string }>('SELECT * FROM recording_excerpts WHERE proposal_id = ?', id);
      return x ? [{ proposalId: x.proposal_id, excerpt: x.excerpt, createdAt: x.created_at }] : [];
    });
  }

  /* --------------------------------------------------------------------------------- Extraction */

  protected transcriptRow(id: string): TranscriptRow {
    const t = this.s.db.get<TranscriptRow>('SELECT * FROM recording_transcripts WHERE id = ?', id);
    if (!t) throw new PosError('NOT_FOUND', `Transcription introuvable : ${id}`);
    return t;
  }
}
