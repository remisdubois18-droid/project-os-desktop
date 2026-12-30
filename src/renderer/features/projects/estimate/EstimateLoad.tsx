/**
 * « Estimer avec un abaque… », sous la charge d'un élément (D-1346). Paraît sur le champ que la méthode compte comme charge, dès que l'Espace de
 * travail a un abaque. La fenêtre est rendue par la fiche, hors de son formulaire.
 */
import type { FieldDef, MethodDefinition } from '../../../../core/contracts/method';
import type { WorkTemplate } from '../../../../core/contracts/api/worktemplates';
import { resolveFinanceConfig } from '../../../../core/finance/config';
import { useWorkTemplates } from '../../../components/work-templates/use-work-templates';
import '../../../components/work-templates/abacus.css';

/** Unité du champ de charge ; `null` : ce champ n'est pas la charge, ou il se calcule. */
export function loadUnitOf(def: MethodDefinition, typeKey: string, field: FieldDef): string | null {
  if (field.type !== 'number' || field.formula) return null;
  const workload = resolveFinanceConfig(def).config?.workload;
  return workload?.types.some((t) => t.typeKey === typeKey && t.loadField === field.key) ? workload.unit : null;
}

export function EstimateLoad({ onOpen }: { onOpen: (abaci: readonly WorkTemplate[]) => void }) {
  const abaci = useWorkTemplates('abacus').data ?? [];
  if (abaci.length === 0) return null;
  return (
    <p className="estimate-link small">
      <button type="button" className="link-button" onClick={() => onOpen(abaci)}>Estimer avec un abaque…</button>
    </p>
  );
}
