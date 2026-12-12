/**
 * Fusion confirmée de deux écritures d'une même personne (RES-PERS) : la fenêtre de confirmation — quel nom garder, ce que la fusion
 * fait et ne fait pas. Rien n'est fusionné sans le clic sur « Fusionner » : le serveur exige la marque de confirmation, que seule
 * cette fenêtre envoie.
 *
 * RES-PERS2 : la même fenêtre porte le refus mémorisé — « Ce sont deux personnes différentes » — pour une paire proposée : il n'écrit ni
 * alias ni personne (jamais une fusion), et la proposition ne revient plus pour ces deux noms. « Ne rien fusionner » n'écrit toujours rien.
 *
 * EQUIPE-DROITS 5b (D-274, Q-5a-1) : seule fenêtre qui appelle `people.merge` (ouverte depuis les propositions de la liste, la fusion libre
 * et les propositions au-dessus de la charge). En équipe, si l'une des deux écritures est la personne du compte courant, ou le deviendrait,
 * « Fusionner » est désactivé et la phrase du refus du serveur est dite (l'autre sens est déjà refusé par le serveur : une personne liée ne
 * s'absorbe pas, le nom d'un compte non plus) ; « Ce sont deux personnes différentes » et « Ne rien fusionner » restent. La règle n'est pas
 * recopiée : `keptAfterMerge` (noyau), la même que celle du serveur, qui décide.
 */
import { useId, useState } from 'react';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { notifyPeopleChanged } from '../../components/people-context';
import { permissionFor } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { DISTINCT_BUTTON, distinctHint, distinctToast, mergeConfirmText, mergedToast, preferredKeep } from './people-messages';

/** Fenêtre de confirmation : le nom gardé se choisit ici ; « Ne rien fusionner » a le focus. */
/** `listed` : noms des personnes inscrites dans la liste — la fenêtre dit si la personne gardée sera inscrite et si l'écriture absorbée quitte la liste. */
/** `refusable` : la paire est une proposition de fusion en cours (écritures voisines, pas déjà refusée) — le refus mémorisé est alors offert, avec le droit. */
export function MergeDialog({
  names,
  listed,
  known,
  refusable = false,
  onDone,
  onClose,
}: {
  names: readonly [string, string];
  listed: readonly string[];
  known: readonly string[];
  refusable?: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  const canRefuse = usePeopleRight('people.markDistinct') === true && refusable;
  const toast = useToast();
  const group = useId();
  const [keep, setKeep] = useState(() => preferredKeep(names, known));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const absorb = keep === names[0] ? names[1] : names[0];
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
          {canRefuse && (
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
      <p data-people="texte-fusion">{mergeConfirmText(keep, absorb, { keepListed: listed.includes(keep), absorbListed: listed.includes(absorb) })}</p>
      {canRefuse && (
        <p className="small muted" data-people="texte-refus">
          {distinctHint(names)}
        </p>
      )}
      <ErrorBanner error={error} />
    </Modal>
  );
}

/**
 * Droit du compte courant sur une écriture de la liste (lu au serveur, `permissionFor` : aucun rôle n'est codé à l'écran) ; `undefined` tant
 * qu'il n'est pas lu. Lecture en échec : refus non certain, le serveur décide à l'appel.
 */
export type PeopleWrite = 'people.add' | 'people.rename' | 'people.setAccount' | 'people.remove' | 'people.merge' | 'people.unmerge' | 'people.markDistinct' | 'people.unmarkDistinct';
export function usePeopleRight(method: PeopleWrite): boolean | undefined {
  const q = useQuery(
    () => permissionFor(method),
    [method],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (q.data === undefined) return q.error ? true : undefined;
  return q.data === 'yes';
}

/** Droit de fusionner du compte courant (voir `usePeopleRight`). */
export function useCanMerge(): boolean | undefined {
  return usePeopleRight('people.merge');
}
