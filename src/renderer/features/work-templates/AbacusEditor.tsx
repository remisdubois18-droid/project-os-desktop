/** Éditeur d'un abaque (D-1345) : une ligne par taille, une colonne par complexité, une charge par case. */
import { useId } from 'react';
import { ABACUS_LIMITS, added, draftOf, filled, moved, readDraft, readLoad, removed, renamed, type AbacusDraft, type Axis, type WorkTemplateOf } from '../../../core/work-templates';
import { Sign } from '../../components/icons';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { TemplateFrame } from '../../components/templates/TemplateFrame';
import { useTemplateDraft } from '../../components/templates/use-template-draft';
import { Button, FormField } from '../../components/ui';
import type { WorkTemplateEditorProps } from '../types';
import '../../components/work-templates/abacus.css';

const WORDS = {
  row: { name: 'Taille', before: 'Monter', after: 'Descendre', remove: 'Retirer cette taille', last: 'Un abaque a au moins une taille.' },
  column: { name: 'Complexité', before: 'Vers la gauche', after: 'Vers la droite', remove: 'Retirer cette complexité', last: 'Un abaque a au moins une complexité.' },
} as const;

export function AbacusEditor({ template, content, onClose, onCopied, onRestored }: WorkTemplateEditorProps<WorkTemplateOf<'abacus'>>) {
  const id = useId();
  const draft = useTemplateDraft<AbacusDraft>({
    family: 'work',
    template,
    content: draftOf(content),
    ready: (d) => {
      const r = readDraft(d);
      return r.ok ? { template: { family: 'work', content: r.abacus }, clean: draftOf(r.abacus) } : { problem: r.problem };
    },
    onClose,
    onCopied,
  });
  const d = draft.content;
  const set = (next: (now: AbacusDraft) => AbacusDraft) => draft.setContent(next);
  const names = { row: d.sizes, column: d.levels };
  /** Nom lu d'une ligne ou d'une colonne, même encore vide. */
  const said = (axis: Axis, at: number) => names[axis][at]!.trim() || `${WORDS[axis].name} ${at + 1}`;

  const focusName = (axis: Axis, at: number) => requestAnimationFrame(() => document.getElementById(`${id}-${axis}-${at}`)?.focus());
  const add = (axis: Axis) => {
    set((now) => added(now, axis));
    focusName(axis, names[axis].length);
  };
  /** Le menu disparaît avec sa ligne : le curseur va au nom voisin. */
  const remove = (axis: Axis, at: number) => {
    set((now) => removed(now, axis, at));
    focusName(axis, Math.min(at, names[axis].length - 2));
  };
  const header = (axis: Axis, at: number) => {
    const w = WORDS[axis];
    const last = names[axis].length - 1;
    const entries: MenuEntry[] = [
      ...(at > 0 ? [{ key: 'before', label: w.before, onSelect: () => set((now) => moved(now, axis, at, at - 1)) }] : []),
      ...(at < last ? [{ key: 'after', label: w.after, onSelect: () => set((now) => moved(now, axis, at, at + 1)) }] : []),
      { key: 'remove', label: w.remove, separatorBefore: last > 0, onSelect: () => remove(axis, at), ...(last === 0 ? { disabled: w.last } : {}) },
    ];
    return (
      <div className="abacus-head">
        <input id={`${id}-${axis}-${at}`} aria-label={`${w.name} ${at + 1}`} value={names[axis][at]} maxLength={ABACUS_LIMITS.label} onChange={(e) => set((now) => renamed(now, axis, at, e.target.value))} />
        <MenuButton size="sm" bare floating label={<Sign kind="more" />} ariaLabel={`Actions pour ${w.name.toLowerCase()} « ${said(axis, at)} »`} entries={entries} />
      </div>
    );
  };

  return (
    <TemplateFrame family="work" draft={draft} kind="Abaque" testId="abacus-editor" onRestored={onRestored}>
      <p className="muted">Écrivez dans chaque case la charge d’un travail de cette taille et de cette complexité. Laissez vide ce qui n’arrive jamais.</p>
      <div className="abacus-unit">
        <FormField label="Unité des charges" htmlFor={`${id}-unit`} required hint="« j » pour des jours, « h » pour des heures, ou une autre unité.">
          <input id={`${id}-unit`} value={d.unit} maxLength={ABACUS_LIMITS.unit} onChange={(e) => set((now) => ({ ...now, unit: e.target.value }))} />
        </FormField>
      </div>
      <div className="abacus-scroll" role="region" aria-label="Grille des charges" tabIndex={0}>
        <table className="abacus-grid" aria-label="Charge par taille et par complexité">
          <thead>
            <tr>
              <th scope="col">Taille</th>
              {d.levels.map((_, j) => <th scope="col" key={j}>{header('column', j)}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.sizes.map((_, i) => (
              <tr key={i}>
                <th scope="row">{header('row', i)}</th>
                {d.levels.map((__, j) => (
                  <td key={j}>
                    <input
                      id={`${id}-cell-${i}-${j}`}
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={`Charge, ${said('row', i)}, ${said('column', j)}`}
                      aria-invalid={readLoad(d.cells[i]![j]!) === undefined || undefined}
                      value={d.cells[i]![j]}
                      maxLength={12}
                      onChange={(e) => set((now) => filled(now, i, j, e.target.value))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="abacus-actions">
        <Button disabled={d.sizes.length >= ABACUS_LIMITS.sizes} onClick={() => add('row')}>Ajouter une taille</Button>
        <Button disabled={d.levels.length >= ABACUS_LIMITS.levels} onClick={() => add('column')}>Ajouter une complexité</Button>
      </p>
      <FormField label="Ce que ces charges comprennent (facultatif)" htmlFor={`${id}-note`} hint="Par exemple : préparation et contrôle compris, déplacements à part. Cette phrase se lit au moment d’estimer.">
        <textarea id={`${id}-note`} rows={2} maxLength={ABACUS_LIMITS.note} value={d.note} onChange={(e) => set((now) => ({ ...now, note: e.target.value }))} />
      </FormField>
    </TemplateFrame>
  );
}
