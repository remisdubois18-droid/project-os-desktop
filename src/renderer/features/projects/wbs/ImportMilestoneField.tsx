/**
 * Choix « Type des jalons » de l'assistant d'import (D-1236 ; UC-06, UC-16) : seulement quand le planning contient des jalons. À la première
 * lecture, le type « jalon » de la méthode est posé (nouvel aperçu, rien n'est écrit) ; « Comme les autres tâches » les reprend en tâches d'un jour.
 */
import { useEffect, useRef } from 'react';
import type { ImportPreview, ImportSettings } from '../../../../core/contracts/api/imports';
import { FormField } from '../../../components/ui';
import { offersHierarchy } from './ImportHierarchyField';

export const MILESTONE_AS_TASK = 'Comme les autres tâches';

type Milestones = NonNullable<ImportPreview['milestones']>;

/** Ce que l'import fera des jalons du fichier. */
export function milestonesText(m: Milestones): string {
  const many = m.count > 1;
  const label = m.types.find((t) => t.key === m.typeKey)?.label;
  if (label) return `${m.count} ${many ? 'jalons' : 'jalon'} dans le fichier, ${many ? 'créés' : 'créé'} en « ${label} », sur une seule date.`;
  return `${m.count} ${many ? 'jalons seront repris comme des tâches' : 'jalon sera repris comme une tâche'} d’un jour : la fin du planning peut reculer.`;
}

export function ImportMilestoneField({ preview, settings, onChange }: { preview: ImportPreview; settings: ImportSettings; onChange: (s: ImportSettings) => void }) {
  const m = preview.milestones;
  const chosen = settings.milestoneTypeKey;
  // Rien de choisi, ou un type que cette méthode n'a pas (projet changé entre-temps).
  const unset = m !== undefined && (chosen === undefined || (chosen !== '' && !m.types.some((t) => t.key === chosen)));
  const latest = useRef({ settings, onChange });
  latest.current = { settings, onChange };
  const offered = offersHierarchy(preview.source);
  useEffect(() => {
    const { settings, onChange } = latest.current;
    if (!m || !unset || !offered) return;
    // Rendu après les trois cases, à partir des mêmes réglages : cet effet pose aussi leurs valeurs par défaut, sinon il les effacerait.
    onChange({
      ...settings,
      ...(settings.keepHierarchy === undefined ? { keepHierarchy: true } : {}),
      ...(settings.keepProgress === undefined ? { keepProgress: true } : {}),
      ...(settings.keepLinks === undefined ? { keepLinks: true } : {}),
      milestoneTypeKey: m.proposed,
    });
  }, [m, unset, offered]);
  if (!m || !offered) return null;
  return (
    <FormField label="Type des jalons" htmlFor="imports-milestones" hint={milestonesText(m)}>
      <select id="imports-milestones" data-testid="imports-milestones" value={m.typeKey} onChange={(e) => onChange({ ...settings, milestoneTypeKey: e.target.value })}>
        {m.types.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
        <option value="">{MILESTONE_AS_TASK}</option>
      </select>
    </FormField>
  );
}
