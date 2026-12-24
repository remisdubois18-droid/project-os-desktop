/**
 * Sorties qui coupent forcément le micro (G-reunions-1) : fermer la fenêtre, changer d'Espace de travail. Les autres (étape, autre
 * réunion, rubrique, raccourci, autre projet) ne coupent rien : la capture vit hors des écrans, le bandeau la suit.
 *
 * - **Question d'abord**, avec les mots de l'enregistrement : continuer arrête et garde ce qui est enregistré ; refuser laisse tout en place.
 * - **Fermeture sans question possible** (« Quitter » du système, mise à jour) : l'enregistrement est arrêté et gardé avant la fermeture
 *   (`registerBeforeClose`, 3 secondes au plus ; au-delà, l'Espace de travail le montre « interrompu », à garder ou à supprimer).
 */
import { registerBeforeClose, registerCover, registerSpaceExit } from '../../components/before-close';
import { askConfirm, type ConfirmRequest } from '../../components/confirm-dialog';
import { handleCloseRequest, presenterRefusesLock, registerClosePresenter, type ClosePresenter } from '../../components/leave-guard';
import { liveCapture, type LiveCapture } from './live-capture';

/** La place de l'écran qui répond à la fermeture est unique : reprise à cet intervalle si un autre écran l'a prise puis rendue. */
const CLAIM_MS = 1000;

export const captureExitQuestion = (title: string): ConfirmRequest => ({
  title: 'Arrêter l’enregistrement ?',
  message: `L’enregistrement de la réunion « ${title} » n’est pas terminé.\nSi vous quittez, il s’arrête. Ce qui est déjà enregistré est gardé dans la réunion.`,
  confirmLabel: 'Arrêter et quitter',
  cancelLabel: 'Continuer l’enregistrement',
  danger: false,
});

/** Pose la question, puis arrête et garde. `true` : plus rien n'est enregistré, la sortie peut se faire. */
export async function endBeforeExit(capture: LiveCapture = liveCapture, ask: (r: ConfirmRequest) => Promise<boolean> = askConfirm): Promise<boolean> {
  const running = capture.view().running;
  if (!running) return true;
  // Arrêt déjà demandé : plus rien à demander, sa fin est attendue.
  if (!running.ending && !(await ask(captureExitQuestion(running.meeting.title)))) return false;
  try {
    await capture.finish(true);
    return true;
  } catch (e) {
    // Pas gardé : la personne reste, le bandeau et le panneau disent pourquoi.
    capture.report(running.meeting, e);
    return false;
  }
}

/**
 * L'urne d'un sondage couvre toute la fenêtre, bandeau compris : le micro n'y reste jamais ouvert sans témoin. Pause d'abord, avec l'accord de
 * la personne ; pause impossible, l'urne ne s'ouvre pas.
 */
export async function pauseBeforeCover(capture: LiveCapture = liveCapture, ask: (r: ConfirmRequest) => Promise<boolean> = askConfirm): Promise<boolean> {
  const running = capture.view().running;
  if (!running || running.paused || running.stopped || running.ending) return true;
  const agreed = await ask({
    title: 'Mettre l’enregistrement en pause ?',
    message: `L’enregistrement de la réunion « ${running.meeting.title} » est en cours. L’urne le masquerait : il se met en pause pendant le vote. Reprenez-le ensuite.`,
    confirmLabel: 'Mettre en pause et ouvrir l’urne',
    cancelLabel: 'Continuer l’enregistrement',
    danger: false,
  });
  if (!agreed) return false;
  try {
    await capture.pause();
  } catch (e) {
    capture.report(running.meeting, e);
  }
  const now = capture.view().running;
  return !now || now.paused || now.stopped;
}

/** Surveille ces sorties tant que le bandeau est monté (tout l'Espace de travail) ; rend l'arrêt. */
export function guardCaptureExits(capture: LiveCapture = liveCapture): () => void {
  let release: (() => void) | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let asking = false;
  const presenter: ClosePresenter = {
    // La saisie d'un autre écran reste gardée par `dirtyGuards()` : la fermeture la redemande une fois l'enregistrement gardé.
    guarded: true,
    dirty: capture.isOpen,
    ask: () => {
      if (asking) return;
      asking = true;
      void endBeforeExit(capture)
        .then((ended) => {
          if (!ended) return;
          follow();
          handleCloseRequest();
        })
        .finally(() => (asking = false));
    },
  };
  // Une urne ouverte garde la place : elle refuse déjà la fermeture.
  const claim = () => {
    if (!presenterRefusesLock()) release = registerClosePresenter(presenter);
  };
  const follow = () => {
    if (capture.isOpen()) {
      if (timer) return;
      claim();
      timer = setInterval(claim, CLAIM_MS);
      return;
    }
    if (timer) clearInterval(timer);
    timer = null;
    release?.();
    release = null;
  };
  const off = [capture.subscribe(follow), registerBeforeClose(() => (capture.isOpen() ? capture.finish(true) : undefined)), registerSpaceExit(() => endBeforeExit(capture)), registerCover(() => pauseBeforeCover(capture))];
  follow();
  return () => {
    for (const f of off) f();
    if (timer) clearInterval(timer);
    timer = null;
    release?.();
  };
}
