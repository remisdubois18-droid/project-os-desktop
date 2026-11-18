/**
 * Fusion confirmée de deux écritures d'une même personne (RES-PERS) : la fenêtre de confirmation — quel nom garder, ce que la fusion
 * fait et ne fait pas. Rien n'est fusionné sans le clic sur « Fusionner » : le serveur exige la marque de confirmation, que seule
 * cette fenêtre envoie.
 */
import { useId, useState } from 'react';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { notifyPeopleChanged } from '../../components/people-context';
import { permissionFor } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { mergeConfirmText, mergedToast, preferredKeep } from './people-messages';

/** Fenêtre de confirmation : le nom gardé se choisit ici ; « Ne rien fusionner » a le focus. */
/** `listed` : noms des personnes inscrites dans la liste — la fenêtre dit si la personne gardée sera inscrite et si l'écriture absorbée quitte la liste. */
export function MergeDialog({ names, listed, known, onDone, onClose }: { names: readonly [string, string]; listed: readonly string[]; known: readonly string[]; onDone: () => void; onClose: () => void }) {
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
  return (
    <Modal
      title="Fusionner ces deux écritures ?"
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={confirm} disabled={busy} data-people="confirmer-fusion">
            Fusionner
          </Button>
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
      <ErrorBanner error={error} />
    </Modal>
  );
}

/** Droit de fusionner du compte courant ; `undefined` tant qu'il n'est pas lu. Lecture en échec : refus non certain, le serveur décide à l'appel. */
export function useCanMerge(): boolean | undefined {
  const q = useQuery(
    () => permissionFor('people.merge'),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (q.data === undefined) return q.error ? true : undefined;
  return q.data === 'yes';
}
