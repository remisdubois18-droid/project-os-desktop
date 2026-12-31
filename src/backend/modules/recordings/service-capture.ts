/**
 * Enregistrements — captation au micro (début, pause, reprise, arrêt, reprise après interruption), consentement et import d'un son ou d'une transcription (US-053).
 */
import { formatDateFr, formatDateTime, localDay } from '../../../core/domain/dates';
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, rmSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { DICTATION_MAX_MS } from '../../../core/providers/localStt';
import { CAPTURE_CHUNK_MAX_BYTES, CAPTURE_MAX_SECONDS, RECORDING_AUDIO_TYPES, type CaptureAudioSource, type CaptureMimeType, type CaptureStarted, type CaptureStatus, type CaptureSummary, type CutCapture, MICROPHONE_TEST_MAX_MS, type MicrophoneTestState, RECORDING_MAX_BYTES, type MeetingRecordingState, type RecordingSummary } from '../../../core/contracts/api/recordings';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { plural } from '../../../core/domain/text';
import { newId } from '../../../core/domain/ids';
import { AUDIO_SIGNATURE_BYTES, audioSignatureProblem, audioStoredName } from '../../../core/recordings/audio';
import { importRemark, TRANSCRIPT_IMPORT_MAX_BYTES, parseTranscriptFile } from '../../../core/recordings/transcript-import';
import { closeGap, interruptGaps, openGap, parseGaps } from '../../../core/recordings/collection-gaps';
import type { MediaGate } from '../../app/media-gate';
import { PARTIAL_SUFFIX, removeQuietly } from '../../util/files';
import { sha256 } from '../../util/hash';
import { citeTaken } from '../../workspace/keep-content';
import { keptContentsOf, type KeptContents } from '../../workspace/kept-contents';
import { CAPTURE_ARM_MS, CAPTURE_LATE_MS, CAPTURE_SIGNATURES, type CaptureRow, type ConsentRow, RECORDING_CAPTURE_ENTITY, RECORDING_CONSENT_ENTITY, RECORDING_ENTITY, type RecordingRow, assertMeetingDirId, endMicrophoneTest, microphoneTests } from './service-support';
import { RecordingServiceBase } from './service-base';
import { readDocxBody } from './transcript-docx-reader';

/** Couche de la captation du service des enregistrements (voir `service.ts`). */
export abstract class RecordingCapture extends RecordingServiceBase {
  async meeting(meetingId: string): Promise<MeetingRecordingState> {
    const m = await this.meetingInfo(meetingId);
    const current = this.currentRecordingConsent(meetingId);
    return {
      meeting: { id: m.id, title: m.title, projectId: m.projectId, date: m.date },
      participants: m.participants,
      notice: this.notice(),
      noticeDuration: this.noticeDuration(),
      recordingConsent: current ? this.toConsent(current) : null,
      consents: this.s.db.all<ConsentRow>('SELECT * FROM recording_consents WHERE meeting_id = ? ORDER BY rowid', meetingId).map((c) => this.toConsent(c)),
      recordings: this.s.db.all<RecordingRow>('SELECT * FROM recordings WHERE meeting_id = ? ORDER BY created_at', meetingId).map((r) => this.toSummary(r, m.title)),
      captures: this.captures(meetingId),
    };
  }

  /* ----------------------------------------------------------------------------- Capture du micro */

  /** Magasin chiffré de l'Espace de travail (D-500) : aucun son n'est plus écrit en clair. */
  protected contents(): KeptContents {
    return keptContentsOf(this.s.db)!;
  }

  /** Son en cours d'enregistrement, chiffré morceau par morceau. */
  protected partialPath(c: Pick<CaptureRow, 'file_path'>): string {
    return `${join(this.s.info.directory, c.file_path)}${PARTIAL_SUFFIX}`;
  }

  /** Taille du son en cours ; `null` : absent ou illisible. */
  protected partialBytes(c: CaptureRow): number | null {
    try {
      return this.contents().captureSize(this.partialPath(c));
    } catch {
      return null;
    }
  }

  protected captureRow(id: string): CaptureRow {
    const c = this.s.db.get<CaptureRow>('SELECT * FROM recording_captures WHERE id = ?', id);
    if (!c) throw new PosError('NOT_FOUND', `Capture introuvable : ${id}`);
    return c;
  }

  protected activeMs(c: CaptureRow): number {
    return Number(c.active_ms) + (c.active_since ? Math.max(0, new Date(this.s.now()).getTime() - new Date(c.active_since).getTime()) : 0);
  }

  protected toCapture(c: CaptureRow): CaptureSummary {
    // Une capture ouverte sans écrivain (session rouverte, arrêt brutal) est présentée comme interrompue.
    const status: CaptureStatus = (c.status === 'active' || c.status === 'paused') && !this.writers.has(c.id) ? 'interrupted' : c.status;
    return {
      id: c.id,
      meetingId: c.meeting_id,
      status,
      mimeType: c.mime_type,
      bytes: Number(c.bytes),
      chunks: Number(c.chunks),
      seconds: Math.round(this.activeMs(c) / 1000),
      startedAt: c.started_at,
      startedBy: c.started_by,
      endedAt: c.ended_at,
      recordingId: c.recording_id,
      note: c.note,
      keepable: status === 'interrupted' && Number(c.bytes) > 0 && this.consentStillHolds(c),
      gaps: parseGaps(c.gaps),
      ...(this.writers.has(c.id) && this.sources.has(c.id) ? { audioSource: this.sources.get(c.id) } : {}),
    };
  }

  captures(meetingId: string): CaptureSummary[] {
    return this.s.db.all<CaptureRow>('SELECT * FROM recording_captures WHERE meeting_id = ? ORDER BY started_at, rowid', meetingId).map((c) => this.toCapture(c));
  }

  /** Coupés par un arrêt de l'application, avec un son à garder ; une réunion à la corbeille ne se rappelle pas (D-1258). */
  cutCaptures(): CutCapture[] {
    return this.s.db
      .all<CaptureRow & { title: string }>(
        "SELECT c.*, i.title FROM recording_captures c JOIN items i ON i.id = c.meeting_id AND i.deleted_at IS NULL WHERE c.status IN ('active', 'paused', 'interrupted') ORDER BY c.started_at, c.rowid",
      )
      .flatMap((c) => {
        const { keepable, seconds, startedAt } = this.toCapture(c);
        return keepable ? [{ id: c.id, projectId: c.project_id, meetingId: c.meeting_id, title: c.title, startedAt, seconds }] : [];
      });
  }

  /**
   * Test du micro avant la séance (r3-micro ; D-304) : **aucun accord d'enregistrement** exigé, car rien n'est
   * enregistré ni écrit (ni ligne, ni fichier, ni événement). `start` : projet modifiable, aucune capture en cours ou en
   * pause, aucun test en cours ; arme le micro pour un identifiant neuf, `MICROPHONE_TEST_MAX_MS` au plus, jamais
   * renouvelé. `stop` : désarme ce test seulement. L'échéance de la garde le désarme seule.
   */
  async testMicrophone(p: ApiParams<'recordings.testMicrophone'>): Promise<MicrophoneTestState> {
    const media = this.requireMedia();
    if (p.action === 'stop') {
      if (!p.testId) throw new PosError('VALIDATION', 'Identifiant du test du micro manquant : rien n’est arrêté.');
      // Seul le test de cette réunion est arrêté (l'identifiant et la réunion doivent correspondre).
      if (microphoneTests.get(media)?.meetingId === p.meetingId) endMicrophoneTest(media, p.testId);
      return { testId: p.testId, until: new Date().toISOString() };
    }
    if (p.testId) throw new PosError('VALIDATION', 'Un test du micro ne se renouvelle pas : lancez un nouveau test.');
    const m = await this.meetingInfo(p.meetingId);
    this.assertProjectWritable(m.projectId);
    const { id, until } = this.openMicrophone(media, m.id, MICROPHONE_TEST_MAX_MS);
    return { testId: id, until };
  }

  /** Micro ouvert pour une dictée courte (D-1104) : hors de toute réunion, rien n'est écrit. */
  dictation(p: ApiParams<'recordings.dictation'>): ApiResult<'recordings.dictation'> {
    const media = this.requireMedia();
    if (p.action === 'stop') {
      if (microphoneTests.get(media)?.meetingId === null) endMicrophoneTest(media, p.dictationId);
      return { dictationId: p.dictationId, until: new Date().toISOString() };
    }
    const { id, until } = this.openMicrophone(media, null, DICTATION_MAX_MS);
    return { dictationId: id, until };
  }

  /** Arme le micro sans rien enregistrer, pour un test (`meetingId`) ou une dictée (`null`) : un seul à la fois, jamais pendant une capture. */
  private openMicrophone(media: MediaGate, meetingId: string | null, ms: number): { id: string; until: string } {
    const live = this.s.db.get<{ id: string }>("SELECT id FROM recording_captures WHERE status IN ('active', 'paused') LIMIT 1");
    if (live) throw new PosError('CONFLICT', meetingId === null ? 'Un enregistrement utilise déjà le micro : terminez-le avant de dicter.' : 'Une autre capture utilise déjà le micro : le test est refusé pendant une capture.');
    const current = microphoneTests.get(media);
    if (current) {
      const left = current.until - Date.now();
      if (left > 0) {
        const more = `(encore ${plural(Math.ceil(left / 1000), 'seconde', 'secondes')})`;
        throw new PosError('CONFLICT', current.meetingId === null ? `Une dictée est déjà en cours ${more}.` : `Un test du micro est déjà en cours ${more} : il ne se renouvelle pas.`);
      }
      endMicrophoneTest(media, current.id);
    }
    const id = newId();
    // La garde refuse si une capture est armée (« Une autre capture utilise déjà le micro. »).
    media.armMicrophone(id, ms);
    const until = Date.now() + ms;
    microphoneTests.set(media, { id, meetingId, until });
    return { id, until: new Date(until).toISOString() };
  }

  /** Les opérations d'une même capture s'enchaînent (ordre des morceaux, arrêt après le dernier morceau). */
  protected serial<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(id) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.queues.set(
      id,
      next.catch(() => undefined),
    );
    return next;
  }

  /**
   * Fermeture de l'espace (`WorkspaceSession.close` → `disposeServices`, D229-CAPTURE-FERMETURE) : chaque capture en
   * cours ou en pause perd aussitôt l'armement du micro (R-31) et son écrivain est fermé en gardant le fichier partiel ;
   * à la réouverture, `markInterruptedCaptures` la présente « interrompue », à reprendre ou supprimer. Synchrone : la
   * fermeture du descripteur part ici (pas de `closeSync`, le descripteur appartient à l'écrivain).
   */
  dispose(): void {
    for (const [id, writer] of this.writers) {
      this.media?.disarmMicrophone(id);
      void writer.abort({ keepPartial: true }).catch(() => undefined);
    }
    this.writers.clear();
    this.pausedAt.clear();
    this.sources.clear();
  }

  protected requireMedia(): MediaGate {
    if (!this.media) throw new PosError('INTERNAL', 'Micro indisponible pour ce module.');
    return this.media;
  }

  /** Fin d'une capture sans enregistrement (abandon, accord retiré) : écrivain abandonné, micro désarmé, trace. */
  protected async endWithoutRecording(c: CaptureRow, status: 'aborted' | 'discarded', note: string): Promise<void> {
    const writer = this.writers.get(c.id);
    this.writers.delete(c.id);
    this.pausedAt.delete(c.id);
    this.sources.delete(c.id);
    this.media?.disarmMicrophone(c.id);
    if (writer) await writer.abort();
    else rmSync(this.partialPath(c), { force: true });
    const ms = this.activeMs(c);
    this.s.tx(() => {
      this.s.db.run('UPDATE recording_captures SET status = ?, active_ms = ?, active_since = NULL, ended_at = ?, note = ? WHERE id = ?', status, ms, this.s.now(), note, c.id);
      this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, status, `Capture du micro ${status === 'aborted' ? 'abandonnée' : 'non conservée'} : ${note}`, { meetingId: c.meeting_id });
    });
  }

  /** L'accord d'enregistrement de départ doit rester le même, en vigueur (comme pour un import, M2-M-2). */
  protected consentStillHolds(c: CaptureRow): boolean {
    return this.currentRecordingConsent(c.meeting_id)?.id === c.consent_id;
  }

  async startCapture(p: { meetingId: string; mimeType: CaptureMimeType; audioSource?: CaptureAudioSource | undefined }): Promise<CaptureStarted> {
    const source: CaptureAudioSource = p.audioSource ?? 'microphone';
    const what = source === 'microphone+system' ? 'Capture du micro et du son du poste' : 'Capture du micro';
    this.assertProjectWritable((await this.meetingInfo(p.meetingId)).projectId);
    const media = this.requireMedia();
    // Capture laissée ouverte par une session précédente (fermeture, arrêt brutal) : son armement est retiré.
    for (const stale of this.s.db.all<{ id: string }>("SELECT id FROM recording_captures WHERE status IN ('active', 'paused', 'interrupted')")) {
      if (!this.writers.has(stale.id)) media.disarmMicrophone(stale.id);
    }
    const m = await this.meetingInfo(p.meetingId);
    assertMeetingDirId(m.id);
    const consent = this.currentRecordingConsent(p.meetingId);
    if (!consent) throw new PosError('VALIDATION', `Aucun accord d’enregistrement en vigueur pour la réunion « ${m.title} » : rien n’est enregistré sans accord.`);
    const id = newId();
    const ext = p.mimeType === 'audio/ogg' ? '.ogg' : '.webm';
    const stamp = this.s.now().slice(0, 19).replace(/[:T]/g, '-');
    const rel = join('files', 'recordings', m.id, `${id}-capture-${stamp}${ext}`);
    const writer = await this.contents().captureWriter(join(this.s.info.directory, rel), { failure: 'La capture ne peut pas être écrite dans l’Espace de travail : rien n’est enregistré.', maxBytes: RECORDING_MAX_BYTES });
    try {
      media.armMicrophone(id, CAPTURE_ARM_MS, { systemAudio: source === 'microphone+system' });
    } catch (e) {
      await writer.abort();
      throw e;
    }
    const now = this.s.now();
    try {
      this.s.tx(() => {
        // Accord relu dans la transaction (LM3-1) : un retrait ou un refus enregistré pendant la préparation l'emporte.
        if (this.currentRecordingConsent(p.meetingId)?.id !== consent.id) {
          throw new PosError('VALIDATION', `L’accord d’enregistrement de la réunion « ${m.title} » a changé pendant le démarrage : rien n’est enregistré.`);
        }
        this.s.db.run(
          `INSERT INTO recording_captures (id, meeting_id, project_id, consent_id, file_path, mime_type, status, active_since, started_at, started_by, gaps)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, '[]')`,
          id,
          m.id,
          m.projectId,
          consent.id,
          rel.split('\\').join('/'),
          p.mimeType,
          now,
          now,
          this.s.actor.name,
        );
        this.record(m.projectId, RECORDING_CAPTURE_ENTITY, id, 'started', `${what} démarrée pour la réunion « ${m.title} » (accord du ${formatDateFr(localDay(consent.at))} par ${consent.by_name})`, { meetingId: m.id });
      });
    } catch (e) {
      media.disarmMicrophone(id);
      await writer.abort();
      if (e instanceof PosError && e.code === 'VALIDATION') {
        this.s.tx(() => this.record(m.projectId, RECORDING_CAPTURE_ENTITY, id, 'discarded', `${what} non démarrée : ${e.message}`, { meetingId: m.id }));
      }
      throw e;
    }
    this.writers.set(id, writer);
    this.sources.set(id, source);
    return { ...this.toCapture(this.captureRow(id)), limits: { chunkMaxBytes: CAPTURE_CHUNK_MAX_BYTES, maxBytes: RECORDING_MAX_BYTES, maxSeconds: CAPTURE_MAX_SECONDS, armMs: CAPTURE_ARM_MS } };
  }

  appendCapture(p: { captureId: string; seq: number; chunk: Uint8Array }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      this.assertProjectWritable(c.project_id);
      const writer = this.writers.get(c.id);
      // En pause : un morceau livré en retard par l'enregistreur (audio d'avant la pause) est accepté, sans réarmer le
      // micro (M3-M-6, course entre la dernière livraison et la pause).
      if ((c.status !== 'active' && c.status !== 'paused') || !writer) throw new PosError('VALIDATION', 'Cette capture n’est pas en cours : le morceau n’est pas écrit.');
      if (!this.consentStillHolds(c)) {
        await this.endWithoutRecording(c, 'discarded', 'accord d’enregistrement retiré pendant la capture ; rien n’est conservé');
        throw new PosError('VALIDATION', 'L’accord d’enregistrement de cette réunion a été retiré : la capture est arrêtée et rien n’est conservé.');
      }
      if (p.seq <= Number(c.last_seq)) return this.toCapture(c); // morceau déjà reçu (renvoi)
      if (c.status === 'paused') {
        const t = this.pausedAt.get(c.id);
        const ecart = t === undefined ? Number.NaN : Date.parse(this.s.now()) - t;
        // Écart négatif (horloge reculée) ou hors de la fenêtre : refus (LM4-3, LM5-2).
        if (ecart < 0) {
          // Message distinct (LM6-1) : l'horloge du poste a reculé depuis la pause, l'écart ne peut pas être mesuré.
          throw new PosError('VALIDATION', 'Capture en pause : morceau refusé (horloge du poste reculée depuis la pause).');
        }
        if (!(ecart <= CAPTURE_LATE_MS)) {
          throw new PosError('VALIDATION', `Capture en pause : morceau refusé (reçu plus de ${CAPTURE_LATE_MS / 1000} s après la pause).`);
        }
      }
      if (p.seq !== Number(c.last_seq) + 1) throw new PosError('CONFLICT', `Morceau manquant (attendu : ${Number(c.last_seq) + 1}, reçu : ${p.seq}) : arrêtez la capture ; ce qui est écrit est conservé.`);
      if (this.activeMs(c) > CAPTURE_MAX_SECONDS * 1000) throw new PosError('VALIDATION', `Durée maximale d’une capture atteinte (${CAPTURE_MAX_SECONDS / 3600} h) : arrêtez-la pour la conserver.`);
      if (p.seq === 0) {
        const sig = CAPTURE_SIGNATURES[c.mime_type];
        if (p.chunk.length < sig.length || sig.some((b, i) => p.chunk[i] !== b)) {
          throw new PosError('VALIDATION', `Le premier morceau n’est pas un flux ${c.mime_type === 'audio/ogg' ? 'Ogg' : 'WebM'} : rien n’est écrit.`);
        }
      }
      // Armement (ou son renouvellement) avant toute écriture : un refus ne laisse aucun octet écrit (M3-M-2).
      if (c.status === 'active') this.requireMedia().armMicrophone(c.id, CAPTURE_ARM_MS, this.armOptions(c.id));
      await writer.append(p.chunk);
      this.s.tx(() => this.s.db.run('UPDATE recording_captures SET bytes = ?, chunks = chunks + 1, last_seq = ? WHERE id = ?', writer.size, p.seq, c.id));
      return this.toCapture(this.captureRow(c.id));
    });
  }

  /**
   * Permise même quand le projet ne se modifie plus (G-reunions-1) : elle ne garde rien, elle rend le micro et inscrit le passage
   * manqué. Refusée, elle laisserait la capture « en cours » alors que plus rien n'est recueilli.
   */
  pauseCapture(p: { captureId: string; cause?: 'device' | undefined }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      // Panne du micro pendant une pause (suite de r1-panne, passage 1) : la pause se ferme et une panne s'ouvre à la même
      // heure, sans changer le statut ni l'armement (déjà retiré) ; la salle lit « interrompu ». Une panne déjà ouverte
      // (second signal : arrêt de l'enregistreur puis envoi refusé) ne change rien.
      if (p.cause === 'device' && c.status === 'paused' && this.writers.has(c.id)) {
        if (parseGaps(c.gaps)?.findLast((g) => g.to === null && g.kind !== 'interruption')?.kind === 'panne') return this.toCapture(c);
        this.s.tx(() => {
          const at = this.s.now();
          this.writeGaps(c, (g) => openGap(closeGap(g, at), 'panne', at, this.activeMs(c)));
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'paused', 'Capture du micro en pause (arrêt du micro pendant la pause)', { meetingId: c.meeting_id });
        });
        return this.toCapture(this.captureRow(c.id));
      }
      if (c.status !== 'active' || !this.writers.has(c.id)) throw new PosError('VALIDATION', 'Cette capture n’est pas en cours.');
      this.requireMedia().disarmMicrophone(c.id);
      this.pausedAt.set(c.id, Date.parse(this.s.now()));
      this.s.tx(() => {
        const ms = this.activeMs(c);
        this.s.db.run("UPDATE recording_captures SET status = 'paused', active_ms = ?, active_since = NULL WHERE id = ?", ms, c.id);
        // Intervalle non recueilli mesuré (RD-4f) : heure de la pause et durée déjà captée ; « panne » si le périphérique s'est arrêté.
        this.writeGaps(c, (g) => openGap(g, p.cause === 'device' ? 'panne' : 'pause', this.s.now(), ms));
        this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'paused', p.cause === 'device' ? 'Capture du micro en pause (arrêt du micro)' : 'Capture du micro en pause (micro désarmé)', { meetingId: c.meeting_id });
      });
      return this.toCapture(this.captureRow(c.id));
    });
  }

  resumeCapture(p: { captureId: string }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      this.assertProjectWritable(c.project_id);
      if (c.status !== 'paused' || !this.writers.has(c.id)) throw new PosError('VALIDATION', 'Cette capture n’est pas en pause.');
      if (!this.consentStillHolds(c)) {
        await this.endWithoutRecording(c, 'discarded', 'accord d’enregistrement retiré pendant la pause ; rien n’est conservé');
        throw new PosError('VALIDATION', 'L’accord d’enregistrement de cette réunion a été retiré : la capture est arrêtée et rien n’est conservé.');
      }
      this.requireMedia().armMicrophone(c.id, CAPTURE_ARM_MS, this.armOptions(c.id));
      this.pausedAt.delete(c.id);
      this.s.tx(() => {
        this.s.db.run("UPDATE recording_captures SET status = 'active', active_since = ? WHERE id = ?", this.s.now(), c.id);
        this.writeGaps(c, (g) => closeGap(g, this.s.now()));
        this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'resumed', 'Capture du micro reprise', { meetingId: c.meeting_id });
      });
      return this.toCapture(this.captureRow(c.id));
    });
  }

  /** Enregistrement créé à partir d'un fichier de capture publié (arrêt normal ou reprise d'un partiel). */
  protected insertCaptured(c: CaptureRow, size: number, digest: string, partial: boolean, source?: CaptureAudioSource, lost: string | null = null): string {
    const id = newId();
    const title = (() => {
      try {
        return this.s.items.get(c.meeting_id).title;
      } catch {
        return c.meeting_id;
      }
    })();
    // À l'heure de cet ordinateur (D-1503) ; l'année devant garde les fichiers dans l'ordre.
    const name = `capture-${localDay(c.started_at)}-${formatDateTime(c.started_at).slice(-5).replace(':', '-')}${partial ? '-partielle' : ''}${c.mime_type === 'audio/ogg' ? '.ogg' : '.webm'}`;
    this.s.db.run(
      `INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      c.meeting_id,
      c.project_id,
      c.consent_id,
      c.file_path,
      name,
      c.mime_type,
      size,
      digest,
      this.s.now(),
      this.s.actor.name,
    );
    this.record(c.project_id, RECORDING_ENTITY, id, partial ? 'captured_partial' : 'captured', `Audio capté pour la réunion « ${title} » (${source === 'microphone+system' ? 'micro et son du poste, ' : ''}${Math.round(this.activeMs(c) / 1000)} s, ${Math.ceil(size / 1024)} Ko${partial ? `, capture interrompue : ${lost ?? 'partie synchronisée conservée'}` : ''})`, {
      meetingId: c.meeting_id,
      captureId: c.id,
    });
    return id;
  }

  /**
   * Range le son reçu dans le magasin, puis l'inscrit par `write`, dans une transaction où l'accord de départ est relu (LM3-1). Seul un
   * accord retiré efface (R-31). Tout autre échec, Espace de travail fermé compris, laisse le son en cours à sa place : la capture est
   * présentée « interrompue », à reprendre ou supprimer (D229-CAPTURE-ARRET).
   */
  private async keepCaptured(c: CaptureRow, { what, refusal }: { what: string; refusal: string }, write: (done: { size: number; sha256: string }) => string): Promise<string> {
    const partial = this.partialPath(c);
    const done = await this.contents()
      .takeCapture(partial, () => this.s.isClosed)
      .catch((e: unknown) => {
        if (PosError.is(e) && e.code === 'STORAGE') throw new PosError('STORAGE', `${e.message} Le son reçu n’est pas perdu : vous pourrez conserver la partie enregistrée depuis cette réunion.`, e.details);
        throw e;
      });
    let withdrawn = false;
    let recordingId: string;
    try {
      recordingId = citeTaken(this.s, done, () =>
        this.s.tx(() => {
          if (!this.consentStillHolds(c)) {
            withdrawn = true;
            throw new PosError('VALIDATION', refusal);
          }
          return write(done);
        }),
      );
    } catch (e) {
      if (!withdrawn) throw e;
      rmSync(partial, { force: true });
      const note = errorMessages(e).join(' ');
      this.s.tx(() => {
        this.s.db.run("UPDATE recording_captures SET status = 'discarded', active_since = NULL, ended_at = ?, note = ? WHERE id = ?", this.s.now(), note, c.id);
        this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'discarded', `${what} non conservée : ${note}`, { meetingId: c.meeting_id });
      });
      throw e;
    }
    // Pas avant que le son rangé soit sûr sur le disque. Resté là, ou retenu par un autre programme : retiré à l'ouverture suivante.
    if (done.settled) removeQuietly(partial);
    return recordingId;
  }

  stopCapture(p: { captureId: string }): Promise<RecordingSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      this.assertProjectWritable(c.project_id);
      const writer = this.writers.get(c.id);
      if ((c.status !== 'active' && c.status !== 'paused') || !writer) throw new PosError('VALIDATION', 'Cette capture n’est pas en cours.');
      this.media?.disarmMicrophone(c.id);
      if (!this.consentStillHolds(c)) {
        await this.endWithoutRecording(c, 'discarded', 'accord d’enregistrement retiré avant l’arrêt ; rien n’est conservé');
        throw new PosError('VALIDATION', 'L’accord d’enregistrement de cette réunion a été retiré : rien n’est conservé.');
      }
      if (writer.size === 0) {
        await this.endWithoutRecording(c, 'aborted', 'aucun son reçu');
        throw new PosError('VALIDATION', 'Aucun son n’a été reçu : rien n’est enregistré.');
      }
      this.writers.delete(c.id);
      this.pausedAt.delete(c.id);
      const source = this.sources.get(c.id);
      this.sources.delete(c.id);
      const received = await writer.finish();
      const recordingId = await this.keepCaptured(c, { what: 'Capture du micro', refusal: 'L’accord d’enregistrement de cette réunion a été retiré : rien n’est conservé.' }, (done) => {
        // Écrit puis relu : un disque qui n'a pas tout gardé ne donne pas un enregistrement en silence. La capture reste à reprendre.
        if (done.sha256 !== received.sha256) throw new PosError('CONFLICT', 'Le son écrit sur le disque ne se relit pas en entier : la capture est interrompue. Gardez la partie lisible, ou supprimez-la.');
        const id = this.insertCaptured(c, done.size, done.sha256, false, source);
        this.s.db.run("UPDATE recording_captures SET status = 'finished', bytes = ?, active_ms = ?, active_since = NULL, ended_at = ?, recording_id = ? WHERE id = ?", done.size, this.activeMs(c), this.s.now(), id, c.id);
        // Arrêt pendant une pause ou une panne : l'intervalle se ferme à l'arrêt.
        this.writeGaps(c, (g) => closeGap(g, this.s.now()));
        return id;
      });
      return this.toSummary(this.row(recordingId));
    });
  }

  abortCapture(p: { captureId: string }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      if (c.status !== 'active' && c.status !== 'paused') throw new PosError('VALIDATION', 'Cette capture n’est pas en cours.');
      await this.endWithoutRecording(c, 'aborted', 'abandonnée par l’utilisateur, fichier partiel retiré');
      return this.toCapture(this.captureRow(c.id));
    });
  }

  /** Capture interrompue : garder la partie synchronisée (accord de départ en vigueur) ou la supprimer. */
  recoverCapture(p: { captureId: string; keep: boolean }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      if (this.toCapture(c).status !== 'interrupted') throw new PosError('VALIDATION', 'Cette capture n’est pas interrompue.');
      if (p.keep) this.assertProjectWritable(c.project_id); // supprimer la partie reste permis : rien n'est écrit
      this.media?.disarmMicrophone(c.id);
      if (!p.keep) {
        // Projet gelé (D-1440) : le son capté reste, sauf si l'accord a été retiré.
        const hold = this.holdOf(c.project_id);
        if (hold !== null && this.consentStillHolds(c) && this.partialBytes(c)) {
          const way = this.s.projects.get(c.project_id).status === 'active' ? 'gardez la partie captée, ou dégelez-le d’abord' : 'dégelez-le d’abord';
          throw new PosError('FORBIDDEN', `Ce projet est gelé (motif : ${hold}) : ${way} dans « Durées de conservation ». Rien n’a été supprimé.`);
        }
        rmSync(this.partialPath(c), { force: true });
        this.s.tx(() => {
          this.s.db.run("UPDATE recording_captures SET status = 'discarded', active_since = NULL, ended_at = ?, note = ? WHERE id = ?", this.s.now(), 'capture interrompue supprimée', c.id);
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'discarded', 'Capture interrompue supprimée (fichier partiel retiré)', { meetingId: c.meeting_id });
        });
        return this.toCapture(this.captureRow(c.id));
      }
      if (!this.consentStillHolds(c)) throw new PosError('VALIDATION', 'L’accord d’enregistrement de départ n’est plus en vigueur : la partie captée ne peut pas être conservée ; supprimez-la.');
      const written = this.partialBytes(c);
      if (!written) {
        const why = (written === null || Number(c.bytes) > 0) && existsSync(this.partialPath(c)) ? 'Le son de cette capture ne se lit plus sur le disque' : 'Aucun son n’a été écrit avant l’interruption';
        throw new PosError('VALIDATION', `${why} : rien ne peut être conservé ; supprimez la capture.`);
      }
      await this.keepCaptured(c, { what: 'Capture interrompue', refusal: 'L’accord d’enregistrement de départ n’est plus en vigueur : la partie captée n’est pas conservée.' }, (done) => {
        // Morceaux reçus que le disque ne rend plus : dit avec l'enregistrement, et au Journal.
        const note = done.size < Number(c.bytes) ? `une partie du son ne se lit plus sur le disque : ${Math.ceil(done.size / 1024)} Ko gardés sur ${Math.ceil(Number(c.bytes) / 1024)}` : null;
        const id = this.insertCaptured(c, done.size, done.sha256, true, undefined, note);
        this.s.db.run("UPDATE recording_captures SET status = 'recovered', bytes = ?, active_since = NULL, ended_at = ?, recording_id = ?, note = ? WHERE id = ?", done.size, this.s.now(), id, note, c.id);
        return id;
      });
      return this.toCapture(this.captureRow(c.id));
    });
  }

  /**
   * À l'ouverture de l'espace : les captures restées ouvertes sont interrompues (leur partiel reste sur le disque, leur
   * armement éventuel est retiré) ; une capture interrompue dont l'accord de départ n'est plus en vigueur perd son
   * partiel (R-31, M3-M-1), avec une trace.
   */
  markInterruptedCaptures(): void {
    this.removeKeptPartials();
    const open = this.s.db.all<CaptureRow>("SELECT * FROM recording_captures WHERE status IN ('active', 'paused', 'interrupted')");
    if (!open.length) return;
    for (const c of open) if (!this.writers.has(c.id)) this.media?.disarmMicrophone(c.id);
    const purge = open.filter((c) => !this.writers.has(c.id) && !this.consentStillHolds(c));
    for (const c of purge) rmSync(this.partialPath(c), { force: true });
    // Compteur recalé sur la taille réelle du partiel (F5, D229-CAPTURE-ARRET) : un morceau écrit et synchronisé dont la
    // mise à jour en base n'a pas eu lieu (fermeture pendant un ajout) est compté. Un partiel illisible, ou plus court que ce qui a été reçu, ne
    // le baisse pas : la perte est dite quand la partie lisible est gardée.
    // Début de l'interruption d'une capture en cours (RD-4f) : heure de la dernière écriture du fichier partiel, mesurée
    // par le système de fichiers ; jamais une heure inventée (fichier absent ou heure antérieure à la reprise : `null`).
    const lastWrite = (c: CaptureRow): { from: string; atMs: number } | null => {
      if (c.status !== 'active' || !c.active_since) return null;
      try {
        const t = statSync(this.partialPath(c)).mtimeMs;
        const since = Date.parse(c.active_since);
        return Number.isFinite(since) && t >= since ? { from: new Date(t).toISOString(), atMs: Number(c.active_ms) + Math.round(t - since) } : null;
      } catch {
        return null;
      }
    };
    this.s.tx(() => {
      for (const c of open) {
        if (this.writers.has(c.id)) continue;
        if (purge.includes(c)) {
          const note = 'accord d’enregistrement de départ plus en vigueur ; partie captée retirée à l’ouverture';
          this.s.db.run("UPDATE recording_captures SET status = 'discarded', active_since = NULL, ended_at = ?, note = ? WHERE id = ?", this.s.now(), note, c.id);
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'discarded', `Capture du micro non conservée : ${note}`, { meetingId: c.meeting_id });
        } else if (c.status !== 'interrupted') {
          // Durée jusqu'au dernier son écrit (G-reunions-1) : sans elle, tout ce qui suit la dernière reprise comptait pour zéro.
          const last = lastWrite(c);
          const activeMs = Math.min(last?.atMs ?? Number(c.active_ms), CAPTURE_MAX_SECONDS * 1000);
          this.s.db.run("UPDATE recording_captures SET status = 'interrupted', active_ms = ?, active_since = NULL, bytes = MAX(bytes, COALESCE(?, 0)), note = ? WHERE id = ?", activeMs, this.partialBytes(c), 'capture interrompue (fermeture ou arrêt brutal) ; partie synchronisée conservée sur le disque', c.id);
          this.writeGaps(c, (g) => interruptGaps(g, last?.atMs ?? Number(c.active_ms), last?.from ?? null));
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'interrupted', 'Capture du micro interrompue : la partie déjà écrite est conservée, à reprendre ou supprimer', { meetingId: c.meeting_id });
        }
      }
    });
  }

  /** Sons en cours restés sur le disque après leur rangement, parce qu'un autre programme les retenait : inutiles une fois le son gardé, ou supprimé. */
  private removeKeptPartials(): void {
    const kept = this.s.db.all<{ file_path: string; sha256: string; gone: string | null }>(
      'SELECT c.file_path, r.sha256, r.audio_deleted_at AS gone FROM recording_captures c JOIN recordings r ON r.id = c.recording_id',
    );
    for (const c of kept) if (existsSync(this.partialPath(c)) && (c.gone !== null || this.contents().find(c.sha256) !== null)) removeQuietly(this.partialPath(c));
  }

  /**
   * Retrait ou refus d'accord : toutes les captures ouvertes de la réunion se terminent aussitôt (en cours, en pause ou
   * interrompue) : micro désarmé, partiel retiré, trace `discarded` (R-31, M3-M-1).
   */
  protected async endCapturesOf(meetingId: string, decision: 'refused' | 'withdrawn'): Promise<void> {
    const ids = this.s.db.all<{ id: string }>("SELECT id FROM recording_captures WHERE meeting_id = ? AND status IN ('active', 'paused', 'interrupted')", meetingId);
    const note = `accord d’enregistrement ${decision === 'refused' ? 'refusé' : 'retiré'} ; capture arrêtée, rien n’est conservé`;
    for (const { id } of ids) {
      await this.serial(id, async () => {
        const c = this.captureRow(id);
        if (c.status === 'active' || c.status === 'paused' || c.status === 'interrupted') await this.endWithoutRecording(c, 'discarded', note);
      });
    }
  }

  async recordConsent(p: { meetingId: string; decision: 'granted' | 'refused' | 'withdrawn'; participantsInformed: boolean; note?: string | undefined }): Promise<MeetingRecordingState> {
    const m = await this.meetingInfo(p.meetingId);
    this.assertProjectWritable(m.projectId);
    const notice = this.notice();
    if (p.decision === 'granted') {
      if (!notice) throw new PosError('VALIDATION', 'Renseignez d’abord la notice aux participants (Portefeuille, Réunions, affichage « Enregistrements », ou panneau « Transcription » de la réunion) : elle est affichée avant tout accord.');
      if (!p.participantsInformed) throw new PosError('VALIDATION', 'Confirmez que les participants ont reçu l’information (notice) avant d’accorder l’enregistrement.');
    }
    const id = newId();
    this.s.tx(() => {
      // Contrôles dans la transaction : deux gestes simultanés ne passent pas tous les deux.
      const current = this.currentRecordingConsent(p.meetingId);
      if (p.decision === 'withdrawn' && !current) throw new PosError('VALIDATION', 'Aucun accord d’enregistrement en vigueur à retirer pour cette réunion.');
      // RW3-M-1 (choix réversible de la coordination, R-42) : un nouvel « accordé » remplacerait l'accord de départ
      // d'une capture ou d'un import en cours, qui serait alors perdu comme si l'accord avait été retiré.
      if (p.decision === 'granted' && current) {
        throw new PosError(
          'VALIDATION',
          `Un accord d’enregistrement est déjà en vigueur pour la réunion « ${m.title} » (donné le ${new Date(current.at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })} par ${current.by_name}). Retirez-le avant d’en consigner un nouveau.`,
        );
      }
      this.s.db.run(
        `INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, at, by_name)
         VALUES (?, ?, ?, 'recording', ?, ?, ?, ?, '[]', ?, ?)`,
        id,
        m.id,
        m.projectId,
        p.decision,
        p.participantsInformed ? 1 : 0,
        // Ce que les participants ont pu lire ce jour-là, durée comprise : la règle peut changer ensuite (D-1247).
        notice ? JSON.stringify({ ...notice, duration: this.noticeDuration() }) : null,
        p.note?.trim() || null,
        this.s.now(),
        this.s.actor.name,
      );
      const verb = p.decision === 'granted' ? 'accordé' : p.decision === 'refused' ? 'refusé' : 'retiré (les enregistrements déjà faits restent sur ce poste jusqu’à leur suppression)';
      this.record(m.projectId, RECORDING_CONSENT_ENTITY, id, `recording_${p.decision}`, `Enregistrement de la réunion « ${m.title} » ${verb}${p.participantsInformed ? ' — participants informés' : ''}`, { meetingId: m.id });
    });
    if (p.decision !== 'granted') await this.endCapturesOf(m.id, p.decision);
    return this.meeting(p.meetingId);
  }

  /* ----------------------------------------------------------------------------- Enregistrements */

  async importAudio(p: { meetingId: string; sourcePath: string }): Promise<RecordingSummary> {
    const m = await this.meetingInfo(p.meetingId);
    assertMeetingDirId(m.id);
    this.assertProjectWritable(m.projectId);
    const consent = this.currentRecordingConsent(p.meetingId);
    if (!consent) throw new PosError('VALIDATION', `Aucun accord d’enregistrement en vigueur pour la réunion « ${m.title} » : rien n’est enregistré sans accord.`);
    const ext = extname(p.sourcePath).toLowerCase();
    const mime = RECORDING_AUDIO_TYPES[ext];
    if (!mime) throw new PosError('VALIDATION', `Format audio non accepté (${ext || 'sans extension'}) : ${Object.keys(RECORDING_AUDIO_TYPES).join(', ')}.`);
    // Contenu conforme à l'extension (signature du format ; M2-M-7), lu avant toute copie.
    const head = new Uint8Array(AUDIO_SIGNATURE_BYTES);
    let fd: number | null = null;
    try {
      fd = openSync(p.sourcePath, 'r');
      readSync(fd, head, 0, head.length, 0);
    } catch {
      throw new PosError('VALIDATION', 'Le fichier audio n’a pas pu être lu : rien n’a été enregistré.');
    } finally {
      if (fd !== null) closeSync(fd);
    }
    const signature = audioSignatureProblem(ext, head);
    if (signature) throw new PosError('VALIDATION', signature);
    const id = newId();
    const name = audioStoredName(p.sourcePath.split(/[\\/]/).pop() ?? 'audio', ext, 120);
    const rel = join('files', 'recordings', m.id, `${id}-${name}`);
    const copied = await this.contents().take(p.sourcePath, { maxBytes: RECORDING_MAX_BYTES, stopped: () => this.s.isClosed });
    citeTaken(this.s, copied, () =>
      this.s.tx(() => {
        this.assertNotHere(m.id, copied.sha256, 'audio');
        // L'accord peut avoir été retiré pendant la copie (M2-M-2) : il est relu, le même, dans la transaction.
        if (this.currentRecordingConsent(p.meetingId)?.id !== consent.id) {
          throw new PosError('CONFLICT', `L’accord d’enregistrement de la réunion « ${m.title} » a changé pendant l’import : rien n’a été enregistré.`);
        }
        this.s.db.run(
          `INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          m.id,
          m.projectId,
          consent.id,
          rel.split('\\').join('/'),
          name,
          mime,
          copied.size,
          copied.sha256,
          this.s.now(),
          this.s.actor.name,
        );
        this.record(m.projectId, RECORDING_ENTITY, id, 'imported', `Audio « ${name} » importé pour la réunion « ${m.title} » (accord du ${formatDateFr(localDay(consent.at))} par ${consent.by_name})`, { meetingId: m.id });
      }),
    );
    return this.toSummary(this.row(id), m.title);
  }

  /**
   * Import d'une transcription fournie par un tiers (mandat D-288, point 1 ; RD-1e) : même accord que l'import d'un son
   * (en vigueur, relu dans la transaction), plus la provenance saisie. Aucune copie du fichier : nom, taille et empreinte
   * seulement. Une ligne `recordings` sans son et sa transcription version 1, dans une seule transaction ; aucun accord
   * d'envoi créé (rien ne quitte le poste).
   */
  async importTranscript(p: { meetingId: string; sourcePath: string; platform: string; authorizedBy: string; authorizedOn?: string | null | undefined; language?: string | undefined }): Promise<RecordingSummary & { importRemark?: string }> {
    const m = await this.meetingInfo(p.meetingId);
    this.assertProjectWritable(m.projectId);
    const consent = this.currentRecordingConsent(p.meetingId);
    if (!consent) throw new PosError('VALIDATION', `Aucun accord d’enregistrement en vigueur pour la réunion « ${m.title} » : rien n’est importé sans accord.`);
    const platform = p.platform.trim();
    const authorizedBy = p.authorizedBy.trim();
    if (!platform || !authorizedBy) throw new PosError('VALIDATION', 'Indiquez la plateforme de la séance et qui a autorisé la collecte : rien n’a été importé.');
    let bytes: Uint8Array;
    let fd: number | null = null;
    try {
      // Même fichier ouvert pour la taille et le contenu : un remplacement entre les deux ne passe pas la limite.
      fd = openSync(p.sourcePath, 'r');
      const st = fstatSync(fd);
      if (!st.isFile()) throw new Error('pas un fichier');
      if (st.size > TRANSCRIPT_IMPORT_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse ${TRANSCRIPT_IMPORT_MAX_BYTES / 1024 / 1024} Mio : rien n’a été importé.`);
      bytes = new Uint8Array(readFileSync(fd));
    } catch (e) {
      if (e instanceof PosError) throw e;
      throw new PosError('VALIDATION', 'Le fichier n’a pas pu être lu : rien n’a été importé.');
    } finally {
      if (fd !== null) closeSync(fd);
    }
    const original = p.sourcePath.split(/[\\/]/).pop() ?? 'transcription';
    const parsed = parseTranscriptFile(original, bytes, readDocxBody);
    if (!parsed.ok) throw new PosError('VALIDATION', parsed.message, parsed.line === null ? undefined : { line: parsed.line });
    const name = audioStoredName(original, extname(original), 120);
    const id = newId();
    const transcriptId = newId();
    const now = this.s.now();
    const remark = importRemark(parsed);
    this.s.tx(() => {
      this.assertNotHere(m.id, sha256(bytes), 'transcript');
      if (this.currentRecordingConsent(p.meetingId)?.id !== consent.id) {
        throw new PosError('CONFLICT', `L’accord d’enregistrement de la réunion « ${m.title} » a changé pendant l’import : rien n’a été enregistré.`);
      }
      this.s.db.run(
        // Aucun son n'est conservé pour cette ligne : `audio_deleted_at` est posé dès l'import (marque interne, jamais
        // montrée : `toSummary` rend `audioDeletedAt: null`). Ainsi le contrôle des fichiers conservés de l'espace
        // (`workspace/integrity.ts`, ouverture et sauvegarde) n'exige aucun fichier pour ce chemin vide.
        `INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by, source_kind, source_platform, authorized_by, authorized_on, audio_deleted_at, audio_deleted_by)
         VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'transcript', ?, ?, ?, ?, ?)`,
        id,
        m.id,
        m.projectId,
        consent.id,
        name,
        parsed.mimeType,
        bytes.byteLength,
        sha256(bytes),
        now,
        this.s.actor.name,
        platform,
        authorizedBy,
        p.authorizedOn ?? null,
        now,
        'transcription importée (sans son)',
      );
      this.s.db.run(
        `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        transcriptId,
        id,
        m.id,
        m.projectId,
        parsed.text,
        JSON.stringify(parsed.segments),
        p.language ?? null,
        `Import (${platform})`,
        parsed.format,
        'aucune (fichier importé)',
        consent.id,
        sha256(parsed.text),
        parsed.text.length,
        now,
        this.s.actor.name,
      );
      this.record(m.projectId, RECORDING_ENTITY, id, 'imported', `Transcription « ${name} » importée (${platform}, autorisée par ${authorizedBy})${remark ? `. ${remark}` : ''}`, { meetingId: m.id });
    });
    return { ...this.toSummary(this.row(id), m.title), ...(remark ? { importRemark: remark } : {}) };
  }

  /** Le même fichier n'entre pas deux fois dans une réunion (D-1409). Son ou texte supprimé depuis : il peut revenir. */
  private assertNotHere(meetingId: string, digest: string, kind: 'audio' | 'transcript'): void {
    const known = this.s.db.get<{ file_name: string; created_at: string; created_by: string }>(
      kind === 'audio'
        ? `SELECT file_name, created_at, created_by FROM recordings WHERE meeting_id = ? AND sha256 = ? AND source_kind IS NOT 'transcript' AND audio_deleted_at IS NULL LIMIT 1`
        : `SELECT file_name, created_at, created_by FROM recordings r WHERE meeting_id = ? AND sha256 = ? AND source_kind = 'transcript' AND EXISTS (SELECT 1 FROM recording_transcripts t WHERE t.recording_id = r.id AND t.deleted_at IS NULL) LIMIT 1`,
      meetingId,
      digest,
    );
    if (known) throw new PosError('CONFLICT', `Ce fichier est déjà dans cette réunion : « ${known.file_name} », ajouté le ${formatDateFr(localDay(known.created_at))} par ${known.created_by}. Rien n’a été ajouté.`);
  }
}
