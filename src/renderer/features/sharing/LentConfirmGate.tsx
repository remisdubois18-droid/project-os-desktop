/**
 * Fenêtre de confirmation avant modification d'un projet donné (F3B, D-87 (2)). Montée une fois dans l'espace
 * (`WorkspaceLayout`) : le client (`api/client.ts`, `onLentConfirmRequest`) l'ouvre quand le service refuse une écriture
 * (`lent_confirmation_required`) et rejoue l'appel une fois si la personne répond « Modifier quand même ». Aucun écran n'est
 * modifié un par un ; c'est un dialogue par-dessus la page, il ne pousse rien. Le focus initial est sur « Ne rien modifier »
 * (Échap fait de même) ; à la fermeture le focus revient au contrôle qui avait lancé l'appel, sinon à un contrôle visible.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { onLentConfirmRequest, type LentConfirmRequest } from '../../api/client';
import { Button, Modal } from '../../components/ui';
import { lentConfirmView } from './lent-confirm-messages';

interface Pending {
  request: LentConfirmRequest;
  answer: (ok: boolean) => void;
}

/** Rend le focus : au déclencheur s'il est encore dans la page, sinon au premier contrôle visible du contenu. */
function restoreFocus(trigger: HTMLElement | null): void {
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return; // déjà rendu (par le dialogue ou par la page)
    if (trigger?.isConnected) {
      trigger.focus();
      return;
    }
    document.querySelector<HTMLElement>('main button, main a[href], main input, [role="main"] button, .content button')?.focus();
  });
}

export function LentConfirmGate() {
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  pendingRef.current = pending;

  useEffect(() => {
    onLentConfirmRequest(
      (request) =>
        new Promise<boolean>((resolve) => {
          setPending({ request, answer: resolve });
        }),
    );
    return () => {
      onLentConfirmRequest(null);
      pendingRef.current?.answer(false);
    };
  }, []);

  if (!pending) return null;
  const view = lentConfirmView(pending.request.refusal);
  const finish = (ok: boolean): void => {
    pending.answer(ok);
    setPending(null);
    restoreFocus(pending.request.trigger);
  };
  // Portail en fin de page : à pile égale (z-index) la fenêtre de confirmation doit se trouver AU-DESSUS d'une fiche déjà ouverte
  // (constat de l'e2e : montée avant la page, elle restait dessous et n'était pas cliquable).
  return createPortal(
    <Modal
      key={pending.request.refusal.token}
      title={view.title}
      onClose={() => finish(false)}
      footer={
        <>
          <Button variant="secondary" data-autofocus data-lent-decline onClick={() => finish(false)}>
            {view.declineLabel}
          </Button>
          <Button variant="primary" data-lent-confirm onClick={() => finish(true)}>
            {view.confirmLabel}
          </Button>
        </>
      }
    >
      <p data-lent-body>{view.body}</p>
    </Modal>,
    document.body,
  );
}
