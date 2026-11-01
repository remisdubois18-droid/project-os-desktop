/**
 * Bandeau de fin de prêt (F3B partie B, D-87 (3)) : monté une fois dans l'espace (`WorkspaceLayout`), il dit ce qu'un fichier du
 * dossier partagé dit d'un prêt (rendu, repris). `role="status"` (ce n'est pas une urgence), « Voir » ouvre « Partage de projets »,
 * « Fermer » (un clic, sans confirmation) retire le message. Il ne change aucun nombre, aucun rappel, ne ferme pas le prêt. Le
 * focus passe au message suivant, sinon à un contrôle visible de la page (jamais perdu sur le corps du document).
 */
import { useRef } from 'react';
import { Button } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { END_NOTICE_CLOSE, END_NOTICE_SEE, closeLabelOf, nextFocusAfterClose, seeLabelOf, shownNotices } from './end-notice-messages';
import { FOCUS_IDS } from './sharing-messages';
import { focusId } from './use-sharing';
import { useEndNotices } from './use-end-notices';

/** Rend le focus : au bouton « Fermer » du message qui prend la place, sinon à un contrôle visible de la page. */
function focusAfterClose(nextId: string | null): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      const next = nextId === null ? null : document.querySelector<HTMLElement>(`[data-end-notice-close="${CSS.escape(nextId)}"]`);
      (next ?? document.querySelector<HTMLElement>('.content h1, main h1, .content button:not(.nav-toggle), main button'))?.focus();
    });
  });
}

export function RelayEndNotices() {
  const { notices, dismiss } = useEndNotices();
  const nav = useNavigation();
  const listRef = useRef(notices);
  listRef.current = notices;
  if (notices.length === 0) return null;
  const { shown, more } = shownNotices(notices);
  return (
    <div className="relay-end-notices" data-end-notices="true">
      {shown.map((n) => (
        <div key={n.id} className="banner banner-info relay-end-notice" role="status" data-end-notice={n.id}>
          <p>{n.text}</p>
          <div className="relay-end-actions">
            <Button
              size="sm"
              variant="secondary"
              aria-label={seeLabelOf(n)}
              onClick={() => {
                nav.navigate({ kind: 'section', key: 'sharing' });
                focusId(FOCUS_IDS.title);
              }}
            >
              {END_NOTICE_SEE}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              data-end-notice-close={n.id}
              aria-label={closeLabelOf(n)}
              onClick={() => {
                const next = nextFocusAfterClose(listRef.current, n.id);
                dismiss(n.id);
                focusAfterClose(next);
              }}
            >
              {END_NOTICE_CLOSE}
            </Button>
          </div>
        </div>
      ))}
      {more && <p className="relay-end-more">{more}</p>}
    </div>
  );
}
