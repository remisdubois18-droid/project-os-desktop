/**
 * Diapositives du diaporama de comité (BAO-7, étape 4) : **les mêmes données que le rapport** (contexte des communications
 * refait par le serveur), une diapositive par partie, dans l'ordre du texte fourni « Rapport d'avancement ou de comité ».
 * Une valeur absente est dite « à compléter », comme dans le texte. Noyau pur.
 */
import { TO_COMPLETE, type CommunicationContext, type VariableValue } from '../communications/model';
import type { CockpitEntry } from '../domain/cockpit';
import { formatDateFr } from '../domain/dates';
import type { DeckSlide } from '../presentations/deck-build';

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

/** Diapositive à puces d'une liste : éléments, sinon sa phrase « vide », sinon « à compléter ». */
function listSlide(title: string, v: VariableValue | undefined): DeckSlide {
  if (v && v.kind === 'list') {
    if (v.items === null) return { kind: 'bullets', title, items: [TO_COMPLETE] };
    const items = v.items.map(oneLine);
    if (items.length > DECK_LIST_MAX) {
      const rest = items.length - DECK_LIST_MAX;
      return { kind: 'bullets', title, items: [...items.slice(0, DECK_LIST_MAX), `… et ${rest} autre${rest > 1 ? 's' : ''} (liste complète dans le rapport Word)`], empty: v.empty };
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
}

export function reportDeckSlides(input: ReportDeckInput): DeckSlide[] {
  const c = input.context;
  const weather = textOf(c.meteo);
  const note = c.meteo_commentaire?.kind === 'text' && c.meteo_commentaire.value?.trim() ? oneLine(c.meteo_commentaire.value) : null;
  return [
    { kind: 'title', title: `${input.projectLabel} — Rapport d’avancement`, subtitle: `Point du ${formatDateFr(input.reportDate)} · Météo : ${weather}` },
    { kind: 'bullets', title: 'Météo', items: note ? [weather, note] : [weather] },
    listSlide('Fait depuis le dernier point', c.fait_depuis),
    { kind: 'bullets', title: 'Avancement', items: [textOf(c.avancement)] },
    {
      kind: 'table',
      title: 'Retards',
      columns: ['Réf.', 'Titre', 'Échéance', 'Responsable'],
      rows: [
        ...input.overdue.slice(0, DECK_TABLE_MAX).map((e) => [e.ref, oneLine(e.title), e.date ? formatDateFr(e.date) : '', e.assignee ? oneLine(e.assignee) : '']),
        ...(input.overdue.length > DECK_TABLE_MAX ? [['…', `et ${input.overdue.length - DECK_TABLE_MAX} autres éléments en retard`, '', '']] : []),
      ],
      empty: 'Aucun élément en retard.',
    },
    listSlide('Éléments bloqués', c.blocages),
    listSlide('Écarts', c.ecarts),
    listSlide('Risques ouverts', c.risques),
    listSlide('Décisions attendues', c.decisions_attendues),
    { kind: 'bullets', title: 'Prochaines échéances', items: [`Prochaine action : ${textOf(c.prochaine_action)}`, `Prochaine réunion : ${textOf(c.prochaine_reunion)}`] },
  ];
}
