/**
 * Fusion confirmée de deux écritures d'une même personne (RES-PERS) : la fenêtre de confirmation — quel nom garder, ce que la fusion
 * fait et ne fait pas. Rien n'est fusionné sans le clic sur « Fusionner » : le serveur exige la marque de confirmation, que seule
 * cette fenêtre envoie.
 *
 * RES-PERS2 : la même fenêtre porte le refus mémorisé — « Ce sont deux personnes différentes » — pour une paire proposée : il n'écrit ni
 * alias ni personne (jamais une fusion), et la proposition ne revient plus pour ces deux noms. « Ne rien fusionner » n'écrit toujours rien.
 */
import { useId, useState } from 'react';
import type { PersonRecord } from '../../../core/contracts/api/people';
import { call, toApiError, type ApiError } from '../../api/client';
import { notifyPeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { DISTINCT_BUTTON, distinctHint, distinctToast, mergeConfirmText, mergedToast, preferredKeep } from './people-messages';

/** Fenêtre de confirmation : le nom gardé se choisit ici ; « Ne rien fusionner » a le focus. */
/** `listed` : noms des personnes inscrites dans la liste — la fenêtre dit si la personne gardée sera inscrite et si l'écriture absorbée quitte la liste. */
/** `people` : la liste, pour citer les autres écritures de la personne absorbée, qui la suivent. */
/** `refusable` : la paire est une proposition de fusion en cours (écritures voisines, pas déjà refusée) — le refus mémorisé est alors offert. */
export function MergeDialog({
  names,
  listed,
  known,
  refusable = false,
  people = [],
  onDone,
  onClose,
}: {
  names: readonly [string, string];
  listed: readonly string[];
  known: readonly string[];
  refusable?: boolean;
  people?: readonly PersonRecord[];
  onDone: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const group = useId();
  const [keep, setKeep] = useState(() => preferredKeep(names, known));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const absorb = keep === names[0] ? names[1] : names[0];
  const follow = people.find((p) => p.name === absorb)?.aliases.map((a) => a.name) ?? [];
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      // `confirmed: true` : la personne vient de cliquer « Fusionner » dans cette fenêtre.
      await call('people.merge', { keep, absorb, confirmed: true });
      notifyPeopleChanged();
      toast.success(mergedToast(keep, absorb));
      onDone();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  const refuse = async () => {
    setBusy(true);
    setError(null);
    try {
      // Refus mémorisé : aucune fusion, aucun alias ; la paire est envoyée telle que la proposition la cite.
      await call('people.markDistinct', { names: [names[0], names[1]] });
      notifyPeopleChanged();
      toast.success(distinctToast(names));
      onDone();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Fusionner ces deux écritures ?"
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={confirm} disabled={busy} data-people="confirmer-fusion">
            Fusionner
          </Button>
          {refusable && (
            <Button onClick={refuse} disabled={busy} data-people="personnes-differentes">
              {DISTINCT_BUTTON}
            </Button>
          )}
          <Button onClick={onClose} disabled={busy} data-autofocus>
            Ne rien fusionner
          </Button>
        </>
      }
    >
      <fieldset className="people-keep">
        <legend>Nom gardé pour la personne</legend>
        {names.map((n) => (
          <label key={n} className="checkbox">
            <input type="radio" name={group} value={n} checked={keep === n} disabled={busy} onChange={() => setKeep(n)} /> {n}
          </label>
        ))}
      </fieldset>
      <p data-people="texte-fusion">{mergeConfirmText(keep, absorb, { keepListed: listed.includes(keep), absorbListed: listed.includes(absorb), follow })}</p>
      {refusable && (
        <p className="small muted" data-people="texte-refus">
          {distinctHint(names)}
        </p>
      )}
      <ErrorBanner error={error} />
    </Modal>
  );
}
