/**
 * Service des sondages (chantier SONDAGES, D-258). Toute écriture répliquée : transaction, projet modifiable
 * (`assertWritable`), trace au Journal **sans contenu de réponse**, identifiants par `session.newEntityId()` (imposés au rejeu).
 *
 * Sondage anonyme — ce que ce fichier tient (réponse du propriétaire du 2026-11-19, « Non, anonymat total ») :
 * - un bulletin (`castBallot`) n'écrit que les deux tables propres au poste (`survey_ballot_answers`, une ligne par réponse à une
 *   question, identifiant entier aléatoire ; `survey_ballot_counts`). Il n'appelle **jamais** `record` (un événement porte le compte et
 *   l'heure) et n'écrit jamais `survey_defs`. Son écriture est faite **hors de l'opération** (`session.outsideOperation`) : le
 *   journal de la synchronisation n'ouvre une ligne (méthode, paramètres, compte, heure) que pour une transaction d'opération ;
 *   une écriture hors opération n'y laisse rien. L'essai `tests/integration/sondages-anonymat.test.ts` le prouve dans un espace
 *   d'équipe inscrit ;
 * - la synthèse est calculée une seule fois, à la clôture, sur le poste de l'urne, **avant** toute transaction ; elle est
 *   journalisée sous `survey.recordClosing` (les autres postes n'ont pas les bulletins et recalculeraient une synthèse vide),
 *   puis écrite sur le sondage ; bulletins et compteur sont supprimés dans la même transaction (`secure_delete` actif) ;
 * - seul le poste de l'urne reçoit des bulletins et clôt. **Le sondage désigne ce poste** (`urn_station`, arbitré par le point quand
 *   deux postes ouvrent le même brouillon) ; un poste qui tient des bulletins sans être désigné ne reçoit plus rien et ne clôt
 *   pas. Ses bulletins ne seront jamais comptés : `Survey.uncounted` le dit, avant et après leur suppression. **Aucun bulletin
 *   n'est supprimé sans que ce soit dit** : par le geste du poste qui les tient (clôture, retrait, nouvelle ouverture avec
 *   `discardBallots`), ou par la clôture reçue du poste de l'urne, qui laisse alors leur nombre sur ce poste (compteur gardé) ;
 * - **un seul résultat pour un même vote** (relance 2). L'ordre du point fait foi : une ouverture **reçue du point** s'applique
 *   toujours sur un poste, quel que soit l'état que ce poste s'était donné seul (ouvert de son côté, ou même clos de son côté :
 *   sa clôture locale est alors défaite — sondage rouvert, synthèse locale effacée, poste de l'urne reçu — et la clôture du poste
 *   de l'urne s'applique ensuite). Le point, lui, juge les opérations qu'on lui pousse sur son propre état : il ne rouvre jamais ;
 * - **même état, même questionnaire** (relance 3). Une modification reçue du point s'applique aussi quel que soit l'état local
 *   (le sondage redevient ici le brouillon de l'équipe), et une ouverture porte ce qu'elle fige (`definition`) : reçue, elle
 *   remet le questionnaire, le mode et le seuil de l'équipe ; au point, elle n'est acceptée que pour le sondage tel que l'appelant
 *   le voyait. Ni l'une ni l'autre ne touche jamais aux bulletins d'un poste : leur nombre reste dit (`uncounted`) ;
 * - **aucun geste périmé ne vaut pour l'équipe** (relance 4). Clôture nominative et retrait portent la révision vue par
 *   l'appelant, contrôlée à l'origine **et au point** ; seule une opération reçue du point s'applique sans ce contrôle. Et les
 *   bulletins qu'un poste tient restent dits **quel que soit le mode** que l'équipe a retenu ensuite ; la clôture nominative
 *   supprime les bulletins bruts en gardant leur nombre.
 */
import { randomInt } from 'node:crypto';
import type { FieldValue, FieldValues, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { ApiParsedParams } from '../../../core/contracts/api';
import { SURVEY_MAX_RESPONSES, surveyParams, type Survey, type SurveyDefinition, type SurveyListEntry, type SurveyResponse, type SurveyUrn } from '../../../core/contracts/api/surveys';
import type { FormLayoutDef } from '../../../core/contracts/method';
import { newId } from '../../../core/domain/ids';
import { findType } from '../../../core/domain/method-model';
import { sameName } from '../../../core/domain/workcal-resolve';
import {
  NOT_CLOSED_MESSAGE,
  SURVEY_MIN_THRESHOLD,
  SURVEY_TITLE_MAX,
  SurveySummarySchema,
  anonymousSummary,
  answersByQuestion,
  buildFormFile,
  checkAnswers,
  parseResponseFile,
  summarize,
  surveyTransition,
  validateQuestionnaire,
  type Questionnaire,
  type SurveyMode,
  type SurveyQuestion,
  type SurveyState,
  type SurveySummary,
} from '../../../core/surveys';
import type { WorkspaceSession } from '../../workspace/session';
import type { TrashEntry } from '../../../core/trash';
import type { PurgeOwned } from '../types';

export const URN_ELSEWHERE = 'Les bulletins sont tenus sur le poste qui a ouvert le sondage.';
const ANONYMOUS_NO_NAMED = 'Ce sondage est anonyme : une réponse y entre par l’urne ou par la recopie d’un bulletin, jamais sous un nom.';
const NO_FILE_ANONYMOUS = 'Ce sondage est anonyme : la réponse par fichier n’existe pas pour lui (celui qui reçoit un fichier sait qui l’envoie).';
const ALREADY_IMPORTED = 'Ce fichier de réponse a déjà été importé dans ce sondage.';
const UNCOUNTED_AT_OPEN = 'Ce poste tient encore des bulletins d’une ouverture précédente de ce sondage, qui n’a pas été retenue. Ils ne peuvent pas être comptés : ouvrir de nouveau le sondage les supprime.';
/** Refus unique du rattachement à une réunion : même phrase pour tous les cas, aucune valeur reçue, rien de la réunion. */
const MEETING_REFUSED = 'Ce sondage ne peut pas être rattaché à cette réunion. Rouvrez la réunion puis recommencez.';
const NAMED_NO_BALLOT = 'Ce sondage est nominatif : une réponse y porte le nom du répondant.';

/** Borne des identifiants aléatoires des lignes de bulletin (2^48, maximum de `randomInt`). */
const BALLOT_ID_RANGE = 2 ** 48;

interface DefRow {
  id: string;
  project_id: string;
  title: string;
  intro: string;
  info: string;
  questions: string;
  layout: string | null;
  mode: SurveyMode;
  threshold: number;
  state: SurveyState;
  rev: number;
  urn_station: string | null;
  results: string | null;
  form_key: string | null;
  opened_at: string | null;
  closed_at: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  meeting_id: string | null;
  /** D-326 : sondage en corbeille (date, auteur), ou `NULL`. */
  deleted_at?: string | null;
  deleted_by?: string | null;
}

interface ResponseRow {
  id: string;
  survey_id: string;
  respondent_name: string;
  respondent_account_id: string | null;
  answers: string;
  updated_at: string;
}

/** Révision lue par l'écran : une autre écriture est passée entre-temps (même phrase que le noyau). */
const STALE = 'Ce sondage a été modifié entre-temps. Rechargez-le puis recommencez.';
/** Refus quand l'appelant ne voyait pas ce sondage-ci (même révision possible : la révision est un compteur, pas une version). */
const DEFINITION_CHANGED = 'Ce sondage n’est plus celui que vous aviez à l’écran : son questionnaire, son mode ou son seuil a changé entre-temps. Rechargez-le puis recommencez.';
function requireRev(current: number, expected: number): void {
  if (current !== expected) throw new PosError('CONFLICT', STALE, { currentRev: current, expectedRev: expected });
}

/** Mélange (Fisher-Yates) par l'aléa du système : l'ordre d'arrivée des commentaires ne sort jamais. */
function systemShuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const toResponse = (r: ResponseRow): SurveyResponse => ({
  id: r.id,
  surveyId: r.survey_id,
  respondentName: r.respondent_name,
  respondentAccountId: r.respondent_account_id,
  answers: JSON.parse(r.answers) as FieldValues,
  updatedAt: r.updated_at,
});

export class SurveyService {
  constructor(private readonly s: WorkspaceSession) {}

  /* ------------------------------------------------------------------ lectures de lignes */

  private row(id: string): DefRow {
    const row = this.s.db.get<DefRow>('SELECT * FROM survey_defs WHERE id = ? AND deleted_at IS NULL', id);
    if (!row) throw new PosError('NOT_FOUND', 'Sondage introuvable : rouvrez la liste des sondages et recommencez.', { id });
    return row;
  }

  private questionsOf(row: DefRow): SurveyQuestion[] {
    return JSON.parse(row.questions) as SurveyQuestion[];
  }

  private resultsOf(row: DefRow): SurveySummary | null {
    if (row.results === null) return null;
    const parsed = SurveySummarySchema.safeParse(JSON.parse(row.results));
    return parsed.success ? parsed.data : null;
  }

  /**
   * Compteur de ce poste pour ce sondage, tel qu'il est écrit, `null` s'il n'y en a pas. Positif ou nul : nombre de bulletins
   * déposés ici. **Négatif : témoin d'une clôture faite ici puis défaite** (`undoneWitness`) — ce poste n'était pas le poste de
   * l'urne ; `-(n + 1)` pour n bulletins que sa synthèse locale disait, `-1` quand elle ne disait aucun nombre (sous le seuil).
   * Aucune colonne nouvelle : la migration unique n'est pas touchée.
   */
  private rawCount(id: string): number | null {
    const row = this.s.db.get<{ count: number }>('SELECT count FROM survey_ballot_counts WHERE survey_id = ?', id);
    return row ? Number(row.count) : null;
  }

  /** Nombre de bulletins dits par le compteur de ce poste (témoin compris), `null` sans compteur. */
  private ballotCount(id: string): number | null {
    const raw = this.rawCount(id);
    if (raw === null) return null;
    return raw < 0 ? -raw - 1 : raw;
  }

  /**
   * Ce poste avait clos ce sondage de son côté sans être le poste de l'urne, et cette clôture a été défaite. **Sans condition
   * de mode** (relance 4) : le témoin reste dit quand l'équipe a passé le sondage en nominatif.
   */
  private closingUndone(row: DefRow): boolean {
    return (this.rawCount(row.id) ?? 0) < 0;
  }

  /**
   * Ce poste est-il le poste de l'urne ? **Le sondage le désigne** (`urn_station`, écrit à l'ouverture et arbitré par le point) :
   * quand le sondage désigne un poste et que ce poste connaît son identifiant, seule l'égalité compte — un compteur local ne
   * suffit pas (deux postes qui ouvrent le même brouillon ont chacun le leur ; un seul est retenu). Le compteur local ne fait
   * foi que si rien ne permet de comparer : sondage ouvert hors équipe (aucun poste désigné) ou identifiant de ce poste
   * illisible pour l'instant. Le poste désigné dont le compteur a disparu peut encore clore, sur zéro bulletin.
   */
  private urnHere(row: DefRow, station: string | null): boolean {
    if (row.urn_station !== null && station !== null) return row.urn_station === station;
    // Un témoin de clôture défaite (négatif) n'est jamais le compteur d'une urne.
    return (this.rawCount(row.id) ?? -1) >= 0;
  }

  /**
   * Bulletins déposés sur ce poste qui ne sont pas (ou n'ont pas été) comptés, `null` s'il n'y en a pas : compteur local d'un
   * sondage ouvert dont ce poste n'est pas le poste de l'urne, d'un brouillon (ouverture non retenue), ou d'un sondage clos
   * depuis un autre poste (les bulletins bruts sont alors déjà supprimés ; leur nombre reste, pour que ce soit dit).
   *
   * **Sans condition de mode** (relance 4). Un poste qui a ouvert l'ancienne version anonyme tient des bulletins ; si l'équipe
   * a passé le sondage en nominatif, ces bulletins existent toujours ici : leur nombre est dit dans les trois états, et la
   * clôture nominative les supprime (`closeNamed`). Seul le poste de l'urne d'un sondage anonyme ouvert n'a rien à dire.
   */
  private uncounted(row: DefRow, station: string | null): number | null {
    if (row.mode === 'anonymous' && row.state === 'open' && this.urnHere(row, station)) return null;
    const n = this.ballotCount(row.id) ?? 0;
    return n > 0 ? n : null;
  }

  /** Reste-t-il sur ce poste des bulletins bruts non comptés de ce sondage ? (Le compteur, lui, survit à leur suppression.) */
  private uncountedRaw(row: DefRow, station: string | null): boolean {
    if (this.uncounted(row, station) === null) return false;
    return this.s.db.get('SELECT 1 AS x FROM survey_ballot_answers WHERE survey_id = ? LIMIT 1', row.id) !== undefined;
  }

  private urnOf(row: DefRow, station: string | null): SurveyUrn {
    if (row.mode !== 'anonymous' || row.state !== 'open') return 'none';
    return this.urnHere(row, station) ? 'here' : 'elsewhere';
  }

  private responseCount(row: DefRow, station: string | null): number | null {
    if (row.mode === 'named') return Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_responses WHERE survey_id = ?', row.id)?.n ?? 0);
    if (row.state === 'open') return this.urnHere(row, station) ? (this.ballotCount(row.id) ?? 0) : null;
    if (row.state === 'closed') return this.resultsOf(row)?.responses ?? null;
    return 0;
  }

  private toSurvey(row: DefRow, station: string | null): Survey {
    return {
      id: row.id,
      projectId: row.project_id,
      rev: Number(row.rev),
      title: row.title,
      intro: row.intro,
      info: row.info,
      questions: this.questionsOf(row),
      layout: row.layout === null ? null : (JSON.parse(row.layout) as FormLayoutDef),
      mode: row.mode,
      threshold: Number(row.threshold),
      state: row.state,
      urn: this.urnOf(row, station),
      responses: this.responseCount(row, station),
      uncounted: this.uncounted(row, station),
      uncountedRaw: this.uncountedRaw(row, station),
      closingUndone: this.closingUndone(row),
      station,
      createdAt: row.created_at,
      createdBy: row.created_by,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
      openedAt: row.opened_at,
      closedAt: row.closed_at,
      meetingId: this.visibleMeeting(row.meeting_id, row.project_id),
    };
  }

  /* ------------------------------------------------------------------ réunion (chantier SONDAGES-REUNIONS) */

  /**
   * L'appelant lit-il cette réunion ? **Deux** décisions de lecture, prises **à blanc** (sans trace au Journal) sur la même
   * cible, sur le précédent `canRead` des listes à cocher : celle de l'objet (`items.get`) **et** celle de `meetings.get`
   * (relance 1, règle des fuites D-267 : lire les objets du projet sans lire les réunions ne suffit pas, et inversement).
   * Décision qui échoue : non. Jamais d'exception ni de message transmis.
   */
  private canReadMeeting(meetingId: string, projectId: string, card: { type_key: string; title: string; state: string | null; fields: string | null }): boolean {
    try {
      let fields: unknown = {};
      try {
        fields = card.fields === null ? {} : JSON.parse(card.fields);
      } catch {
        fields = {};
      }
      const operation = { kind: 'survey' as never, operationId: this.s.callInfo().operationId ?? newId(), accountId: this.s.actor.id, accountName: this.s.actor.name };
      const target = { projectId, typeKey: card.type_key, objectId: meetingId, subject: { title: card.title, state: card.state, fields: fields as never } };
      const reads = (method: 'items.get' | 'meetings.get'): boolean => this.s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
      return reads('items.get') && reads('meetings.get');
    } catch {
      return false;
    }
  }

  /**
   * La réunion `meetingId` est-elle une réunion **de ce projet, non supprimée, lisible par l'appelant** ? Une seule réponse
   * (oui ou non) pour tous les cas de « non » : identifiant inconnu, autre projet, objet qui n'est pas une réunion, réunion
   * supprimée, réunion illisible. Mêmes lectures que le module des réunions (élément, méthode du projet, trait `meeting`), sans l'importer.
   */
  private readableMeeting(meetingId: string, project: Project): boolean {
    const card = this.s.db.get<{ project_id: string; type_key: string; title: string; state: string | null; fields: string | null; deleted_at: string | null }>(
      'SELECT project_id, type_key, title, state, fields, deleted_at FROM items WHERE id = ?',
      meetingId,
    );
    if (!card || card.project_id !== project.id || card.deleted_at) return false;
    let isMeeting = false;
    try {
      isMeeting = findType(this.s.projects.methodOf(project), card.type_key)?.traits.includes('meeting') === true;
    } catch {
      isMeeting = false;
    }
    return isMeeting && this.canReadMeeting(meetingId, project.id, card);
  }

  /** Identifiant de la réunion d'un sondage, **seulement** si l'appelant la lit ; `null` sinon (décision de la coordination). */
  private visibleMeeting(meetingId: string | null, projectId: string, seen?: Map<string, boolean>): string | null {
    if (meetingId === null || meetingId === undefined) return null;
    let ok = seen?.get(meetingId);
    if (ok === undefined) {
      try {
        ok = this.readableMeeting(meetingId, this.s.projects.get(projectId));
      } catch {
        ok = false;
      }
      seen?.set(meetingId, ok);
    }
    return ok ? meetingId : null;
  }

  /**
   * Réunion d'un sondage à créer. À l'origine : réunion du même projet, non supprimée, lisible par l'appelant, sinon **un seul
   * refus** (`MEETING_REFUSED`). Au rejeu : seulement « même projet » — la réunion a pu être supprimée entre-temps, le lien
   * reste ; une réunion absente de ce poste n'est pas jugée (le poste d'origine l'a contrôlée).
   */
  private checkedMeeting(meetingId: string | undefined, project: Project): string | null {
    if (meetingId === undefined) return null;
    const refused = () => new PosError('VALIDATION', MEETING_REFUSED, [{ path: 'meetingId', message: MEETING_REFUSED }]);
    if (this.replayed) {
      const card = this.s.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', meetingId);
      if (card && card.project_id !== project.id) throw refused();
      return meetingId;
    }
    if (!this.readableMeeting(meetingId, project)) throw refused();
    return meetingId;
  }

  private writableProject(projectId: string): Project {
    const project = this.s.projects.get(projectId);
    this.s.projects.assertWritable(project);
    return project;
  }

  /**
   * Écriture répliquée : une transaction, sous **un seul instant**. Les heures des lignes sont alors celles de l'opération
   * journalisée, que le point et les autres postes reprennent au rejeu : la ligne est identique partout (sinon l'origine écrit sa
   * milliseconde, le rejeu celle de l'opération, et la comparaison entre postes voit une fausse différence).
   */
  private write<T>(fn: () => T): T {
    const at = this.s.now();
    return this.s.atInstant(at, () => this.s.tx(fn));
  }

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /** Opération **reçue du point** : celle que le point a retenue ; elle s'applique sur ce poste quel que soit son état local. */
  private get received(): boolean {
    const info = this.s.callInfo();
    return info.replayed && info.replaySource === 'received';
  }

  /** Questionnaire de la ligne, repassé par le contrôle du noyau (forme unique, comparable). */
  private questionnaireOf(row: DefRow): Questionnaire {
    return this.checkedQuestionnaire({ title: row.title, intro: row.intro, info: row.info, questions: this.questionsOf(row), ...(row.layout ? { layout: JSON.parse(row.layout) } : {}) });
  }

  /** La définition dite par l'appelant est-elle celle de la ligne (questionnaire, mode, seuil) ? Comparaison des formes contrôlées. */
  private sameDefinition(row: DefRow, d: SurveyDefinition): boolean {
    const shape = (q: Questionnaire, mode: SurveyMode, threshold: number) => JSON.stringify([q.title, q.intro, q.info, q.questions, q.layout ?? null, mode, threshold]);
    return shape(this.questionnaireOf(row), row.mode, Number(row.threshold)) === shape(this.checkedQuestionnaire(d.questionnaire), d.mode, d.threshold);
  }

  /**
   * **La révision est un compteur, pas une version** (relance 5). Deux postes qui font chacun « modifier puis ouvrir » sur le
   * même brouillon arrivent au même numéro avec deux questionnaires : le contrôle de révision seul laisserait passer, au point,
   * la clôture ou le retrait d'un sondage que l'appelant n'a jamais vu. L'appelant dit donc le sondage qu'il voit (`definition`) ;
   * à l'origine et au point il doit être celui de la ligne, sinon refus. Une opération reçue du point ne passe pas par ici.
   */
  private requireSeen(row: DefRow, definition: SurveyDefinition | undefined): void {
    if (definition && !this.sameDefinition(row, definition)) throw new PosError('CONFLICT', DEFINITION_CHANGED, { reason: 'definition_changed' });
  }

  /** Événement du sondage : titre et phrase seulement, **jamais** un contenu de réponse ni un nom de répondant. */
  private record(row: Pick<DefRow, 'id' | 'project_id' | 'title'>, action: string, summary: string): void {
    this.s.record({ projectId: row.project_id, entityKind: 'survey', entityId: row.id, action: `survey.${action}`, data: { title: row.title, summary } });
  }

  private checkedQuestionnaire(raw: unknown): Questionnaire {
    const r = validateQuestionnaire(raw);
    if (!r.ok) throw new PosError('VALIDATION', 'Ce questionnaire n’est pas valide.', r.issues);
    return r.questionnaire;
  }

  private checkedAnswers(questions: readonly SurveyQuestion[], raw: Record<string, unknown>): FieldValues {
    const r = checkAnswers(questions, raw);
    // Les refus viennent des aides du noyau : aucun ne recopie une valeur saisie.
    if (r.issues.length) throw new PosError('VALIDATION', 'Certaines réponses ne sont pas valides.', r.issues);
    return r.values;
  }

  /* ------------------------------------------------------------------ lectures */

  /**
   * Sondages d'un projet. `meetingId` : seulement ceux de cette réunion, **si l'appelant la lit** ; sinon une liste vide, sans
   * refus (rien ne distingue une réunion illisible d'une réunion inconnue). Chaque ligne ne dit sa réunion qu'à qui la lit.
   */
  list(projectId: string, meetingId?: string): SurveyListEntry[] {
    const project = this.s.projects.get(projectId);
    if (meetingId !== undefined && !this.readableMeeting(meetingId, project)) return [];
    const seen = new Map<string, boolean>();
    const rows =
      meetingId === undefined
        ? this.s.db.all<DefRow>('SELECT * FROM survey_defs WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, id', projectId)
        : this.s.db.all<DefRow>('SELECT * FROM survey_defs WHERE project_id = ? AND meeting_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, id', projectId, meetingId);
    return rows.map((r) => ({
      id: r.id,
      projectId: r.project_id,
      rev: Number(r.rev),
      title: r.title,
      mode: r.mode,
      state: r.state,
      updatedAt: r.updated_at,
      openedAt: r.opened_at,
      closedAt: r.closed_at,
      meetingId: this.visibleMeeting(r.meeting_id, r.project_id, seen),
      questionCount: this.questionsOf(r).length,
    }));
  }

  get(id: string, station: string | null): Survey {
    return this.toSurvey(this.row(id), station);
  }

  /** Synthèse. Nominatif : calculée à la lecture. Anonyme : celle figée à la clôture, et rien avant. */
  results(id: string): SurveySummary {
    const row = this.row(id);
    const questions = this.questionsOf(row);
    if (row.mode === 'named') {
      const responses = this.responseRows(id).map((r) => JSON.parse(r.answers) as Record<string, FieldValue>);
      return summarize(questions, answersByQuestion(questions, responses), responses.length);
    }
    if (row.state !== 'closed') return { status: 'not-closed', responses: null, message: NOT_CLOSED_MESSAGE, questions: [] };
    // Résultat absent ou illisible : sous le seuil, jamais un chiffre deviné.
    return this.resultsOf(row) ?? anonymousSummary({ questions, answers: {}, ballots: 0, threshold: row.threshold, closed: true, shuffle: systemShuffle });
  }

  private responseRows(surveyId: string): ResponseRow[] {
    return this.s.db.all<ResponseRow>('SELECT id, survey_id, respondent_name, respondent_account_id, answers, updated_at FROM survey_responses WHERE survey_id = ? ORDER BY created_at, id', surveyId);
  }

  /** Réponses nominatives une à une (droit d'écriture sur le projet, voir le contrat). Jamais pour un sondage anonyme. */
  responses(surveyId: string): SurveyResponse[] {
    const row = this.row(surveyId);
    if (row.mode !== 'named') throw new PosError('VALIDATION', 'Un sondage anonyme n’a pas de réponses nominatives : seule sa synthèse existe, après la clôture.');
    return this.responseRows(surveyId).map(toResponse);
  }

  /* ------------------------------------------------------------------ définition */

  create(p: ApiParsedParams<'survey.create'>, station: string | null): Survey {
    return this.write(() => {
      const project = this.writableProject(p.projectId);
      const q = this.checkedQuestionnaire(p.questionnaire);
      const meetingId = this.checkedMeeting(p.meetingId, project);
      return this.insert(project.id, q, p.mode, p.threshold ?? SURVEY_MIN_THRESHOLD, station, meetingId);
    });
  }

  private insert(projectId: string, q: Questionnaire, mode: SurveyMode, threshold: number, station: string | null, meetingId: string | null): Survey {
    const id = this.s.newEntityId();
    // Clé du formulaire des fichiers de réponse (sondage nominatif) : tirée **à la création** du sondage, jamais à l'ouverture.
    // Deux postes qui ouvrent le même brouillon en même temps partent ainsi de la même clé (relance 2) ; ce n'est jamais
    // l'identifiant du sondage. Elle est gardée quel que soit le mode (relance 3) ; pour un sondage anonyme elle ne sert à rien.
    const formKey = this.s.newEntityId();
    const now = this.s.now();
    const who = this.s.actor.name;
    this.s.db.run(
      `INSERT INTO survey_defs (id, project_id, title, intro, info, questions, layout, mode, threshold, state, rev, form_key, created_at, created_by, updated_at, updated_by, meeting_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?, ?, ?, ?, ?)`,
      id, projectId, q.title, q.intro, q.info, JSON.stringify(q.questions), q.layout ? JSON.stringify(q.layout) : null, mode, threshold, formKey, now, who, now, who, meetingId,
    );
    this.record({ id, project_id: projectId, title: q.title }, 'created', `Sondage créé : « ${q.title} »`);
    return this.toSurvey(this.row(id), station);
  }

  /**
   * Modification d'un brouillon. Ouvert ou clos, un sondage ne se modifie plus : une modification fausserait les réponses reçues.
   *
   * **Modification reçue du point** (relance 3) : au point, le sondage était un brouillon à cette révision. Elle s'applique donc
   * sur ce poste **quel que soit l'état qu'il s'était donné seul** — brouillon modifié ici seulement, sondage ouvert ici sur
   * l'ancienne version, voire clos ici : la ligne redevient le brouillon de l'équipe (questions, mode, seuil, révision du point).
   * Sans cela, la modification échouait ici et l'ouverture reçue ensuite laissait ce poste « ouvert » sur un autre questionnaire
   * que celui de l'équipe. **Les bulletins de ce poste ne sont jamais touchés** : ils ne seront pas comptés, et `uncounted` le
   * dit (brouillon : « ouverture non retenue ») ; une clôture faite ici laisse son témoin (`closingUndone`). À l'origine et au
   * point, les contrôles restent entiers (révision, brouillon). *Limite* : une modification qui ne porte pas le questionnaire
   * entier (appel direct ; l'écran l'envoie toujours entier, avec le mode et le seuil) ne corrige que ce qu'elle porte.
   */
  update(p: ApiParsedParams<'survey.update'>, station: string | null): Survey {
    return this.write(() => {
      const row = this.row(p.id);
      const received = this.received;
      if (!received) requireRev(Number(row.rev), p.rev);
      this.writableProject(row.project_id);
      if (!received && row.state !== 'draft') throw new PosError('IMMUTABLE', 'Ce sondage est ouvert ou clos : il ne se modifie plus. Faites-en une copie pour le changer.');
      const q = p.questionnaire ? this.checkedQuestionnaire(p.questionnaire) : null;
      // Clôture d'un sondage anonyme faite ici seulement : ses bulletins sont partis par ce geste ; le témoin le dira.
      if (received && row.state === 'closed' && row.mode === 'anonymous') this.undoneWitness(row);
      // `state`, `opened_at`, `closed_at`, `results`, `urn_station` : valeurs d'un brouillon. À l'origine et au point elles le sont
      // déjà ; reçue, la modification défait ce que ce poste s'était donné seul. Révision reçue : celle du point.
      this.s.db.run(
        `UPDATE survey_defs SET title = ?, intro = ?, info = ?, questions = ?, layout = ?, mode = ?, threshold = ?,
           state = 'draft', opened_at = NULL, closed_at = NULL, results = NULL, urn_station = NULL, rev = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
        q ? q.title : row.title,
        q ? q.intro : row.intro,
        q ? q.info : row.info,
        q ? JSON.stringify(q.questions) : row.questions,
        q ? (q.layout ? JSON.stringify(q.layout) : null) : row.layout,
        p.mode ?? row.mode,
        p.threshold ?? row.threshold,
        (received ? p.rev : Number(row.rev)) + 1,
        this.s.now(),
        this.s.actor.name,
        p.id,
      );
      const next = this.row(p.id);
      this.record(next, 'updated', `Sondage modifié : « ${next.title} »`);
      return this.toSurvey(next, station);
    });
  }

  /** Copie en brouillon : même questionnaire, même mode, même seuil ; aucune réponse, aucun résultat, **aucune réunion** (le lien n'est pas copié). */
  copy(id: string, station: string | null): Survey {
    return this.write(() => {
      const row = this.row(id);
      this.writableProject(row.project_id);
      const suffix = ' (copie)';
      const q = this.checkedQuestionnaire({
        title: `${row.title.slice(0, SURVEY_TITLE_MAX - suffix.length)}${suffix}`,
        intro: row.intro,
        info: row.info,
        questions: this.questionsOf(row),
        ...(row.layout ? { layout: JSON.parse(row.layout) } : {}),
      });
      return this.insert(row.project_id, q, row.mode, Number(row.threshold), station, null);
    });
  }

  /**
   * Ouverture : le questionnaire, le mode et le seuil sont figés. Sondage anonyme : ce poste devient le poste de l'urne (le
   * compteur, propre au poste, est créé ici et jamais au rejeu) ; `p.station` est vérifié à l'origine, repris tel quel au rejeu.
   *
   * **Ouvertures concurrentes : premier arrivé au point.** Une ouverture *reçue du point* (`replaySource === 'received'`) est
   * celle que le point a retenue ; elle s'applique sur ce poste même s'il s'était donné seul un autre état :
   * - sondage déjà ouvert ici (nominatif, ou anonyme sous un autre poste de l'urne) : la ligne prend les valeurs de l'ouverture
   *   retenue ; les bulletins que ce poste tiendrait ne sont pas touchés, `uncounted` dit leur nombre ;
   * - sondage anonyme **clos ici** sous un autre poste de l'urne (ce poste a clos chez lui avant de se synchroniser) : la
   *   clôture locale est défaite — `open`, `results = NULL`, poste de l'urne reçu — et un témoin reste sur ce poste
   *   (`closingUndone`, avec le nombre que sa synthèse locale disait) ; la clôture du poste de l'urne s'appliquera ensuite.
   * Au point (`replaySource === 'point'`) et à l'origine, une seconde ouverture reste refusée : le point ne rouvre jamais.
   *
   * **L'ouverture porte ce qu'elle fige** (`p.definition`, relance 3). À l'origine et au point, elle ne vaut que pour le sondage
   * tel que l'appelant le voyait : même révision **et** même définition, sinon elle est refusée (le point n'ouvre jamais, sous le
   * nom d'un poste, un questionnaire que ce poste n'a pas montré). Reçue du point, sa définition s'applique sur ce poste : un
   * brouillon modifié ici seulement reprend le questionnaire, le mode et le seuil de l'équipe.
   *
   * *Limites.* (1) Deux postes dont l'identifiant était **illisible** au moment d'ouvrir le même brouillon anonyme annoncent tous
   * deux « aucun poste » : rien ne les distingue (`otherUrn` faux), l'ouverture reçue échoue sur le second (« déjà ouvert »,
   * comptée « reçue non appliquée » par la synchronisation) et chacun garde son urne ; la clôture de l'un supprime ensuite, au
   * rejeu, les bulletins de l'autre en gardant leur nombre. (2) Sondage **nominatif** ouvert puis clos ici avant la
   * synchronisation, pendant qu'un autre poste l'ouvrait : le point accepte cette clôture (le sondage y est ouvert), et
   * l'ouverture de l'autre poste, reçue ensuite, rouvre le sondage ici — ce poste le montre ouvert alors que l'équipe l'a clos,
   * jusqu'à ce qu'il le close de nouveau. Dit au guide ; essai `sondages-deux-postes.test.ts`. (3) Dans le cas (1), si les deux
   * postes **closent chacun chez soi** avant de se synchroniser, chacun garde sa synthèse : la seconde clôture arrive au point
   * sur un sondage déjà clos et n'y change rien (`applyClosing`), et la clôture reçue ne remplace jamais une synthèse — deux
   * synthèses, sans signal. (4) **Un seul** poste à l'identifiant illisible qui ouvre : le sondage ne désigne aucun poste
   * (`urn_station` nul) ; `urnHere` ne s'appuie alors que sur le compteur local, sur lui comme sur tout poste qui en tiendrait
   * encore un pour ce sondage. Limites (3) et (4) lues dans le code, non essayées, dites au guide.
   */
  open(p: ApiParsedParams<'survey.open'>, station: string | null): Survey {
    return this.write(() => {
      const row = this.row(p.id);
      const replayed = this.replayed;
      const received = this.received;
      if (!received) {
        // Origine et point : l'ouverture ne vaut que pour le sondage tel que l'appelant le voyait.
        requireRev(Number(row.rev), p.rev);
        if (!replayed) this.writableProject(row.project_id);
        this.requireSeen(row, p.definition);
      }
      const otherUrn = row.mode === 'anonymous' && row.urn_station !== (p.station ?? null);
      // Ouverture retenue par le point, reçue sur un poste qui avait ouvert le même sondage de son côté.
      const arbitrated = received && row.state === 'open' && (row.mode === 'named' || otherUrn);
      // Ouverture retenue par le point, reçue sur un poste qui avait ouvert PUIS CLOS le même sondage anonyme de son côté.
      const undone = received && row.state === 'closed' && otherUrn;
      const t = surveyTransition(row.state, row.mode, 'open');
      if (!t.ok && !arbitrated && !undone) throw new PosError('VALIDATION', t.message);
      // Définition figée : reçue du point, celle de l'ouverture ; sinon celle de la ligne (contrôlée, comme avant).
      const frozen = received && p.definition ? p.definition : null;
      const q = frozen ? this.checkedQuestionnaire(frozen.questionnaire) : this.questionnaireOf(row);
      const mode = frozen ? frozen.mode : row.mode;
      let urnStation: string | null = null;
      if (mode === 'anonymous') {
        urnStation = p.station ?? null;
        if (!replayed) {
          if (urnStation !== station) throw new PosError('VALIDATION', 'Le poste de l’urne a changé depuis l’affichage : rouvrez le sondage, puis ouvrez-le de nouveau.');
          // Bulletins d'une ouverture précédente non retenue : jamais supprimés en silence, l'appelant doit l'avoir dit. (Un
          // témoin de clôture défaite, négatif, n'est pas un nombre de bulletins tenus : ils sont déjà partis.)
          const held = Math.max(this.rawCount(row.id) ?? 0, 0);
          if (held > 0 && p.discardBallots !== true) throw new PosError('CONFLICT', UNCOUNTED_AT_OPEN, { reason: 'uncounted_ballots', count: held });
          this.dropBallots(row.id);
          this.s.db.run('INSERT INTO survey_ballot_counts (survey_id, count) VALUES (?, 0)', row.id);
        }
        if (undone) this.undoneWitness(row);
      }
      // Clé du formulaire des fichiers de réponse : celle de la création, la même sur tous les postes, **gardée** quel que soit
      // le mode (relance 3 : un poste remis au brouillon de l'équipe doit retrouver la même ligne ; la clé d'un sondage anonyme
      // ne sert à rien — fichier de questionnaire et import y sont refusés). Un sondage nominatif créé avant la relance 2 n'en
      // a pas : elle est alors créée à la première ouverture, comme avant.
      const formKey = row.form_key ?? (mode === 'named' ? this.s.newEntityId() : null);
      const now = this.s.now();
      // Ouverture reçue du point : la révision est celle du point (révision lue à l'origine, plus un), pas un cran de plus
      // sur celle que ce poste s'était donnée seul (modification locale, ouverture locale, voire clôture locale).
      const rev = (received ? p.rev : Number(row.rev)) + 1;
      this.s.db.run(
        `UPDATE survey_defs SET title = ?, intro = ?, info = ?, questions = ?, layout = ?, mode = ?, threshold = ?,
           state = 'open', opened_at = ?, closed_at = NULL, results = ?, urn_station = ?, form_key = ?, rev = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
        frozen ? q.title : row.title,
        frozen ? q.intro : row.intro,
        frozen ? q.info : row.info,
        frozen ? JSON.stringify(q.questions) : row.questions,
        frozen ? (q.layout ? JSON.stringify(q.layout) : null) : row.layout,
        mode,
        frozen ? frozen.threshold : row.threshold,
        now, undone ? null : row.results, urnStation, formKey, rev, now, this.s.actor.name, row.id,
      );
      // L'événement porte le titre que l'ouverture fige (reçue : celui de l'équipe), jamais l'ancien titre local.
      const title = frozen ? q.title : row.title;
      this.record({ id: row.id, project_id: row.project_id, title }, 'opened', `Sondage ouvert : « ${title} »`);
      return this.toSurvey(this.row(row.id), station);
    });
  }

  /**
   * Témoin, propre à ce poste, d'une clôture locale défaite : le nombre de bulletins que sa synthèse disait (ils ont été
   * supprimés par le geste de clôture fait ici, et ne seront pas comptés), ou « nombre inconnu » si elle n'en disait aucun
   * (clôture sous le seuil : aucun chiffre n'a jamais été gardé). Voir `rawCount`.
   */
  private undoneWitness(row: DefRow): void {
    const local = this.resultsOf(row);
    const n = local && local.status === 'ok' && local.responses !== null ? local.responses : 0;
    this.s.db.run('DELETE FROM survey_ballot_counts WHERE survey_id = ?', row.id);
    this.s.db.run('INSERT INTO survey_ballot_counts (survey_id, count) VALUES (?, ?)', row.id, -(n + 1));
  }

  /* ------------------------------------------------------------------ clôture */

  close(p: ApiParsedParams<'survey.close'>, station: string | null): Survey {
    const row = this.row(p.id);
    if (row.mode === 'named') return this.closeNamed(p, station);
    // Sondage anonyme. Tout est lu et calculé ici, HORS de toute transaction, puis journalisé sous l'opération de rejeu.
    requireRev(Number(row.rev), p.rev);
    // Sondage vu par l'appelant (relance 5). Contrôlé ici, à l'origine. Au point, la clôture anonyme (`survey.recordClosing`) est
    // jugée par le poste de l'urne : le point ne désigne ce poste que s'il a accepté SON ouverture, donc sa définition, et un
    // sondage ouvert ne se modifie plus. (Limite déjà écrite : postes à l'identifiant illisible, où ce contrôle ne joue pas.)
    this.requireSeen(row, p.definition);
    this.writableProject(row.project_id);
    const t = surveyTransition(row.state, row.mode, 'close');
    if (!t.ok) throw new PosError('VALIDATION', t.message);
    if (!this.urnHere(row, station)) throw new PosError('FORBIDDEN', URN_ELSEWHERE);
    const questions = this.questionsOf(row);
    const answers: Record<string, FieldValue[]> = {};
    for (const b of this.s.db.all<{ question: string; value: string }>('SELECT question, value FROM survey_ballot_answers WHERE survey_id = ?', row.id)) {
      (answers[b.question] ??= []).push(JSON.parse(b.value) as FieldValue);
    }
    const results = anonymousSummary({ questions, answers, ballots: this.ballotCount(row.id) ?? 0, threshold: Number(row.threshold), closed: true, shuffle: systemShuffle });
    // Le poste qui clôt part avec la clôture : au rejeu, une clôture venue d'un poste que le sondage ne désigne pas est refusée.
    const params = surveyParams['survey.recordClosing'].parse({ id: row.id, rev: p.rev, results, station });
    if (this.s.callInfo().depth === 0) this.s.journalUnder('survey.recordClosing', params);
    return this.applyClosing(params, station);
  }

  /**
   * Clôture d'un sondage nominatif. **La révision est contrôlée à l'origine et au point** (relance 4), comme pour `open` : une
   * clôture faite sur un poste qui n'avait pas le sondage de l'équipe (ancienne version ouverte puis close chez lui) arrive au
   * point sur une autre révision et y est refusée — le sondage de l'équipe n'est jamais clos par un poste qui n'a pas vu ce
   * questionnaire. Reçue du point, elle s'applique sans ce contrôle (le point l'a jugée).
   *
   * **Et le sondage vu** (relance 5, `requireSeen`) : la révision ne suffit pas — ce poste peut avoir modifié puis ouvert de son
   * côté et se trouver au même numéro que le point, sur un autre questionnaire. La clôture porte la définition que l'appelant
   * voyait ; à l'origine et au point elle doit être celle de la ligne.
   *
   * **Bulletins anonymes tenus ici** (ce poste avait ouvert l'ancienne version anonyme, l'équipe est passée en nominatif) : ils
   * ne seront jamais comptés ; les bulletins bruts partent à cette clôture, à l'origine comme au rejeu — rien de brut ne survit
   * à un sondage clos —, et leur nombre reste dans le compteur de ce poste (`uncounted` le dit, l'écran aussi, avant et après).
   */
  private closeNamed(p: ApiParsedParams<'survey.close'>, station: string | null): Survey {
    return this.write(() => {
      const row = this.row(p.id);
      if (!this.received) {
        requireRev(Number(row.rev), p.rev);
        this.requireSeen(row, p.definition);
      }
      if (!this.replayed) this.writableProject(row.project_id);
      const t = surveyTransition(row.state, row.mode, 'close');
      if (!t.ok) throw new PosError('VALIDATION', t.message);
      const now = this.s.now();
      this.s.db.run(`UPDATE survey_defs SET state = 'closed', closed_at = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?`, now, now, this.s.actor.name, row.id);
      this.dropUncounted(row.id);
      const n = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_responses WHERE survey_id = ?', row.id)?.n ?? 0);
      this.record(row, 'closed', `Sondage clos : ${n} réponse${n > 1 ? 's' : ''}`);
      return this.toSurvey(this.row(row.id), station);
    });
  }

  /** Rejeu de la clôture d'un sondage anonyme reçue du poste de l'urne (`survey.recordClosing`, jamais appelée directement). */
  recordClosing(params: ApiParsedParams<'survey.recordClosing'>, station: string | null): Survey {
    return this.applyClosing(params, station);
  }

  /**
   * Écrit le résultat figé sur le sondage et supprime les bulletins et le compteur de ce poste, dans une seule transaction. Même
   * chemin à l'origine et au rejeu : **rien n'est recalculé**. Un sondage déjà clos garde son résultat (une clôture reçue en
   * second ne remplace jamais une synthèse par une autre).
   */
  private applyClosing(params: ApiParsedParams<'survey.recordClosing'>, station: string | null): Survey {
    return this.write(() => {
      const row = this.row(params.id);
      if (row.mode !== 'anonymous') throw new PosError('VALIDATION', NAMED_NO_BALLOT);
      if (row.state === 'closed') return this.toSurvey(row, station);
      if (row.state !== 'open') throw new PosError('VALIDATION', 'Ce sondage n’est pas encore ouvert.');
      // Clôture calculée sur un poste que le sondage ne désigne pas (ouverture concurrente non retenue) : sa synthèse ignore les
      // bulletins du poste de l'urne. Refusée partout — au point, donc pour toute l'équipe ; rien n'est supprimé.
      if (row.urn_station !== null && params.station != null && params.station !== row.urn_station) throw new PosError('FORBIDDEN', URN_ELSEWHERE);
      const now = this.s.now();
      this.s.db.run(
        `UPDATE survey_defs SET state = 'closed', closed_at = ?, results = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?`,
        now, JSON.stringify(params.results), now, this.s.actor.name, row.id,
      );
      // Clôture reçue du poste de l'urne : les bulletins bruts que ce poste tiendrait (ouverture non retenue) partent, leur
      // nombre reste dans le compteur de ce poste — `uncounted` le dit. À l'origine : bulletins et compteur partent. De même
      // quand ce poste EST le poste qui a clos et rejoue sa propre clôture (restauré depuis une sauvegarde, puis rattrapé) :
      // ses bulletins sont ceux de l'urne, déjà comptés ou perdus avec la restauration — jamais des « non comptés ».
      const ownClosing = station !== null && params.station != null && params.station === station;
      if (this.replayed && !ownClosing) this.dropUncounted(row.id);
      else this.dropBallots(row.id);
      const n = params.results.status === 'ok' ? params.results.responses : null;
      this.record(row, 'closed', n === null ? 'Sondage clos : pas assez de réponses pour une synthèse' : `Sondage clos : ${n} réponse${n > 1 ? 's' : ''}`);
      return this.toSurvey(this.row(row.id), station);
    });
  }

  private dropBallots(surveyId: string): void {
    this.s.db.run('DELETE FROM survey_ballot_answers WHERE survey_id = ?', surveyId);
    this.s.db.run('DELETE FROM survey_ballot_counts WHERE survey_id = ?', surveyId);
  }

  /** Bulletins bruts supprimés ; le compteur n'est gardé que s'il dit quelque chose (bulletins non comptés, clôture défaite). */
  private dropUncounted(surveyId: string): void {
    this.s.db.run('DELETE FROM survey_ballot_answers WHERE survey_id = ?', surveyId);
    this.s.db.run('DELETE FROM survey_ballot_counts WHERE survey_id = ? AND count = 0', surveyId);
  }

  /**
   * Retrait (D-326) : le sondage passe en corbeille, avec ses réponses, bulletins et compteur (effacés seulement par la suppression définitive). **La révision est contrôlée à l'origine et au point** (relance 4) : un
   * retrait fait sur une version que l'équipe n'a plus est refusé au point — il supprimerait, au rejeu, les réponses et les
   * bulletins de tous les postes. **Et le sondage vu** (relance 5, `requireSeen`) : à révision égale, un retrait qui porte une
   * autre définition que celle de la ligne est refusé de même. Reçu du point, il s'applique sans ces contrôles. *Limite* : le poste dont le retrait est refusé
   * n'a plus le sondage ; les écritures de l'équipe qu'il reçoit ensuite pour ce sondage n'y trouvent rien (« reçues non
   * appliquées ») jusqu'à son réalignement.
   */
  remove(p: ApiParsedParams<'survey.remove'>): { id: string } {
    return this.write(() => {
      const row = this.row(p.id);
      if (!this.received) {
        requireRev(Number(row.rev), p.rev);
        this.requireSeen(row, p.definition);
      }
      if (!this.replayed) this.writableProject(row.project_id);
      // DATA-03 (D-326) : le sondage passe en corbeille avec ses réponses et ses bulletins ; seule la suppression définitive les efface.
      this.s.db.run('UPDATE survey_defs SET deleted_at = ?, deleted_by = ?, rev = rev + 1 WHERE id = ?', this.s.now(), this.s.actor.name, row.id);
      this.record(row, 'removed', `Sondage mis à la corbeille : « ${row.title} »`);
      return { id: row.id };
    });
  }

  /* ------------------------------------------------------------------ réponses nominatives */

  /**
   * Réponse nominative **posée en entier**. Un répondant du même nom (`sameName`, et rien d'autre) existe déjà : `onDuplicate` est
   * exigé — `replace` retire ses réponses et pose celle-ci, `keep` garde les deux. Jamais de fusion, jamais en silence.
   */
  answer(p: ApiParsedParams<'survey.answer'>): SurveyResponse {
    return this.write(() => {
      const row = this.row(p.surveyId);
      if (row.mode !== 'named') throw new PosError('VALIDATION', ANONYMOUS_NO_NAMED);
      if (row.state !== 'open') throw new PosError('VALIDATION', row.state === 'draft' ? 'Ce sondage n’est pas encore ouvert.' : 'Ce sondage est clos : il ne reçoit plus de réponse.');
      this.writableProject(row.project_id);
      const answers = this.checkedAnswers(this.questionsOf(row), p.answers);
      if (p.nonce !== undefined) {
        // Fichier de réponse déjà importé (valeur à usage unique) : refusé à l'origine ; au rejeu, la réponse en place est gardée.
        const known = this.s.db.get<ResponseRow>('SELECT id, survey_id, respondent_name, respondent_account_id, answers, updated_at FROM survey_responses WHERE survey_id = ? AND nonce = ?', row.id, p.nonce);
        if (known && this.replayed) return toResponse(known);
        if (known) throw new PosError('CONFLICT', ALREADY_IMPORTED, { reason: 'already_imported' });
      }
      const existing = this.responseRows(row.id);
      const same = existing.filter((r) => sameName(r.respondent_name, p.respondentName));
      if (same.length > 0 && !p.onDuplicate) {
        throw new PosError('CONFLICT', 'Une réponse existe déjà sous ce nom : choisissez de la remplacer ou de garder les deux.', { reason: 'duplicate_respondent' });
      }
      if (p.onDuplicate === 'replace') for (const r of same) this.s.db.run('DELETE FROM survey_responses WHERE id = ?', r.id);
      else if (existing.length >= SURVEY_MAX_RESPONSES) throw new PosError('VALIDATION', `Un sondage reçoit au plus ${SURVEY_MAX_RESPONSES} réponses.`);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO survey_responses (id, survey_id, project_id, respondent_name, respondent_account_id, answers, nonce, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, row.id, row.project_id, p.respondentName.trim(), p.respondentAccountId ?? null, JSON.stringify(answers), p.nonce ?? null, now, who, now, who,
      );
      this.record(row, 'answered', `Réponse enregistrée pour le sondage « ${row.title} »`);
      return toResponse(this.s.db.get<ResponseRow>('SELECT id, survey_id, respondent_name, respondent_account_id, answers, updated_at FROM survey_responses WHERE id = ?', id)!);
    });
  }

  removeResponse(id: string): { id: string } {
    return this.write(() => {
      const r = this.s.db.get<{ survey_id: string }>('SELECT survey_id FROM survey_responses WHERE id = ?', id);
      if (!r) throw new PosError('NOT_FOUND', 'Réponse introuvable : rouvrez le sondage et recommencez.', { id });
      const row = this.row(r.survey_id);
      this.writableProject(row.project_id);
      this.s.db.run('DELETE FROM survey_responses WHERE id = ?', id);
      this.record(row, 'responseRemoved', `Réponse retirée du sondage « ${row.title} »`);
      return { id };
    });
  }

  /* ------------------------------------------------------------------ réponse par fichier (nominatif seulement) */

  /** Contenu du fichier de questionnaire d'un sondage nominatif ouvert. Aucun identifiant interne n'y entre. */
  formFile(id: string): { text: string; title: string } {
    const row = this.row(id);
    if (row.mode !== 'named') throw new PosError('VALIDATION', NO_FILE_ANONYMOUS);
    if (row.state !== 'open' || !row.form_key) throw new PosError('VALIDATION', 'Ouvrez le sondage avant d’exporter son questionnaire.');
    this.writableProject(row.project_id);
    const questionnaire = this.checkedQuestionnaire({ title: row.title, intro: row.intro, info: row.info, questions: this.questionsOf(row), ...(row.layout ? { layout: JSON.parse(row.layout) } : {}) });
    return { text: buildFormFile({ mode: row.mode, formKey: row.form_key, questionnaire }), title: row.title };
  }

  /**
   * Importe un fichier de réponse (texte déjà lu, borné). Contrôles avant toute écriture : sondage nominatif, fichier lisible,
   * clé du formulaire de CE sondage, fichier jamais importé. L'écriture se journalise sous `survey.answer` (réponse posée en
   * entier), que les autres postes rejouent sans relire aucun fichier.
   */
  importResponse(p: ApiParsedParams<'survey.importResponse'>, text: string): SurveyResponse {
    const row = this.row(p.surveyId);
    if (row.mode !== 'named') throw new PosError('VALIDATION', NO_FILE_ANONYMOUS);
    const read = parseResponseFile(text);
    if (!read.ok) throw new PosError('VALIDATION', read.message);
    if (!row.form_key || read.file.formKey !== row.form_key) throw new PosError('VALIDATION', 'Ce fichier répond à un autre sondage.');
    const params = surveyParams['survey.answer'].parse({ surveyId: row.id, respondentName: read.file.respondentName, answers: read.file.answers, nonce: read.file.nonce, ...(p.onDuplicate ? { onDuplicate: p.onDuplicate } : {}) });
    if (this.s.db.get('SELECT 1 AS x FROM survey_responses WHERE survey_id = ? AND nonce = ?', row.id, params.nonce)) throw new PosError('CONFLICT', ALREADY_IMPORTED, { reason: 'already_imported' });
    if (this.s.callInfo().depth === 0) this.s.journalUnder('survey.answer', params);
    return this.answer(params);
  }

  /* ------------------------------------------------------------------ bulletins anonymes */

  /**
   * Une ligne de bulletin, sous un identifiant **entier aléatoire** (aléa du système, 48 bits) : jamais un identifiant horodaté
   * (`newId`, `newEntityId`), jamais le numéro attribué par SQLite (il suivrait l'ordre d'arrivée). L'identifiant est toujours
   * fourni ; s'il est déjà pris (hasard), un autre est tiré.
   */
  private insertBallotAnswer(surveyId: string, question: string, value: string): void {
    for (let attempt = 0; attempt < 20; attempt++) {
      const r = this.s.db.run('INSERT OR IGNORE INTO survey_ballot_answers (id, survey_id, question, value) VALUES (?, ?, ?, ?)', randomInt(1, BALLOT_ID_RANGE), surveyId, question, value);
      if (r.changes === 1) return;
    }
    throw new PosError('INTERNAL', 'Le bulletin n’a pas pu être enregistré.');
  }

  /** Garde commune de l'urne et de la recopie : sondage anonyme ouvert, projet modifiable, bulletins tenus ici. */
  private ballotTarget(id: string, station: string | null): DefRow {
    const row = this.row(id);
    if (row.mode !== 'anonymous') throw new PosError('VALIDATION', NAMED_NO_BALLOT);
    if (row.state !== 'open') throw new PosError('VALIDATION', row.state === 'draft' ? 'Ce sondage n’est pas encore ouvert.' : 'Ce sondage est clos : il ne reçoit plus de bulletin.');
    this.writableProject(row.project_id);
    if (!this.urnHere(row, station)) throw new PosError('FORBIDDEN', URN_ELSEWHERE);
    return row;
  }

  /** Vérification faite par l'écran avant d'ouvrir l'urne : n'écrit rien. Un refus arrive ici, jamais au milieu d'une urne. */
  checkUrn(id: string, station: string | null): { ok: true } {
    this.ballotTarget(id, station);
    return { ok: true };
  }

  /**
   * Dépose un bulletin anonyme (urne ou recopie d'un bulletin papier). Une ligne par réponse à une question, identifiant
   * entier aléatoire (jamais un identifiant horodaté), aucune colonne commune aux lignes d'un même bulletin ; le compteur monte de un.
   * Aucun événement, aucune écriture de `survey_defs`, écriture hors de l'opération (voir l'en-tête). Rien n'est rendu de la réponse.
   */
  castBallot(p: ApiParsedParams<'survey.castBallot'>, station: string | null): { recorded: true } {
    const row = this.ballotTarget(p.id, station);
    const answers = this.checkedAnswers(this.questionsOf(row), p.answers);
    if ((this.ballotCount(row.id) ?? 0) >= SURVEY_MAX_RESPONSES) throw new PosError('VALIDATION', `Un sondage reçoit au plus ${SURVEY_MAX_RESPONSES} bulletins.`);
    this.s.outsideOperation(() =>
      this.s.tx(() => {
        for (const [question, value] of Object.entries(answers)) this.insertBallotAnswer(row.id, question, JSON.stringify(value));
        this.s.db.run('INSERT INTO survey_ballot_counts (survey_id, count) VALUES (?, 1) ON CONFLICT (survey_id) DO UPDATE SET count = count + 1', row.id);
      }),
    );
    return { recorded: true };
  }
}

/* ------------------------------------------------------------------ corbeille commune (DATA-03, D-326) */

function surveyTrashEntry(r: DefRow): TrashEntry {
  return {
    kind: 'survey',
    id: r.id,
    projectId: r.project_id,
    ref: null,
    title: r.title,
    typeLabel: 'Sondage',
    deletedAt: r.deleted_at ?? r.updated_at,
    deletedBy: r.deleted_by ?? r.updated_by,
  };
}

/** Sondages en corbeille d'un projet. */
export function surveysInTrash(s: WorkspaceSession, projectId: string): TrashEntry[] {
  return s.db.all<DefRow>('SELECT * FROM survey_defs WHERE project_id = ? AND deleted_at IS NOT NULL', projectId).map(surveyTrashEntry);
}

/** Restauration depuis la corbeille (D-326) : le sondage revient avec ses réponses et dans son état. */
export function restoreSurvey(s: WorkspaceSession, id: string): TrashEntry {
  return s.tx(() => {
    const row = s.db.get<DefRow>('SELECT * FROM survey_defs WHERE id = ? AND deleted_at IS NOT NULL', id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce sondage n’est pas dans la corbeille.', { id });
    s.projects.assertWritable(s.projects.get(row.project_id));
    s.db.run('UPDATE survey_defs SET deleted_at = NULL, deleted_by = NULL, rev = rev + 1 WHERE id = ?', id);
    s.record({ projectId: row.project_id, entityKind: 'survey', entityId: row.id, action: 'survey.restored', data: { title: row.title, summary: `Sondage restauré : « ${row.title} »` } });
    return surveyTrashEntry(row);
  });
}

/** Suppression définitive de sondages en corbeille : réponses nominatives, bulletins, compteur, sondage (appelée par `trash`). */
export function purgeSurveys(s: WorkspaceSession, projectId: string, ids: readonly string[]): PurgeOwned {
  const entityIds: string[] = [];
  for (const id of ids) {
    if (!s.db.get('SELECT 1 AS x FROM survey_defs WHERE id = ? AND project_id = ? AND deleted_at IS NOT NULL', id, projectId)) continue;
    entityIds.push(...s.db.all<{ id: string }>('SELECT id FROM survey_responses WHERE survey_id = ?', id).map((r) => r.id));
    s.db.run('DELETE FROM survey_responses WHERE survey_id = ?', id);
    s.db.run('DELETE FROM survey_ballot_answers WHERE survey_id = ?', id);
    s.db.run('DELETE FROM survey_ballot_counts WHERE survey_id = ?', id);
    s.db.run('DELETE FROM survey_defs WHERE id = ?', id);
  }
  return { entityIds };
}

/** Réunions effacées définitivement : les sondages qui y étaient rattachés restent, sans réunion. */
export function purgeSurveyItemData(s: WorkspaceSession, projectId: string, itemIds: readonly string[]): PurgeOwned {
  for (const id of itemIds) s.db.run('UPDATE survey_defs SET meeting_id = NULL WHERE project_id = ? AND meeting_id = ?', projectId, id);
  return {};
}
