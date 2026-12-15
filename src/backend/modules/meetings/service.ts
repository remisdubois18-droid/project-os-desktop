/**
 * Service du module Réunions (UC-29, UC-30, UC-32 à UC-35).
 * Une réunion est un objet du noyau (trait `meeting`) ; ce service gère ses compléments dans les
 * tables `meeting_*` et passe par les services du noyau pour tout objet officiel : les actions et
 * décisions issues d'une réunion sont des propositions acceptées ou rejetées par un humain.
 * Toute écriture est transactionnelle et tracée dans l'historique (entité `meeting`).
 *
 * US-053 (D-343) : le service est découpé par sous-domaine en couches qui s'héritent, chacune n'appelant que les
 * couches au-dessous d'elle : socle (`service-base.ts`) → données du compte rendu au jour de la réunion
 * (`service-minutes-input.ts`) → contenu de la réunion (`service-content.ts`) → ce fichier (parole, génération,
 * brouillon et publication du compte rendu, copies des invités). Aides sans état : `service-support.ts`.
 */
import { guestMeetingDocumentSchema, type GuestMeetingDocument, type GuestMeetingSummary, type MeetingTypeConfig, type MinutesDraft, type MinutesMode, type MinutesRegeneration, type MinutesSection, type MinutesSourceInfo, type MinutesVersion } from '../../../core/contracts/api/meetings';
import { PosError } from '../../../core/contracts/errors';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { findWorkflow, stateCategory } from '../../../core/domain/method-model';
import { isDerogableTransition, unqualifiedAttendanceReason, unqualifiedAttendees } from '../../../core/meetings/closure';
import { buildGuestDocument } from '../../../core/meetings/guest';
import { mergeMinutesSections, mergeRegeneratedSections } from '../../../core/meetings/merge';
import { plural } from '../../../core/domain/text';
import { fingerprintMinutesSource } from '../../../core/meetings/fingerprint';
import { buildMinutes, spokenClassification, SURVEYS_SECTION_KEY, SURVEYS_SECTION_TITLE, type MinutesInput } from '../../../core/meetings/minutes';
import { AI_SUMMARY_SECTION_KEY, classifySpoken, SPOKEN_SECTION_KEY, spokenTooLong, TEAM_NOTES_ONLY } from '../../../core/meetings/spoken';
import { meetingDate } from '../../../core/meetings/preparation';
import { meetingTypeOf } from '../../../core/meetings/config';
import { checksumOf, sha256 } from '../../util/hash';
import { isTeamSpace, readSpokenTranscripts } from './spoken';
import { SESSION_LOG_MAX_ENTRIES, sameAsLast, type SessionLogEntry, type SessionLogKind } from '../../../core/meetings/session-log';
import { type MeetingContext, type MinutesGenerateParams, type MinutesGenerateResolution, type MinutesRow, assertTransportable, regenerationOf, toVersion, unionSpeakers, withRegeneration } from './service-support';
import { MeetingContent } from './service-content';


export class MeetingService extends MeetingContent {
  /**
   * Écrit une entrée du journal de séance (console de la Tenue) : heure du service ; point et pièce **de cette réunion**
   * seulement, nom et empreinte de la pièce relus ici. Propre au poste, non captée, sans événement au Journal. Entrée
   * identique à la précédente, ou borne atteinte : rien n'est écrit (`written` faux), la séance continue.
   */
  logSession(p: { meetingId: string; kind: SessionLogKind; agendaId?: string | undefined; attachmentId?: string | undefined; slide?: number | undefined }): { written: boolean } {
    return this.s.tx(() => {
      const c = this.context(p.meetingId);
      // Relance 1 (D2) : projet clôturé, archivé ou supprimé refusé, réunion annulée refusée ; **sans** la confirmation d'un projet
      // prêté ou donné (garde F3B) : le journal est propre au poste, jamais répliqué ni transporté.
      const refusal = projectWriteRefusal(c.project);
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      if (c.category === 'cancelled') throw new PosError('IMMUTABLE', 'Cette réunion est annulée : son contenu n’est plus modifiable.');
      let agendaId: string | null = null;
      let attachment: { id: string; file_name: string; sha256: string } | null = null;
      let slide: number | null = null;
      if (p.kind === 'point') {
        if (!p.agendaId || p.attachmentId !== undefined || p.slide !== undefined) throw new PosError('VALIDATION', 'Un passage à un point donne ce point, et rien d’autre : rien n’a été écrit.');
        if (!this.agenda(p.meetingId).some((x) => x.id === p.agendaId)) throw new PosError('VALIDATION', 'Ce point n’appartient pas à cette réunion : rien n’a été écrit.');
        agendaId = p.agendaId;
      } else if (p.kind === 'slide') {
        if (p.slide === undefined || p.agendaId !== undefined) throw new PosError('VALIDATION', 'Une diapositive donne son numéro (et sa pièce si elle est jointe à la réunion) : rien n’a été écrit.');
        slide = p.slide;
        if (p.attachmentId !== undefined) {
          attachment = this.s.db.get<{ id: string; file_name: string; sha256: string }>('SELECT id, file_name, sha256 FROM meeting_attachments WHERE id = ? AND meeting_id = ?', p.attachmentId, p.meetingId) ?? null;
          if (!attachment) throw new PosError('VALIDATION', 'Cette pièce n’est pas jointe à cette réunion : rien n’a été écrit.');
        }
      } else if (p.agendaId !== undefined || p.attachmentId !== undefined || p.slide !== undefined) {
        throw new PosError('VALIDATION', 'La fermeture des diapositives ne donne rien d’autre : rien n’a été écrit.');
      }
      // Espace d'équipe : le texte parlé n'y est jamais lu, le journal non plus (D-289 Q4) ; rien n'est écrit, sans refus.
      if (isTeamSpace(this.s.db)) return { written: false };
      const last = this.s.db.get<{ at: string; kind: SessionLogKind; agenda_id: string | null; attachment_id: string | null; slide: number | null }>(
        'SELECT at, kind, agenda_id, attachment_id, slide FROM meeting_session_log WHERE meeting_id = ? ORDER BY seq DESC LIMIT 1',
        p.meetingId,
      );
      const previous: SessionLogEntry[] = last ? [{ at: last.at, kind: last.kind, agendaId: last.agenda_id, attachmentId: last.attachment_id, fileName: null, sha256: null, slide: last.slide === null ? null : Number(last.slide) }] : [];
      const now = this.s.now();
      if (sameAsLast(previous, { kind: p.kind, agendaId, attachmentId: attachment?.id ?? null, slide }, now)) return { written: false };
      // Borne (relance 1, D5) : les entrées les plus récentes restent ; au-delà de la borne, les plus anciennes sont retirées.
      this.s.db.run(
        'DELETE FROM meeting_session_log WHERE meeting_id = ? AND seq NOT IN (SELECT seq FROM meeting_session_log WHERE meeting_id = ? ORDER BY seq DESC LIMIT ?)',
        p.meetingId,
        p.meetingId,
        SESSION_LOG_MAX_ENTRIES - 1,
      );
      this.s.db.run(
        'INSERT INTO meeting_session_log (meeting_id, at, kind, agenda_id, attachment_id, file_name, sha256, slide) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        p.meetingId,
        now,
        p.kind,
        agendaId,
        attachment?.id ?? null,
        attachment?.file_name ?? null,
        attachment?.sha256 ?? null,
        slide,
      );
      return { written: true };
    });
  }

  /** Ce qui sert à préparer le compte rendu (lecture seule). */
  minutesSource(meetingId: string): MinutesSourceInfo {
    this.context(meetingId);
    const st = this.spokenState(meetingId, true);
    const choice = this.choiceRow(meetingId);
    const agenda = this.agenda(meetingId);
    let effect: MinutesSourceInfo['effect'] = null;
    if (st.selected && st.source) {
      const cl = classifySpoken(st.source.segments, agenda, st.marks, st.source.gaps);
      effect = {
        perPoint: agenda.filter((p) => cl.byPoint.has(p.id)).map((p) => ({ agendaId: p.id, characters: cl.byPoint.get(p.id)!.length })),
        unclassified: cl.unclassified.length,
        tooLong: spokenTooLong(cl.characters),
      };
    }
    return {
      meetingId,
      team: st.team,
      chosenMode: st.chosen,
      defaultMode: st.defaultMode,
      effectiveMode: st.effective.mode,
      fallbackReason: st.effective.fallback,
      isDefault: !st.team && choice?.is_default === 1,
      recordings: st.transcripts.map((t) => ({
        recordingId: t.recordingId,
        fileName: t.fileName,
        transcriptId: t.transcriptId,
        version: t.version,
        correctedFrom: t.correctedFrom,
        characters: t.characters,
        segmentCount: t.segments.length,
        hasTimings: t.segments.some((x) => x.endMs > x.startMs),
      })),
      selectedRecordingId: st.selected?.recordingId ?? null,
      marks: st.marks,
      effect,
      draftBase: choice?.drafted_mode ? { mode: choice.drafted_mode, spokenIncluded: choice.drafted_spoken === 1 } : null,
      ...(st.session ? { session: st.session } : {}),
    };
  }

  private assertNotTeam(): void {
    if (isTeamSpace(this.s.db)) throw new PosError('VALIDATION', TEAM_NOTES_ONLY);
  }

  /** Choisit comment préparer le compte rendu de cette réunion (propre au poste, espace individuel seulement). */
  setMinutesMode(p: { meetingId: string; mode: MinutesMode; recordingId?: string | undefined; asDefault?: boolean | undefined }): MinutesSourceInfo {
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      this.assertContentWritable(c);
      this.ensureDetails(c);
      this.assertNotTeam();
      if (p.asDefault && p.mode === 'ia') throw new PosError('VALIDATION', 'Le résumé par une IA ne peut pas devenir votre choix habituel : il reste une demande de votre part, réunion par réunion.');
      if (p.recordingId && !readSpokenTranscripts(this.s.db, p.meetingId).some((t) => t.recordingId === p.recordingId)) {
        throw new PosError('VALIDATION', 'Cet enregistrement n’a pas de transcription pour cette réunion : rien n’a été changé.');
      }
      const now = this.s.now();
      if (p.asDefault) this.s.db.run('UPDATE meeting_minutes_choice SET is_default = 0 WHERE meeting_id <> ?', p.meetingId);
      this.s.db.run(
        `INSERT INTO meeting_minutes_choice (meeting_id, mode, recording_id, is_default, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (meeting_id) DO UPDATE SET mode = excluded.mode, recording_id = COALESCE(excluded.recording_id, meeting_minutes_choice.recording_id), is_default = excluded.is_default, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        p.meetingId,
        p.mode,
        p.recordingId ?? null,
        p.asDefault ? 1 : 0,
        now,
        this.s.actor.name,
      );
    });
    return this.minutesSource(p.meetingId);
  }

  /** Pose (ou retire, `startMs` nul) le repère du début d'un point dans un enregistrement de la réunion. */
  setSpokenMark(p: { meetingId: string; agendaId: string; recordingId: string; startMs: number | null }): MinutesSourceInfo {
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      this.assertContentWritable(c);
      this.ensureDetails(c);
      this.assertNotTeam();
      if (!this.agenda(p.meetingId).some((x) => x.id === p.agendaId)) throw new PosError('VALIDATION', 'Ce point n’appartient pas à cette réunion : aucun repère posé.');
      const t = readSpokenTranscripts(this.s.db, p.meetingId).find((x) => x.recordingId === p.recordingId);
      if (!t) throw new PosError('VALIDATION', 'Cet enregistrement n’a pas de transcription pour cette réunion : aucun repère posé.');
      if (p.startMs === null) {
        this.s.db.run('DELETE FROM meeting_spoken_marks WHERE agenda_id = ? AND recording_id = ?', p.agendaId, p.recordingId);
        // Mandat D-288, r2-seance : un repère retiré (manuel ou posé par la séance) n'est jamais reproposé par la séance.
        this.s.db.run('INSERT OR IGNORE INTO meeting_session_mark_refusals (meeting_id, agenda_id, recording_id, refused_at) VALUES (?, ?, ?, ?)', p.meetingId, p.agendaId, p.recordingId, this.s.now());
        return;
      }
      const end = t.segments.reduce((m, x) => Math.max(m, x.endMs), 0);
      if (p.startMs > end) throw new PosError('VALIDATION', `Ce repère tombe après la fin de l’enregistrement transcrit (${Math.ceil(end / 1000)} s) : aucun repère posé.`);
      this.s.db.run(
        `INSERT INTO meeting_spoken_marks (meeting_id, agenda_id, recording_id, start_ms, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (agenda_id, recording_id) DO UPDATE SET start_ms = excluded.start_ms, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        p.meetingId,
        p.agendaId,
        p.recordingId,
        p.startMs,
        this.s.now(),
        this.s.actor.name,
      );
    });
    return this.minutesSource(p.meetingId);
  }

  /**
   * Contrôle de clôture propre aux réunions (UC-30) : passage d'une réunion à un état « terminé » refusé tant que des
   * participants ont une présence non qualifiée, sauf dérogation motivée si la transition est dérogeable. Lecture seule,
   * appelée avant `items.transition` (crochet `guardApi`) ; ne concerne ni les autres objets ni les autres états.
   */
  assertClosureAllowed(itemId: string, to: string, derogationReason?: string): void {
    let c: MeetingContext;
    try {
      c = this.context(itemId);
    } catch {
      return; // pas une réunion, ou introuvable : le noyau répond lui-même
    }
    if (stateCategory(c.def, c.meeting.typeKey, to) !== 'done') return;
    // Option de la méthode (SM-20, ARB-R-30) : désactivée, la fin d'une réunion ne qualifie plus les présences ; absente, le contrôle reste actif.
    if (c.config.config.attendanceCheck === false) return;
    const reason = unqualifiedAttendanceReason(unqualifiedAttendees(this.participants(itemId)));
    if (!reason) return;
    const derogable = isDerogableTransition(findWorkflow(c.def, c.meeting.typeKey), c.meeting.state ?? '', to);
    if (derogable && derogationReason?.trim()) return;
    // Le message porte déjà la phrase complète : `reasons` vide, sinon la bannière l'affiche deux fois (E3-1).
    throw new PosError('TRANSITION_BLOCKED', reason, { reasons: [], derogable });
  }

  /**
   * Brouillon automatique à la clôture (D3, SCR-A2b) : appelé dans la transaction de `items.transition`, donc rejoué
   * avec elle. Rien si l'objet n'est pas une réunion, si `to` n'est pas « tenue » (catégorie `done`), ou s'il existe
   * déjà un brouillon ou une version (pas de doublon, clé `meeting_id`). Un échec n'annule que ce sous-`tx` : la
   * clôture reste valide, l'événement `minutes_generation_failed` le dit, le bouton « Générer » relance.
   */
  generateMinutesOnClosure(meetingId: string, to: string): void {
    let c: MeetingContext;
    try {
      c = this.context(meetingId);
    } catch {
      return; // pas une réunion
    }
    if (stateCategory(c.def, c.meeting.typeKey, to) !== 'done') return;
    if (this.draft(meetingId) || this.versions(meetingId).length > 0) return;
    try {
      this.generateMinutes(meetingId);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      this.record(c, 'minutes_generation_failed', `Le brouillon du compte rendu n’a pas pu être généré à la clôture (${reason}). Utilisez « Générer le brouillon ».`, { reason });
    }
  }

  /**
   * (Re)génère le brouillon du compte rendu. Mandat D-288, r1-regen (RD-3g) : le texte de chaque génération est gardé en
   * base (`generated_sections`, même transaction). À la régénération d'un brouillon qui a cette base, les corrections
   * enregistrées sont fusionnées avec le nouveau texte (`mergeRegeneratedSections`) ; un conflit non résolu refuse
   * `CONFLICT` sans rien écrire ; la personne tranche section par section (`resolutions`). Brouillon ancien sans base :
   * comportement d'avant (tout est remplacé). Section « Sondages » : règle d'avant, hors fusion.
   * Transport (comme `saveMinutesDraft`) : avant la capture, le service écrit dans les paramètres le texte retenu
   * (`mergedSections`), la nouvelle base (`generatedSections`) et la révision de départ (`expectedRev`) ; le rejeu les pose
   * tels quels si la révision concorde, sinon `CONFLICT` — jamais une nouvelle fusion ni une nouvelle génération. Opération
   * ancienne, sans ces paramètres : régénération comme avant.
   */
  generateMinutes(meetingId: string, params: MinutesGenerateParams = { meetingId }): MinutesDraft {
    return this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertContentWritable(c);
      const replayed = this.s.callInfo().replayed;
      if (!replayed && (params.mergedSections !== undefined || params.generatedSections !== undefined)) {
        throw new PosError('VALIDATION', 'Le texte retenu et la base de la génération sont écrits par Project OS, jamais par l’appelant.');
      }
      const details = this.ensureDetails(c);
      const meetingType = this.meetingTypeFor(c);
      // Mandat D-288, suites-cr (relance 1) : « Reprendre l'état d'aujourd'hui » : la génération lit l'état actuel des éléments
      // liés, qui devient l'état gardé (sans effet avant la première publication).
      const today = params.todayState === true && this.dayItems(meetingId) !== null;
      const kept = this.minutesInput(c, meetingType, details.general_notes);
      const input: MinutesInput = today ? { ...kept, dayItems: undefined } : kept;
      const spoken = spokenClassification(input);
      const fingerprint = fingerprintMinutesSource(input, sha256);
      const existing = this.draft(meetingId);
      const how =
        (input.mode === 'transcription' && spoken ? ' — texte parlé repris par point' : input.mode === 'ia' ? ' — section de résumé par une IA, vide' : '') +
        (today ? ' — état des éléments liés repris à aujourd’hui' : '');
      // Mandat D-288, anon-v2 : intervenants gardés avec le brouillon (union), écrits après le brouillon, dans la même transaction.
      // Rejeu reçu (`replaySource === 'received'`) : jamais recalculés — le poste qui reçoit garde sa valeur (limite écrite).
      const previousSpeakers = this.s.db.get<{ speakers: string | null }>('SELECT speakers FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)?.speakers ?? null;
      // Gardés seulement tant que le brouillon est protégé comme texte parlé (`drafted_spoken`, posé juste avant par
      // `writeDraftedChoice`, règle Q-1 : un tel brouillon ne voyage pas dans le fichier du projet) ; sinon vidés, pour qu'aucun
      // nom tiré de la voix ne voyage avec un brouillon qui n'en garde plus le texte.
      const keepSpeakers = (): void => {
        if (replayed && this.s.callInfo().replaySource === 'received') return;
        const protectedDraft = this.choiceRow(meetingId)?.drafted_spoken === 1;
        const speakers = protectedDraft ? unionSpeakers(previousSpeakers, spoken ? input.spoken : null) : null;
        if (speakers !== previousSpeakers) this.s.db.run('UPDATE meeting_minutes_drafts SET speakers = ? WHERE meeting_id = ?', speakers, meetingId);
      };
      if (replayed && params.mergedSections !== undefined) {
        const replayedDraft = this.replayGeneratedMinutes(c, params, meetingType, fingerprint, existing, how, input.mode ?? 'notes', spoken !== null);
        keepSpeakers();
        if (!today) return replayedDraft;
        this.retakeDayItems(c, meetingId);
        return this.draft(meetingId)!;
      }
      const tooLong = spoken ? spokenTooLong(spoken.characters) : null;
      if (tooLong) throw new PosError('VALIDATION', tooLong);
      if (params.expectedRev !== undefined && existing?.rev !== params.expectedRev) {
        throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { rev: existing?.rev ?? null, expectedRev: params.expectedRev });
      }
      const generated = buildMinutes(input);
      // Rejeu d'une opération ancienne (sans texte transporté) : régénération comme avant, jamais une fusion au rejeu.
      const base = existing && !replayed ? this.generatedBase(meetingId) : null;
      let sections: MinutesSection[];
      let regeneration: MinutesRegeneration | null = null;
      if (existing && base) {
        sections = this.mergeRegeneration(existing, base, generated, params.resolutions ?? []);
        regeneration = regenerationOf(existing.sections, generated, sections);
      } else {
        sections = generated.map((x) => ({ ...x }));
      }
      // Section réservée des sondages (SONDAGES-REUNIONS, accord SR-D1) : posée par un geste, elle est remise telle quelle en fin,
      // sauf si son texte a été vidé (relance 1, SR-D9 : vider la section la retire).
      const surveysSection = existing?.sections.find((x) => x.key === SURVEYS_SECTION_KEY);
      if (surveysSection && surveysSection.body.trim() !== '') sections.push(surveysSection);
      assertTransportable(sections, generated);
      this.writeDraftedChoice(meetingId, input.mode ?? 'notes', spoken !== null, sections, generated);
      const draft = this.writeGeneratedMinutes(c, existing, meetingType, sections, generated, fingerprint);
      keepSpeakers();
      if (today) this.retakeDayItems(c, meetingId);
      // Transport : texte retenu, nouvelle base et révision de départ, posés tels quels au rejeu.
      params.mergedSections = sections.map((x) => ({ ...x }));
      params.generatedSections = generated.map((x) => ({ ...x }));
      if (existing) params.expectedRev = existing.rev;
      else delete params.expectedRev;
      this.recordGeneration(c, meetingType, how, regeneration);
      return withRegeneration(today ? this.draft(meetingId)! : draft, regeneration);
    });
  }

  /** « Reprendre l'état d'aujourd'hui » : l'état gardé devient celui de la génération qui vient d'être écrite (base transportée). */
  private retakeDayItems(c: MeetingContext, meetingId: string): void {
    const sections = this.dayItemsOfDraft(meetingId, this.draft(meetingId)!);
    if (sections) this.keepDayItems(c, meetingId, JSON.stringify({ sections, gaps: [] }), this.s.now());
  }

  /**
   * Base du brouillon, propre au poste : l'écran dit à partir de quel mode il a été préparé ; `drafted_spoken` protège le texte
   * parlé (fichier du projet, copie d'un invité). Relance 1 r1-regen (B2) : écrite **après** la fusion. Si la marque était posée
   * et que le texte écrit garde du texte de l'ancien brouillon (une section qui n'est pas celle de la nouvelle génération :
   * gardée, fusionnée, résolue par « mine » ou « text »), elle reste posée — en cas de doute, le texte parlé est protégé.
   */
  private writeDraftedChoice(meetingId: string, mode: MinutesMode, spoken: boolean, sections: MinutesSection[], generated: MinutesSection[]): void {
    const before = this.choiceRow(meetingId)?.drafted_spoken === 1;
    const generatedBody = new Map(generated.map((x) => [x.key, x.body]));
    const keepsOldText = sections.some((x) => x.key !== SURVEYS_SECTION_KEY && generatedBody.get(x.key) !== x.body);
    this.s.db.run(
      `INSERT INTO meeting_minutes_choice (meeting_id, drafted_mode, drafted_spoken, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (meeting_id) DO UPDATE SET drafted_mode = excluded.drafted_mode, drafted_spoken = excluded.drafted_spoken`,
      meetingId,
      mode,
      spoken || (before && keepsOldText) ? 1 : 0,
      this.s.now(),
      this.s.actor.name,
    );
  }

  /**
   * Fusion de régénération puis choix de la personne (r1-regen). Refus `CONFLICT` sans rien écrire tant qu'un conflit n'a pas
   * de résolution, ou qu'une résolution vise une section qui n'est pas (ou plus) en conflit : la personne revoit la liste.
   */
  private mergeRegeneration(existing: MinutesDraft, base: MinutesSection[], generated: MinutesSection[], resolutions: MinutesGenerateResolution[]): MinutesSection[] {
    const result = mergeRegeneratedSections(base, existing.sections, generated);
    const byKey = new Map(resolutions.map((r) => [r.key, r]));
    const conflictKeys = new Set(result.conflicts.map((x) => x.key));
    const unresolved = result.conflicts.filter((x) => !byKey.has(x.key));
    const stray = resolutions.filter((r) => !conflictKeys.has(r.key));
    if (unresolved.length > 0 || stray.length > 0) {
      const titleOf = (key: string) => result.sections.find((x) => x.key === key)?.title ?? key;
      const n = result.conflicts.length;
      throw new PosError(
        'CONFLICT',
        n === 0
          ? 'Le texte de la réunion a changé depuis vos choix : régénérez de nouveau.'
          : `${plural(n, 'section demande', 'sections demandent')} votre choix avant la régénération : ${result.conflicts.map((x) => `« ${titleOf(x.key)} »`).join(', ')}.`,
        { rev: existing.rev, sections: result.conflicts.map((x) => ({ key: x.key, title: titleOf(x.key), mine: x.mine, theirs: x.theirs, base: x.base })) },
      );
    }
    const out: MinutesSection[] = [];
    for (const sec of result.sections) {
      const conflict = result.conflicts.find((x) => x.key === sec.key);
      if (!conflict) {
        out.push(sec);
        continue;
      }
      const r = byKey.get(sec.key)!;
      if (r.choice === 'remove') {
        if (conflict.theirs !== null) throw new PosError('VALIDATION', `« Retirer » ne vaut que pour une section que la réunion ne produit plus (« ${sec.title} »).`);
        continue;
      }
      if (r.choice === 'theirs' && conflict.theirs === null) throw new PosError('VALIDATION', `La réunion ne produit plus la section « ${sec.title} » : gardez-la ou retirez-la.`);
      if (r.choice === 'text' && r.body === undefined) throw new PosError('VALIDATION', `Écrivez le texte de la section « ${sec.title} ».`);
      const text = r.choice === 'mine' ? conflict.mine : r.choice === 'theirs' ? conflict.theirs! : r.body!;
      out.push({ ...sec, body: r.choice === 'text' ? text.replace(/\s+$/u, '') : text });
    }
    return out;
  }

  /** Écrit le brouillon (création ou nouvelle révision) avec sa base de génération, dans la transaction appelante. */
  private writeGeneratedMinutes(c: MeetingContext, existing: MinutesDraft | null, meetingType: MeetingTypeConfig, sections: MinutesSection[], generated: MinutesSection[], fingerprint: string): MinutesDraft {
    const meetingId = c.meeting.id;
    const now = this.s.now();
    if (existing) {
      this.rememberMinutesBase(meetingId, existing.rev, existing.sections);
      this.s.db.run(
        'UPDATE meeting_minutes_drafts SET meeting_type = ?, sections = ?, generated_sections = ?, generated_at = ?, updated_at = ?, updated_by = ?, source_fingerprint = ?, rev = rev + 1 WHERE meeting_id = ?',
        meetingType.key,
        JSON.stringify(sections),
        JSON.stringify(generated),
        now,
        now,
        this.s.actor.name,
        fingerprint,
        meetingId,
      );
    } else {
      this.s.db.run(
        'INSERT INTO meeting_minutes_drafts (meeting_id, meeting_type, sections, generated_sections, generated_at, updated_at, updated_by, source_fingerprint, rev) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
        meetingId,
        meetingType.key,
        JSON.stringify(sections),
        JSON.stringify(generated),
        now,
        now,
        this.s.actor.name,
        fingerprint,
      );
    }
    const draft = this.draft(meetingId)!;
    this.rememberMinutesBase(meetingId, draft.rev, draft.sections);
    return draft;
  }

  /** Journal de la génération : libellé d'avant, ou bilan chiffré de la régénération fusionnée (mêmes mots à l'origine et au rejeu). */
  private recordGeneration(c: MeetingContext, meetingType: MeetingTypeConfig, how: string, regeneration: MinutesRegeneration | null): void {
    if (!regeneration) {
      this.record(c, 'minutes_generated', `Brouillon du compte rendu généré (${meetingType.label})${how}`);
      return;
    }
    const kept = regeneration.kept.length + regeneration.merged.length;
    const taken = regeneration.taken.length + regeneration.added.length;
    const removed = regeneration.removed.length;
    const parts: string[] = [];
    if (kept > 0) parts.push(plural(kept, 'correction gardée', 'corrections gardées'));
    if (taken > 0) parts.push(plural(taken, 'section reprise', 'sections reprises'));
    if (removed > 0) parts.push(plural(removed, 'section retirée', 'sections retirées'));
    if (parts.length === 0) parts.push('aucun changement');
    this.record(c, 'minutes_generated', `Brouillon régénéré (${meetingType.label}) : ${parts.join(', ')}${how}`, { kept, taken, added: regeneration.added.length, removed });
  }

  /**
   * Rejeu d'une génération transportée (r1-regen) : texte retenu et base posés **tels quels** quand la révision concorde
   * (`expectedRev`, absente : aucun brouillon à l'origine) ; brouillon portant déjà ce texte : effet tenu ; sinon `CONFLICT`.
   * Jamais une nouvelle fusion ni une nouvelle génération. Le journal reproduit celui de l'origine (bilan recalculé des
   * textes transportés, par la même règle de classement).
   */
  private replayGeneratedMinutes(
    c: MeetingContext,
    params: MinutesGenerateParams,
    meetingType: MeetingTypeConfig,
    fingerprint: string,
    existing: MinutesDraft | null,
    how: string,
    mode: MinutesMode,
    spoken: boolean,
  ): MinutesDraft {
    const sections = params.mergedSections!.map((x) => ({ ...x }));
    const generated = (params.generatedSections ?? params.mergedSections!).map((x) => ({ ...x }));
    const concordant = existing ? existing.rev === params.expectedRev : params.expectedRev === undefined;
    if (!concordant) {
      if (existing && JSON.stringify(existing.sections) === JSON.stringify(sections)) {
        // Effet déjà tenu : l'événement écrit à l'origine est reproduit ici (comme `saveMinutesDraft`).
        this.recordGeneration(c, meetingType, how, null);
        return existing;
      }
      throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { rev: existing?.rev ?? null, expectedRev: params.expectedRev ?? null });
    }
    const base = existing ? this.generatedBase(c.meeting.id) : null;
    const regeneration = existing && base ? regenerationOf(existing.sections, generated, sections) : null;
    this.writeDraftedChoice(c.meeting.id, mode, spoken, sections, generated);
    const draft = this.writeGeneratedMinutes(c, existing, meetingType, sections, generated, fingerprint);
    this.recordGeneration(c, meetingType, how, regeneration);
    return withRegeneration(draft, regeneration);
  }

  /**
   * Enregistre le brouillon partagé (R-48, lot L4.6, décision MA48-9) :
   * - `rev` concordante : pose directe, comportement historique (`rev` reste le contrôle optimiste) ;
   * - `rev` dépassée : fusion à trois points **par section** (`mergeMinutesSections`, `node-diff3`) entre le
   *   texte mémorisé à `baseRev` — la révision lue au début de l'édition, `rev` à défaut —, les sections
   *   proposées et le brouillon courant. Base introuvable ou recouvrement dans une même section :
   *   `CONFLICT` + rechargement, jamais d'écrasement silencieux ;
   * - l'opération transporte le texte retenu : `mergedSections` est écrit dans les paramètres validés
   *   avant la capture de la transaction (avec `rev`/`baseRev` ré-ancrés sur la révision fusionnée), et le
   *   rejeu le pose tel quel — `CONFLICT` si la révision a divergé entre-temps — **jamais une nouvelle
   *   fusion**. `mergedSections` présent : corps posés tels quels (forme du rejeu), sans refusionner.
   */
  saveMinutesDraft(params: {
    meetingId: string;
    rev: number;
    baseRev?: number | undefined;
    sections: { key: string; body: string }[];
    mergedSections?: { key: string; body: string }[] | undefined;
  }): MinutesDraft {
    return this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertContentWritable(c);
      const draft = this.draft(params.meetingId);
      if (!draft) throw new PosError('NOT_FOUND', 'Aucun brouillon de compte rendu : générez-le d’abord.');
      // Corps proposés : le texte fusionné transporté par l'opération (`mergedSections`) sinon l'édition.
      const bodies = new Map((params.mergedSections ?? params.sections).map((s) => [s.key, s.body]));
      const absent = [...bodies.keys()].filter((k) => !draft.sections.some((s) => s.key === k));
      // Section réservée des sondages (chantier SONDAGES-REUNIONS, accord SR-D1) : absente du brouillon, elle n'est admise
      // qu'à révision concordante, et ajoutée alors en fin de brouillon ; sinon refus `CONFLICT` — ni la fusion ni un rejeu
      // à révision divergente ne l'ajoutent jamais.
      const addSurveys = absent.includes(SURVEYS_SECTION_KEY);
      const unknown = absent.filter((k) => k !== SURVEYS_SECTION_KEY);
      if (unknown.length) throw new PosError('VALIDATION', `Section inconnue : ${unknown.join(', ')}.`);
      // Relance 1 (SR-D9) : proposée vide alors qu'elle est absente, il n'y a rien à ajouter — effet déjà tenu, pas un `CONFLICT`.
      if (addSurveys && draft.rev !== params.rev && bodies.get(SURVEYS_SECTION_KEY)!.trim() !== '') {
        throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: draft.rev, expectedRev: params.rev });
      }
      // Relance 1 (SR-D9) : vider la section « Sondages » la retire. Au rejeu, le texte retenu par l'origine ne la porte plus :
      // elle n'est retirée ici que si l'édition d'origine la proposait vide (geste explicite, jamais déduit d'une simple absence).
      const surveysEmptiedAtOrigin =
        this.s.callInfo().replayed && params.mergedSections !== undefined && !bodies.has(SURVEYS_SECTION_KEY) && params.sections.some((s) => s.key === SURVEYS_SECTION_KEY && s.body.trim() === '');
      const keepsSurveys = (s: MinutesSection): boolean => s.key !== SURVEYS_SECTION_KEY || (s.body.trim() !== '' && !surveysEmptiedAtOrigin);
      let sections: MinutesSection[];
      let merged: { baseRev: number; ontoRev: number } | null = null;
      if (draft.rev === params.rev) {
        sections = draft.sections.map((s) => (bodies.has(s.key) ? { ...s, body: bodies.get(s.key)!.replace(/\s+$/u, '') } : s));
        if (addSurveys) sections.push({ key: SURVEYS_SECTION_KEY, kind: 'free', title: SURVEYS_SECTION_TITLE, body: bodies.get(SURVEYS_SECTION_KEY)!.replace(/\s+$/u, '') });
      } else if (this.s.callInfo().replayed) {
        // Rejeu : jamais une nouvelle fusion — le texte transporté se pose tel quel quand la révision
        // concorde ; divergée, il ne s'applique que si le brouillon porte déjà ce contenu (même effet
        // obtenu autrement), sinon `CONFLICT` — présenté au poste, jamais d'écrasement silencieux.
        const replayed = draft.sections.map((s) => (bodies.has(s.key) ? { ...s, body: bodies.get(s.key)!.replace(/\s+$/u, '') } : s)).filter(keepsSurveys);
        if (JSON.stringify(replayed) !== JSON.stringify(draft.sections)) {
          throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: draft.rev, expectedRev: params.rev });
        }
        // Contenu déjà présent : l'effet de l'opération est tenu ; l'événement d'historique écrit à
        // l'origine est reproduit ici (données de la fusion portées par les paramètres ré-ancrés).
        this.record(
          c,
          'minutes_edited',
          params.baseRev === undefined ? 'Brouillon du compte rendu corrigé' : `Brouillon du compte rendu corrigé (éditions simultanées fusionnées depuis la révision ${params.baseRev})`,
          params.baseRev === undefined ? {} : { baseRev: params.baseRev, mergedOntoRev: params.rev },
        );
        return draft;
      } else {
        const baseRev = params.baseRev ?? params.rev;
        const base = this.minutesBaseAt(params.meetingId, baseRev);
        if (!base) {
          throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: draft.rev, expectedRev: params.rev, baseRev });
        }
        const baseBody = new Map(base.map((s) => [s.key, s.body]));
        const result = mergeMinutesSections(
          draft.sections.map((s) => ({ key: s.key, body: baseBody.get(s.key) ?? s.body })),
          draft.sections.map((s) => ({ key: s.key, body: (bodies.get(s.key) ?? baseBody.get(s.key) ?? s.body).replace(/\s+$/u, '') })),
          draft.sections.map((s) => ({ key: s.key, body: s.body })),
        );
        if ('conflict' in result) {
          throw new PosError('CONFLICT', `Le brouillon a été modifié entre-temps sur la même partie (section « ${result.conflict.section} »). Rechargez-le puis recommencez.`, {
            currentRev: draft.rev,
            expectedRev: params.rev,
            baseRev,
            section: result.conflict.section,
          });
        }
        const mergedBody = new Map(result.text.map((s) => [s.key, s.body]));
        sections = draft.sections.map((s) => ({ ...s, body: mergedBody.get(s.key) ?? s.body }));
        merged = { baseRev, ontoRev: draft.rev };
      }
      sections = sections.filter(keepsSurveys);
      if (JSON.stringify(sections) === JSON.stringify(draft.sections)) return draft;
      this.rememberMinutesBase(params.meetingId, draft.rev, draft.sections);
      this.s.db.run(
        'UPDATE meeting_minutes_drafts SET sections = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE meeting_id = ?',
        JSON.stringify(sections),
        this.s.now(),
        this.s.actor.name,
        params.meetingId,
      );
      const saved = this.draft(params.meetingId)!;
      this.rememberMinutesBase(params.meetingId, saved.rev, saved.sections);
      // Texte retenu transporté par l'opération (posé tel quel au rejeu, jamais refusionné) ; `rev` et
      // `baseRev` ré-ancrés sur la révision fusionnée pour que les postes à cette révision posent aussi.
      params.mergedSections = saved.sections.map((s) => ({ key: s.key, body: s.body }));
      if (merged) {
        params.baseRev = merged.baseRev;
        params.rev = merged.ontoRev;
      }
      // Libellé et données de l'événement déterministes (revue CTRL nº9, M110-1) : à l'origine ils viennent de la
      // fusion faite ici ; au rejeu nominal (première branche), des paramètres ré-ancrés transportés par
      // l'opération — le journal de chaque poste écrit le même événement que celui de l'origine.
      const mergeInfo = merged ?? (this.s.callInfo().replayed && params.baseRev !== undefined ? { baseRev: params.baseRev, ontoRev: params.rev } : null);
      this.record(
        c,
        'minutes_edited',
        mergeInfo ? `Brouillon du compte rendu corrigé (éditions simultanées fusionnées depuis la révision ${mergeInfo.baseRev})` : 'Brouillon du compte rendu corrigé',
        mergeInfo ? { baseRev: mergeInfo.baseRev, mergedOntoRev: mergeInfo.ontoRev } : {},
      );
      return saved;
    });
  }

  /**
   * Point de contrôle unique de la publication d'un compte rendu. Aujourd'hui (mode local individuel,
   * UC-36 non réalisé), tout utilisateur de l'espace peut publier. Proposition à la coordination :
   * une permission `minutes.publish` vérifiée ici par le contrôle des droits du noyau.
   */
  private assertCanPublish(c: MeetingContext): void {
    this.assertContentWritable(c);
  }

  publishMinutes(meetingId: string, reason?: string | undefined): MinutesVersion {
    return this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertCanPublish(c);
      const draft = this.draft(meetingId);
      if (!draft) throw new PosError('NOT_FOUND', 'Aucun brouillon de compte rendu : générez-le d’abord.');
      if (this.draftSourceChanged(c, draft)) {
        throw new PosError('CONFLICT', 'Les données de la réunion ont changé depuis la génération du brouillon : régénérez le compte rendu avant de le publier.', {
          reason: 'minutes_source_changed',
        });
      }
      const versions = this.versions(meetingId);
      const last = versions.at(-1);
      const motive = reason?.trim() || null;
      if (last && !motive) {
        throw new PosError('VALIDATION', 'Indiquez le motif de la correction : une nouvelle version sera publiée.', [{ path: 'reason', message: 'Motif de correction obligatoire.' }]);
      }
      if (last && JSON.stringify(last.sections) === JSON.stringify(draft.sections)) {
        throw new PosError('VALIDATION', `Le brouillon est identique à la version ${last.version} déjà publiée.`);
      }
      const id = this.s.newEntityId();
      const version = (last?.version ?? 0) + 1;
      // Mandat D-288, anon-v2 : la version publiée recopie les intervenants gardés avec le brouillon (export anonymisé).
      const speakers = this.s.db.get<{ speakers: string | null }>('SELECT speakers FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)?.speakers ?? null;
      // Mandat D-288, suites-cr (D-310 Q8) : à la version 1, l'état du jour des sections « éléments » est relevé du texte de la
      // dernière génération (brouillon répliqué, jamais recalculé au rejeu ; le brouillon est à jour : contrôle ci-dessus).
      const daySections = version === 1 ? this.dayItemsOfDraft(meetingId, draft) : null;
      // Relance 3 : les trous de la reconstitution sont relevés avec le texte (l'encadré ne les recalcule plus après la V1).
      const dayItems = daySections ? JSON.stringify({ sections: daySections, gaps: this.rebuiltAtMeetingDay(c)?.gaps ?? [] }) : null;
      const publishedAt = this.s.now();
      this.s.db.run(
        'INSERT INTO meeting_minutes (id, meeting_id, version, meeting_type, sections, published_at, published_by, reason, checksum, speakers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        meetingId,
        version,
        draft.meetingType,
        JSON.stringify(draft.sections),
        publishedAt,
        this.s.actor.name,
        motive,
        checksumOf(draft.sections),
        speakers,
      );
      if (dayItems) this.keepDayItems(c, meetingId, dayItems, publishedAt);
      this.record(c, 'minutes_published', `Compte rendu publié (version ${version})${motive ? ` — ${motive}` : ''}`, { version, minutesId: id });
      return toVersion(this.s.db.get<MinutesRow>('SELECT * FROM meeting_minutes WHERE id = ?', id)!);
    });
  }

  /**
   * Document de la réunion pour un invité (`MeetingGuestPorts.guestDocument`, L4.3) : construit par
   * `buildGuestDocument` (noyau, déterministe) — intitulés neutres des points repris d'un élément, compte
   * rendu et brouillon tels quels, métadonnées seules des pièces jointes. `null` si l'identifiant n'est pas
   * une réunion (inconnue, objet d'un autre trait, supprimée) — jamais d'erreur au port.
   */
  guestDocument(meetingId: string): GuestMeetingDocument | null {
    let c: MeetingContext;
    try {
      c = this.context(meetingId);
    } catch (e) {
      if (PosError.is(e)) return null;
      throw e;
    }
    const details = this.details(meetingId);
    const draft = this.draft(meetingId);
    return buildGuestDocument({
      method: c.def,
      meeting: c.meeting,
      projectName: c.project.name,
      meetingTypeLabel: meetingTypeOf(c.config.config, details?.meeting_type).label,
      category: c.category,
      date: meetingDate(c.def, c.meeting),
      generalNotes: details?.general_notes ?? '',
      agenda: this.agenda(meetingId),
      participants: this.participants(meetingId),
      attachments: this.attachments(meetingId),
      produced: this.produced(c),
      // Q-1 : la copie d'un invité ne porte jamais de transcription — un brouillon qui reprend du texte parlé ou un résumé
      // n'est pas remis (les versions publiées le sont, inchangées). Même règle pour la section « Sondages » (réponse du
      // propriétaire, D-272 : « Rien avant la publication ») : tant qu'elle porte un texte, le brouillon n'est pas remis.
      minutesDraft: draft && this.draftWithheldFromGuest(meetingId, draft) ? null : draft,
      minutesVersions: this.versions(meetingId),
      computedAt: this.s.now(),
    });
  }

  private draftWithheldFromGuest(meetingId: string, draft: MinutesDraft): boolean {
    if (this.choiceRow(meetingId)?.drafted_spoken === 1) return true;
    return draft.sections.some((x) => (x.key === SPOKEN_SECTION_KEY || x.key === AI_SUMMARY_SECTION_KEY || x.key === SURVEYS_SECTION_KEY) && x.body.trim() !== '');
  }

  /**
   * Copies de réunion reçues par ce poste (R-48, lot L4.5) : lignes `sync_copy_documents` de genre `meeting`,
   * table propre au poste écrite par la synchronisation seule (L2-f). Chaque document stocké est relu et
   * validé par le contrat (`guestMeetingDocumentSchema`) ; une ligne illisible ou qui ne s'accorde pas à sa
   * clé rend `doc: null` — signalée dans la liste, refusée à l'ouverture (`INTERNAL` : donnée corrompue, jamais
   * une absence silencieuse ; revue du 2026-10-14 zone 2 m4 : les copies saines restent lisibles). Sans la table
   * (espace sans module `sync`) : aucune copie.
   */
  private guestCopies(): { id: string; doc: GuestMeetingDocument | null }[] {
    if (!this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'sync_copy_documents'`)) return [];
    // Attribution des copies (revue CTRL nº9, M109-1) : le point les remet au compte titulaire du jeton du nœud
    // (`token_account`). Si un autre compte de l'espace est choisi sur ce poste, ces copies ne sont pas les siennes ;
    // tant qu'aucun compte n'y est choisi (auteur = profil du poste), elles restent listées.
    const holder = this.s.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'token_account'`);
    const holderId = holder ? ((JSON.parse(holder.value) as { id?: string } | null)?.id ?? null) : null;
    if (holderId !== null && holderId !== this.s.actor.id && this.s.db.get<{ x: number }>('SELECT 1 AS x FROM access_accounts WHERE id = ?', this.s.actor.id)) return [];
    return this.s.db.all<{ id: string; document: string }>(`SELECT id, document FROM sync_copy_documents WHERE kind = 'meeting' ORDER BY id`).map((row) => {
      try {
        const doc = guestMeetingDocumentSchema.parse(JSON.parse(row.document));
        return { id: row.id, doc: doc.meetingId === row.id ? doc : null };
      } catch {
        return { id: row.id, doc: null };
      }
    });
  }

  /**
   * « Réunions où je suis invité » (R-48, L4.5) : les copies de réunion remises à ce poste, résumées.
   * `from`/`to` bornent la date de la réunion (une réunion sans date ne répond à aucune borne) ; ordre
   * déterministe : date puis identifiant (les réunions sans date d'abord, comme `list`) ; `limit` borne.
   */
  listInvited(params: { from?: string | undefined; to?: string | undefined; limit?: number | undefined }): GuestMeetingSummary[] {
    const summaries = this.guestCopies().map(({ id, doc }): GuestMeetingSummary => {
      // Copie illisible : signalée (titre explicite), jamais masquée ni masquant les autres (revue zone 2 m4).
      if (doc === null) {
        return { meetingId: id, projectId: '', projectName: '', title: 'Copie de réunion illisible sur ce poste', date: null, meetingTypeLabel: '', category: null, minutesVersion: null, computedAt: this.s.now(), unreadable: true };
      }
      return {
        meetingId: doc.meetingId,
        projectId: doc.projectId,
        projectName: doc.projectName,
        title: doc.title,
        date: doc.date,
        meetingTypeLabel: doc.meetingTypeLabel,
        category: doc.category,
        minutesVersion: doc.minutesVersions.at(-1)?.version ?? null,
        computedAt: doc.computedAt,
      };
    });
    const filtered = summaries.filter((s) => (!params.from || (s.date !== null && s.date >= params.from)) && (!params.to || (s.date !== null && s.date <= params.to)));
    filtered.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.meetingId.localeCompare(b.meetingId));
    return params.limit === undefined ? filtered : filtered.slice(0, params.limit);
  }

  /**
   * Copie de lecture d'une réunion invitée (L4.5) : le document reçu tel que stocké, validé à la lecture ;
   * `NOT_FOUND` quand aucune copie de cette réunion n'est remise à ce poste.
   */
  getGuestCopy(meetingId: string): GuestMeetingDocument {
    const found = this.guestCopies().find((c) => c.id === meetingId);
    if (!found) throw new PosError('NOT_FOUND', 'Aucune copie de cette réunion n’est remise à ce poste.', { meetingId });
    if (found.doc === null) throw new PosError('INTERNAL', `Une copie de réunion reçue est illisible sur ce poste (${meetingId}).`, { meetingId });
    return found.doc;
  }
}
