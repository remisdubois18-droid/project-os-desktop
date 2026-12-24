/** Éditeur de page, chargé à la demande (D-590) : Lexical n'entre pas dans le premier chargement de l'application. */
import { Component, Suspense, lazy, type ReactNode } from 'react';
import { Spinner } from '../../ui';
import type { PageEditorProps } from './PageEditorCore';

const Core = lazy(() => import('./PageEditorCore').then((m) => ({ default: m.PageEditorCore })));

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <p className="banner banner-warning" role="alert">
        La page n’a pas pu s’ouvrir en écriture. Rien n’est perdu : fermez-la, puis rouvrez-la, ou modifiez le fichier dans l’éditeur du poste.
      </p>
    );
  }
}

export function PageEditor(props: PageEditorProps) {
  return (
    <Boundary>
      <Suspense fallback={<Spinner />}>
        <Core {...props} />
      </Suspense>
    </Boundary>
  );
}
