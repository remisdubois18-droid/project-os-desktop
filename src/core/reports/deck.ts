/**
 * Diapositives du diaporama de comité (BAO-7, étape 4) : **les mêmes données que le rapport** (contexte des communications
 * refait par le serveur), une diapositive par partie, dans l'ordre du texte fourni « Rapport d'avancement ou de comité ».
 * Une valeur absente est dite « à compléter », comme dans le texte. Noyau pur.
 *
 * Mandat D-288, tranche B-2 : l'avancement est une tuile KPI **datée** (L2bis-B3 : valeur, unité, date d'arrêté, source), datée de
 * la `date` du contexte. Depuis l'intégration de l3-1, le rapport d'un point est fait de ses valeurs figées : cette date est celle du
 * point et les notes le disent ; un contexte daté d'un autre jour (calcul du jour) garde les notes d'avant. Sur demande seulement (`speakerNotes`), chaque diapositive porte des notes d'orateur (L2bis-B10) :
 * provenance et date des données, jamais une donnée que la diapositive ne montre pas ; par défaut, aucune note (les notes
 * voyagent avec le fichier diffusé). Les décisions attendues sont reliées à leurs objets (L2bis-B9) quand l'appelant les
 * fournit (`decisions`) ; sinon la liste d'avant. Une liste bornée le dit toujours sur la diapositive (« … et N autres »).
 */
import { TO_COMPLETE, type CommunicationContext, type VariableValue } from '../communications/model';
import type { CockpitEntry } from '../domain/cockpit';
import { formatDateFr } from '../domain/dates';
import type { DeckDecision, DeckSlide } from '../presentations/deck-build';

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Lignes d'une liste au plus dans le diaporama (quatre diapositives à dix puces) : au-delà, « … et N autres ». Ainsi aucune
 * partie du rapport n'est coupée par la borne de l'écrivain (`DECK_MAX_SLIDES`), même après un gros import.
 */
export const DECK_LIST_MAX = 40;
/** Lignes du tableau des retards au plus (quatre diapositives), même règle. */
export const DECK_TABLE_MAX = 40;

/** Texte d'une valeur (ligne), « à compléter » si absente. */
function textOf(v: VariableValue | undefined): string {
  if (!v) return TO_COMPLETE;
  if (v.kind === 'text') return v.value && v.value.trim() ? oneLine(v.value) : TO_COMPLETE;
  if (v.kind === 'list') return v.items === null ? TO_COMPLETE : v.items.length ? v.items.map(oneLine).join(' ; ') : v.empty;
  return v.sections === null ? TO_COMPLETE : v.sections.map((s) => oneLine(s.title)).join(' ; ');
}

/** Fin de la ligne visible d'une liste bornée (puces, décisions) : une seule phrase. */
const others = (rest: number) => `et ${rest} autre${rest > 1 ? 's' : ''} (liste complète dans le rapport Word)`;

/** Diapositive à puces d'une liste : éléments, sinon sa phrase « vide », sinon « à compléter ». */
function listSlide(title: string, v: VariableValue | undefined): DeckSlide {
  if (v && v.kind === 'list') {
    if (v.items === null) return { kind: 'bullets', title, items: [TO_COMPLETE] };
    const items = v.items.map(oneLine);
    if (items.length > DECK_LIST_MAX) {
      const rest = items.length - DECK_LIST_MAX;
      return { kind: 'bullets', title, items: [...items.slice(0, DECK_LIST_MAX), `… ${others(rest)}`], empty: v.empty };
    }
    return { kind: 'bullets', title, items, empty: v.empty };
  }
  return { kind: 'bullets', title, items: [textOf(v)] };
}

export interface ReportDeckInput {
  projectLabel: string;
  reportDate: string;
  context: CommunicationContext;
  /** Éléments en retard du tableau de bord (mêmes que `{{retards}}`), pour le tableau. */
  overdue: readonly CockpitEntry[];
  /**
   * Décisions en attente du tableau de bord (mêmes que `{{decisions_attendues}}`), relues à l'export : diapositive « décision »
   * reliée aux objets. Absent : la liste en texte d'avant.
   */
  decisions?: readonly CockpitEntry[] | undefined;
  /**
   * Notes d'orateur générées (provenance et date des données de chaque diapositive). Absent ou faux : aucune note, le
   * diaporama de comité garde la forme d'avant sur ce point (relecture B-2, réserve 4 ; choix de la session, à confirmer par
   * la coordination).
   */
  speakerNotes?: boolean | undefined;
}

/** Source de la tuile d'avancement (règle de `{{avancement}}` : part des éléments terminés, annulés exclus). */
export const DECK_PROGRESS_SOURCE = 'Project OS, éléments du projet (terminés sur total, annulés exclus)';

/**
 * Tuile KPI de l'avancement depuis `{{avancement}}` (« 50 % (1 élément terminé sur 2) ») : valeur, unité et détail ; une valeur
 * absente reste « à compléter » ; une forme inconnue est rendue entière, sans unité (rien n'est recalculé ici).
 */
export function progressKpi(context: CommunicationContext): DeckSlide & { kind: 'kpi' } {
  const v = context.avancement;
  const text = v && v.kind === 'text' && v.value?.trim() ? oneLine(v.value) : null;
  const date = context.date?.kind === 'text' ? isoOf(context.date.value) : null;
  const m = text ? /^(\d+) % \((.+)\)$/.exec(text) : null;
  return {
    kind: 'kpi',
    title: 'Avancement',
    value: m ? m[1]! : (text ?? TO_COMPLETE),
    unit: m ? '%' : undefined,
    detail: m ? m[2] : undefined,
    measuredOn: date,
    source: DECK_PROGRESS_SOURCE,
  };
}

/** JJ/MM/AAAA (date du contexte) → AAAA-MM-JJ ; `null` sinon. */
function isoOf(fr: string | null): string | null {
  const m = fr ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fr.trim()) : null;
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Décision du tableau de bord → décision reliée de la diapositive (référence, intitulé, statut, date, décideur). */
export function deckDecision(e: CockpitEntry): DeckDecision {
  return { id: e.id, ref: e.ref, label: oneLine(e.title), status: e.stateLabel ? oneLine(e.stateLabel) : null, date: e.date, decider: e.assignee ? oneLine(e.assignee) : null };
}

export function reportDeckSlides(input: ReportDeckInput): DeckSlide[] {
  const c = input.context;
  const weather = textOf(c.meteo);
  const note = c.meteo_commentaire?.kind === 'text' && c.meteo_commentaire.value?.trim() ? oneLine(c.meteo_commentaire.value) : null;
  const point = formatDateFr(input.reportDate);
  const today = textOf(c.date);
  // Notes d'orateur : provenance et date des données de chaque diapositive (jamais une donnée absente de la diapositive).
  const fromPoint = `Données du point d’avancement du ${point}.`;
  // Valeurs figées du point (l3-1) : la date du contexte est celle du point (retouche de la coordination à l'intégration).
  const frozen = today === point;
  const fromToday = frozen
    ? `Données figées au jour du point (${point}), sur les éléments que lisait l’auteur du point.`
    : `Données relues à l’export, le ${today}, sur les éléments du projet que le compte qui exporte peut lire.`;
  const kpi = progressKpi(c);
  const decisionsRest = input.decisions ? input.decisions.length - DECK_LIST_MAX : 0;
  const decisions = input.decisions
    ? ({
        kind: 'decision',
        title: 'Décisions attendues',
        decisions: input.decisions.slice(0, DECK_LIST_MAX).map(deckDecision),
        empty: 'Aucune décision en attente.',
        more: decisionsRest > 0 ? others(decisionsRest) : undefined,
        notes: `${fromToday}\nChaque ligne est l’objet décision du projet : référence, statut et date tels qu’enregistrés à l’export.`,
      } satisfies DeckSlide)
    : { ...listSlide('Décisions attendues', c.decisions_attendues), notes: fromToday };
  const slides: DeckSlide[] = [
    {
      kind: 'title',
      title: `${input.projectLabel} — Rapport d’avancement`,
      subtitle: `Point du ${point} · Météo : ${weather}`,
      notes: `Rapport du point d’avancement du ${point}, exporté le ${today}.\nMême contenu que le rapport Word de ce point.`,
    },
    { kind: 'bullets', title: 'Météo', items: note ? [weather, note] : [weather], notes: `${fromPoint}\nMétéo et commentaire saisis au point.` },
    { ...listSlide('Fait depuis le dernier point', c.fait_depuis), notes: `${fromPoint}\nComparaison avec le point d’avancement précédent.` },
    {
      ...kpi,
      notes: frozen
        ? `Avancement figé au jour du point (${point}).\nCalcul : éléments terminés sur le total, annulés exclus, parmi les éléments que lisait l’auteur du point.`
        : `Avancement mesuré le ${today} (jour de l’export), et non au jour du point (${point}).\nCalcul : éléments terminés sur le total, annulés exclus, parmi les éléments que le compte qui exporte peut lire.`,
    },
    {
      kind: 'table',
      title: 'Retards',
      columns: ['Réf.', 'Titre', 'Échéance', 'Responsable'],
      rows: [
        ...input.overdue.slice(0, DECK_TABLE_MAX).map((e) => [e.ref, oneLine(e.title), e.date ? formatDateFr(e.date) : '', e.assignee ? oneLine(e.assignee) : '']),
        ...(input.overdue.length > DECK_TABLE_MAX ? [['…', `et ${input.overdue.length - DECK_TABLE_MAX} autres éléments en retard`, '', '']] : []),
      ],
      empty: 'Aucun élément en retard.',
      notes: `${fromToday}\nRetard : échéance dépassée, élément ni terminé ni annulé.`,
    },
    { ...listSlide('Éléments bloqués', c.blocages), notes: fromToday },
    // Écarts : pour un point aux valeurs figées (l3-1), lignes de dates et budget sont ceux du jour du point ; un contexte calculé un
    // autre jour compare la référence du point aux éléments actuels, seul le budget étant lu au jour du point (`contextOf`).
    { ...listSlide('Écarts', c.ecarts), notes: frozen ? `Écarts à la référence et budget figés au jour du point (${point}).` : `Écarts de dates relus à l’export, le ${today}, par rapport à la référence du point ; budget au jour du point (${point}).` },
    { ...listSlide('Risques ouverts', c.risques), notes: `${fromToday}\nRisques ouverts du registre, si le compte peut le lire et si la section a été demandée.` },
    decisions,
    { kind: 'bullets', title: 'Prochaines échéances', items: [`Prochaine action : ${textOf(c.prochaine_action)}`, `Prochaine réunion : ${textOf(c.prochaine_reunion)}`], notes: fromToday },
  ];
  return input.speakerNotes ? slides : slides.map((s) => ({ ...s, notes: undefined }));
}
