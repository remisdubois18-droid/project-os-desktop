/**
 * Schéma de la méthode (D-763) : sous chaque étape, ses documents, ses réunions, ses validations et sa sortie, puis la fin du projet et ce qui
 * vaut pour toute la méthode. Avec `edit`, un clic sur une case la règle et une case de document ou de réunion se glisse vers une autre étape,
 * ou sur la validation qui la demande (au clavier : « Étape » et « Demandé pour » dans son panneau). Sans `edit`, le schéma se lit.
 * Trait plein : obligatoire ; tirets : facultatif ou libre ; le mot est toujours écrit dans la case.
 */
import { useState, type DragEvent, type ReactNode } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { itemKey, methodColumns, sameItem, type MapCard, type MapColumn, type MapItem } from '../../../core/studio/method-map';
import { rulesOf, ruleSentence } from '../../../core/studio/rule-editing';
import { Sign } from '../../components/icons';
import { InlineNameInput, RENAME_HINT, useInlineName } from '../../components/inline-name';
import { statutsSansPrefixe } from './mots-methodes';
import './studio-schema.css';

export type MapElement = { kind: 'document' | 'meeting'; id: string };

export interface MapEdit {
  selected: MapItem | null;
  /** La case porte un problème à corriger. */
  hasProblem(item: MapItem): boolean;
  onPick(item: MapItem): void;
  /** Nom changé sur la case (D-913). */
  onRename(item: MapItem, label: string): void;
  /** Ajoute un élément à la colonne (`null` : la fin du projet). */
  onAdd(kind: 'document' | 'meeting' | 'point', step: string | null): void;
  /** Élément lâché dans une colonne. */
  onMove(element: MapElement, step: string | null): void;
  /** Élément lâché sur une validation. */
  onAsk(element: MapElement, target: MapItem): void;
}

const DRAG_TYPE = 'application/x-project-os-method-element';
export const END_TITLE = 'Fin du projet';
const KIND_WORDS: Partial<Record<MapItem['kind'], string>> = { document: 'Document', meeting: 'Réunion', point: 'Validation', exit: 'Sortie de l’étape', closure: 'Clôture' };

const carries = (e: DragEvent): boolean => e.dataTransfer.types.includes(DRAG_TYPE);
function elementOf(e: DragEvent): MapElement | null {
  const [kind, id] = e.dataTransfer.getData(DRAG_TYPE).split(' ');
  return (kind === 'document' || kind === 'meeting') && id ? { kind, id } : null;
}

/** Cible d'un glisser : `drop` reçoit l'élément ; la cible la plus petite sous la souris l'emporte. */
function useDropTarget(drop: ((element: MapElement) => void) | undefined) {
  const [isOver, setOver] = useState(false);
  if (!drop) return { isOver: false, handlers: {} };
  return {
    isOver,
    handlers: {
      onDragOver: (e: DragEvent) => {
        if (!carries(e)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        if (!carries(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        const element = elementOf(e);
        if (element) drop(element);
      },
    },
  };
}

function Card({ card, edit, lit, onLight }: { card: MapCard; edit?: MapEdit | undefined; lit: boolean; onLight: (point: string | undefined) => void }) {
  const { item } = card;
  const element = item.kind === 'document' || item.kind === 'meeting' ? item : null;
  const { isOver, handlers } = useDropTarget(edit && !element ? (dropped) => edit.onAsk(dropped, item) : undefined);
  const wrong = edit?.hasProblem(item) === true;
  const names = useInlineName();
  const named = element !== null || item.kind === 'point';
  const body = (
    <>
      <span className="studio-map-name">
        {wrong && <Sign kind="warning" />}
        <span className="sr-only">{KIND_WORDS[item.kind]} : </span>
        {card.label || '(sans nom)'}
      </span>
      <span className="studio-map-note">
        {wrong && <span className="sr-only">à corriger, </span>}
        {card.notes.join(' · ')}
      </span>
    </>
  );
  const look = { className: 'studio-map-card', 'data-map': item.kind, 'data-firm': card.firm || undefined, 'data-lit': lit || undefined, onMouseEnter: () => onLight(card.asks), onMouseLeave: () => onLight(undefined) };
  if (!edit) return <div {...look}>{body}</div>;
  if (names.editing !== null)
    return (
      <div {...look}>
        <InlineNameInput value={card.label} label={`Nouveau nom : ${KIND_WORDS[item.kind]} « ${card.label} »`} onRename={(label) => edit.onRename(item, label)} onDone={names.stop} />
      </div>
    );
  return (
    <button
      type="button"
      {...look}
      {...handlers}
      data-over={isOver || undefined}
      data-wrong={wrong || undefined}
      aria-current={sameItem(edit.selected, item) ? 'true' : undefined}
      {...(named && { title: RENAME_HINT, ...names.openers('name') })}
      onClick={() => edit.onPick(item)}
      {...(element && {
        draggable: true,
        onDragStart: (e: DragEvent) => {
          // La case peut partir dans une autre colonne sans que la souris la « quitte ».
          onLight(undefined);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData(DRAG_TYPE, `${element.kind} ${element.id}`);
        },
      })}
    >
      {body}
    </button>
  );
}

function Lane({ title, empty, add, children }: { title: string; empty: boolean; add?: { label: string; name: string; onClick: () => void } | undefined; children: ReactNode }) {
  return (
    <div className="studio-map-lane" role="group" aria-label={title} data-empty={empty || undefined}>
      <span className="studio-map-lane-title" aria-hidden="true">
        {title}
      </span>
      {children}
      {add && (
        <button type="button" className="studio-map-add" aria-label={add.name} onClick={add.onClick}>
          + {add.label}
        </button>
      )}
    </div>
  );
}

/** Cases d'une colonne : quatre bandes, à la même hauteur d'une étape à l'autre. */
export function ColumnCards({ column, name, edit }: { column: MapColumn; /** Nom de l'étape, pour les noms lus des boutons. */ name: string; edit?: MapEdit | undefined }) {
  const [hovered, setHovered] = useState<string>();
  const { isOver, handlers } = useDropTarget(edit ? (element) => edit.onMove(element, column.key) : undefined);
  const all = [...column.documents, ...column.meetings, ...column.points, column.gate];
  const chosen = edit ? all.find((c) => sameItem(c.item, edit.selected))?.asks : undefined;
  const cards = (list: MapCard[]) =>
    list.map((c) => <Card key={itemKey(c.item)} card={c} edit={edit} lit={c.asks !== undefined && (c.asks === hovered || c.asks === chosen)} onLight={setHovered} />);
  const add = (kind: 'document' | 'meeting' | 'point', label: string, one: string) => edit && { label, name: `${one} dans « ${name} »`, onClick: () => edit.onAdd(kind, column.key) };
  return (
    <div className="studio-map-cards" {...handlers} data-over={isOver || undefined}>
      <Lane title="Documents" empty={column.documents.length === 0} add={add('document', 'Document', 'Nouveau document')}>
        {cards(column.documents)}
      </Lane>
      <Lane title="Réunions" empty={column.meetings.length === 0} add={add('meeting', 'Réunion', 'Nouvelle réunion')}>
        {cards(column.meetings)}
      </Lane>
      <Lane title="Validations" empty={column.points.length === 0} add={column.key === null ? undefined : add('point', 'Validation', 'Nouvelle validation')}>
        {cards(column.points)}
      </Lane>
      <Lane title={column.key === null ? 'Clôture' : 'Sortie'} empty={false}>
        {cards([column.gate])}
        {column.others.map((text, i) => (
          <p key={i} className="studio-map-others">
            {text}
          </p>
        ))}
      </Lane>
    </div>
  );
}

/** Colonne « Fin du projet », après la dernière étape. */
export function EndColumn({ column, edit }: { column: MapColumn; edit?: MapEdit | undefined }) {
  const item: MapItem = { kind: 'end' };
  return (
    <div className="studio-map-end" role="group" aria-label={END_TITLE}>
      {edit ? (
        <button type="button" className="studio-map-end-title" aria-current={sameItem(edit.selected, item) ? 'true' : undefined} onClick={() => edit.onPick(item)}>
          {END_TITLE}
        </button>
      ) : (
        <span className="studio-map-end-title">{END_TITLE}</span>
      )}
      <ColumnCards column={column} name={END_TITLE} edit={edit} />
    </div>
  );
}

/** Ce qui vaut pour toute la méthode : statuts, règles « Si… alors… », rôles de projet. */
export function MethodWide({ def, edit }: { def: MethodDefinition; edit: MapEdit }) {
  const rules = rulesOf(def);
  const roles = def.projectRoles ?? [];
  const tile = (item: MapItem, title: string, text: ReactNode, key?: number) => (
    <button key={key} type="button" className="studio-map-tile" aria-current={sameItem(edit.selected, item) ? 'true' : undefined} onClick={() => edit.onPick(item)}>
      <span className="studio-map-name">{title}</span>
      <span className="studio-map-note">{text}</span>
    </button>
  );
  return (
    <section className="studio-map-wide" aria-labelledby="studio-map-wide-title">
      <h2 id="studio-map-wide-title">Dans toute la méthode</h2>
      <div className="studio-map-tiles">
        {def.workflows.map((w, index) => {
          const users = def.objectTypes.filter((t) => t.workflow === w.key).map((t) => t.pluralLabel);
          return tile(
            { kind: 'workflow', index },
            `Statuts : ${statutsSansPrefixe(w.label)}`,
            <>
              {w.states.map((s) => s.label).join(' → ')}
              {users.length > 0 && <span className="studio-map-users">{users.join(', ')}</span>}
            </>,
            index,
          );
        })}
        {def.workflows.length === 0 && tile({ kind: 'workflow', index: 0 }, 'Statuts', 'Aucun statut : ajoutez le parcours de vos éléments.')}
        {tile({ kind: 'rules' }, 'Règles « Si… alors… »', rules.length === 0 ? 'Aucune : rien ne change selon le projet.' : rules.map((r) => <span key={r.id} className="studio-map-line">{ruleSentence(def, r).inClear}</span>))}
        {tile({ kind: 'roles' }, 'Rôles de projet', roles.length === 0 ? 'Aucun : ajoutez qui décide et qui valide.' : roles.map((r) => r.label).join(', '))}
      </div>
    </section>
  );
}

/** Le schéma en lecture, pour consulter une version de la méthode. */
export function MethodMapReading({ def }: { def: MethodDefinition }) {
  const columns = methodColumns(def);
  return (
    <div className="studio-frise">
      <ol className="studio-frise-list studio-map-list" aria-label="Schéma de la méthode">
        {def.phases.map((p, i) => (
          <li key={p.key} className="studio-frise-step">
            <span className="studio-frise-button">
              {p.color && <span className="studio-swatch step-swatch" aria-hidden={true} style={{ background: p.color }} />}
              {i + 1}. {p.label}
            </span>
            <ColumnCards column={columns[i]!} name={p.label} />
          </li>
        ))}
        <li className="studio-map-last">
          <EndColumn column={columns.at(-1)!} />
        </li>
      </ol>
    </div>
  );
}
