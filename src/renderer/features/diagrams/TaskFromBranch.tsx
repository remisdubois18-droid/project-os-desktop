/**
 * « Créer une tâche depuis cette branche » (chantier SCHEMAS, **T2b : ajout de la coordination, retirable**). Bouton du panneau
 * du nœud, pour une branche libre : la personne choisit le type parmi ceux de la méthode ; la suite `runTaskFromBranch` crée la
 * tâche puis enregistre le schéma avec son lien, en un seul lot (DATA-01, D-351) : si l'enregistrement échoue, rien n'est écrit.
 * L'action est proposée sur un projet modifiable.
 */
import { useState } from 'react';
import type { DiagramModel } from '../../../core/diagrams';
import { atomicWhy, call, notSavedSentence, runAtomically, withBatch, type Atomic } from '../../api/client';
import { Button, FormField } from '../../components/ui';
import { hasItemRight } from '../../../core/domain/project-writable';
import type { ProjectContext } from '../types';
import type { OpResult } from './model-ops';
import { branchTaskTypes, runTaskFromBranch, nodeWord, taskFromBranchSentence, theNode, unsavedLink, type BranchCall } from './task-from-branch-run';

export interface TaskFromBranchProps {
  ctx: ProjectContext;
  model: DiagramModel;
  selectedId: string;
  readOnly: boolean;
  dirty: boolean;
  documentId: string;
  baseVersion: number;
  baseVersionId: string;
  /** `base` : modèle sur lequel l'opération a été calculée (il part dans la pile d'annulation) ; par défaut, celui de l'écran. */
  apply(op: OpResult, base?: DiagramModel): void;
  /** Modèle à jour, libellé en cours de saisie compris (`null` : libellé refusé, rien n'est fait). */
  current(): DiagramModel | null;
  /** `base` : modèle envoyé ; l'écran peut avoir changé depuis. */
  saved(model: DiagramModel, version: number, versionId: string, base: DiagramModel): void;
  announce(message: string): void;
}

export function TaskFromBranch({ ctx, model, selectedId, readOnly, dirty, documentId, baseVersion, baseVersionId, apply, current, saved, announce }: TaskFromBranchProps) {
  const projectId = ctx.project.id;
  const types = branchTaskTypes(ctx.method.definition).filter((t) => hasItemRight(ctx.project, ctx.method.definition, t.key));
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [busy, setBusy] = useState(false);

  const node = model.nodes.find((n) => n.id === selectedId);
  if (readOnly || types.length === 0 || !node || node.itemId !== undefined) return null;

  const word = nodeWord(model);
  const run = async () => {
    // Le libellé en cours de saisie entre d'abord dans le modèle : il devient le titre de la tâche.
    const base = current();
    if (!base) return;
    setBusy(true);
    try {
      // Lot (DATA-01, D-351) : la tâche et la version du schéma qui la relie, en entier ou pas du tout.
      const { result: got, rolledBack, why } = await runAtomically(
        withBatch as unknown as Atomic<BranchCall>,
        call as unknown as BranchCall,
        (c) => runTaskFromBranch(c, { projectId, documentId, baseVersion, baseVersionId, model: base, nodeId: selectedId, typeKey }),
        (r) => !!r.item && r.linked,
      );
      if (rolledBack && got.failures.length === 0) {
        announce(notSavedSentence(why ?? 'échec inattendu'));
        return;
      }
      const result = rolledBack ? { ...got, item: null, linked: false, version: null, versionId: null, model: null } : got;
      if (result.item && result.linked && result.model && result.version !== null && result.versionId !== null) saved(result.model, result.version, result.versionId, base);
      else {
        // Sans lot seulement (jamais à l'écran) : tâche créée mais schéma non enregistré, la branche est reliée à l'écran.
        const link = unsavedLink(result, base, selectedId);
        if (link) apply(link.op, link.base);
      }
      announce(taskFromBranchSentence(result, word));
    } catch (e) {
      announce(notSavedSentence(atomicWhy(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="diagrams-task-from-branch" data-testid="diagram-task-from-branch">
      <summary className="small">Créer une tâche depuis cette {word}</summary>
      <p className="muted small">
        La tâche est créée dans le projet, avec le libellé de {theNode(word)} pour titre, et le schéma est enregistré avec son lien{dirty ? ' (et vos changements en cours)' : ''}, en une seule fois : si l’un des deux
        échoue, rien n’est écrit.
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
        Créer la tâche et relier {theNode(word)}
      </Button>
    </details>
  );
}
