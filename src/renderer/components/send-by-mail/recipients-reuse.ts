/**
 * Mandat D-288, tranche envois (L2bis-E5, variante sans donnée personnelle nouvelle) : « Reprendre ces destinataires »
 * d'un envoi précédent de la réunion. Les formulaires d'envoi ouverts dans l'écran de la réunion (messagerie du projet,
 * Outlook) s'inscrivent ici pour la réunion qu'ils servent ; le bloc « Envois » leur passe les destinataires d'un envoi
 * lu dans sa trace. Rien n'est gardé : ni adresse sur la fiche d'une personne, ni stockage du navigateur ; la saisie
 * reprise reste modifiable et ne part qu'après l'aperçu exact et l'accord, comme toute saisie.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';

interface Target {
  /** Nom du formulaire, dit à la personne après la reprise. */
  label: string;
  apply: (recipients: readonly string[]) => void;
}

const targets = new Map<string, Set<Target>>();
const watchers = new Set<() => void>();
const notify = () => watchers.forEach((w) => w());

/** Formulaires inscrits pour la réunion, dans l'ordre d'inscription. */
export function recipientTargets(meetingId: string): string[] {
  return [...(targets.get(meetingId) ?? [])].map((t) => t.label);
}

/** Passe les destinataires à chaque formulaire de la réunion ; rend les noms des formulaires remplis. */
export function offerRecipients(meetingId: string, recipients: readonly string[]): string[] {
  const list = [...(targets.get(meetingId) ?? [])];
  for (const t of list) t.apply([...recipients]);
  return list.map((t) => t.label);
}

/** Inscrit un formulaire pour la réunion ; rend la fonction qui le retire. */
export function registerRecipientsTarget(meetingId: string, label: string, apply: (recipients: readonly string[]) => void): () => void {
  const target: Target = { label, apply };
  const set = targets.get(meetingId) ?? new Set<Target>();
  set.add(target);
  targets.set(meetingId, set);
  notify();
  return () => {
    set.delete(target);
    if (set.size === 0 && targets.get(meetingId) === set) targets.delete(meetingId);
    notify();
  };
}

/** Inscription d'un formulaire (au montage, retirée au démontage). Le dernier `apply` rendu est toujours celui appelé. */
export function useRecipientsTarget(meetingId: string, label: string, apply: (recipients: readonly string[]) => void, active = true): void {
  const latest = useRef(apply);
  latest.current = apply;
  useEffect(() => (active ? registerRecipientsTarget(meetingId, label, (r) => latest.current(r)) : undefined), [meetingId, label, active]);
}

const subscribe = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

/** Noms des formulaires inscrits pour la réunion (relu à chaque inscription ou retrait). */
export function useRecipientTargets(meetingId: string): string {
  const snapshot = () => recipientTargets(meetingId).join('\n');
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
