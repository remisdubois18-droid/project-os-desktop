/**
 * Carte du tableau Kanban (D2a, extraite de `KanbanView.tsx`) : la même action que celle de la Liste, du Planning et du
 * Calendrier. Balisage et accroches de D1A et D1B (`.kanban-card`, `data-item-ref`, `data-item-id`, `data-drop`,
 * `.kanban-card-open`, `.kanban-card-step`, `.kanban-card-meta`). K-LIBRE : l'étape d'une carte à étapes se lit en texte seul,
 * liée à la carte, pour que la colonne ne soit pas prise pour l'étape ; jamais un bouton, un menu ou une dérogation (D-66).
 * Les gestes (glisser, clavier, ouverture) viennent du tableau : la carte ne décide de rien.
 */
import { useId, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { Item, ModuleCell } from '../../../../core/contracts/entities';
import type { LabelColorKey, LabelRecord } from '../../../../core/domain/labels';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { HIDDEN_BY_DEFAULT, type CardDetail } from '../../../../core/domain/board-display';
import { isRollupColumn, rollupColumn } from '../../../../core/domain/rollups';
import { displayValue } from '../../../../core/domain/fields';
import { findType } from '../../../../core/domain/method-model';
import { viewCellText } from '../../../../core/domain/view-table';
import { formatDateFr } from '../../../../core/domain/dates';
import { lateShort, lateText } from '../../../../core/domain/late-days';
import { nearDay } from '../../../components/dates';
import { Sign } from '../../../components/icons';
import { useLateCount } from '../../../components/late-days';
import { OverdueTag } from '../../../components/overdue';
import { plural } from '../../../components/text';
import { roleOf } from './common';
import { KanbanArchiveButton } from './KanbanArchivePanel';
import { KanbanCardChecklist } from './KanbanCardChecklist';
import { KanbanCardCover, type CardCover } from './KanbanCardCover';
import { KanbanCardMenu, type CardMenuKey } from './KanbanCardMenu';
import { KanbanCardBadges } from './KanbanCardBadges';
import { KanbanCardChoice } from './KanbanCardChoice';
import { KanbanCardPerson } from './KanbanCardPerson';
import { DoneMark, KanbanDoneBox, type DoneBoxHandlers } from './KanbanDoneBox';
import { KanbanLabelChips, KanbanLabelsButton } from './KanbanLabelChips';
import { ModuleCellView } from './module-columns';
import { stepMention } from './use-board-state';
import type { CardCount } from './use-card-counts';
import { DATE_PASSED } from './kanban-dates-messages';
import '../state-advice.css';
import { dueShown } from '../../../../core/domain/work-due';

export interface KanbanCardProps {
  item: Item;
  def: MethodDefinition;
  stateLabels: Readonly<Record<string, string>>;
  dragging: boolean;
  overdue: boolean;
  /** Statut qui bloque (Frise) : son nom, et depuis combien de jours si on le sait. */
  blocked?: { label: string; days: number | null } | undefined;
  /** Jour du poste : jours de retard, et année écrite seulement si elle diffère. */
  today: string;
  /** Échéance dépassée d'une carte sans étapes (TL1) : une indication du tableau, absente d'une carte cochée « Terminé ». */
  datePassed?: boolean | undefined;
  /** Trait d'insertion porté par cette carte : avant elle, ou après la dernière. */
  dropSpot: 'before' | 'after' | undefined;
  readOnly: boolean;
  /** Colonnes calculées par un module pour les types de la vue, et leurs valeurs par carte. */
  computedKeys: readonly string[];
  computed: Record<string, Record<string, ModuleCell>> | undefined;
  onOpen: () => void;
  /** Ctrl + clic (Cmd sur Mac) : choisit la carte au lieu de l'ouvrir. */
  onPick?: (() => void) | undefined;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  /** Étiquettes de la carte (D2a) et ouverture de la fenêtre « Étiquettes » : absent en lecture seule. */
  labels?: readonly LabelRecord[];
  onLabels?: (() => void) | undefined;
  /** Change le responsable ; absent : lecture seule, ou type sans responsable. */
  onAssign?: ((name: string | null) => void) | undefined;
  /** Compteurs de la carte (D2B) : commentaires ; absent ou à zéro, rien n'est affiché. */
  counts?: CardCount | undefined;
  /**
   * Case « Terminé » (D3), un simple repère du tableau : absent quand la carte n'en porte pas (type à étapes, type hors tableau).
   * `box: null` : lecture seule, le mot sans la case.
   */
  done?: { isDone: boolean; doneAt: string | null; box: DoneBoxHandlers | null } | undefined;
  /** Archiver (T4a) : le bouton « Archiver », après « Étiquettes » dans l'ordre de tabulation ; absent en lecture seule. */
  archive?: { busy: boolean; onArchive: () => void } | undefined;
  /** Mode « Choisir des cartes » (T5a) : la case de choix, juste après le bouton d'ouverture ; le glisser est désactivé tant que le mode est ouvert. */
  choice?: { checked: boolean; onChange: () => void } | undefined;
  /** Menu « … » de la carte, et du clic droit (D-554). */
  /** `buttonOnly` : le clic droit est laissé au menu de la page (« Toutes les tâches », D-1389). */
  menu?: { keys: readonly CardMenuKey[]; onSelect: (key: CardMenuKey) => void; buttonOnly?: boolean } | undefined;
  /** Ce que l'affichage du tableau cache ou ajoute (D-551) ; absent : la carte de départ. */
  hidden?: readonly CardDetail[];
  extraFields?: readonly string[];
  compact?: boolean;
  cover?: CardCover | undefined;
  since?: number | undefined;
  /** Couleur donnée par une condition (D-1092) ; la légende du tableau dit laquelle. */
  color?: LabelColorKey | undefined;
  /** Durée conseillée, quand la carte l'a dépassée (D-632). */
  advised?: number | undefined;
  /** Tableau qui réunit plusieurs projets (D-614) : code du projet, et son nom entier. */
  project?: { code: string; name: string } | undefined;
}

export function KanbanCard({ color, item: i, def, stateLabels, dragging, overdue, blocked, today, datePassed, dropSpot, readOnly, computedKeys, computed, onOpen, onPick, onDragStart, onDragEnd, onKeyDown, labels = [], onLabels, onAssign, counts, done, archive, choice, menu, hidden = HIDDEN_BY_DEFAULT, extraFields = [], compact = false, cover, since, advised, project }: KanbanCardProps) {
  const type = findType(def, i.typeKey);
  const assignee = roleOf(def, i, 'assignee');
  const due = dueShown(def, i);
  const countLate = useLateCount();
  // Une carte est étroite : « 12 j de retard » pour l'œil, la phrase entière au survol (D-647).
  const late = due && overdue && !blocked ? countLate(due, today, assignee ? String(assignee) : null, i.projectId) : null;
  const lateWords = late && (late.days > 0 ? `${lateShort(late).days} ${lateShort(late).word}` : lateText(late));
  const priorityField = type?.roles?.priority ? type.fields.find((f) => f.key === type.roles?.priority) : undefined;
  const priority = priorityField ? i.fields[priorityField.key] : undefined;
  const descriptionKey = type?.roles?.description;
  const hasDescription = descriptionKey !== undefined && typeof i.fields[descriptionKey] === 'string' && (i.fields[descriptionKey] as string).trim() !== '';
  const step = stepMention(i, stateLabels);
  const show = (detail: CardDetail) => !hidden.includes(detail);
  const extras = extraFields.flatMap((key) => {
    const total = type?.rollups?.find((r) => rollupColumn(r.key) === key);
    const cell = total && computed?.[key]?.[i.id];
    if (total) return cell?.text ? [{ key, label: total.label, text: cell.text }] : [];
    const field = type?.fields.find((f) => f.key === key);
    const text = field ? viewCellText(def, i, key, null) : '';
    return field && text !== '' ? [{ key, label: field.label, text }] : [];
  });
  // Sous plusieurs étiquettes, une même carte est dessinée plusieurs fois : ses identifiants ne viennent pas du sien.
  const stepId = useId();
  const [blockedId, dueId, lateId, priorityId] = ['bloque', 'echeance', 'retard', 'priorite'].map((part) => `${stepId}-${part}`);
  // Dit après le titre, dans l'ordre où l'œil le cherche (D-1316) : statut, blocage, échéance, retard, priorité.
  const said = [step && stepId, blocked && blockedId, due && show('due') && dueId, overdue && lateId, priority && show('priority') && priorityId].filter(Boolean).join(' ');
  const casesId = useId();
  const [casesOpen, setCasesOpen] = useState(false);
  const activate = (e: MouseEvent<HTMLElement>) => {
    if (choice && !(e.currentTarget instanceof HTMLButtonElement)) choice.onChange();
    else if (onPick && !choice && (e.ctrlKey || e.metaKey)) onPick();
    else onOpen();
  };
  return (
    <li
      className={`kanban-card ${dragging ? 'dragging' : ''}${overdue ? ' is-overdue' : ''}${blocked ? ' is-blocked' : ''}${dropSpot ? ` drop-${dropSpot}` : ''}${compact ? ' is-compact' : ''}${choice ? ` choosing${choice.checked ? ' is-chosen' : ''}` : ''}`}
      data-drop={dropSpot}
      draggable={!readOnly && !choice}
      data-item-ref={i.ref}
      data-item-id={i.id}
      data-item-color={color}
      {...(done?.isDone ? { 'data-done': 'true' } : {})}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => {
        const button = menu && !menu.buttonOnly && !choice ? e.currentTarget.querySelector<HTMLButtonElement>('[data-testid="kanban-card-menu"]') : null;
        // Dans un champ, le clic droit garde le menu du système (coller, corriger).
        if (!button || (e.target as HTMLElement).closest('input, textarea, [role="menu"]')) return;
        e.preventDefault();
        if (button.getAttribute('aria-expanded') !== 'true') button.click();
      }}
      onClick={(e) => {
        // D-514 (Frise) : un clic n'importe où sur la carte l'ouvre. Son bouton prend d'abord le focus : la fiche le lui rend en se
        // fermant, et Alt + flèches la déplace ensuite au clavier (D-376).
        // Une commande de la carte (titre, case, étiquettes…) garde son geste ; la colonne autour ne compte pas.
        const hit = (e.target as HTMLElement).closest('button, a, input, select, textarea, label, summary, [tabindex], [role="menu"]');
        if (hit && e.currentTarget.contains(hit)) return;
        e.currentTarget.querySelector<HTMLButtonElement>('.kanban-card-open')?.focus();
        activate(e);
      }}
    >
      {cover && show('cover') && <KanbanCardCover cover={cover} />}
      {done && (done.box || done.isDone) && (
        <div className="kanban-card-done">
          {done.box && <KanbanDoneBox itemRef={i.ref} title={i.title} done={done.isDone} busy={done.box.busy} onChange={done.box.onChange} onFocus={done.box.onFocus} onBlur={done.box.onBlur} />}
          {done.isDone && <DoneMark doneAt={done.doneAt} />}
          {done.box?.error && <p className="kanban-done-error small">{done.box.error}</p>}
        </div>
      )}
      {blocked && (
        <p className="kanban-card-blocked" id={blockedId}>
          <Sign kind="blocked" />
          {blocked.label}
          {blocked.days !== null && (blocked.days === 0 ? ' aujourd’hui' : ` depuis ${plural(blocked.days, 'jour', 'jours')}`)}
        </p>
      )}
      {show('labels') && <KanbanLabelChips labels={labels} />}
      {project && (
        <span className="project-code" title={project.name} aria-hidden="true">
          {project.code}
        </span>
      )}
      <button type="button" className="kanban-card-open" onClick={activate} {...(said ? { 'aria-describedby': said } : {})}>
        <span className={show('ref') ? 'ref' : 'ref sr-only'}>{i.ref}</span>{' '}
        <span className="kanban-card-title">{i.title}</span>
      </button>
      {extras.length > 0 && (
        <dl className="kanban-card-fields small" data-testid="kanban-card-fields">
          {extras.map((f) => (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd>{f.text}</dd>
            </div>
          ))}
        </dl>
      )}
      {choice && <KanbanCardChoice itemRef={i.ref} title={i.title} checked={choice.checked} onChange={choice.onChange} />}
      <div className="kanban-card-meta small muted">
        {step && (
          <span id={stepId} className="kanban-card-step" data-testid="kanban-card-step">
            {step}
          </span>
        )}
        {/* Une seule pastille pour la date : le retard en jours, sinon le jour. La date entière et « En retard » sont lus. */}
        {show('type') && type ? <span className="kanban-card-type">{type.label}</span> : null}
        {due && show('due') ? (
          <span id={dueId} className={`kanban-card-due${late ? ' is-late' : ''}`} title={`Échéance ${formatDateFr(due)}${late && late.days > 0 ? `, ${lateText(late)}` : ''}`}>
            <Sign kind="late" />
            <span aria-hidden="true">{lateWords ?? nearDay(due, today)}</span>
            <span className="sr-only">Échéance {formatDateFr(due)}</span>
          </span>
        ) : null}
        {overdue ? (
          <span className="sr-only" id={lateId}>
            <OverdueTag compact />
          </span>
        ) : null}
        {datePassed ? (
          <span className="badge badge-late" data-date-passed="true">
            {DATE_PASSED}
          </span>
        ) : null}
        {since !== undefined ? (
          <span className={advised ? 'kanban-card-since is-long' : 'kanban-card-since'}>
            {advised && <Sign kind="warning" />} {since === 0 ? 'Arrivée aujourd’hui' : `Ici depuis ${plural(since, 'jour', 'jours')}`}
            {advised && `, ${advised} ${advised > 1 ? 'conseillés' : 'conseillé'}`}
          </span>
        ) : null}
        {priority && show('priority') ? (
          <span id={priorityId} className={`prio prio-${String(priority)}`}>
            <span className="sr-only">Priorité </span>
            {displayValue(priorityField, priority)}
          </span>
        ) : null}
        {computedKeys.filter((key) => !isRollupColumn(key)).map((key) => (
          <ModuleCellView key={key} cell={computed?.[key]?.[i.id]} column={key} />
        ))}
        <KanbanCardBadges itemRef={i.ref} counts={counts} hasDescription={hasDescription} hideLate={done?.isDone === true} checklist={show('checklist')} others={show('counts')} cases={choice ? undefined : { open: casesOpen, controls: casesId, onToggle: () => setCasesOpen((o) => !o) }} />
        {show('person') && <KanbanCardPerson itemRef={i.ref} name={assignee ? String(assignee) : null} onChoose={type?.roles?.assignee ? onAssign : undefined} />}
      </div>
      {casesOpen && show('checklist') && !choice && <KanbanCardChecklist id={casesId} itemId={i.id} itemRef={i.ref} readOnly={readOnly} />}
      {(onLabels || archive || menu) && (
        <div className="kanban-card-actions">
          {onLabels && <KanbanLabelsButton itemRef={i.ref} hasLabels={labels.length > 0} onClick={onLabels} />}
          {archive && <KanbanArchiveButton itemRef={i.ref} title={i.title} busy={archive.busy} onClick={archive.onArchive} />}
          {menu && <KanbanCardMenu itemRef={i.ref} keys={menu.keys} onSelect={menu.onSelect} />}
        </div>
      )}
    </li>
  );
}
