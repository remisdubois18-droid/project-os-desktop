/**
 * Service des enregistrements (UC-30, UC-31 ; R-31 ; décisions D2-2, D2-6, D2-7, D2-10).
 *
 * - Aucun enregistrement sans accord d'enregistrement en vigueur pour la réunion (après la notice aux participants) ;
 *   aucun envoi d'audio sans accord d'envoi tracé **pour cet envoi** (jeton à usage unique, remis par
 *   `recordings.redeemSendConsent` au moteur `providers.transcribe`, appelé par le dispatcher).
 * - La réunion (projet, titre, participants) est lue par `meetings.get` (dispatcher) ; jamais les tables d'un autre
 *   module ; les actions extraites passent par l'assistant existant (`providers.preview`/`providers.run`) et sont des
 *   propositions du noyau (D2-6).
 * - Conservation : deux règles séparées, sans durée par défaut ; aperçu, application explicite, trace.
 *
 * US-053 (D-343) : le service est découpé par sous-domaine en couches qui s'héritent, chacune n'appelant que les
 * couches au-dessous d'elle : socle (`service-base.ts` : réglages, avis, conservation, consentement, résumés) →
 * captation au micro et imports (`service-capture.ts`) → ce fichier (envoi et transcription, mesures, audio, correction,
 * extraction des actions). Aides sans état : `service-support.ts`.
 */
import { randomBytes } from 'node:crypto';
import { extname, join } from 'node:path';
import type { AssistantRunResult } from '../../../core/contracts/api/providers';
import { RECORDING_MAX_BYTES, type ExtractionPreview, type RecordingAudioData, type RecordingRemoval, type RecordingRemoved, type RecordingSummary, type RedeemedSend, type SendPreview, type TranscriptDetail } from '../../../core/contracts/api/recordings';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { formatDateTime } from '../../../core/domain/dates';
import { plural } from '../../../core/domain/text';
import { newId } from '../../../core/domain/ids';
import { ONLINE_FORBIDDEN, sentSoundName } from '../../../core/providers/project-rules';
import { replyAskedOf, uploadLimit } from '../../../core/providers/transcription';
import { LOCAL_STT_MAX_WAV_BYTES, localWavProblem } from '../../../core/providers/localStt';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from '../../util/fs';
import { checksumOf, sha256 } from '../../util/hash';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { parseJson } from '../../util/json';
import { isSameSound, soundPath } from '../../workspace/sound-file';
import { audioPurgePending } from './purge';
import type { TranscriptionSegment } from '../../../core/providers/catalog';
import { activeTranscriptionRun, cancelTranscriptionRun, readTranscriptionRun } from '../../util/transcription-run';
import type { PartialTranscriptKept, TranscriptionMeasures, TranscriptionProgress } from '../../../core/contracts/api/recordings';
import { LOCAL_STT_PASSAGES_SUFFIX, partialUntilLabel } from '../../../core/contracts/api/recordings';
import { hasTimings, withVoices } from '../../../core/recordings/voices';
import { separateTurns } from './service-voices';
import { measureOutcome, medianRatio } from '../../../core/recordings/transcription-measure';
import { cpus, platform, release, totalmem } from 'node:os';
import { type ConsentRow, GENERIC_SEND_CAUSE, PARTIAL_MAX_PASSAGES, RECORDING_CONSENT_ENTITY, RECORDING_ENTITY, RECORDING_TRANSCRIPT_ENTITY, REMOVED_BY_HAND, type RecordingRow, SEND_CAUSES, SEND_TOKEN_MINUTES, type SendStop, type TranscriptRow, goneBy, isTranscriptSource, textGoneBy, tokenHash } from './service-support';
import { RecordingCapture } from './service-capture';


export class RecordingService extends RecordingCapture {
  /** Enregistrements dont une transcription est en cours, sur ce poste ou par un service en ligne. */
  private readonly transcribing = new Set<{ recordingId: string }>();

  list(p: { projectId?: string | undefined; meetingId?: string | undefined } = {}): RecordingSummary[] {
    // Sans filtre, les enregistrements d'un projet supprimé ne sont pas listés (A5, Q3) ; par projet ou par réunion, la
    // lecture par identifiant reste permise, et la règle de conservation les voit toujours (elle ne passe pas par ici).
    const unfiltered = !p.projectId && !p.meetingId;
    return this.s.db
      .all<RecordingRow>(
        `SELECT * FROM recordings WHERE (? IS NULL OR project_id = ?) AND (? IS NULL OR meeting_id = ?)
           AND (? = 0 OR NOT EXISTS (SELECT 1 FROM projects pr WHERE pr.id = recordings.project_id AND pr.deleted_at IS NOT NULL)) ORDER BY created_at`,
        p.projectId ?? null,
        p.projectId ?? null,
        p.meetingId ?? null,
        p.meetingId ?? null,
        unfiltered ? 1 : 0,
      )
      .map((r) => this.toSummary(r));
  }

  /* ------------------------------------------------------------------------------- Transcription */

  private async sendContext(p: { recordingId: string; configId: string; language?: string | undefined }) {
    const r = this.row(p.recordingId);
    this.assertHasSound(r);
    if (r.audio_deleted_at && audioPurgePending(this.s, r.id)) throw new PosError('VALIDATION', 'L’audio est inaccessible : sa suppression physique est encore en attente sur ce poste.');
    if (r.audio_deleted_at) throw new PosError('VALIDATION', `L’audio de cet enregistrement a été supprimé ${goneBy(r).words} : plus rien à transcrire.`);
    const recordingConsent = this.recordingConsentState(r.meeting_id);
    const config = await this.call('providers.get', { id: p.configId });
    if (config.capability !== 'transcription') throw new PosError('VALIDATION', `« ${config.label} » n’est pas un moteur de transcription.`);
    if (!config.enabled) throw new PosError('VALIDATION', `La connexion « ${config.label} » n’est pas activée : activez-la dans « Services d’IA » avant tout envoi.`);
    if (config.sendsOutside && r.project_id && (await this.call('assistantSettings.projectRules', { projectId: r.project_id })).onlineForbidden) throw new PosError('FORBIDDEN', ONLINE_FORBIDDEN);
    // Limite d'envoi : le moteur du poste n'envoie rien, seule la durée du son le borne (`LOCAL_STT_MAX_SECONDS`, G-reunions-5).
    const limit = uploadLimit(config.baseUrl);
    if (!config.embedded && Number(r.size) > limit.maxBytes) {
      throw new PosError('VALIDATION', `Cet enregistrement est trop gros pour ce service en ligne (${limit.text}) : rien n’est envoyé. Transcrivez-le sur ce poste, ou découpez-le.`);
    }
    const timed = config.embedded || replyAskedOf({ baseUrl: config.baseUrl ?? '', model: config.model ?? '', untimedModel: config.options.untimedModel }) !== 'text';
    const isVideo = r.mime_type.startsWith('video/');
    const dataSent = config.embedded
      ? [`${isVideo ? 'le son de la vidéo' : 'le fichier audio'} « ${r.file_name} » (${Math.ceil(Number(r.size) / 1024)} Ko), préparé et transcrit sur ce poste`, `la langue demandée${p.language ? ` (${p.language})` : ' si elle est choisie'}`, 'aucune donnée ne quitte le poste : le moteur de transcription est inclus dans l’application']
      : [`${isVideo ? 'la vidéo entière, image et son' : 'le fichier audio'} (${Math.ceil(Number(r.size) / 1024)} Ko), sous le nom « ${config.sendsOutside ? sentSoundName(r.file_name) : r.file_name} »`, `son type (${r.mime_type})${p.language ? ` et la langue demandée (${p.language})` : ''}`];
    const preview: SendPreview = {
      recording: { id: r.id, fileName: r.file_name, mimeType: r.mime_type, size: Number(r.size) },
      recordingConsent,
      config: { id: config.id, label: config.label, providerLabel: config.providerLabel, model: config.model ?? '', destination: config.destination, sendsOutside: config.sendsOutside, embedded: config.embedded },
      language: p.language ?? null,
      dataSent,
      url: config.embedded ? 'aucune adresse — moteur de transcription sur ce poste' : `${(config.baseUrl ?? '').replace(/\/+$/, '')}/audio/transcriptions`,
      maxUploadBytes: config.embedded ? RECORDING_MAX_BYTES : limit.maxBytes,
      timed,
      fingerprint: checksumOf({ recording: [r.id, r.sha256], config: [config.id, config.rev, config.baseUrl, config.model], language: p.language ?? null, timed }),
    };
    return { r, config, preview };
  }

  async previewSend(p: { recordingId: string; configId: string; language?: string | undefined }): Promise<SendPreview> {
    return (await this.sendContext(p)).preview;
  }

  async transcribe(p: { recordingId: string; configId: string; language?: string | undefined; fingerprint: string; consent: true; decodedWav?: Uint8Array | undefined; decodeMs?: number | undefined; dropAudio?: true | undefined }): Promise<TranscriptDetail> {
    const { r, preview } = await this.sendContext(p);
    this.assertProjectWritable(r.project_id);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'L’audio ou le réglage du moteur a changé depuis l’aperçu : rien n’a été envoyé. Revoyez l’aperçu.');
    this.requireRecordingConsent(r.meeting_id);
    if (p.consent !== true) throw new PosError('VALIDATION', 'L’accord explicite pour cet envoi est obligatoire.');
    // Moteur embarqué (R-34) : l'audio décodé par l'écran (WAV 16 kHz mono, borné) est écrit dans le dossier
    // privé du poste, hors de l'Espace de travail, le temps de la transcription, puis effacé ; pour un moteur externe il est refusé.
    const embedded = preview.config.embedded;
    let wavPath: string | null = null;
    if (embedded) {
      if (!(p.decodedWav instanceof Uint8Array) || p.decodedWav.byteLength === 0) throw new PosError('VALIDATION', 'Le son préparé est exigé par le moteur du poste : relancez la transcription depuis l’écran de la réunion.');
      if (p.decodedWav.byteLength > LOCAL_STT_MAX_WAV_BYTES) throw new PosError('VALIDATION', `Le son préparé dépasse la borne du moteur (${Math.round(LOCAL_STT_MAX_WAV_BYTES / 1024 / 1024)} Mio) : rien n’a été transcrit.`);
      const problem = localWavProblem(p.decodedWav);
      if (problem) throw new PosError('VALIDATION', `Le son préparé est refusé (${problem}).`);
      wavPath = join(this.contents().privateDir(), `${newId()}.wav`);
    } else if (p.decodedWav !== undefined) {
      throw new PosError('VALIDATION', 'Le son préparé ne se remet qu’au moteur du poste : rien n’a été envoyé.');
    }
    // Mode de mesure (facultatif) : seulement des nombres et des genres d'erreur de la liste fermée (`transcription-measure.ts`).
    const startedAt = Date.now();
    let engineMs: number | null = null;
    let produced: { text: string; passages: number } | null = null;
    let failure: unknown = null;
    const audioSeconds = embedded && p.decodedWav ? Math.max(0, p.decodedWav.byteLength - 44) / 32000 : null;
    const running = { recordingId: r.id };
    this.transcribing.add(running);
    try {
    if (wavPath) writeFileSync(wavPath, p.decodedWav!, { flag: 'wx', mode: 0o600 });
    // Accord d'envoi tracé pour CET envoi : jeton à usage unique, seulement son empreinte est conservée.
    const token = randomBytes(32).toString('hex');
    const consentId = newId();
    const title = this.toSummary(r).meetingTitle;
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, recording_id, config_id, destination, data_sent, language, token_sha256, expires_at, at, by_name)
         VALUES (?, ?, ?, 'external_send', 'granted', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        consentId,
        r.meeting_id,
        r.project_id,
        r.id,
        p.configId,
        preview.config.destination,
        JSON.stringify(preview.dataSent),
        preview.language,
        tokenHash(token, this.s.actor.id),
        new Date(new Date(this.s.now()).getTime() + SEND_TOKEN_MINUTES * 60_000).toISOString(),
        this.s.now(),
        this.s.actor.name,
      );
      this.record(
        r.project_id,
        RECORDING_CONSENT_ENTITY,
        consentId,
        'send_granted',
        embedded
          ? `Transcription locale de « ${r.file_name} » (réunion « ${title} ») accordée (${preview.config.label}, modèle ${preview.config.model}) : aucune donnée ne quitte le poste`
          : `Envoi de l’audio « ${r.file_name} » (réunion « ${title} ») accordé vers ${preview.config.destination} (${preview.config.label}, modèle ${preview.config.model})`,
        { recordingId: r.id },
      );
    });
    let out;
    const engineStart = Date.now();
    try {
      out = await this.call('providers.transcribe', { recordingId: r.id, configId: p.configId, consentToken: token, ...(wavPath ? { localWavPath: wavPath } : {}) });
    } catch (e) {
      const text = errorMessages(e).join(' ');
      // Cause en donnée (M2R5-M-4), comme la trace `discarded` : celle du refus à la remise, sinon échec de l'envoi.
      const details = e instanceof PosError ? (e.details as { cause?: unknown } | undefined) : undefined;
      const cause = typeof details?.cause === 'string' && SEND_CAUSES.has(details.cause) ? details.cause : GENERIC_SEND_CAUSE;
      // Annulation demandée par la personne : tracée comme telle (`cancelled`), pas comme un échec.
      const cancelled = e instanceof PosError && e.code === 'CANCELLED';
      // Mandat D-288, rd-4g (RD-4g) : passages déjà reçus du moteur du poste gardés comme transcription partielle, dans la
      // même transaction que la trace de l'arrêt ; rien sans passage reçu, ni si l'envoi a été arrêté entre-temps.
      const passages = wavPath ? this.receivedPassages(wavPath) : [];
      let longerPartial: { version: number; untilMs: number } | null = null;
      const kept = this.s.tx(() => {
        // Une transcription complète déjà là (non supprimée) n'est jamais devancée par une partielle : rien n'est gardé.
        const complete = this.s.db.get('SELECT 1 AS x FROM recording_transcripts WHERE recording_id = ? AND partial_until_ms IS NULL AND deleted_at IS NULL LIMIT 1', r.id);
        // Relance 2 : une partielle précédente qui va plus loin reste la seule gardée ; la nouvelle ne la remplace que si elle va au moins aussi loin.
        const previous = this.s.db.get<{ version: number; partial_until_ms: number | null }>('SELECT version, partial_until_ms FROM recording_transcripts WHERE recording_id = ? AND deleted_at IS NULL ORDER BY version DESC LIMIT 1', r.id);
        const newUntil = passages.reduce((m, x) => Math.max(m, x.endMs), 0);
        const longer = previous && previous.partial_until_ms !== null && Number(previous.partial_until_ms) > newUntil ? { version: Number(previous.version), untilMs: Number(previous.partial_until_ms) } : null;
        const partial = passages.length && !complete && !longer && !this.stoppedDuringSend(r.id, r.meeting_id, consentId) ? this.insertPartial(r, consentId, title, passages, { providerLabel: preview.config.providerLabel, model: preview.config.model, destination: preview.config.destination, language: preview.language }) : null;
        if (!partial && passages.length && longer) longerPartial = longer;
        const keptWords = partial
          ? `passages reçus gardés comme transcription partielle v${partial.version} (${partialUntilLabel(partial.untilMs)})`
          : passages.length && longer
            ? `passages reçus non gardés : la transcription partielle v${longer.version} va plus loin (${partialUntilLabel(longer.untilMs)})`
            : 'rien n’a été enregistré';
        if (cancelled) this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, consentId, 'cancelled', `Transcription de « ${r.file_name} » annulée à la demande, ${keptWords}`, { recordingId: r.id, cause: 'annulée' });
        else this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, consentId, 'failed', `Transcription de « ${r.file_name} » échouée, ${keptWords} : ${text}`, { recordingId: r.id, cause });
        return partial;
      });
      const longerKept = longerPartial as { version: number; untilMs: number } | null;
      if (!kept && longerKept) {
        const words = `la transcription partielle n° ${longerKept.version}, qui va plus loin (${partialUntilLabel(longerKept.untilMs)}), reste gardée ; les passages reçus cette fois ne le sont pas.`;
        const base = e instanceof PosError ? e : null;
        throw new PosError(base?.code ?? 'CONFLICT', cancelled ? `Transcription annulée : ${words}` : `${text} ${words.charAt(0).toUpperCase()}${words.slice(1)}`, (base?.details as Record<string, unknown> | undefined) ?? { kind: 'failed' });
      }
      if (kept) {
        const extra: PartialTranscriptKept = { partialTranscriptId: kept.id, partialVersion: kept.version, partialUntilMs: kept.untilMs };
        const words = `les passages reçus sont gardés comme transcription partielle n° ${kept.version} (${partialUntilLabel(kept.untilMs)}). Relancez la transcription pour obtenir le texte complet.`;
        const message = cancelled ? `Transcription annulée : ${words}` : `${text} Avant l’arrêt, ${words}`;
        const base = e instanceof PosError ? e : null;
        throw new PosError(base?.code ?? 'CONFLICT', message, { ...((base?.details as Record<string, unknown> | undefined) ?? { kind: 'failed' }), ...extra });
      }
      throw e;
    }
    engineMs = Date.now() - engineStart;
    produced = { text: out.result.text, passages: out.result.segments.length };
    // Envoi arrêté avant la réception (retrait, refus, audio supprimé par la conservation) : résultat non conservé,
    // tracé avec sa cause (M2R1-M-2, M2R2-M-2, décision M2R3-M-4).
    const late = this.stoppedDuringSend(r.id, r.meeting_id, consentId);
    if (late) {
      this.s.tx(() => this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, consentId, 'discarded', `Transcription de « ${r.file_name} » reçue après l’arrêt de l’envoi (${late.cause}) : non conservée`, { recordingId: r.id, cause: late.cause }));
      throw new PosError('CONFLICT', `${late.message} Reçu après l’arrêt de l’envoi : non conservé.`);
    }
    const id = newId();
    this.s.tx(() => {
      const version = (this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(version), 0) AS n FROM recording_transcripts WHERE recording_id = ?', r.id)?.n ?? 0) + 1;
      this.s.db.run(
        `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        r.id,
        r.meeting_id,
        r.project_id,
        version,
        out.result.text,
        JSON.stringify(out.result.segments),
        out.result.language,
        out.providerLabel,
        out.model,
        out.destination,
        consentId,
        sha256(out.result.text),
        out.result.text.length,
        this.s.now(),
        this.s.actor.name,
      );
      this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, id, 'created', `Transcription v${version} de « ${r.file_name} » (réunion « ${title} ») par ${out.configLabel} : ${out.result.text.length} caractères`, { recordingId: r.id });
    });
    // Son non gardé (RD-4d) : seulement ici, après la transaction qui a enregistré la transcription réussie ; jamais
    // après un échec, une annulation ou un résultat non conservé (sorties plus haut). Demande de purge durable (sans
    // règle de conservation : `run_id` NULL), puis suppression physique (`retryAudioPurges`, reprise à l'ouverture).
    if (p.dropAudio && !out.result.text.trim()) {
      // Aucun propos reconnu (texte vide) : ce n'est pas une transcription réussie ; le son est gardé pour recommencer
      // (autre langue, autre moteur). Règle « vide » de `transcription-measure.ts`.
      this.s.tx(() => this.record(r.project_id, RECORDING_ENTITY, r.id, 'audio_kept', 'Son gardé : aucun propos reconnu', { meetingId: r.meeting_id }));
    } else if (p.dropAudio && this.holdOf(r.project_id) !== null) {
      this.s.tx(() => this.record(r.project_id, RECORDING_ENTITY, r.id, 'audio_kept', 'Son gardé : le projet est gelé', { meetingId: r.meeting_id }));
    } else if (p.dropAudio) {
      const at = this.s.now();
      const dropped = this.s.tx(() => {
        this.s.db.run('INSERT INTO recording_audio_purges (recording_id, run_id, requested_at) VALUES (?, NULL, ?) ON CONFLICT (recording_id) DO NOTHING', r.id, at);
        this.s.db.run('UPDATE recordings SET audio_deleted_at = ?, audio_deleted_by = ? WHERE id = ? AND audio_deleted_at IS NULL', at, this.s.actor.name, r.id);
        this.record(r.project_id, RECORDING_ENTITY, r.id, 'audio_dropped', 'Son supprimé après la transcription (choix de la personne)', { meetingId: r.meeting_id });
        return true;
      });
      // Suppression physique : une panne n'efface pas le succès de la transcription ; la purge reste en attente, reprise à l'ouverture.
      if (dropped) {
        try {
          this.retryAudioPurges();
        } catch {
          /* purge en attente, tracée par `retryAudioPurges` ou reprise à l'ouverture de l'espace */
        }
      }
    }
    return this.transcript(id);
    } catch (e) {
      failure = e;
      throw e;
    } finally {
      this.transcribing.delete(running);
      // Fichier de travail du moteur embarqué : toujours effacé (succès, refus, panne), jamais laissé dans l'espace ;
      // le relevé des passages reçus (rd-4g) avec lui.
      if (wavPath) {
        rmSync(wavPath, { force: true });
        rmSync(wavPath + LOCAL_STT_PASSAGES_SUFFIX, { force: true });
      }
      const failed = failure !== null;
      const kind = failed ? ((failure as { code?: string; details?: { kind?: unknown } }).code === 'CANCELLED' ? 'cancelled' : (failure as { details?: { kind?: unknown } }).details?.kind) : null;
      this.recordMeasure({
        at: this.s.now(),
        engine: embedded ? 'poste' : 'service',
        audioSeconds,
        decodeMs: p.decodeMs ?? null,
        engineMs: embedded ? engineMs : null,
        totalMs: Date.now() - startedAt,
        passages: produced?.passages ?? null,
        characters: produced?.text.length ?? null,
        outcome: failed ? measureOutcome({ error: failure }) : measureOutcome({ text: produced?.text ?? '' }),
        errorKind: typeof kind === 'string' ? kind : null,
      });
    }
  }

  /**
   * Arrêt de l'envoi survenu pendant la transcription (audio supprimé, accord refusé ou retiré depuis l'accord d'envoi) :
   * **une seule règle** pour le résultat complet et pour la partielle (rd-4g) ; `null` si rien ne l'arrête.
   */
  private stoppedDuringSend(recordingId: string, meetingId: string, consentId: string): SendStop | null {
    const after = this.row(recordingId);
    const audioDeletedAt = after.audio_deleted_at;
    return audioDeletedAt
      ? { cause: goneBy(after).cause, message: `L’audio a été supprimé ${goneBy(after).words} le ${formatDateTime(audioDeletedAt)} pendant sa transcription.` }
      : (this.sendRefusal(meetingId) ?? this.withdrawnSince(meetingId, consentId));
  }

  /**
   * Mandat D-288, rd-4g : passages reçus du moteur du poste avant l'arrêt (relevé écrit par `localEngine.ts`), contrôlés
   * champ par champ, dans l'ordre et sans doublon d'instant ; une ligne mal formée (écriture coupée) est écartée.
   */
  private receivedPassages(wavPath: string): TranscriptionSegment[] {
    let raw: string;
    try {
      raw = readFileSync(wavPath + LOCAL_STT_PASSAGES_SUFFIX, 'utf8');
    } catch {
      return [];
    }
    const out: TranscriptionSegment[] = [];
    for (const line of raw.split('\n').slice(0, PARTIAL_MAX_PASSAGES)) {
      if (!line.trim()) continue;
      let x: unknown;
      try {
        x = JSON.parse(line);
      } catch {
        continue;
      }
      if (!x || typeof x !== 'object') continue;
      const { startMs, endMs, text } = x as Record<string, unknown>;
      if (typeof text !== 'string' || !text.trim() || typeof startMs !== 'number' || typeof endMs !== 'number' || !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs < startMs) continue;
      // Dans l'ordre du son, sans doublon : un passage qui ne commence pas après le précédent est écarté.
      if (out.length && startMs <= out[out.length - 1]!.startMs) continue;
      out.push({ startMs, endMs, text: text.trim(), speaker: null });
    }
    return out;
  }

  /** Mandat D-288, rd-4g : écrit la transcription partielle (nouvelle version), dans la transaction de l'appelant. */
  private insertPartial(r: RecordingRow, consentId: string, title: string, segments: TranscriptionSegment[], engine: { providerLabel: string; model: string; destination: string; language: string | null }): { id: string; version: number; untilMs: number } {
    const id = newId();
    const text = segments.map((x) => x.text).join(' ');
    const untilMs = Math.round(segments.reduce((m, x) => Math.max(m, x.endMs), 0));
    const version = (this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(version), 0) AS n FROM recording_transcripts WHERE recording_id = ?', r.id)?.n ?? 0) + 1;
    this.s.db.run(
      `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, partial_until_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      r.id,
      r.meeting_id,
      r.project_id,
      version,
      text,
      JSON.stringify(segments),
      engine.language,
      engine.providerLabel,
      engine.model,
      engine.destination,
      consentId,
      sha256(text),
      text.length,
      this.s.now(),
      this.s.actor.name,
      untilMs,
    );
    this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, id, 'partial', `Transcription partielle v${version} de « ${r.file_name} » (réunion « ${title} ») gardée, ${partialUntilLabel(untilMs)} : ${plural(segments.length, 'passage reçu', 'passages reçus')}, ${text.length} caractères`, { recordingId: r.id });
    return { id, version, untilMs };
  }

  /** Avancement de la transcription du poste en cours pour cet enregistrement (`null` sinon). */
  transcriptionProgress(p: { recordingId: string }): TranscriptionProgress | null {
    return readTranscriptionRun(p.recordingId);
  }

  /** Arrête le moteur du poste : rien n'est conservé ; la trace `cancelled` est écrite par la transcription interrompue. */
  cancelTranscription(p: { recordingId: string }): { cancelled: boolean } {
    return { cancelled: cancelTranscriptionRun(p.recordingId) };
  }

  /**
   * Fichiers de travail du moteur laissés dans l'Espace de travail par un arrêt brutal d'une version d'avant D-500 (la voix de la réunion ne doit pas rester sur le disque) :
   * effacés à l'ouverture de l'espace, sauf pendant qu'une transcription du poste tourne. Les enregistrements ordinaires
   * voisins ne sont pas touchés.
   */
  cleanEngineWorkDir(): void {
    if (activeTranscriptionRun()) return;
    const dir = join(this.s.info.directory, 'files', 'recordings', '.local-stt');
    if (!existsSync(dir)) return;
    for (const f of readdirSync(dir)) rmSync(join(dir, f), { recursive: true, force: true });
  }

  /* --------------------------------------------------------------------------------- Mode de mesure */

  /** Mode de mesure : réglage et lignes (désactivé et vide par défaut) ; description du poste comme la trousse de mesure de M. */
  measures(): TranscriptionMeasures {
    const st = this.measureState();
    return { enabled: st.enabled, rows: st.rows, medianRatio: medianRatio(st.rows), station: { system: `${platform()} ${release()}`, cores: cpus().length, memoryMb: Math.round(totalmem() / 1024 / 1024) } };
  }

  /** Active ou désactive la mesure (trace au Journal), ou efface les lignes ; désactiver garde les lignes. */
  setMeasure(p: { enabled?: boolean | undefined; clear?: true | undefined }): TranscriptionMeasures {
    if (p.enabled === undefined && !p.clear) throw new PosError('VALIDATION', 'Choisissez d’activer ou de désactiver la mesure, ou d’effacer les mesures.');
    const st = this.measureState();
    this.s.tx(() => {
      const enabled = p.enabled ?? st.enabled;
      this.putSetting('transcription_measures', { enabled, rows: p.clear ? [] : st.rows });
      const what = [p.enabled === undefined ? null : p.enabled ? 'mode de mesure activé' : 'mode de mesure désactivé', p.clear ? 'mesures effacées' : null].filter(Boolean).join(' ; ');
      this.record(null, RECORDING_CONSENT_ENTITY, 'measure', 'measure_set', `Mesure de la transcription : ${what}`);
    });
    return this.measures();
  }

  /**
   * Octets de l'audio (décodage pour le moteur embarqué, R-34) : mêmes contrôles de dossier, de taille et d'empreinte
   * qu'à la remise au moteur ; l'accord d'envoi reste exigé à la transcription (`recordings.transcribe`).
   */
  audioData(p: { recordingId: string }): RecordingAudioData {
    const r = this.row(p.recordingId);
    this.assertHasSound(r);
    if (r.audio_deleted_at && audioPurgePending(this.s, r.id)) throw new PosError('VALIDATION', 'L’audio est inaccessible : sa suppression physique est encore en attente sur ce poste.');
    if (r.audio_deleted_at) throw new PosError('VALIDATION', `L’audio de cet enregistrement a été supprimé ${goneBy(r).words} : rien à lire.`);
    const path = soundPath(this.s.db, this.s.info.directory, { path: join(this.s.info.directory, r.file_path), sha256: r.sha256 });
    if (path === null) throw new PosError('NOT_FOUND', 'Le fichier audio de cet enregistrement est introuvable dans l’Espace de travail.');
    if (statSync(path).size > RECORDING_MAX_BYTES) throw new PosError('VALIDATION', 'Audio au-delà de la taille maximale d’un enregistrement : refusé.');
    const data = new Uint8Array(readFileSync(path));
    if (sha256(data) !== r.sha256) throw new PosError('CONFLICT', 'L’audio a changé depuis son import : lecture refusée.');
    return { fileName: r.file_name, mimeType: r.mime_type, size: Number(r.size), sha256: r.sha256, data };
  }

  /**
   * Copie du son hors de l'Espace de travail (D-1246) : pour répondre à la personne enregistrée, ou garder le son ailleurs. Mêmes contrôles
   * que la lecture. La copie n'est pas chiffrée ; le fichier garde l'extension du son.
   */
  exportAudio(p: { recordingId: string; targetPath: string; overwrite?: boolean | undefined }): { path: string; size: number; replaced: boolean } {
    const audio = this.audioData({ recordingId: p.recordingId });
    const r = this.row(p.recordingId);
    const extension = extname(audio.fileName);
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'La copie du son', example: `C:\\Users\\vous\\Documents\\reunion${extension || '.wav'}`, extension: extension || undefined });
    const written = writeExportFile(target, audio.data, 'La copie du son n’a pas pu être écrite à cet emplacement.');
    this.s.tx(() => this.record(r.project_id, RECORDING_ENTITY, r.id, 'audio_copied', 'Copie du son enregistrée hors de l’Espace de travail', { meetingId: r.meeting_id }));
    return { path: written.path, size: written.size, replaced: written.replaced };
  }

  /**
   * Suppression par une personne (D-1246) : le son, les transcriptions (toutes leurs versions, qui portent les mêmes paroles), ou les deux.
   * Permise après un retrait d'accord et dans un projet clôturé : une voix s'efface sans attendre la durée de conservation. La ligne
   * reste, sans son ni paroles, pour dire ce qui a été supprimé, quand et par qui. Tout ou rien.
   */
  remove(p: { recordingIds: string[]; what: RecordingRemoval }): RecordingRemoved {
    const rows = [...new Set(p.recordingIds)].map((id) => this.row(id));
    for (const r of rows) {
      const held = this.holdOf(r.project_id);
      if (held !== null) throw new PosError('FORBIDDEN', `Ce projet est gelé (motif : ${held}) : dégelez-le dans « Durées de conservation » avant de supprimer un enregistrement. Rien n’a été supprimé.`);
      if (readTranscriptionRun(r.id) || [...this.transcribing].some((x) => x.recordingId === r.id)) throw new PosError('CONFLICT', `Une transcription de « ${r.file_name} » est en cours : annulez-la, ou attendez sa fin, puis recommencez. Rien n’a été supprimé.`);
    }
    const at = this.s.now();
    const removed = this.s.tx(() => {
      const total = { sounds: 0, transcripts: 0 };
      for (const r of rows) {
        const sound = p.what !== 'transcripts' && !r.audio_deleted_at && !isTranscriptSource(r);
        const texts = p.what === 'audio' ? [] : this.s.db.all<{ id: string }>('SELECT id FROM recording_transcripts WHERE recording_id = ? AND deleted_at IS NULL', r.id);
        if (!sound && texts.length === 0) continue;
        if (sound) {
          this.s.db.run('INSERT INTO recording_audio_purges (recording_id, run_id, requested_at) VALUES (?, NULL, ?) ON CONFLICT (recording_id) DO NOTHING', r.id, at);
          this.s.db.run('UPDATE recordings SET audio_deleted_at = ?, audio_deleted_by = ?, audio_deleted_cause = ? WHERE id = ?', at, this.s.actor.name, REMOVED_BY_HAND, r.id);
          total.sounds += 1;
        }
        for (const t of texts) this.eraseText(t.id, at, this.s.actor.name, null);
        // Citation dont l'extraction n'aurait pas été inscrite (arrêt entre les deux) : dérivée des mêmes paroles.
        if (texts.length) this.s.db.run('DELETE FROM recording_excerpts WHERE recording_id = ?', r.id);
        total.transcripts += texts.length;
        const words = [...(sound ? ['son supprimé'] : []), ...(texts.length ? [plural(texts.length, 'texte de transcription supprimé', 'textes de transcription supprimés')] : [])].join(', ');
        this.record(r.project_id, RECORDING_ENTITY, r.id, 'removed_by_hand', `À la main : ${words} ; les sauvegardes déjà faites ne sont pas modifiées`, { meetingId: r.meeting_id });
      }
      return total;
    });
    // La décision est écrite avant le retrait des fichiers : une panne laisse une purge en attente, reprise à l'ouverture.
    if (removed.sounds) this.retryAudioPurges();
    return { ...removed, at, pending: rows.filter((r) => audioPurgePending(this.s, r.id)).length };
  }

  /** Remise de l'audio contre le jeton d'un accord d'envoi (appelée par `providers.transcribe`) : une seule fois. */
  async redeemSendConsent(p: { recordingId: string; configId: string; consentToken: string }): Promise<RedeemedSend> {
    // Refus commun d'un jeton non valable : il n'apprend rien de plus (M2R5-M-3).
    const refused = () =>
      new PosError(
        'VALIDATION',
        'Aucun accord d’envoi valable pour cet enregistrement et ce moteur (accord absent, déjà utilisé ou expiré) : rien n’est envoyé. L’envoi se demande depuis l’écran de la réunion ou Portefeuille, Réunions, affichage « Enregistrements », après l’aperçu et votre accord.',
        { cause: 'accord d’envoi non valable' },
      );
    const tokenSha = tokenHash(p.consentToken, this.s.actor.id);
    // Contrôles synchrones, refaits après la lecture du fichier (l'état a pu changer pendant ce temps).
    const check = () => {
      const c = this.s.db.get<ConsentRow>(
        "SELECT * FROM recording_consents WHERE kind = 'external_send' AND decision = 'granted' AND recording_id = ? AND config_id = ? AND token_sha256 = ?",
        p.recordingId,
        p.configId,
        tokenSha,
      );
      if (!c || c.used_at || !c.expires_at || new Date(c.expires_at).getTime() < new Date(this.s.now()).getTime()) throw refused();
      const r = this.row(p.recordingId);
      // Transcription importée : aucun son à remettre (contrôlé après le jeton : un jeton non valable reçoit le refus commun).
      this.assertHasSound(r, true);
      // Audio supprimé entre l'émission du jeton et sa remise : cause exacte, comme la trace (M2R4-M-1).
      if (r.audio_deleted_at && audioPurgePending(this.s, r.id)) throw new PosError('VALIDATION', 'L’audio est inaccessible : sa suppression physique est encore en attente sur ce poste.', { cause: goneBy(r).cause });
      if (r.audio_deleted_at) throw new PosError('VALIDATION', `L’audio a été supprimé ${goneBy(r).words} le ${formatDateTime(r.audio_deleted_at)} : rien n’est envoyé.`, { cause: goneBy(r).cause });
      this.requireRecordingConsent(r.meeting_id);
      // Jeton émis avant un retrait : caduc, même si l'accord a été redonné depuis (M2R1-M-6, M2R2-M-2).
      const since = this.withdrawnSince(r.meeting_id, c.id);
      if (since) throw new PosError('VALIDATION', since.message, { cause: since.cause });
      return { c, r };
    };
    const { r } = check();
    const audioPath = soundPath(this.s.db, this.s.info.directory, { path: join(this.s.info.directory, r.file_path), sha256: r.sha256 });
    if (audioPath === null) throw new PosError('NOT_FOUND', 'Le fichier audio de cet enregistrement est introuvable dans l’Espace de travail : rien n’est envoyé.', { cause: 'fichier audio introuvable' });
    // Fichier remis contrôlé ici, avant de consommer le jeton (M2R6-M-3) : dans le dossier des enregistrements (`soundPath`), taille
    // d'envoi (service en ligne seulement), contenu inchangé depuis l'import. `providers.transcribe` refait ces contrôles (défense en profondeur).
    const service = await this.call('providers.get', { id: p.configId });
    const limit = uploadLimit(service.baseUrl);
    if (!service.embedded && statSync(audioPath).size > limit.maxBytes) {
      throw new PosError('VALIDATION', `L’audio dépasse la taille maximale d’envoi (${limit.text}) : rien n’a été envoyé.`, { cause: 'audio trop grand' });
    }
    if (!(await isSameSound(audioPath, r.sha256))) throw new PosError('CONFLICT', 'L’audio a changé depuis son import : rien n’a été envoyé.', { cause: 'fichier audio modifié' });
    const again = check();
    // Consommation atomique : un seul appel remet l'audio pour un jeton.
    const used = this.s.tx(() => this.s.db.run('UPDATE recording_consents SET used_at = ? WHERE id = ? AND used_at IS NULL', this.s.now(), again.c.id).changes);
    if (used !== 1) throw refused();
    return { recordingId: r.id, audioPath, fileName: r.file_name, mimeType: r.mime_type, sizeBytes: Number(r.size), sha256: r.sha256, projectId: r.project_id, language: again.c.language };
  }

  transcript(id: string): TranscriptDetail {
    const t = this.s.db.get<TranscriptRow>('SELECT * FROM recording_transcripts WHERE id = ?', id);
    if (!t) throw new PosError('NOT_FOUND', `Transcription introuvable : ${id}`);
    return { ...this.toTranscriptSummary(t), text: t.text, segments: parseJson(t.segments, []), excerpts: t.deleted_at ? [] : this.excerptsOf(t.id) };
  }

  /** Transcription qui peut recevoir une nouvelle version : gardée, projet ouvert, pas remplacée par une plus complète. */
  private revisable(transcriptId: string): { t: TranscriptRow; original: TranscriptionSegment[] } {
    const t = this.s.db.get<TranscriptRow>('SELECT * FROM recording_transcripts WHERE id = ?', transcriptId);
    if (!t) throw new PosError('NOT_FOUND', `Transcription introuvable : ${transcriptId}`);
    if (t.deleted_at) throw new PosError('IMMUTABLE', `Ce texte a été supprimé ${t.retention_run_id ? 'par la durée de conservation' : textGoneBy(t).words} : il ne peut plus être corrigé.`);
    this.assertProjectWritable(t.project_id);
    // Mandat D-288, rd-4g : une partielle remplacée par une transcription complète ne se corrige plus (sa correction passerait devant la complète).
    const { replacedBy, replacedByPartial } = this.partialOf(t);
    if (replacedBy) throw new PosError('VALIDATION', `Cette transcription partielle est remplacée par la transcription ${replacedByPartial ? 'partielle' : 'complète'} n° ${replacedBy} : corrigez celle-ci. Rien n’a été enregistré.`);
    return { t, original: parseJson<TranscriptionSegment[]>(t.segments, []) };
  }

  /**
   * Correction à la main d'un texte transcrit (C1) : **nouvelle version** de la transcription, jamais une écriture sur
   * place. L'original est gardé (les extractions d'actions et son empreinte restent vraies) ; le texte de la nouvelle
   * version est reconstruit des passages (un espace entre passages), instants repris de l'original, comme les intervenants
   * que la correction ne donne pas (D-1073).
   */
  correctTranscript(p: { transcriptId: string; segments: { index: number; text: string; speaker?: string | null | undefined }[] }): TranscriptDetail {
    const { t, original } = this.revisable(p.transcriptId);
    const byIndex = new Map(p.segments.map((x) => [x.index, x]));
    if (p.segments.length !== original.length || byIndex.size !== original.length || original.some((_, i) => !byIndex.has(i))) {
      throw new PosError('VALIDATION', `La correction doit reprendre les ${original.length} passages du texte, ni plus ni moins : rien n’a été enregistré.`);
    }
    const segments: TranscriptionSegment[] = original.map((seg, i) => {
      const { text, speaker } = byIndex.get(i)!;
      return { ...seg, text, ...(speaker === undefined ? {} : { speaker: speaker || null }) };
    });
    return segments.every((x, i) => x.text === original[i]!.text) ? this.insertRevision(t, segments, 'intervenants nommés') : this.insertRevision(t, segments, 'corrigée à la main', t.version);
  }

  /** Qui a parlé (D-1073) : les voix du son données aux passages, dans une nouvelle version du texte. */
  async separateVoices(p: { transcriptId: string; decodedWav: Uint8Array; voices?: number | undefined }): Promise<TranscriptDetail> {
    const { t, original } = this.revisable(p.transcriptId);
    const r = this.row(t.recording_id);
    this.assertHasSound(r);
    if (r.audio_deleted_at) throw new PosError('VALIDATION', `L’audio de cet enregistrement a été supprimé ${goneBy(r).words} : les voix ne peuvent plus être séparées.`);
    this.requireRecordingConsent(t.meeting_id);
    const consentId = this.currentRecordingConsent(t.meeting_id)!.id;
    if (!hasTimings(original)) throw new PosError('VALIDATION', 'Ce texte ne dit pas quand chaque passage a été prononcé : les voix ne peuvent pas lui être données.');
    const turns = await separateTurns({ recordingId: r.id, wav: p.decodedWav, voices: p.voices ?? null, privateDir: this.contents().privateDir() });
    // Relu après le calcul : accord retiré, son effacé, texte supprimé ou projet fermé entre-temps, rien n'est gardé.
    const again = this.revisable(p.transcriptId);
    const stop = this.stoppedDuringSend(r.id, t.meeting_id, consentId);
    if (stop) throw new PosError('CONFLICT', `${stop.message} Les voix trouvées ne sont pas gardées.`);
    if (!turns.length) throw new PosError('CONFLICT', 'Aucune voix n’a été reconnue dans ce son : le texte n’a pas changé.', { kind: 'no_voice' });
    return this.insertRevision(again.t, withVoices(again.original, turns), 'voix séparées sur ce poste');
  }

  /**
   * Nouvelle version d'un texte à partir d'une autre. `correctedFrom` : version corrigée à la main ; absente, les mots sont
   * restés les mêmes (intervenants seulement) et la version garde l'origine de la précédente.
   */
  private insertRevision(t: TranscriptRow, segments: TranscriptionSegment[], how: string, correctedFrom?: number): TranscriptDetail {
    const text = correctedFrom === undefined ? t.text : segments.map((x) => x.text.trim()).filter(Boolean).join(' ');
    const id = newId();
    const r = this.row(t.recording_id);
    const title = this.toSummary(r).meetingTitle;
    this.s.tx(() => {
      const version = (this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(version), 0) AS n FROM recording_transcripts WHERE recording_id = ?', t.recording_id)?.n ?? 0) + 1;
      this.s.db.run(
        `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, corrected_from, partial_until_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        t.recording_id,
        t.meeting_id,
        t.project_id,
        version,
        text,
        JSON.stringify(segments),
        t.language,
        t.provider_label,
        t.model,
        t.destination,
        t.send_consent_id,
        sha256(text),
        text.length,
        this.s.now(),
        this.s.actor.name,
        correctedFrom ?? t.corrected_from,
        // Mandat D-288, rd-4g : la correction d'une partielle reste partielle (mêmes passages, même fin).
        t.partial_until_ms ?? null,
      );
      this.record(t.project_id, RECORDING_TRANSCRIPT_ENTITY, id, 'created', `Transcription v${version} de « ${r.file_name} » (réunion « ${title} ») ${how}, à partir de la v${t.version} : ${text.length} caractères`, {
        recordingId: t.recording_id,
        ...(correctedFrom === undefined ? {} : { correctedFrom }),
      });
    });
    return this.transcript(id);
  }

  private extractionInput(t: TranscriptRow, p: { configId: string; targetTypeKey: string }) {
    if (t.deleted_at) throw new PosError('VALIDATION', `Cette transcription a été supprimée ${textGoneBy(t).words} : rien à envoyer.`);
    return { configId: p.configId, projectId: t.project_id, assistant: 'meeting-actions' as const, targetTypeKey: p.targetTypeKey, text: t.text, sourceItemId: t.meeting_id };
  }

  async previewExtraction(p: { transcriptId: string; configId: string; targetTypeKey: string }): Promise<ExtractionPreview> {
    const t = this.transcriptRow(p.transcriptId);
    const assistant = await this.call('providers.preview', this.extractionInput(t, p));
    const summary = this.toTranscriptSummary(t);
    return {
      assistant,
      transcript: { id: t.id, version: Number(t.version), characters: Number(t.characters), textSha256: t.text_sha256 },
      previous: summary.extractions,
      recordingConsent: this.recordingConsentState(t.meeting_id),
    };
  }

  async extractActions(p: { transcriptId: string; configId: string; targetTypeKey: string; fingerprint: string; confirmRepeat?: boolean | undefined }): Promise<AssistantRunResult> {
    const t = this.transcriptRow(p.transcriptId);
    this.assertProjectWritable(t.project_id);
    this.requireRecordingConsent(t.meeting_id);
    const consentAtStart = this.currentRecordingConsent(t.meeting_id)!;
    const previous = this.toTranscriptSummary(t).extractions;
    if (previous.length && p.confirmRepeat !== true) {
      throw new PosError('VALIDATION', `Des actions ont déjà été extraites de cette version de la transcription (${previous.map((x) => `${formatDateTime(x.at)} par ${x.by}, ${plural(x.proposals, 'proposition', 'propositions')}`).join(' ; ')}) : confirmez pour recommencer (risque de doublons).`);
    }
    const result = await this.call('providers.run', { ...this.extractionInput(t, p), fingerprint: p.fingerprint, recordingGuard: { transcriptId: t.id, consentId: consentAtStart.id } });
    if (result.run.outcome === 'proposed') {
      this.s.tx(() => {
        const id = newId();
        this.s.db.run(
          'INSERT INTO recording_extractions (id, transcript_id, text_sha256, run_id, proposal_ids, at, by_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
          id,
          t.id,
          t.text_sha256,
          result.run.id,
          JSON.stringify(result.run.proposalIds),
          this.s.now(),
          this.s.actor.name,
        );
        this.record(
          t.project_id,
          RECORDING_TRANSCRIPT_ENTITY,
          t.id,
          'actions_extracted',
          `Actions extraites de la transcription v${t.version} : ${plural(result.run.proposalIds.length, 'proposition', 'propositions')} à valider${previous.length ? ' (extraction répétée, confirmée)' : ''}`,
          { runId: result.run.id },
        );
      });
    }
    return result;
  }
}
