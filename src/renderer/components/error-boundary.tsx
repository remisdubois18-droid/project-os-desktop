/**
 * Barrière d'erreur de l'affichage (audit du 21/12/2026, RCI-02). Sans elle, une erreur pendant l'affichage d'un écran démontait
 * toute l'interface : fenêtre grise, sans menu ni message, saisie perdue. Posée à trois niveaux :
 *
 * - `window` : autour de toute l'application (`main.tsx`) — « Project OS a rencontré un problème » et « Recharger la fenêtre » ;
 * - `screen` : autour du contenu de chaque écran de l'espace (`WorkspaceLayout.tsx`) et de l'onglet ouvert d'un projet
 *   (`ProjectPage.tsx`, V-10) — le menu reste utilisable, « Réessayer cet écran » ; changer d'écran efface l'incident (`resetKey`) ;
 * - `dialog` : dans le corps d'une fenêtre de dialogue (`Modal`) — sa croix de fermeture reste disponible.
 *
 * L'erreur est écrite au journal technique du poste (`techlog.note`) : classe et endroits du code seulement, jamais le message
 * (`core/domain/error-trace.ts`). Écrire ne fait jamais échouer l'écran de repli.
 *
 * Chaque barrière porte aussi l'encart commun des lectures en échec (reste de RCI-03, `read-failures.tsx`).
 *
 * Volontairement sans les composants de `ui.tsx` (`Button`) : `Modal` y importe cette barrière.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { errorNameOf, stackFramesOf } from '../../core/domain/error-trace';
import type {} from '../api/client'; // déclaration de `window.projectOs`
import { DialogReadZone, ReadZone } from './read-failures';
import { typingNet } from './typing-net';

export type ErrorBoundaryLevel = 'window' | 'screen' | 'dialog';

/** Textes du repli, par niveau. */
export const ERROR_BOUNDARY_TEXT: Readonly<Record<ErrorBoundaryLevel, { title: string; detail: string; action: string }>> = Object.freeze({
  window: {
    title: 'Project OS a rencontré un problème',
    detail: 'L’affichage s’est interrompu. Les données déjà enregistrées ne sont pas touchées ; une saisie en cours non enregistrée peut être perdue.',
    action: 'Recharger la fenêtre',
  },
  screen: {
    title: 'Cet écran a rencontré un problème',
    detail: 'Les données déjà enregistrées ne sont pas touchées. Le menu reste disponible pour aller ailleurs.',
    action: 'Réessayer cet écran',
  },
  dialog: {
    title: 'Cette fenêtre a rencontré un problème',
    detail: 'Les données déjà enregistrées ne sont pas touchées. Vous pouvez réessayer ou fermer la fenêtre.',
    action: 'Réessayer',
  },
});

/** Écrit l'erreur au journal technique du poste ; ne lève jamais (pas de pont : écran ouvert hors de l'application). */
export function reportRenderError(level: ErrorBoundaryLevel, error: unknown): void {
  try {
    const bridge = typeof window !== 'undefined' ? window.projectOs : undefined;
    if (!bridge) return;
    const errorName = errorNameOf(error);
    const frames = stackFramesOf(error);
    void bridge
      .invoke('techlog.note', { where: level, ...(errorName ? { errorName } : {}), ...(frames ? { frames } : {}) })
      .catch(() => undefined);
  } catch {
    /* Journal indisponible : le repli s'affiche quand même. */
  }
}

interface Props {
  level: ErrorBoundaryLevel;
  /** Valeur qui, en changeant (autre écran), efface l'incident et réaffiche le contenu. */
  resetKey?: string;
  /** Prévenu quand l'affichage échoue (V-10 : l'onglet en panne n'est pas retenu comme onglet de réouverture). */
  onFail?: () => void;
  /** Cadre du repli : une fiche qui échoue avant sa propre fenêtre reste une fenêtre, avec sa croix (V-10). */
  frame?: (panel: ReactNode) => ReactNode;
  children: ReactNode;
}

interface State {
  failed: boolean;
  /** Dernière `resetKey` vue. */
  seenKey: string | undefined;
  /** Numéro d'essai : « Réessayer » remonte le contenu à neuf. */
  attempt: number;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { failed: false, seenKey: props.resetKey, attempt: 0 };
  }

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey === state.seenKey) return null;
    // Autre écran demandé : un incident en cours est effacé et le contenu réaffiché.
    return state.failed ? { seenKey: props.resetKey, failed: false, attempt: state.attempt + 1 } : { seenKey: props.resetKey };
  }

  override componentDidCatch(error: unknown, _info: ErrorInfo): void {
    reportRenderError(this.props.level, error);
    // Le texte qui était à l'écran a disparu avec lui : sa copie reste, et se propose tout de suite (D-1400).
    typingNet.get()?.screenFailed();
    this.props.onFail?.();
  }

  private retry = (): void => {
    if (this.props.level === 'window') {
      window.location.reload();
      return;
    }
    this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));
  };

  override render(): ReactNode {
    const { level, children } = this.props;
    if (!this.state.failed) return <ErrorBoundaryContent key={this.state.attempt} zone={level === 'dialog' && !this.props.frame ? 'dialog' : this.props.frame ? 'around-dialog' : 'page'}>{children}</ErrorBoundaryContent>;
    const text = ERROR_BOUNDARY_TEXT[level];
    const Title = level === 'window' ? 'h1' : 'h2';
    const panel = (
      <div
        className={`error-boundary error-boundary-${level} banner banner-error`}
        role="alert"
        data-error-boundary={level}
        style={level === 'window' ? { margin: 24 } : undefined}
      >
        <Title className="error-boundary-title">{text.title}</Title>
        <p>{text.detail}</p>
        <p>
          <button type="button" className="btn btn-primary" onClick={this.retry}>
            {text.action}
          </button>
        </p>
      </div>
    );
    return this.props.frame ? this.props.frame(panel) : panel;
  }
}

/**
 * Contenu protégé : sa clé change à chaque essai, pour le remonter à neuf. Il porte aussi l'encart commun des lectures en échec
 * (`read-failures.tsx`) : une barrière d'erreur et cet encart couvrent les mêmes zones de l'écran.
 */
function ErrorBoundaryContent({ zone, children }: { zone: 'page' | 'dialog' | 'around-dialog'; children: ReactNode }) {
  if (zone === 'dialog') return <DialogReadZone>{children}</DialogReadZone>;
  return <ReadZone awaitsDialog={zone === 'around-dialog'}>{children}</ReadZone>;
}
