/** Liste de choix des projets de l'espace (F2, extraite en F3 pour « Enregistrer » et « Donner un projet »). */
import type { ProjectSummary } from '../../../core/contracts/entities';
import { FormField } from '../../components/ui';

export function ProjectPicker({ id, label, projects, value, onChange, disabled }: { id: string; label: string; projects: ProjectSummary[] | undefined; value: string; onChange: (id: string) => void; disabled: boolean }) {
  return (
    <FormField label={label} htmlFor={id}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">Choisir un projet…</option>
        {(projects ?? []).map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.code ? ` (${p.code})` : ''}
          </option>
        ))}
      </select>
    </FormField>
  );
}
