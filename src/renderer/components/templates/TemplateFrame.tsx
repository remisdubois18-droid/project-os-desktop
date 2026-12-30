/** Cadre commun des éditeurs de modèles (D-736) : retour, nom, versions précédentes, copie et enregistrement. */
import { useId, useState, type ReactNode } from 'react';
import type { TemplateFamily } from '../../../core/templates';
import { DraftNotKept, ownCopy, WaitingDrafts } from '../draft-copy';
import { useInTeam } from '../message-templates';
import { Button, ErrorBanner, FormField } from '../ui';
import { UndoButtons } from '../undo/UndoButtons';
import { TEMPLATE_TITLE_LIMIT } from './template-gestures';
import { TemplateVersionsDialog } from './TemplateVersionsDialog';
import type { TemplateDraft } from './use-template-draft';
import './templates.css';

export const BACK_TO_TEMPLATES = 'Retour aux modèles';

export function TemplateFrame<C>({ family, draft, kind, className, testId, onRestored, children }: {
  family: TemplateFamily;
  draft: TemplateDraft<C>;
  /** Sorte de modèle, écrite sous son nom. */
  kind: string;
  className?: string;
  testId: string;
  /** Une version est revenue : l'éditeur relit le modèle. */
  onRestored: () => void;
  children: ReactNode;
}) {
  const inTeam = useInTeam();
  const id = useId();
  const [versions, setVersions] = useState(false);
  const { saved, isDirty, busy, canSave } = draft;
  return (
    <div className={`page template-frame ${className ?? ''}`} data-testid={testId} {...ownCopy(draft.copy)}>
      <header className="template-frame-head">
        <Button variant="ghost" onClick={() => void draft.back()}>{BACK_TO_TEMPLATES}</Button>
        <div>
          <h1>{saved.title}</h1>
          <span className="small muted" role="status">
            {kind} · {isDirty ? 'Modifications non enregistrées' : 'Tout est enregistré'}
            {inTeam && ` · ${saved.shared ? 'Toute l’équipe voit ce modèle' : 'Sur cet ordinateur seulement'}`}
          </span>
        </div>
        <Button variant="ghost" disabled={isDirty} title={isDirty ? 'Enregistrez d’abord vos modifications.' : undefined} onClick={() => setVersions(true)}>Versions précédentes…</Button>
        <Button disabled={busy || !canSave} onClick={() => void draft.saveCopy()}>Enregistrer une copie…</Button>
        <Button variant="primary" data-shortcut="save" disabled={busy || !isDirty || !canSave} onClick={() => void draft.save()}>Enregistrer</Button>
      </header>
      <ErrorBanner error={draft.error} />
      {!isDirty && <WaitingDrafts {...draft.copyOf} latestVersion={saved.rev} onResume={draft.resume} />}
      <DraftNotKept copy={draft.copy} />
      <div className="template-frame-name">
        <FormField label="Nom du modèle" htmlFor={`${id}-title`} required>
          <input id={`${id}-title`} value={draft.title} maxLength={TEMPLATE_TITLE_LIMIT} onChange={(e) => draft.setTitle(e.target.value)} />
        </FormField>
        {draft.undo && <UndoButtons history={draft.undo.history} onStep={draft.undo.step} disabled={busy} />}
      </div>
      {children}
      {versions && <TemplateVersionsDialog family={family} id={saved.id} title={saved.title} onClose={() => setVersions(false)} onRestored={onRestored} />}
    </div>
  );
}
