/**
 * Fenêtre « Nouveau schéma » (chantier SCHEMAS) : titre, sorte de schéma et, si la méthode en a plusieurs, type de document.
 * Le type vient de la méthode du projet (usage « document ») : aucun type n'est écrit en dur. Le schéma créé est un document
 * du projet (version 1), ouvert aussitôt dans l'éditeur.
 */
import { useRef, useState, type FormEvent } from 'react';
import { emptyDiagram, WHITEBOARD_TEMPLATES, whiteboardFromTemplate, type AnyDiagramKind } from '../../../core/diagrams';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { DIAGRAM_KIND_CHOICES } from './kinds';

const TITLE_MAX = 500;

export function NewDiagramDialog({ ctx, onClose, onDone }: { ctx: ProjectContext; onClose: () => void; onDone: (documentId: string) => void }) {
  const types = typesWithTrait(ctx.method.definition, 'document');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<AnyDiagramKind>(DIAGRAM_KIND_CHOICES[0]!.kind);
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [template, setTemplate] = useState(WHITEBOARD_TEMPLATES[0]!.key);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // Un double clic ne crée qu'un schéma : le verrou est posé avant tout rendu.
  const submitting = useRef(false);
  const canSubmit = title.trim() !== '' && typeKey !== '' && !busy;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const choice = DIAGRAM_KIND_CHOICES.find((c) => c.kind === kind)!;
      const created = await call('documents.createDiagram', { projectId: ctx.project.id, typeKey, title: title.trim(), content: kind === 'whiteboard' ? whiteboardFromTemplate(template) : emptyDiagram(kind, kind === 'mindmap' ? title.trim().slice(0, 300) : choice.firstNode) });
      onDone(created.item.id);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Nouveau schéma"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="diagrams-new" disabled={!canSubmit}>
            Créer le schéma
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="diagrams-new" onSubmit={submit}>
        <FormField label="Titre du schéma" htmlFor="diagrams-new-title" required>
          <input id="diagrams-new-title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
        <fieldset className="form-field diagrams-kinds">
          <legend>Sorte de schéma</legend>
          {DIAGRAM_KIND_CHOICES.map((c) => (
            <label key={c.kind} className="diagrams-kind">
              <input type="radio" name="diagrams-new-kind" value={c.kind} checked={kind === c.kind} onChange={() => setKind(c.kind)} />{' '}
              <span>
                {c.label} <span className="muted small diagrams-kind-hint">{c.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {kind === 'whiteboard' && (
          <FormField label="Point de départ" htmlFor="diagrams-new-template">
            <select id="diagrams-new-template" value={template} onChange={(e) => setTemplate(e.target.value)}>
              {WHITEBOARD_TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.label} : {t.hint}</option>)}
            </select>
          </FormField>
        )}
        {types.length > 1 && (
          <FormField label="Type de document" htmlFor="diagrams-new-type">
            <select id="diagrams-new-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
              {types.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <p className="muted small">Le schéma est rangé parmi les documents du projet. Chaque enregistrement fait une nouvelle version ; les versions précédentes sont gardées.</p>
      </form>
    </Modal>
  );
}
