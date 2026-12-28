/**
 * Créer ou corriger un modèle de schéma, depuis « Modèles » (D-687, D-735) : cartes d'idées, procédures et tableaux blancs dessinés une fois, proposés comme
 * point de départ dans l'onglet « Schémas » de chaque projet. Le projet en prend une copie ; changer le modèle ne change pas ses schémas.
 */
import { useRef, useState, type FormEvent } from 'react';
import type { DiagramTemplate } from '../../../core/contracts/api/documents';
import { DIAGRAM_TEMPLATE_TITLE_MAX, type AnyDiagramKind } from '../../../core/diagrams';
import { call } from '../../api/client';
import { CreateCard } from '../../components/CreateCard';
import { useInTeam } from '../../components/message-templates';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { BACK_TO_TEMPLATES } from '../../components/templates/TemplateFrame';
import { useOpenTemplate } from '../../components/templates/use-open-template';
import { useRunner } from '../../components/use-runner';
import { DiagramEditor } from './DiagramEditor';
import { templateExtras } from './extras';
import { DIAGRAM_KIND_CHOICES, DIAGRAM_KIND_LABELS } from './kinds';
import { useProposedDiagram } from './proposed-diagram';
import { useStartingPoint } from './starting-point';
import './diagrams.css';

export const DIAGRAM_TEMPLATES_KEY = 'diagram-templates';

export function DiagramTemplatesPage() {
  const [creating, setCreating] = useState<AnyDiagramKind | null>(null);
  const cards = useRef<HTMLDivElement>(null);
  const { open, setOpen, toTemplates } = useOpenTemplate(DIAGRAM_TEMPLATES_KEY, () => cards.current?.querySelector('button')?.focus());

  if (open) {
    return (
      <div className="page">
        <DiagramEditor key={open} ctx={null} documentId={open} onClose={toTemplates} extras={templateExtras} />
      </div>
    );
  }
  return (
    <div className="page documents-page" data-testid="diagram-templates">
      <Button variant="ghost" onClick={toTemplates}>{BACK_TO_TEMPLATES}</Button>
      <header className="page-header">
        <div>
          <h1>Nouveau modèle de schéma</h1>
          <p className="muted">Un modèle sert de point de départ dans l’onglet « Schémas » de tous vos projets.</p>
        </div>
      </header>
      <section className="template-create" aria-labelledby="diagram-template-create">
        <h2 id="diagram-template-create">Quelle sorte de schéma ?</h2>
        <div className="template-create-cards" ref={cards}>
          {DIAGRAM_KIND_CHOICES.map((c) => (
            <CreateCard key={c.kind} kind={c.kind} label={c.label} hint={c.hint[0]!.toUpperCase() + c.hint.slice(1)} onClick={() => setCreating(c.kind)} />
          ))}
        </div>
      </section>
      {creating && (
        <NewTemplateDialog
          kind={creating}
          onClose={() => setCreating(null)}
          onDone={(t) => {
            setCreating(null);
            setOpen(t.id);
          }}
        />
      )}
    </div>
  );
}

function NewTemplateDialog({ kind, onClose, onDone }: { kind: AnyDiagramKind; onClose: () => void; onDone: (t: DiagramTemplate) => void }) {
  const [title, setTitle] = useState('');
  const { run, error, busy } = useRunner({ once: true });
  const start = useStartingPoint(kind);
  const ai = useProposedDiagram(kind, undefined, (d) => setTitle((t) => t.trim() || d.title));
  const inTeam = useInTeam();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const made = await run(async () => call('documents.createDiagramTemplate', { title: title.trim(), content: ai.picked ? ai.picked.content : await start.content(title.trim()) }), 'Modèle créé');
    if (made) onDone(made);
  };
  if (ai.dialog) return ai.dialog;
  return (
    <Modal
      title={`Nouveau modèle : ${DIAGRAM_KIND_LABELS[kind].toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="diagram-template-new" disabled={busy || !title.trim()}>
            Créer et dessiner
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="diagram-template-new" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="diagram-template-name" required>
          <input id="diagram-template-name" value={title} maxLength={DIAGRAM_TEMPLATE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
        {ai.entry && <p>{ai.entry}</p>}
        {ai.summary ?? start.field}
        {inTeam && <p className="muted small">Il reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.</p>}
      </form>
    </Modal>
  );
}
