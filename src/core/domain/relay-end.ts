/**
 * Fin de prêt (F3B partie B, UC-42 partiel ; D-87 (3)) : noyau pur. Dit ce qu'un **fichier du dossier partagé** affirme d'un
 * prêt ouvert de ce poste (« rendu » ou « repris ») ; ne stocke rien, ne ferme aucun prêt, ne change aucun nombre ni aucun rappel
 * (D-66, D-69). L'en-tête d'un fichier n'est pas couvert par son code de contrôle : un message est une indication déclarative,
 * jamais un fait. Aucune date n'est comparée entre postes : seuls comptent l'identifiant de l'offre de ce poste, le nombre
 * d'événements du dernier état commun et l'auteur du fichier. « Remplacé » n'est pas construit (fausses alertes possibles).
 */
import { displayText } from './project-file';
import { endNoticeText } from './relay-text';

/** Un prêt ouvert de ce poste (`role = 'gave'`), tel que le service le lit. */
export interface EndRelay {
  id: string;
  projectId: string;
  projectName: string;
  /** Identifiant de l'offre écrite par ce poste. */
  offerId: string;
  counterpartName: string | null;
  /** Nombre d'événements du dernier état commun ; `null` : inconnu (aucune reprise n'est alors affirmée). */
  stateEvents: number | null;
}

/** Ce que la liste du dossier dit d'un fichier : en-tête seul. */
export interface EndEntry {
  status: string;
  summary: null | {
    projectId: string;
    createdBy: { id: string; name: string };
    events: number;
    bodySha256: string;
    relay: null | { kind: string; relayId: string; fromName: string; inReplyTo: string | null; takeover: boolean };
  };
}

/** Ce poste : son identifiant de profil et tous ses noms (actuel et anciens). */
export interface EndProfile {
  id: string;
  names: readonly string[];
}

export type EndKind = 'returned' | 'taken_over';

export interface EndNotice {
  /** `<identifiant du prêt>:<genre>:<code de contrôle du fichier>` : borné, jamais un identifiant de projet. */
  id: string;
  relayId: string;
  projectId: string;
  kind: EndKind;
  fromName: string;
  projectName: string;
  text: string;
}

/** Forme d'un identifiant de message (validée par `dismissEndNotice`). */
export const END_NOTICE_ID = /^[0-9a-f-]{36}:(returned|taken_over):[0-9a-f]{64}$/;
const SHA = /^[0-9a-f]{64}$/;

const isMine = (by: { id: string; name: string }, me: EndProfile): boolean => by.id === me.id || me.names.includes(by.name);

/** Les messages de fin de prêt : au plus un par prêt (« rendu » avant « repris »), dans l'ordre des prêts, sans les messages fermés. */
export function endNoticesOf(relays: readonly EndRelay[], entries: readonly EndEntry[], me: EndProfile, closed: ReadonlySet<string>): EndNotice[] {
  const usable = entries.filter((e) => e.status === 'ok' && e.summary !== null && SHA.test(e.summary.bodySha256));
  const out: EndNotice[] = [];
  for (const r of relays) {
    const counterpart = r.counterpartName === null ? null : displayText(r.counterpartName);
    const mine = usable.filter((e) => e.summary!.projectId === r.projectId && !isMine(e.summary!.createdBy, me));
    const back = mine.find((e) => {
      const o = e.summary!.relay;
      return !!o && o.kind === 'return' && o.inReplyTo === r.offerId && (counterpart === null || displayText(o.fromName) === counterpart);
    });
    const taken = mine.find((e) => {
      const o = e.summary!.relay;
      return !!o && o.takeover && o.inReplyTo !== r.offerId && r.stateEvents !== null && e.summary!.events > r.stateEvents;
    });
    const proof = back ?? taken;
    if (!proof) continue;
    const kind: EndKind = back ? 'returned' : 'taken_over';
    const id = `${r.id}:${kind}:${proof.summary!.bodySha256}`;
    if (closed.has(id)) continue;
    const fromName = displayText(back ? (proof.summary!.relay!.fromName) : proof.summary!.createdBy.name) || 'Une autre personne';
    const projectName = displayText(r.projectName);
    out.push({ id, relayId: r.id, projectId: r.projectId, kind, fromName, projectName, text: endNoticeText({ kind, fromName, projectName, previousName: counterpart }) });
  }
  return out;
}
