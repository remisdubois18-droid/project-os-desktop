/** Bouton « Couleurs… », légende et fenêtre des couleurs selon une condition (D-1092). */
import { useRef, useState } from 'react';
import { filledRules } from '../../../../core/domain/filter-rules';
import { LABEL_COLORS, labelColorName, type LabelColorKey } from '../../../../core/domain/labels';
import { COLOR_RULES_MAX, type ColorRule } from '../../../../core/ui/layout';
import { FilterRulesEditor } from '../../../components/FilterRulesEditor';
import { useRowSort } from '../../../components/sort/use-sort-drag';
import { toApiError } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { plural } from '../../../components/text';
import { Button, Modal } from '../../../components/ui';
import { KanbanColorChoice } from '../views/KanbanColorChoice';
import type { ItemColors } from './use-color-rules';
import './item-colors.css';

export function ItemColorsButton({ colors }: { colors: ItemColors }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" aria-haspopup="dialog" data-testid="item-colors-open" disabled={!colors.ready} onClick={() => setOpen(true)}>
        Couleurs…
      </Button>
      {open && <ItemColorsDialog colors={colors} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Ce que chaque couleur veut dire : la couleur n'est jamais seule à le dire. */
export function ItemColorsLegend({ colors }: { colors: ItemColors }) {
  if (colors.legend.length === 0) return null;
  return (
    <ul className="item-colors-legend" aria-label="Couleurs de cette vue" data-testid="item-colors-legend">
      {colors.legend.map((r, i) => (
        <li key={i} data-item-color={r.color}>
          <span className="item-colors-swatch" aria-hidden="true" />
          <span className="sr-only">{labelColorName(r.color)} : </span>
          {r.words}
        </li>
      ))}
    </ul>
  );
}

interface Draft extends Omit<ColorRule, 'rules'> {
  id: number;
  rules: ColorRule['rules'] | null;
}
const NO_RULES: ColorRule['rules'] = { match: 'all', groups: [] };
const rulesOf = (drafts: readonly Draft[]): ColorRule[] => drafts.map(({ color, rules }) => ({ color, rules: rules ?? NO_RULES }));

function ItemColorsDialog({ colors, onClose }: { colors: ItemColors; onClose: () => void }) {
  const toast = useToast();
  const next = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const changed = useRef(false);
  const [drafts, setDrafts] = useState<Draft[]>(() => colors.rules.map((r) => ({ ...r, id: next.current++ })));
  const change = (to: Draft[]) => {
    changed.current = true;
    setDrafts(to);
    colors.show(rulesOf(to));
  };
  const set = (id: number, patch: Partial<Draft>) => change(drafts.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const sort = useRowSort({ items: drafts, keyOf: (d) => String(d.id), labelOf: (d) => labelColorName(d.color), onOrder: change });
  const add = () => {
    const used = new Set(drafts.map((d) => d.color));
    const color: LabelColorKey = LABEL_COLORS.find((c) => c.key !== 'gris' && !used.has(c.key))?.key ?? 'gris';
    const id = next.current++;
    change([...drafts, { id, color, rules: null }]);
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-color-rule="${id}"] [data-add-first]`)?.focus());
  };
  const close = () => {
    // Fermer sans rien changer n'écrit rien : une autre fenêtre a pu régler ces couleurs entre-temps.
    if (changed.current) colors.save(rulesOf(drafts)).catch((e: unknown) => toast.error('Les couleurs n’ont pas été gardées', [toApiError(e).message]));
    onClose();
  };
  return (
    <Modal
      title="Couleurs selon une condition"
      onClose={close}
      footer={
        <Button variant="primary" onClick={close}>
          Fermer
        </Button>
      }
    >
      <p className="small muted">
        Vos couleurs valent pour vous, {colors.where ?? 'dans la liste, le Kanban, le Planning et le Calendrier de ce projet'}. Si plusieurs conditions sont remplies, la première donne sa couleur.
        {!colors.keeps && ' Elles ne seront pas gardées après la fermeture de l’application.'}
      </p>
      <div ref={list}>
      <ol className="color-rules" {...sort.listProps}>
        {drafts.map((d, i) => {
          const name = labelColorName(d.color);
          return (
            <li key={d.id} className="color-rule" data-color-rule={d.id} {...sort.rowProps(i)}>
              <div className="color-rule-head" data-item-color={d.color}>
                {sort.grip(i)}
                <span className="item-colors-swatch" aria-hidden="true" />
                <strong>{name}</strong>
                <Button size="sm" variant="ghost" aria-label={`Retirer la couleur ${name}`} onClick={() => change(drafts.filter((x) => x.id !== d.id))}>
                  Retirer
                </Button>
              </div>
              <KanbanColorChoice name={`color-rule-${d.id}`} value={d.color} onChange={(color) => color && set(d.id, { color })} />
              <FilterRulesEditor legend="Quand" fields={colors.info.fields} value={d.rules} currentName={colors.info.currentName} onChange={(rules) => set(d.id, { rules })} />
              {filledRules(d.rules) === null && <p className="small muted">Ajoutez une condition : sans elle, cette couleur ne sera pas gardée.</p>}
            </li>
          );
        })}
      </ol>
      </div>
      {drafts.length < COLOR_RULES_MAX && <Button onClick={add}>Ajouter une couleur</Button>}
      <p className="small muted" role="status">
        {drafts.length === 0 ? 'Aucune couleur pour l’instant.' : plural(colors.count, 'élément prend une couleur, filtre non compris.', 'éléments prennent une couleur, filtre non compris.', 'Aucun élément ne prend de couleur.')}
      </p>
      {sort.layer}
    </Modal>
  );
}
