/**
 * Confirmation dans l'application (W4-4, D-222) : remplace la boîte native `window.confirm` (titre, boutons et langue du
 * système, ni le style ni les mots du produit). Une seule fenêtre : titre, phrase, deux boutons en français nommés par le
 * geste (« Annuler la migration » / « Garder »). Échap, la croix et le fond refusent ; le focus est sur le bouton sûr et
 * revient au déclencheur à la fermeture (`Modal`). Le bouton du geste a le style « danger » quand le geste détruit quelque chose.
 */
import { useId, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Modal } from './ui';
import { LEAVE_TITLE, leaveAnswered } from './window-typing';

export interface ConfirmRequest {
  /** Titre de la fenêtre, en une question courte (« Annuler la migration ? »). */
  title: string;
  /** La phrase de la confirmation (inchangée par rapport à la boîte native). */
  message: string;
  /** Bouton du geste, nommé par le geste (« Annuler la migration »). */
  confirmLabel: string;
  /** Bouton qui ne fait rien (« Garder »). */
  cancelLabel: string;
  /** Style « danger » pour le bouton du geste ; vrai par défaut. */
  danger?: boolean;
}

/** Fenêtre de confirmation (présentation seule) : `onCancel` pour Échap, la croix, le fond et le bouton sûr. `children` : après la phrase. */
export function ConfirmDialog({ request, onConfirm, onCancel, children }: { request: ConfirmRequest; onConfirm: () => void; onCancel: () => void; children?: ReactNode }) {
  const messageId = useId();
  return (
    <Modal
      title={request.title}
      describedBy={messageId}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel} data-autofocus>
            {request.cancelLabel}
          </Button>
          <Button variant={request.danger === false ? 'primary' : 'danger'} onClick={onConfirm}>
            {request.confirmLabel}
          </Button>
        </>
      }
    >
      <p id={messageId} style={{ whiteSpace: 'pre-line' }}>{request.message}</p>
      {children}
    </Modal>
  );
}

const openQuestions = new Set<() => void>();
/** Fenêtre montée à part, hors de l'écran de l'espace : `refuse` la ferme sans rien faire ; rend le retrait. */
export function openQuestion(refuse: () => void): () => void {
  openQuestions.add(refuse);
  return () => void openQuestions.delete(refuse);
}
/** Espace fermé (verrouillage, FDP-04) : les questions encore posées n'ont plus d'objet et citeraient son contenu ; réponse « non ». */
export function refuseOpenConfirms(): void {
  for (const refuse of [...openQuestions]) refuse();
}

/**
 * Pose la fenêtre et rend la réponse : `true` seulement si la personne a cliqué le bouton du geste. Rien n'est fait avant :
 * l'appelant attend (`if (!(await askConfirm(...))) return;`). Montée à part dans la page (aucun hôte à déclarer dans l'écran).
 * « Quitter sans enregistrer ? » déjà accepté à la fermeture de la fenêtre commune n'est pas redemandé.
 */
export function askConfirm(request: ConfirmRequest): Promise<boolean> {
  if (leaveAnswered() && request.title === LEAVE_TITLE) return Promise.resolve(true);
  return new Promise((resolve) => {
    const host = document.createElement('div');
    host.setAttribute('data-confirm-host', '');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (answer: boolean) => {
      release();
      root.unmount();
      host.remove();
      resolve(answer);
    };
    const release = openQuestion(() => done(false));
    root.render(<ConfirmDialog request={request} onConfirm={() => done(true)} onCancel={() => done(false)} />);
  });
}
