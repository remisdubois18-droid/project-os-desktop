/**
 * Encarts de rapport proposés par l'IA à partir d'une phrase (D-1016). Seuls partent la phrase et le vocabulaire des rapports : aucun projet,
 * aucun nombre. Les valeurs se calculent ensuite sur ce poste, par le calcul ordinaire des rapports.
 */
import { REPORT_DIM_LABELS, REPORT_MEASURE_DEFS, REPORT_SOURCE_DEFS, REPORT_SOURCES, reportWidgetSchema, type ReportDim, type ReportMeasure, type ReportWidget, type ReportWidgetKind } from '../../contracts/report-widget';
import { widgetTitle } from '../../portfolio/reporting';
import { settle } from '../../portfolio/settle-chart';
import { plural } from '../../domain/text';
import { cited, entries, isJson, leftOut, listOf, pairs, plain, PROPOSE_SYSTEM_COMMON, proposeText, replyObject, said, sizeFor, yes } from './common';

export const REPORT_PROPOSED_MAX = 12;
export const REPORT_NAME_MAX = 100;

const REPORT_SYSTEM =
  'Tu composes un rapport sur des projets pour l’application Project OS : une page d’encarts, chacun avec un nombre, un graphique ou un tableau. ' +
  PROPOSE_SYSTEM_COMMON +
  'Forme attendue : {"titre": "nom du rapport", "encarts": [{"titre": "…", "montre": "barres", "sur": "items", "mesures": ["count"], "par": "project", "detail": "", "avancement": ["todo", "active"], "large": "non"}], "impossible": ""}. ' +
  '« montre » vaut nombre (une seule mesure, sans « par »), barres, courbe (« par » est alors un mois) ou tableau. ' +
  '« sur », « mesures », « par » et « detail » sont des clés données dans la demande. « detail » est facultatif et demande une seule mesure. ' +
  '« avancement » ne vaut que pour items : todo (à faire), active (en cours), done (terminé), cancelled (annulé) ; vide pour tout compter. ' +
  'N’écris aucune valeur : l’application calcule. Si une partie du besoin ne peut pas se faire ainsi, dis-la en une phrase dans « impossible ».';

const VIEWS: ReadonlyMap<string, ReportWidgetKind> = new Map([['nombre', 'number'], ['barres', 'bar'], ['courbe', 'line'], ['tableau', 'table']]);
const CATEGORIES = [{ key: 'todo', label: 'à faire' }, { key: 'active', label: 'en cours' }, { key: 'done', label: 'terminé' }, { key: 'cancelled', label: 'annulé' }];
const SOURCES = REPORT_SOURCES.map((key) => ({ key, label: REPORT_SOURCE_DEFS[key].label }));
const measuresOf = (keys: readonly ReportMeasure[]) => keys.map((key) => ({ key, label: REPORT_MEASURE_DEFS[key].label }));
const dimsOf = (keys: readonly ReportDim[]) => keys.map((key) => ({ key, label: REPORT_DIM_LABELS[key] }));

export function buildReportRequest(p: { need: string; token: string; maxTokens: number }): { system: string; text: string } {
  const lines = [
    'Ce que l’on peut compter (« sur »), avec ses mesures et ses rangements (clé = nom) :',
    ...SOURCES.flatMap((s) => [`Sur ${pairs([s])}`, `  Mesures : ${pairs(measuresOf(REPORT_SOURCE_DEFS[s.key].measures))}`, `  Rangements : ${pairs(dimsOf(REPORT_SOURCE_DEFS[s.key].dims))}`]),
    `Propose ${sizeFor(p.maxTokens, 4, 6, 8)} encarts au plus.`,
  ];
  return { system: REPORT_SYSTEM, text: proposeText(lines, p.need, p.token) };
}

export interface ProposedReport {
  title: string;
  widgets: ReportWidget[];
  warnings: string[];
}

/** `null` : aucun encart lisible. */
export function readReportReply(raw: string): ProposedReport | null {
  const reply = replyObject(raw);
  if (!reply) return null;
  const warnings = leftOut(reply);
  const list = listOf(reply['encarts'], REPORT_PROPOSED_MAX);
  const widgets: ReportWidget[] = [];
  let lost = entries(reply['encarts']).slice(0, REPORT_PROPOSED_MAX).filter((x) => !isJson(x)).length;
  const changed: string[] = [];
  for (const row of list.rows) {
    const kind = VIEWS.get(plain(said(row['montre'], 40)));
    const source = cited(SOURCES, row['sur'])?.key;
    const def = source && REPORT_SOURCE_DEFS[source];
    const words = entries(row['mesures']);
    const measures = [...new Set(words.flatMap((m) => (def ? (cited(measuresOf(def.measures), m)?.key ?? []) : [])))];
    const dim = (v: unknown): ReportDim | null => (def ? (cited(dimsOf(def.dims), v)?.key ?? null) : null);
    const [group, split] = [dim(row['par']), dim(row['detail'])];
    const states = entries(row['avancement']);
    const known = states.map((c) => cited(CATEGORIES, c)?.key);
    // Sans mesure ni rangement connus, l'encart dirait autre chose que ce qui était demandé.
    if (!kind || !source || measures.length === 0 || (kind !== 'number' && group === null) || known.includes(undefined)) {
      lost += 1;
      continue;
    }
    const asked: ReportWidget = { id: `c${widgets.length + 1}`, title: said(row['titre'], 120), kind, source, measures, group, split, filters: source === 'items' && known.length > 0 ? [{ dim: 'category', keys: [...new Set(known as string[])] }] : [], wide: yes(row['large']) ?? false };
    const read = reportWidgetSchema.safeParse(settle(asked));
    if (!read.success) {
      lost += 1;
      continue;
    }
    const w = read.data;
    const isAsAsked = w.measures.length === words.length && w.group === group && w.split === split && (entries(row['par']).length > 0) === (group !== null) && (entries(row['detail']).length > 0) === (split !== null) && states.length > 0 === w.filters.length > 0;
    if (!isAsAsked) changed.push(`« ${w.title || widgetTitle(w)} »`);
    widgets.push(w);
  }
  if (widgets.length === 0) return null;
  if (list.over > 0) warnings.push(`${plural(list.over, 'encart de trop n’est pas repris', 'encarts de trop ne sont pas repris')} : une proposition en a ${REPORT_PROPOSED_MAX} au plus.`);
  if (lost > 0) warnings.push(`${plural(lost, 'encart impossible à calculer n’est pas repris', 'encarts impossibles à calculer ne sont pas repris')}.`);
  if (changed.length > 0) warnings.push(`${changed.join(', ')} : réglé au plus proche de la demande. Vérifiez ce qui est compté.`);
  return { title: said(reply['titre'], REPORT_NAME_MAX), widgets, warnings };
}
