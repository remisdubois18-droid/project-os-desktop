/**
 * Diapositives du diaporama de comité (BAO-7, étape 4) : **les mêmes données que le rapport** (contexte des communications
 * refait par le serveur), une diapositive par partie, dans l'ordre du texte fourni « Rapport d'avancement ou de comité ».
 * Une valeur absente est dite « à compléter », comme dans le texte. Noyau pur.
 *
 * Mandat D-288, tranche B-2 : l'avancement est une tuile KPI **datée** (L2bis-B3 : valeur, unité, date d'arrêté, source), datée de
 * la `date` du contexte. Depuis l'intégration de l3-1, le rapport d'un point est fait de ses valeurs figées : cette date est celle du
 * point et les notes le disent (`pointValues`, tranche l3-4). Sur demande seulement (`speakerNotes`), chaque diapositive porte des notes d'orateur (L2bis-B10) :
 * provenance et date des données, jamais une donnée que la diapositive ne montre pas ; par défaut, aucune note (les notes
 * voyagent avec le fichier diffusé). Les décisions attendues sont reliées à leurs objets (L2bis-B9) quand l'appelant les
 * fournit (`decisions`) ; sinon la liste d'avant. Une liste bornée le dit toujours sur la diapositive (« … et N autres »).
 *
 * Mandat D-288, tranche l3-4 : le diaporama d'un **point** passe ses choix par `ReportDeckInput` (plus aucune adaptation après coup
 * qui repère une diapositive par son titre) : retards inconnus (`overdue: null`, « à compléter », jamais « Aucun élément en
 * retard. »), colonne « Responsable » (`assigneeColumn` : noms figés des retards depuis la tranche l3-5 ; retirée pour un point plus
 * ancien, qui ne garde aucun nom), décisions figées du point
 * reliées à leurs objets (L2bis-B9), indicateurs de comité (L3.7-b : unité, date d'arrêté, règle, exclusions, sources) et pièces
 * du point (L3.8-d). `pointValues` : les notes d'orateur disent que les données sont celles du point, pas de l'export.
 *
 * Mandat D-288, tranche l3-4b : diapositive « Pièces ajoutées après le point » (L3.8-d), distincte des pièces figées ; prédicat unique
 * `showsLoadIndicators` (diapositive des indicateurs ici, tableau des indicateurs dans l'export du tableau de bord).
 *
 * Mandat D-288, tranche b3-notes (vague 10 ; L2bis-B4, B5, B6, B8, B10) : chaque diapositive du point a une **clé stable**
 * (`REPORT_DECK_SLIDE_KEYS` du contrat). Le chef de projet y rattache ses **notes de l'orateur** (`notes`, écrites avant l'export ;
 * la provenance générée suit sa note quand `speakerNotes` est demandé), la **frise des jalons** du cliché du point
 * (`milestones`, `pointMilestones`, après « Prochaines échéances ») et des **images** (graphique, photo, schéma : `images`, placées
 * après la diapositive choisie, ou après la précédente présente si elle manque). Sans ces options, les diapositives d'avant.
 */
import { TO_COMPLETE, type CommunicationContext, type VariableValue } from '../communications/model';
import { REPORT_DECK_SLIDE_KEYS, type CommitteeIndicator, type CommitteeIndicators, type ReportDeckSlideKey, type ReportFrozenPiece, type ReportSnapshotItem } from '../contracts/api/reports';
import type { MethodDefinition } from '../contracts/method';
import type { CockpitEntry } from '../domain/cockpit';
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import { hasItemTrait } from '../reminders/compute';
import type { DeckDecision, DeckMilestone, DeckSlide } from '../presentations/deck-build';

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
  /**
   * Éléments en retard du tableau de bord (mêmes que `{{retards}}`), pour le tableau ; `null` : retards inconnus (point sans valeurs
   * figées, ou auteur qui ne les voyait pas entiers) — « à compléter », jamais « Aucun élément en retard. » (tranche l3-4).
   */
  overdue: readonly CockpitEntry[] | null;
  /** Colonne « Responsable » du tableau des retards ; absent : présente. Point : présente s'il garde les noms de ses retards (tranche l3-5), sinon faux. */
  assigneeColumn?: boolean | undefined;
  /** Les données sont celles d'un point d'avancement (notes d'orateur : « Données du point… »), et non relues à l'export. */
  pointValues?: boolean | undefined;
  /**
   * Indicateurs de comité du point (L3.7-b) : diapositive « Indicateurs du comité » (unité, date d'arrêté, règle, exclusions,
   * sources) quand ils portent une mesure que la tuile « Avancement » ne porte pas (mesures de la charge). Absent : aucune.
   */
  indicators?: CommitteeIndicators | null | undefined;
  /** Pièces du point (L3.8-d) : diapositive « Pièces du point » si la liste n'est pas vide. */
  pieces?: readonly ReportFrozenPiece[] | undefined;
  /** Pièces du point supprimées depuis (relecture R3 de l3-4 ; lecteur de tout le projet, supprimés compris) : dites sur la même diapositive. */
  piecesRemoved?: number | undefined;
  /** Tranche l3-4b : pièces ajoutées après le point (annexe), diapositive « Pièces ajoutées après le point » si la liste n'est pas vide. */
  addedPieces?: readonly ReportFrozenPiece[] | undefined;
  /** Tranche l3-4b : pièces ajoutées supprimées depuis (même règle que `piecesRemoved`). */
  addedPiecesRemoved?: number | undefined;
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
  /** Tranche b3-notes : notes de l'orateur écrites par le chef de projet, par diapositive (texte vide : aucune note). */
  notes?: Partial<Record<ReportDeckSlideKey, string>> | undefined;
  /** Tranche b3-notes : frise des jalons (`pointMilestones`) ; absente : aucune diapositive de frise. */
  milestones?: DeckMilestones | undefined;
  /** Tranche b3-notes : images (graphique, photo, schéma), chacune sur sa diapositive après la diapositive `after`. */
  images?: readonly ReportDeckImage[] | undefined;
}

/** Image d'un diaporama de point : octets ré-encodés par la fenêtre, contrôlés par l'écrivain (`buildDeckParts`). */
export interface ReportDeckImage {
  after: ReportDeckSlideKey;
  title: string;
  image: Uint8Array;
  alt: string;
  caption?: string | undefined;
}

/** Titre de la diapositive de la frise des jalons. */
export const MILESTONE_FRISE_TITLE = 'Frise des jalons';

/** Libellés des diapositives du point (écran « Notes et images du diaporama »), dans l'ordre du diaporama. */
export const REPORT_DECK_SLIDE_LABELS: Readonly<Record<ReportDeckSlideKey, string>> = {
  titre: 'Titre',
  meteo: 'Météo',
  fait: 'Fait depuis le dernier point',
  avancement: 'Avancement',
  indicateurs: 'Indicateurs du comité',
  retards: 'Retards',
  blocages: 'Éléments bloqués',
  ecarts: 'Écarts',
  risques: 'Risques ouverts',
  decisions: 'Décisions attendues',
  echeances: 'Prochaines échéances',
  jalons: MILESTONE_FRISE_TITLE,
  pieces: 'Pièces du point',
  'pieces-ajoutees': 'Pièces ajoutées après le point',
};

/** Jalons d'une frise : datés (ordre chronologique), nombre de jalons sans date, et la méthode a-t-elle un type « Jalon ». */
export interface DeckMilestones {
  items: DeckMilestone[];
  undated: number;
  hasType: boolean;
}

/**
 * Jalons du **cliché du point** (déjà réduit au lecteur) : éléments d'un type de trait `milestone` (le type « Jalon » du Studio,
 * même règle que le tableau de bord), annulés exclus ; atteint = état terminé ; date = échéance du cliché (rôle `due`, sinon
 * `date`). Triés par date puis référence ; ceux sans date sont comptés à part (ils ne se placent pas sur une frise).
 */
export function pointMilestones(def: MethodDefinition, snapshot: readonly ReportSnapshotItem[]): DeckMilestones {
  // Prédicat de trait unique (`hasItemTrait`, celui des rappels et des jalons à surveiller), sur la méthode actuelle du projet.
  const kept = snapshot.filter((i) => hasItemTrait(def, i, 'milestone') && i.category !== 'cancelled');
  const items = kept
    .filter((i): i is ReportSnapshotItem & { due: string } => i.due !== null)
    .map((i) => ({ ref: i.ref, label: oneLine(i.title), date: i.due, reached: i.category === 'done' }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  return { items, undated: kept.length - items.length, hasType: def.objectTypes.some((t) => t.traits.includes('milestone')) };
}

/** Diapositive de la frise : bornée à `DECK_LIST_MAX` jalons ; jalons sans date et coupe dits sous la frise. */
function milestoneSlide(m: DeckMilestones, notes: string): DeckSlide {
  const rest = m.items.length - DECK_LIST_MAX;
  const note = [
    m.undated > 0 ? `${plural(m.undated, 'jalon sans date, absent de la frise', 'jalons sans date, absents de la frise')}.` : '',
    rest > 0 ? `… ${others(rest)}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    kind: 'milestones',
    title: MILESTONE_FRISE_TITLE,
    milestones: m.items.slice(0, DECK_LIST_MAX),
    empty: m.hasType ? 'Aucun jalon daté au jour du point.' : 'La méthode de ce projet n’a aucun type « Jalon » : aucune frise à montrer.',
    note: note || undefined,
    notes,
  };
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
  const fromToday = `Données relues à l’export, le ${today}, sur les éléments du projet que le compte qui exporte peut lire.`;
  // Tranche l3-4 : les données d'un point sont celles du jour du point (figées), réduites à ce que lit le compte qui exporte.
  const fromData = input.pointValues ? `${fromPoint}\nRéduites aux éléments que le compte qui exporte peut lire.` : fromToday;
  const assignee = input.assigneeColumn !== false;
  const kpi = progressKpi(c);
  const decisionsRest = input.decisions ? input.decisions.length - DECK_LIST_MAX : 0;
  const decisions = input.decisions
    ? ({
        kind: 'decision',
        title: 'Décisions attendues',
        decisions: input.decisions.slice(0, DECK_LIST_MAX).map(deckDecision),
        empty: 'Aucune décision en attente.',
        more: decisionsRest > 0 ? others(decisionsRest) : undefined,
        notes: input.pointValues
          ? `${fromData}\nChaque ligne est l’objet décision du projet : référence, statut et date tels qu’ils étaient au jour du point.`
          : `${fromToday}\nChaque ligne est l’objet décision du projet : référence, statut et date tels qu’enregistrés à l’export.`,
      } satisfies DeckSlide)
    : { ...listSlide('Décisions attendues', c.decisions_attendues), notes: fromData };
  const pieces = pieceLines(input.pieces, input.piecesRemoved);
  const added = pieceLines(input.addedPieces, input.addedPiecesRemoved);
  // Tranche b3-notes : chaque diapositive porte la clé stable de sa partie (notes et images s'y rattachent).
  const keyed: [ReportDeckSlideKey, DeckSlide][] = [
    [
      'titre',
      {
        kind: 'title',
        title: `${input.projectLabel} — Rapport d’avancement`,
        subtitle: `Point du ${point} · Météo : ${weather}`,
        notes: `Rapport du point d’avancement du ${point}, exporté le ${today}.\nMême contenu que le rapport Word de ce point.`,
      },
    ],
    ['meteo', { kind: 'bullets', title: 'Météo', items: note ? [weather, note] : [weather], notes: `${fromPoint}\nMétéo et commentaire saisis au point.` }],
    ['fait', { ...listSlide('Fait depuis le dernier point', c.fait_depuis), notes: `${fromPoint}\nComparaison avec le point d’avancement précédent.` }],
    [
      'avancement',
      {
        ...kpi,
        notes: input.pointValues
          ? `Avancement au jour du point (${point}), compté sur le cliché du point.\nCalcul : éléments terminés sur le total, annulés exclus, parmi les éléments que le compte qui exporte peut lire.`
          : `Avancement mesuré le ${today} (jour de l’export), et non au jour du point (${point}).\nCalcul : éléments terminés sur le total, annulés exclus, parmi les éléments que le compte qui exporte peut lire.`,
      },
    ],
    ...indicatorSlides(input.indicators, fromData).map((x): [ReportDeckSlideKey, DeckSlide] => ['indicateurs', x]),
    ['retards', overdueSlide(input.overdue, assignee, `${fromData}\nRetard : échéance dépassée, élément ni terminé ni annulé.`)],
    ['blocages', { ...listSlide('Éléments bloqués', c.blocages), notes: fromData }],
    // Écarts : pour un point (`pointValues`), lignes de dates et budget sont ceux du jour du point (valeurs figées de l3-1,
    // `contextOf` du service des points) ; un contexte du jour compare la référence aux éléments actuels (retouche de la coordination).
    [
      'ecarts',
      { ...listSlide('Écarts', c.ecarts), notes: input.pointValues ? `Écarts à la référence et budget figés au jour du point (${point}).` : `Écarts de dates relus à l’export, le ${today}, par rapport à la référence du point ; budget au jour du point (${point}).` },
    ],
    ['risques', { ...listSlide('Risques ouverts', c.risques), notes: `${fromData}\nRisques ouverts du registre, si le compte peut le lire et si la section a été demandée.` }],
    ['decisions', decisions],
    ['echeances', { kind: 'bullets', title: 'Prochaines échéances', items: [`Prochaine action : ${textOf(c.prochaine_action)}`, `Prochaine réunion : ${textOf(c.prochaine_reunion)}`], notes: fromData }],
    ...(input.milestones
      ? [['jalons', milestoneSlide(input.milestones, `${fromPoint}\nJalons du cliché du point (type « Jalon »), réduits aux éléments que le compte qui exporte peut lire ; losange plein : atteint, vide : prévu.`)] as [ReportDeckSlideKey, DeckSlide]]
      : []),
    ...(pieces.length > 0
      ? [
          [
            'pieces',
            { kind: 'bullets', title: 'Pièces du point', items: pieces, notes: `${fromPoint}\nDocuments du projet liés au point, avec la version courante au jour du point (aucun contenu copié).` },
          ] as [ReportDeckSlideKey, DeckSlide],
        ]
      : []),
    ...(added.length > 0
      ? [
          [
            'pieces-ajoutees',
            {
              kind: 'bullets',
              title: ADDED_PIECES_TITLE,
              items: added,
              notes: `Documents du projet liés au point après sa création, avec leur version courante au jour de l’ajout (aucun contenu copié) ; distincts des pièces du point.`,
            },
          ] as [ReportDeckSlideKey, DeckSlide],
        ]
      : []),
  ];
  // Notes : celle du chef de projet d'abord, puis la provenance générée si elle est demandée ; aucune sinon.
  const withNotes = keyed.map(([key, slide]): [ReportDeckSlideKey, DeckSlide] => {
    const own = input.notes?.[key]?.trim() ? input.notes[key]!.trim() : '';
    const text = [own, input.speakerNotes ? (slide.notes ?? '') : ''].filter((t) => t !== '').join('\n');
    return [key, { ...slide, notes: text || undefined }];
  });
  return withImages(withNotes, input.images ?? []);
}

/**
 * Images placées chacune sur sa diapositive, juste après la diapositive `after` (après sa suite et les images déjà placées là) ;
 * diapositive absente : après la dernière présente qui la précède dans l'ordre du diaporama (`REPORT_DECK_SLIDE_KEYS`).
 */
function withImages(keyed: readonly [ReportDeckSlideKey, DeckSlide][], images: readonly ReportDeckImage[]): DeckSlide[] {
  const order = (k: ReportDeckSlideKey) => REPORT_DECK_SLIDE_KEYS.indexOf(k);
  const out: [number, DeckSlide][] = keyed.map(([k, s]) => [order(k), s]);
  for (const img of images) {
    const rank = order(img.after);
    let at = 0;
    out.forEach(([r], i) => {
      if (r <= rank) at = i + 1;
    });
    out.splice(at, 0, [rank, { kind: 'image', title: img.title, image: img.image, alt: img.alt, caption: img.caption }]);
  }
  return out.map(([, s]) => s);
}

/**
 * Tableau des retards (tranche l3-4) : retards inconnus (`null`) → « à compléter » ; colonne « Responsable » seulement si demandée.
 * Une seule construction pour le rapport du jour et pour celui d'un point (plus aucune adaptation après coup).
 */
function overdueSlide(overdue: readonly CockpitEntry[] | null, assignee: boolean, notes: string): DeckSlide {
  if (overdue === null) return { kind: 'bullets', title: 'Retards', items: [TO_COMPLETE], notes };
  const row = (e: CockpitEntry) => {
    const cells = [e.ref, oneLine(e.title), e.date ? formatDateFr(e.date) : ''];
    return assignee ? [...cells, e.assignee ? oneLine(e.assignee) : ''] : cells;
  };
  const pad = assignee ? ['', ''] : [''];
  return {
    kind: 'table',
    title: 'Retards',
    columns: assignee ? ['Réf.', 'Titre', 'Échéance', 'Responsable'] : ['Réf.', 'Titre', 'Échéance'],
    rows: [...overdue.slice(0, DECK_TABLE_MAX).map(row), ...(overdue.length > DECK_TABLE_MAX ? [['…', `et ${overdue.length - DECK_TABLE_MAX} autres éléments en retard`, ...pad]] : [])],
    empty: 'Aucun élément en retard.',
    notes,
  };
}

/** Colonnes de la diapositive des indicateurs de comité (L3.7-b). */
export const DECK_INDICATOR_COLUMNS = ['Indicateur', 'Valeur', 'Unité', 'Arrêté au', 'Règle et exclusions', 'Sources'] as const;

/** Titre de la partie des pièces ajoutées après le point (tranche l3-4b) : diaporama, Word, PDF et écran. */
export const ADDED_PIECES_TITLE = 'Pièces ajoutées après le point';

/**
 * Les indicateurs portent-ils une mesure que la tuile ou le tableau « Avancement » ne porte pas (mesures de la charge) ? Prédicat
 * unique (tranche l3-4b) : diapositive « Indicateurs du comité » du diaporama, tableau des indicateurs de l'export du tableau de bord.
 */
export function showsLoadIndicators(set: CommitteeIndicators | null | undefined): set is CommitteeIndicators {
  return !!set && set.indicators.some((i) => !i.key.startsWith('termines:'));
}

/**
 * Diapositive « Indicateurs du comité » (tranche l3-4, L3.7-b) : seulement si les indicateurs portent une mesure que la tuile
 * « Avancement » ne porte pas (mesures de la charge) ; une ligne par indicateur, valeur absente dite par sa raison.
 */
function indicatorSlides(set: CommitteeIndicators | null | undefined, notes: string): DeckSlide[] {
  if (!showsLoadIndicators(set)) return [];
  return [
    {
      kind: 'table',
      title: 'Indicateurs du comité',
      columns: DECK_INDICATOR_COLUMNS,
      rows: set.indicators.map(committeeIndicatorCells),
      notes: set.notes.length > 0 ? `${notes}\n${set.notes.join('\n')}` : notes,
    },
  ];
}

/**
 * Cellules d'un indicateur de comité, dans l'ordre de `DECK_INDICATOR_COLUMNS` : une seule écriture pour tout tableau d'indicateurs
 * (diaporama ; tableau des indicateurs de l'export du tableau de bord, tranche l3-4b).
 */
export function committeeIndicatorCells(i: CommitteeIndicator): string[] {
  return [
    oneLine(i.label),
    i.value === null ? (i.missing ?? TO_COMPLETE) : i.detail ? `${i.value} (${i.detail})` : i.value,
    i.unit,
    formatDateFr(i.asOf),
    [i.rule, i.exclusions.length > 0 ? `Exclusions : ${i.exclusions.join(', ')}` : 'Aucune exclusion'].join(' — '),
    i.sources.join(' ; '),
  ];
}

/** Ligne d'une pièce du point : « REF — Titre (version N) ». */
export function pieceLine(p: ReportFrozenPiece): string {
  return `${p.ref ? `${p.ref} — ` : ''}${oneLine(p.title)} (${p.version === null ? 'sans version' : `version ${p.version}`})`;
}

/** Pièces du point supprimées depuis (relecture R3 de l3-4) : « 1 pièce supprimée depuis le point ». */
export const removedPiecesText = (n: number) => plural(n, 'pièce supprimée depuis le point', 'pièces supprimées depuis le point');

/**
 * Lignes des pièces d'un point (relecture R3 de l3-4) : une par pièce lue, puis le nombre de pièces supprimées depuis le point
 * (sans titre). Une seule écriture pour la photographie (écran), le Word, le PDF et le diaporama.
 */
export function pieceLines(pieces: readonly ReportFrozenPiece[] | undefined, removed: number | undefined): string[] {
  return [...(pieces ?? []).map(pieceLine), ...(removed && removed > 0 ? [removedPiecesText(removed)] : [])];
}
