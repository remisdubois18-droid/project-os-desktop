/**
 * Fenêtre « Nouveau schéma » (chantier SCHEMAS) : titre, sorte de schéma et, si la méthode en a plusieurs, type de document.
 * Le type vient de la méthode du projet (usage « document ») : aucun type n'est écrit en dur. Le schéma créé est un document
 * du projet (version 1), ouvert aussitôt dans l'éditeur.
 */
import { useRef, useState, type FormEvent } from 'react';
import type { ApiResult } from '../../../core/contracts/api';
import { orgChartFrom, type AnyDiagramKind, type AnyDiagramModel, type DiagramModel, type OrgPerson } from '../../../core/diagrams';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { DIAGRAM_KIND_CHOICES } from './kinds';
import { OrgChartStart } from './OrgChartStart';
import { ProcedureStart } from './ProcedureStart';
import { useProposedDiagram } from './proposed-diagram';
import { VisioChoice } from './VisioChoice';
import { useStartingPoint } from './starting-point';

const TITLE_MAX = 500;
/** Étapes qui tiennent lisiblement sur une ligne. */
const LONG_ROW = 6;

export function NewDiagramDialog({ ctx, onClose, onDone }: { ctx: ProjectContext; onClose: () => void; onDone: (documentId: string) => void }) {
  const types = typesWithTrait(ctx.method.definition, 'document');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<AnyDiagramKind>(DIAGRAM_KIND_CHOICES[0]!.kind);
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const start = useStartingPoint(kind);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [people, setPeople] = useState<OrgPerson[]>([]);
  /** Procédure lue dans un tableau collé (D-963), pas encore rangée. */
  const [steps, setSteps] = useState<DiagramModel | null>(null);
  /** Page d'un fichier Visio reprise comme point de départ (D-725) ; la sorte du schéma vient alors du fichier. */
  const [visio, setVisio] = useState<(ApiResult<'documents.readVisioFile'> & { path: string }) | null>(null);
  const [proposed, setProposed] = useState('');
  const ai = useProposedDiagram(kind, ctx.project.id, (d) => {
    // Le titre proposé suit la proposition ; un titre écrit par la personne reste.
    setTitle((t) => (t.trim() && t !== proposed ? t : d.title));
    setProposed(d.title);
  });
  // Un double clic ne crée qu'un schéma : le verrou est posé avant tout rendu.
  const submitting = useRef(false);
  const canSubmit = title.trim() !== '' && typeKey !== '' && !busy;

  const readVisio = async (path: string, page?: number) => {
    setBusy(true);
    setError(null);
    try {
      const read = await call('documents.readVisioFile', { sourcePath: path, ...(page === undefined ? {} : { page }) });
      setVisio({ ...read, path });
      const wanted = read.fileName.replace(/\.vsdx$/i, '').slice(0, TITLE_MAX);
      // Le titre proposé suit le fichier choisi ; un titre écrit par la personne reste.
      setTitle((t) => (t.trim() && t !== proposed ? t : wanted));
      setProposed(wanted);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };
  const chooseVisio = async () => {
    try {
      const path = await call('shell.chooseFile', { title: 'Fichier Visio à reprendre', filters: [{ name: 'Dessin Visio (.vsdx)', extensions: ['vsdx'] }] });
      if (path) await readVisio(path);
    } catch (err) {
      setError(toApiError(err));
    }
  };
  /** Dessin de départ ; un organigramme part des personnes choisies, déjà rangé de haut en bas. */
  const content = async (): Promise<AnyDiagramModel> => {
    if (visio) return visio.content;
    if (ai.picked) return ai.picked.content;
    if (kind === 'orgchart' && people.length > 0) {
      const { layoutDiagram } = await import('../../components/diagram/layout');
      return layoutDiagram(orgChartFrom(people));
    }
    if (kind === 'procedure' && steps) {
      const { layoutDiagram } = await import('../../components/diagram/layout');
      // Au-delà de quelques étapes, une seule ligne ne se lit plus : la procédure descend, ou passe sur plusieurs rangées si elle a des couloirs.
      return layoutDiagram(steps, steps.nodes.length <= LONG_ROW ? 'across' : steps.lanes?.length ? 'rows' : 'down');
    }
    return start.content(title.trim());
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const created = await call('documents.createDiagram', { projectId: ctx.project.id, typeKey, title: title.trim(), content: await content() });
      onDone(created.item.id);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (ai.dialog) return ai.dialog;
  return (
    <Modal
      title="Nouveau schéma"
      wide={kind === 'orgchart' && !visio}
      unsaved={people.length > 0 || steps !== null || ai.picked !== null}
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
        {visio ? (
          <VisioChoice read={visio} busy={busy} onPage={(page) => void readVisio(visio.path, page)} onDrop={() => setVisio(null)} />
        ) : (
          <>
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
            <p className="diagrams-starts">
              {ai.entry}{' '}
              <Button size="sm" onClick={() => void chooseVisio()} disabled={busy} data-testid="diagram-from-visio">
                Partir d’un fichier Visio…
              </Button>
            </p>
            {ai.summary}
            {!ai.picked && !(kind === 'orgchart' && people.length > 0) && !(kind === 'procedure' && steps) && start.field}
            {!ai.picked && kind === 'procedure' && <ProcedureStart taken={steps} onChange={setSteps} />}
            {!ai.picked && kind === 'orgchart' && <OrgChartStart rows={people} onChange={setPeople} />}
          </>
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
