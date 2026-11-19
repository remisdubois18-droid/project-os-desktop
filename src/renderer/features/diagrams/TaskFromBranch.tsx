/**
 * « Créer une tâche depuis cette branche » (chantier SCHEMAS, **T2b : ajout de la coordination, retirable**). Bouton du panneau
 * du nœud, pour une branche libre : la personne choisit le type parmi ceux de la méthode ; la suite `runTaskFromBranch` crée la
 * tâche puis enregistre le schéma avec son lien. Les deux opérations ne sont pas atomiques : l'écran le dit avant et après.
 * Le droit de créer est lu sans trace (`permissionFor`) : sans lui, l'action n'est pas proposée et aucun appel n'est fait.
 */
import { useEffect, useState } from 'react';
import type { DiagramModel } from '../../../core/diagrams';
import { call } from '../../api/client';
import { permissionFor } from '../../components/permissions';
import { Button, FormField } from '../../components/ui';
import type { ProjectContext } from '../types';
import type { OpResult } from './model-ops';
import { branchTaskTypes, runTaskFromBranch, taskFromBranchSentence, unsavedLink, type BranchCall } from './task-from-branch-run';

export interface TaskFromBranchProps {
  ctx: ProjectContext;
  model: DiagramModel;
  selectedId: string;
  readOnly: boolean;
  dirty: boolean;
  documentId: string;
  baseVersion: number;
  /** `base` : modèle sur lequel l'opération a été calculée (il part dans la pile d'annulation) ; par défaut, celui de l'écran. */
  apply(op: OpResult, base?: DiagramModel): void;
  /** Modèle à jour, libellé en cours de saisie compris (`null` : libellé refusé, rien n'est fait). */
  current(): DiagramModel | null;
  saved(model: DiagramModel, version: number): void;
  announce(message: string): void;
}

export function TaskFromBranch({ ctx, model, selectedId, readOnly, dirty, documentId, baseVersion, apply, current, saved, announce }: TaskFromBranchProps) {
  const projectId = ctx.project.id;
  const types = branchTaskTypes(ctx.method.definition);
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [mayCreate, setMayCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void permissionFor('items.create', projectId).then(
      (p) => alive && setMayCreate(p !== 'no'),
      () => alive && setMayCreate(false),
    );
    return () => {
      alive = false;
    };
  }, [projectId]);

  const node = model.nodes.find((n) => n.id === selectedId);
  if (readOnly || !mayCreate || types.length === 0 || !node || node.itemId !== undefined) return null;

  const run = async () => {
    // Le libellé en cours de saisie entre d'abord dans le modèle : il devient le titre de la tâche.
    const base = current();
    if (!base) return;
    setBusy(true);
    try {
      const result = await runTaskFromBranch(call as unknown as BranchCall, { projectId, documentId, baseVersion, model: base, nodeId: selectedId, typeKey });
      if (result.item && result.linked && result.model && result.version !== null) saved(result.model, result.version);
      else {
        // Tâche créée mais schéma non enregistré : la branche est reliée à l'écran (sur la base fondue), la personne peut encore enregistrer.
        const link = unsavedLink(result, base, selectedId);
        if (link) apply(link.op, link.base);
      }
      announce(taskFromBranchSentence(result));
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="diagrams-task-from-branch" data-testid="diagram-task-from-branch">
      <summary className="small">Créer une tâche depuis cette branche</summary>
      <p className="muted small">
        Deux opérations se suivent : la tâche est créée dans le projet, avec le libellé de la branche pour titre, puis le schéma est enregistré avec son lien{dirty ? ' (et vos changements en cours)' : ''}. Si la seconde échoue, la tâche existe
        quand même.
      </p>
      {types.length > 1 && (
        <FormField label="Type de la tâche" htmlFor="diagrams-task-type">
          <select id="diagrams-task-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
            {types.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      <Button size="sm" disabled={busy || typeKey === '' || node.label.trim() === ''} onClick={() => void run()} data-testid="diagram-task-create">
        Créer la tâche et relier la branche
      </Button>
    </details>
  );
}
