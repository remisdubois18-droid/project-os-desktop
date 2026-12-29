/**
 * Reprise guidée d'un espace ouvert sur un autre poste (écart EC-24, réponse A-6) : poste, personne et date du verrou
 * affichés, risque rappelé, confirmation explicite ; le verrou n'est repris que s'il n'a pas changé depuis son
 * affichage, et la reprise est tracée dans l'historique de l'espace. DATA-N02 : même panneau, autre texte, pour un
 * verrou de ce poste dont on ne peut pas prouver qu'il est resté d'un arrêt brutal (`canTakeOver`).
 */
import { useState } from 'react';
import type { PosErrorData } from '../../core/contracts/errors';
import { ApiError } from '../api/client';
import { Button, formatDateTime } from '../components/ui';

export interface ForeignLock {
  directory: string;
  /** Identifiant du poste dans le verrou : sert seulement à confirmer la reprise, jamais montré (FDP-15). */
  host: string;
  since: string;
  user: string | null;
  /** FDP-15 : `user` est le compte du système (verrou récent) ; faux : nom du profil (verrou d'une version antérieure). */
  account: boolean;
  /** Verrou posé sur ce poste même (DATA-N02). */
  sameHost: boolean;
  /** Une reprise vient d'être refusée : le verrou a changé depuis son affichage. Le message du refus reste à montrer. */
  changed: boolean;
  /** D-840 : verrou illisible (coupure de courant) ; ni le poste, ni le compte, ni la date ne sont connus. */
  damaged: boolean;
}

/** Verrou d'un autre poste décrit par une erreur d'ouverture, sinon `null`. */
export function foreignLockOf(error: ApiError | PosErrorData | null, directory: string | null): ForeignLock | null {
  if (!error || !directory || error.code !== 'WORKSPACE_LOCKED') return null;
  const d = error.details as { host?: unknown; since?: unknown; user?: unknown; account?: unknown; otherHost?: unknown; canTakeOver?: unknown; changed?: unknown; damaged?: unknown } | undefined;
  if (!d || typeof d.host !== 'string' || typeof d.since !== 'string') return null;
  if (d.otherHost !== true && !(d.otherHost === false && d.canTakeOver === true)) return null;
  return { directory, host: d.host, since: d.since, user: typeof d.user === 'string' ? d.user : null, account: d.account === true, sameHost: d.otherHost !== true, changed: d.changed === true, damaged: d.damaged === true };
}

/** « par le compte « X » » (compte du système), « par « X » » (verrou d'une version antérieure : nom du profil), ou rien. */
const heldBy = (lock: ForeignLock) => (lock.user ? (lock.account ? ` par le compte « ${lock.user} »` : ` par « ${lock.user} »`) : '');

export function LockTakeOverPanel({ lock, busy, onTakeOver }: { lock: ForeignLock; busy: boolean; onTakeOver: (lock: ForeignLock) => void }) {
  const [confirmed, setConfirmed] = useState(false);
  if (lock.damaged) {
    return (
      <section className="card lock-takeover" role="alert" aria-labelledby="lock-takeover-title" data-lock-takeover="damaged">
        <h2 id="lock-takeover-title">Espace de travail peut-être encore ouvert</h2>
        <p>
          L’application ne peut pas lire qui utilise l’Espace de travail <span className="mono">{lock.directory}</span>. C’est souvent la trace
          d’une coupure de courant.
        </p>
        <p>
          Vérifiez qu’aucune autre fenêtre du logiciel ne l’utilise, sur ce poste ou sur un autre : deux fenêtres sur le même Espace de travail
          pourraient perdre ou contredire des modifications. La reprise est inscrite dans l’historique de l’Espace de travail.
        </p>
        <label className="checkbox">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> Je confirme que personne n’utilise cet
          Espace de travail
        </label>
        <p>
          <Button variant="danger" disabled={busy || !confirmed} onClick={() => onTakeOver(lock)}>
            Reprendre l’Espace de travail
          </Button>
        </p>
      </section>
    );
  }
  if (lock.sameHost) {
    return (
      <section className="card lock-takeover" role="alert" aria-labelledby="lock-takeover-title" data-lock-takeover="same-host">
        <h2 id="lock-takeover-title">Espace de travail peut-être encore ouvert sur ce poste</h2>
        <p>
          L’Espace de travail <span className="mono">{lock.directory}</span> est marqué comme ouvert sur ce poste{heldBy(lock)} depuis le{' '}
          {formatDateTime(lock.since)}.
        </p>
        <p>
          C’est souvent la trace d’un arrêt brutal (coupure de courant, plantage). Vérifiez qu’aucune autre fenêtre du logiciel n’est ouverte, y
          compris dans une autre session Windows de ce poste : deux fenêtres sur le même Espace de travail pourraient perdre ou contredire des modifications.
          La reprise est inscrite dans l’historique de l’Espace de travail.
        </p>
        <label className="checkbox">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> Je confirme qu’aucune autre fenêtre du
          logiciel n’utilise cet Espace de travail
        </label>
        <p>
          <Button variant="danger" disabled={busy || !confirmed} onClick={() => onTakeOver(lock)}>
            Reprendre l’Espace de travail
          </Button>
        </p>
      </section>
    );
  }
  return (
    <section className="card lock-takeover" role="alert" aria-labelledby="lock-takeover-title" data-lock-takeover="true">
      <h2 id="lock-takeover-title">Espace de travail ouvert sur un autre poste</h2>
      <p>
        {/* FDP-15 (choix du propriétaire du 21/12/2026) : le compte qui tient l'espace est nommé, jamais le nom de l'ordinateur. */}
        L’Espace de travail <span className="mono">{lock.directory}</span> est ouvert sur un autre poste{heldBy(lock)} depuis le{' '}
        {formatDateTime(lock.since)}.
      </p>
      <p>
        Un Espace de travail s’utilise par une seule personne à la fois. Si ce poste ne l’utilise plus (arrêt brutal, fermeture oubliée), vous pouvez le
        reprendre ici. S’il l’utilise encore, vos modifications et les siennes pourraient se perdre ou se contredire. La reprise est inscrite
        dans l’historique de l’Espace de travail.
      </p>
      <label className="checkbox">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> Je confirme que l’autre poste
        {lock.user ? (lock.account ? ` (compte « ${lock.user} »)` : ` (« ${lock.user} »)`) : ''} n’utilise plus cet Espace de travail
      </label>
      <p>
        <Button variant="danger" disabled={busy || !confirmed} onClick={() => onTakeOver(lock)}>
          Reprendre l’Espace de travail sur ce poste
        </Button>
      </p>
    </section>
  );
}
