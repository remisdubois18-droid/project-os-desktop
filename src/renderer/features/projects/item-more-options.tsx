/**
 * « Plus d'options » de la fiche d'un élément (audit du 18/12/2026, constats GES-02, PAR-06 et VIS-11 ; reste de UX-N08, limites de D-392 et
 * D-395) : la colonne de droite garde en haut l'usage de tous les jours (statut, commentaires, pièces jointes, éléments reliés) et replie
 * le reste (liste à cocher, découpage, avancement réel, échéance qui se répète, boutons, réutiliser, provenance, historique, terminé,
 * archiver). Le repli est fermé à l'ouverture de l'application ; une fois ouvert, il reste ouvert pour les fiches suivantes de la session.
 *
 * Les sections sans objet pour un type ne sont pas montrées (`sideParts`) : une réunion n'a ni découpage ni avancement réel, sauf si l'élément porte déjà un parent, des sous-éléments ou un avancement (la section reste alors montrée). Ce qui est replié
 * reste dans la page. La copie d'une réunion (« Réutiliser ») n'est pas proposée (audit GES-02 et PAR-05, confirmé par le propriétaire le
 * 20/12/2026).
 */
import { useState, type ReactNode } from 'react';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { checklistTemplateOf } from '../../../core/domain/checklist-templates';
import { plural } from '../../components/text';

export const MORE_OPTIONS_LABEL = 'Plus d’options';

/** Sections secondaires que la fiche montre pour un type. */
export interface SideParts {
  /** Liste à cocher : actions, ou type qui a un modèle de liste. */
  checklist: boolean;
  /** Découpage (parent, sous-éléments) : pas pour une réunion. */
  breakdown: boolean;
  /** Avancement réel : pas pour une réunion (une date de réunion n'est pas une durée de travail). */
  progress: boolean;
  /** Réutiliser (copier, garder comme modèle de carte) : pas pour une réunion (décision du propriétaire du 20/12/2026 : une copie oubliée
   * serait un problème ; les réunions qui reviennent attendent une vraie fonction de réunions récurrentes). */
  reuse: boolean;
}

/** Données déjà portées par l'élément : une section qui en porte reste montrée, même sans objet pour le type (rien n'est caché). */
export interface SideData {
  /** Un parent ou au moins un sous-élément. */
  breakdown: boolean;
  /** Un avancement réel déjà saisi. */
  progress: boolean;
}

export function sideParts(type: ObjectTypeDef, def: MethodDefinition, data: SideData = { breakdown: false, progress: false }): SideParts {
  const meeting = type.traits.includes('meeting');
  return {
    checklist: type.traits.includes('action') || checklistTemplateOf(def, type.key) !== null,
    breakdown: !meeting || data.breakdown,
    progress: !meeting || data.progress,
    reuse: !meeting,
  };
}

/** Ce que contient le repli, dit à côté de son bouton ; le nombre de sous-éléments quand il y en a. */
export function moreOptionsSummary(parts: SideParts, childCount: number): string {
  const names = [
    parts.checklist ? 'liste à cocher' : null,
    parts.breakdown ? (childCount > 0 ? `découpage (${plural(childCount, 'sous-élément', 'sous-éléments')})` : 'découpage') : null,
    parts.progress ? 'avancement réel' : null,
    'provenance',
    'historique',
  ].filter((x): x is string => x !== null);
  return `${names.join(', ')} et autres gestes`;
}

/** Choix de la session : le repli ouvert une fois le reste pour les fiches suivantes (rien n'est écrit sur le disque). */
let openedThisSession = false;

/** Pour les essais : remet le repli fermé. */
export function resetMoreOptions(): void {
  openedThisSession = false;
}

export function MoreOptions({ summary, children }: { summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(openedThisSession);
  return (
    <details
      className="item-more-options"
      data-testid="item-more-options"
      open={open}
      onToggle={(e) => {
        const now = (e.currentTarget as HTMLDetailsElement).open;
        openedThisSession = now;
        setOpen(now);
      }}
    >
      <summary>
        <span className="item-more-options-title">{MORE_OPTIONS_LABEL}</span>
        <span className="small muted item-more-options-hint"> : {summary}</span>
      </summary>
      <div className="item-more-options-body">{children}</div>
    </details>
  );
}
