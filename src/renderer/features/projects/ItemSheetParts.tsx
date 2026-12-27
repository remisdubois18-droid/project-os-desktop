/** Parties de la fiche d'un élément (Frise, D-514) : titre en grand, ce qui bloque, étiquettes. */
import { useState, type KeyboardEvent } from 'react';
import type { LabelState } from '../../../core/contracts/api/labels';
import type { HistoryEvent, Item, ProjectTeamRights } from '../../../core/contracts/entities';
import { dayNumber, toIsoDate } from '../../../core/domain/dates';
import type { WorkflowStateDef } from '../../../core/contracts/method';
import { advisedDays, stayText, staysTooLong } from '../../../core/domain/state-stay';
import { labelsOfItem } from '../../../core/domain/labels';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { shortDay } from '../../components/dates';
import { Sign } from '../../components/icons';
import { plural } from '../../components/text';
import { useLateCount } from '../../components/late-days';
import { lateText } from '../../../core/domain/late-days';
import { KanbanLabelChips } from './views/KanbanLabelChips';
import { KanbanLabelsDialog } from './views/KanbanLabelsDialog';
import { blockedReason } from './views/use-blocked-since';
import './state-advice.css';

export { blockedReason };

/** Titre : un champ qui revient à la ligne quand le texte est long. Entrée enregistre (ou crée) ; un retour à la ligne collé devient une espace. */
export function ItemTitleField({ value, onChange, onEnter, ...rest }: { id: string; value: string; onChange: (value: string) => void; onEnter: () => void; disabled: boolean; 'aria-labelledby'?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    onEnter();
  };
  return <textarea {...rest} className="item-title-field" form="item-form" rows={1} value={value} onChange={(e) => onChange(e.target.value.replace(/\s*[\r\n]+\s*/g, ' '))} onKeyDown={onKeyDown} maxLength={500} required data-autofocus />;
}

/** `events` absent (historique non lu) ou passage introuvable : le motif n'est pas connu, rien n'est affirmé. */
export function ItemBlockedBox({ item, events }: { item: Item; events: readonly HistoryEvent[] | undefined }) {
  const { text, at, days } = blockedReason(item, events ?? [], toIsoDate(new Date()));
  return (
    <div className="item-blocked" data-testid="item-blocked">
      <h3>
        <Sign kind="blocked" /> Ce qui bloque
        {at !== null && days !== null && <span className="item-blocked-since">{days === 0 ? 'depuis aujourd’hui' : `depuis ${plural(days, 'jour', 'jours')}, le ${shortDay(toIsoDate(new Date(at)))}`}</span>}
      </h3>
      {at !== null && <p>{text ?? 'Aucun motif écrit. Vous pouvez le noter dans un commentaire.'}</p>}
    </div>
  );
}

/** Consigne du statut et temps passé dedans (D-632). `whole` : l'historique est entier, donc un élément jamais déplacé date de sa création. */
export function ItemStateAdvice({ item, state, events, whole }: { item: Item; state: WorkflowStateDef; events: readonly HistoryEvent[] | undefined; whole: boolean }) {
  const advised = advisedDays(state);
  if (!state.description && !advised) return null;
  const today = toIsoDate(new Date());
  const moved = events?.some((e) => e.action === 'transitioned' && e.entityId === item.id);
  const days = blockedReason(item, events ?? [], today).days ?? (events && whole && !moved ? Math.max(0, dayNumber(today) - dayNumber(toIsoDate(new Date(item.createdAt)))) : null);
  const late = staysTooLong(state, days);
  return (
    <div className="item-state-advice" data-testid="item-state-advice">
      {state.description && <p>{state.description}</p>}
      {advised && days !== null && (
        <p className={late ? 'item-stay is-late' : 'item-stay'}>
          {late && <Sign kind="warning" />} {stayText(days, advised)}
        </p>
      )}
    </div>
  );
}

/** « 12 jours de travail de retard », sous l'échéance. */
export function LateDays({ due, who }: { due: string; who: string | null }) {
  return <p className="item-late">{lateText(useLateCount()(due, toIsoDate(new Date()), who))}</p>;
}

const LABELS = 'Étiquettes';

/** Étiquettes du projet pour la fiche. La fenêtre qui les change se rend hors du formulaire de la fiche : Entrée y crée ou renomme une étiquette. */
export function useItemLabels(projectId: string, active: boolean) {
  const q = useQuery<LabelState | null>(
    () => (active ? call('label.get', { projectId }) : Promise.resolve(null)),
    [projectId, active],
    (n) => active && n.some((x) => x.entityKind === 'label' && x.projectId === projectId),
  );
  const [fresh, setFresh] = useState<{ from: LabelState | null | undefined; state: LabelState } | null>(null);
  const [open, setOpen] = useState(false);
  const state = (fresh && fresh.from === q.data ? fresh.state : q.data) ?? null;
  return { state, open, setOpen, apply: (next: LabelState) => setFresh({ from: q.data, state: next }) };
}

export function ItemLabelsDialog({ item, projectId, teamRights, labels }: { item: Item; projectId: string; teamRights: ProjectTeamRights | undefined; labels: ReturnType<typeof useItemLabels> }) {
  if (!labels.open || !labels.state) return null;
  return <KanbanLabelsDialog item={item} projectId={projectId} state={labels.state} canEdit project={{ teamRights }} onClose={() => labels.setOpen(false)} onState={labels.apply} />;
}

export function ItemLabels({ item, state, onEdit }: { item: Item; state: LabelState | null; onEdit?: (() => void) | undefined }) {
  // Lecture en échec : la case ne s'affiche pas, plutôt que de laisser croire à un élément sans étiquette.
  if (!state) return null;
  const labels = labelsOfItem(state.labels, state.assignments, item.id);
  return (
    <div className="item-tile" data-testid="item-labels">
      <div className="form-field">
        <span className="item-tile-name">{LABELS}</span>
        <div className="item-tile-labels">
          <KanbanLabelChips labels={labels} />
          {onEdit && (
            <button type="button" className="link-button" onClick={onEdit}>
              {labels.length > 0 ? 'Modifier' : 'Ajouter'}
              <span className="sr-only"> les étiquettes de {item.ref}</span>
            </button>
          )}
          {!onEdit && labels.length === 0 && '—'}
        </div>
      </div>
    </div>
  );
}
