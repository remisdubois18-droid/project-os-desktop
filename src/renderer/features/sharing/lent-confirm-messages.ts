/**
 * Phrases de la fenêtre de confirmation d'un projet donné (F3B, D-87 (2)) : logique pure, sans React. Les jours et les phrases
 * viennent du noyau (`relay-text`, `formatRelayDay`) ; le nom de l'autre personne est nettoyé (`displayText`, idempotent) avant
 * d'arriver ici. Mots simples (D-59) : jamais « verrou », « bloqué », « gel », « relais », « paquet », « empreinte », « accord ».
 */
import type { LentRefusal } from '../../api/client';
import { displayText } from '../../../core/domain/project-file';
import { LENT_DECLINED_TEXT, lentWindowText } from '../../../core/domain/relay-text';

export interface LentConfirmView {
  title: string;
  body: string;
  confirmLabel: string;
  declineLabel: string;
}

export const LENT_CONFIRM_LABEL = 'Modifier quand même';
export const LENT_DECLINE_LABEL = 'Ne rien modifier';
export const LENT_DECLINED = LENT_DECLINED_TEXT;

/** Ce que la fenêtre montre pour un refus : rien n'est gardé d'un refus à l'autre (instance réutilisée). */
export function lentConfirmView(refusal: LentRefusal): LentConfirmView {
  const text = lentWindowText({
    relayKind: refusal.relayKind,
    counterpartName: displayText(refusal.counterpartName) || 'une autre personne',
    since: refusal.since,
    until: refusal.until,
    overdueDays: refusal.overdueDays,
  });
  return { ...text, confirmLabel: LENT_CONFIRM_LABEL, declineLabel: LENT_DECLINE_LABEL };
}
