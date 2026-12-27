/**
 * Bascule « Liste | Arbre | Galerie » d'une vue Liste (BAO-2, D-259, D-734, UC-16). La liste reste la vue par
 * défaut et est rendue **telle quelle** (`ListView`, inchangée). Choix gardé pour la session, par projet et par vue
 * (`wbs-mode.ts`) : jamais écrit, jamais envoyé. Lecture seule : l'arbre ne lit rien de plus que la liste.
 */
import { useState } from 'react';
import type { ViewDef } from '../../../../core/contracts/method';
import type { ProjectContext } from '../../types';
import { GalleryView } from '../gallery/GalleryView';
import { ListView } from '../views/ListView';
import { SWITCH_GALLERY, SWITCH_LABEL, SWITCH_LIST, SWITCH_TREE } from './wbs-messages';
import { listMode, rememberListMode, type ListMode } from './wbs-mode';
import { WbsTreeView } from './WbsTreeView';
import './wbs.css';

export function ListTreeSwitch({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  return <ListTreeSwitchFor key={`${ctx.project.id}\u0000${view.key}`} view={view} ctx={ctx} />;
}

const NAMES: Readonly<Record<ListMode, string>> = { list: SWITCH_LIST, tree: SWITCH_TREE, gallery: SWITCH_GALLERY };

export function ListTreeChoice({ name, mode, onChoose }: { name: string; mode: ListMode; onChoose(next: ListMode): void }) {
  return (
    <div className="wbs-switch" role="radiogroup" aria-label={SWITCH_LABEL} data-testid="list-tree-switch">
      {(['list', 'tree', 'gallery'] as const).map((m) => (
        <label key={m} className={`wbs-switch-option${mode === m ? ' is-checked' : ''}`}>
          <input type="radio" name={`list-mode-${name}`} checked={mode === m} onChange={() => onChoose(m)} />
          <span>{NAMES[m]}</span>
        </label>
      ))}
    </div>
  );
}

function ListTreeSwitchFor({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const [mode, setMode] = useState<ListMode>(() => listMode(ctx.project.id, view.key));
  const choose = (next: ListMode) => {
    rememberListMode(ctx.project.id, view.key, next);
    setMode(next);
  };
  return (
    <>
      <ListTreeChoice name={view.key} mode={mode} onChoose={choose} />
      {mode === 'list' ? <ListView view={view} ctx={ctx} /> : mode === 'tree' ? <WbsTreeView view={view} ctx={ctx} /> : <GalleryView view={view} ctx={ctx} />}
    </>
  );
}
