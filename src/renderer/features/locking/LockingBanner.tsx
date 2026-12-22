/** Saisies retrouvées après un verrouillage, et message d'un verrouillage qui n'a pas pu se faire (FDP-04, D-465). */
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { UnsavedCopy } from '../../../core/contracts/api/ui';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { useToast } from '../../components/toast';
import { installTypingShelter, lockNotice, onCopyLeft, type TypingPlace } from '../../components/typing-shelter';
import { Button } from '../../components/ui';
import { NavigationContext, type Route } from '../../shell/navigation';
import './locking.css';

/** Écran affiché : son titre de fenêtre (« Écran — Espace — Project OS ») et sa route, réduite à ses mots. */
function placeOf(route: Route | undefined): TypingPlace {
  const words = Object.entries(route ?? {}).filter((x): x is [string, string] => typeof x[1] === 'string' && x[1].length <= 200);
  return {
    name: (document.title.split(' — ')[0] || 'Project OS').slice(0, 300),
    route: route ? Object.fromEntries(words) : null,
    projectId: route?.kind === 'project' ? route.projectId : null,
  };
}

const asText = (c: UnsavedCopy): string => c.fields.map((f) => `${f.label}\n${f.value ?? '(non gardé : à retaper)'}`).join('\n\n');

function Recovered({ copy, onGone }: { copy: UnsavedCopy; onGone: () => void }) {
  const nav = useContext(NavigationContext);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const put = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast.success('Copié : collez-le dans la page.'),
      () => toast.error('Copie impossible', ['Sélectionnez le texte ci-dessus et copiez-le avec Ctrl + C.']),
    );
  const discard = async () => {
    if (!(await askConfirm({ title: 'Supprimer cette saisie ?', message: 'Le texte retrouvé sera effacé pour de bon. Vérifiez que vous l’avez repris.', confirmLabel: 'Supprimer', cancelLabel: 'Garder' }))) return;
    setBusy(true);
    call('ui.discardUnsaved', { id: copy.id })
      .then(onGone)
      .catch((e: unknown) => toast.error('Suppression impossible', [String((e as Error).message)]))
      .finally(() => setBusy(false));
  };
  const at = new Date(copy.at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  return (
    <section className="banner banner-info unsaved-copy" aria-label={`Saisie retrouvée, ${copy.place}`} data-unsaved-copy>
      <p>
        <strong>Saisie retrouvée : « {copy.place} ».</strong> Vous étiez en train d’écrire quand l’espace s’est verrouillé, le {at}. Rien n’a été enregistré à votre place : recopiez ce que
        vous voulez garder.
      </p>
      <details className="unsaved-copy-fields" open={copy.fields.length <= 3}>
        <summary>{copy.fields.length > 1 ? `Voir les ${copy.fields.length} champs` : 'Voir le texte'}</summary>
        <dl>
          {copy.fields.map((f, i) => (
            <div key={i}>
              <dt>{f.label}</dt>
              {f.value === null ? (
                <dd className="muted">Mot de passe ou clé : jamais gardé, à retaper.</dd>
              ) : (
                <dd>
                  <span className="unsaved-copy-value">{f.value || '(vidé)'}</span>
                  {f.value && (
                    <Button size="sm" variant="ghost" aria-label={`Copier : ${f.label}`} onClick={() => void put(f.value!)}>
                      Copier
                    </Button>
                  )}
                </dd>
              )}
            </div>
          ))}
        </dl>
      </details>
      <p className="unsaved-copy-actions">
        {copy.route && nav && (
          <Button size="sm" onClick={() => nav.navigate(copy.route as unknown as Route)}>
            Ouvrir la page
          </Button>
        )}
        {copy.fields.length > 1 && (
          <Button size="sm" onClick={() => void put(asText(copy))}>
            Tout copier
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void discard()}>
          Supprimer cette saisie…
        </Button>
      </p>
    </section>
  );
}

export function LockingBanner() {
  const route = useContext(NavigationContext)?.route;
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => installTypingShelter(() => placeOf(routeRef.current)), []);
  const failedAt = useSyncExternalStore(lockNotice.subscribe, lockNotice.get, lockNotice.get);
  const copies = useQuery(() => call('ui.unsaved'), [], () => false);
  const reload = useRef(copies.reload);
  reload.current = copies.reload;
  useEffect(() => onCopyLeft(() => reload.current()), []);
  return (
    <>
      {failedAt !== null && (
        <div className="banner banner-warning" role="alert" data-lock-failed>
          <strong>L’espace ne s’est pas verrouillé.</strong> Une saisie en cours (« {failedAt} ») n’a pas pu être mise à l’abri : l’espace est resté ouvert pour ne pas la perdre. Enregistrez-la ou
          fermez-la ; l’espace se verrouillera la prochaine fois.{' '}
          <Button size="sm" variant="ghost" onClick={lockNotice.close}>
            J’ai compris
          </Button>
        </div>
      )}
      {(copies.data ?? []).map((c) => (
        <Recovered key={c.id} copy={c} onGone={copies.reload} />
      ))}
    </>
  );
}
