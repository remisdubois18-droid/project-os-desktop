/** Tirer un modèle d'un rapport (D-715) : ses encarts et leur place, sans les projets, programmes ni services qu'il filtre. Noyau pur. */
import type { ReportDefinition, ReportFilter } from '../contracts/api/portfolio-reports';
import { OWN_DIMS, type WorkTemplateOf } from './model';

export function reportTemplateFrom(definition: ReportDefinition): { content: WorkTemplateOf<'report'>; filtersLeft: number } {
  let filtersLeft = 0;
  const general = <F extends ReportFilter>(filters: readonly F[]): F[] => {
    const kept = filters.filter((f) => !OWN_DIMS.includes(f.dim));
    filtersLeft += filters.length - kept.length;
    return kept;
  };
  const content: WorkTemplateOf<'report'> = { kind: 'report', definition: { ...definition, filters: general(definition.filters), widgets: definition.widgets.map((w) => ({ ...w, filters: general(w.filters) })) } };
  return { content, filtersLeft };
}
