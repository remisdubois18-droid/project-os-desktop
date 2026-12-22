/** Saisies retrouvées après un verrouillage, et message d'un verrouillage qui n'a pas pu se faire (FDP-04, D-465). */
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { UnsavedCopy, UnsavedWaiting } from '../../../core/contracts/api/ui';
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

const moment = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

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
  return (
    <section className="banner banner-info unsaved-copy" aria-label={`Saisie retrouvée, ${copy.place}`} data-unsaved-copy>
      <p>
        <strong>Saisie retrouvée : « {copy.place} ».</strong>{' '}
        {copy.authorKnown
          ? `Vous étiez en train d’écrire quand l’espace s’est verrouillé, le ${moment(copy.at)}. Rien n’a été enregistré à votre place : recopiez ce que vous voulez garder.`
          : `Quelqu’un était en train d’écrire quand l’espace s’est verrouillé, le ${moment(copy.at)}. La version d’alors ne notait pas qui : si ce texte n’est pas à vous, laissez-le.`}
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

/** Annonces déjà fermées depuis le lancement : l'espace se verrouille souvent, la même phrase ne revient pas à chaque réouverture. */
const closedNotices = new Set<string>();

/** Textes non enregistrés d'une autre personne, ou laissés par celle-ci sur un autre poste (V-08) : dits, jamais montrés. */
function Waiting({ items, onChange }: { items: readonly UnsavedWaiting[]; onChange: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [, redraw] = useState(0);
  const shown = items.filter((w) => !closedNotices.has(w.id));
  const close = (list: readonly UnsavedWaiting[]) => {
    for (const w of list) closedNotices.add(w.id);
    redraw((n) => n + 1);
  };
  const claim = (id: string) => {
    setBusy(true);
    call('ui.claimUnsaved', { id })
      .then(onChange)
      .catch((e: unknown) => toast.error('Reprise impossible', [String((e as Error).message)]))
      .finally(() => setBusy(false));
  };
  const people = [...new Set(shown.filter((w) => !w.mine).map((w) => w.person))].map((person) => shown.filter((w) => !w.mine && w.person === person));
  return (
    <>
      {shown
        .filter((w) => w.mine)
        .map((w) => (
          <section key={w.id} className="banner banner-info unsaved-copy" aria-label="Texte laissé sur un autre poste" data-unsaved-waiting="mine">
            <p>
              <strong>Vous avez laissé un texte non enregistré sur un autre poste</strong>, le {moment(w.at)}. Reprenez-le ici, ou retrouvez-le là-bas.
            </p>
            <p className="unsaved-copy-actions">
              <Button size="sm" disabled={busy} onClick={() => claim(w.id)}>
                Le reprendre ici
              </Button>
              <Button size="sm" variant="ghost" onClick={() => close([w])}>
                Plus tard
              </Button>
            </p>
          </section>
        ))}
      {people.map((list) => (
        <section key={list[0]!.id} className="banner banner-info unsaved-copy" aria-label={`Texte non enregistré de ${list[0]!.person}`} data-unsaved-waiting="other">
          <p>
            <strong>
              {list.length > 1 ? `${list.length} textes non enregistrés de « ${list[0]!.person} » attendent` : `Un texte non enregistré de « ${list[0]!.person} » attend`} dans cet espace
            </strong>
            , depuis le {moment(list[list.length - 1]!.at)}. Seule cette personne peut lire ce qu’elle a écrit, sur son poste. Rien n’est perdu.
          </p>
          <p className="unsaved-copy-actions">
            <Button size="sm" variant="ghost" onClick={() => close(list)}>
              J’ai compris
            </Button>
          </p>
        </section>
      ))}
    </>
  );
}

export function LockingBanner() {
  const route = useContext(NavigationContext)?.route;
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => installTypingShelter(() => placeOf(routeRef.current)), []);
  const failedAt = useSyncExternalStore(lockNotice.subscribe, lockNotice.get, lockNotice.get);
  const copies = useQuery(() => call('ui.unsaved'), [], () => false);
  const waiting = useQuery(() => call('ui.unsavedWaiting'), [], () => false);
  const reloadAll = () => {
    copies.reload();
    waiting.reload();
  };
  const reload = useRef(reloadAll);
  reload.current = reloadAll;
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
      <Waiting items={waiting.data ?? []} onChange={reloadAll} />
    </>
  );
}
