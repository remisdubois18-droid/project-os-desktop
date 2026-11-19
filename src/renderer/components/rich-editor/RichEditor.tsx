/**
 * Éditeur riche, chargé à la demande (EDITEUR, E2) : Lexical n'entre pas dans le premier chargement de l'application. Pendant le
 * chargement, et si le morceau ne peut pas être lu, la zone garde son `id` et son nom ; la saisie « avec ses marques » reste offerte.
 */
import { Component, Suspense, lazy, type ReactNode } from 'react';
import { Button } from '../ui';
import { RICH_EDITOR_FAILED, RICH_EDITOR_LOADING, RICH_EDITOR_MARKS_MODE } from './labels';
import type { RichEditorProps } from './RichEditorCore';

const Core = lazy(() => import('./RichEditorCore').then((m) => ({ default: m.RichEditorCore })));

class EditorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Waiting({ id, labelledBy, text, onMarksMode }: { id: string; labelledBy: string | undefined; text: string; onMarksMode: (() => void) | undefined }) {
  return (
    <div className="rich-editor">
      <div id={id} className="rich-editor-zone" role="group" aria-labelledby={labelledBy}>
        <p className="muted small" role="status">{text}</p>
      </div>
      {onMarksMode && (
        <Button size="sm" type="button" aria-pressed={false} onClick={onMarksMode}>
          {RICH_EDITOR_MARKS_MODE}
        </Button>
      )}
    </div>
  );
}

export function RichEditor(props: RichEditorProps) {
  const waiting = (text: string) => <Waiting id={props.id} labelledBy={props['aria-labelledby']} text={text} onMarksMode={props.onMarksMode} />;
  return (
    <EditorBoundary fallback={waiting(RICH_EDITOR_FAILED)}>
      <Suspense fallback={waiting(RICH_EDITOR_LOADING)}>
        <Core {...props} />
      </Suspense>
    </EditorBoundary>
  );
}
