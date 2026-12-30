/**
 * « Analyser » (D-1290) : les quatre contrôles du planning, à la même place dans la Frise, le Gantt, le Réseau et l'Équipe. Ils étaient dans le menu
 * « … » du Gantt, sans rien qui les annonce.
 */
import type { MethodDefinition } from '../../../../core/contracts/method';
import { resolveFinanceConfig } from '../../../../core/finance/config';
import { MenuButton } from '../../../components/Menu';
import { ANALYSE, ANALYSE_CHANCE, ANALYSE_CHECK, ANALYSE_LOAD, ANALYSE_LOAD_HIDE, ANALYSE_LOAD_NONE, ANALYSE_TREND } from './gantt-messages';

export type Analysis = 'check' | 'chance' | 'trend' | 'load';

/** La méthode suit-elle une charge ? Même lecture que la charge elle-même (`finance.workload`). */
export const followsLoad = (def: MethodDefinition): boolean => !!resolveFinanceConfig(def).config?.workload;

/** `load` : la charge est-elle montrée ? `null` : elle ne se lit pas ici (copie). `trend` : absent d'une variante, qui n'a pas de passé. */
export function PlanAnalyse({ def, load, trend, onChoose }: { def: MethodDefinition; load: boolean | null; trend: boolean; onChoose: (what: Analysis) => void }) {
  return (
    <MenuButton
      size="sm"
      floating
      label={ANALYSE}
      testId="plan-analyse"
      entries={[
        { key: 'check', label: ANALYSE_CHECK, testId: 'gantt-check', onSelect: () => onChoose('check') },
        ...(load === null ? [] : [{ key: 'load', label: load ? ANALYSE_LOAD_HIDE : ANALYSE_LOAD, testId: 'gantt-load', ...(followsLoad(def) ? {} : { disabled: ANALYSE_LOAD_NONE }), onSelect: () => onChoose('load') }]),
        { key: 'chance', label: ANALYSE_CHANCE, testId: 'gantt-chance', onSelect: () => onChoose('chance') },
        ...(trend ? [{ key: 'trend', label: ANALYSE_TREND, testId: 'gantt-trend', onSelect: () => onChoose('trend') }] : []),
      ]}
    />
  );
}
