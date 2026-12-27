/** « Garder pour tous les projets… » depuis la fiche (D-716) : la tâche, ses sous-tâches, leurs jours, leurs enchaînements et leurs rôles. */
import { useMemo, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { nameRoles, PROJECT_TEMPLATE_ROLE_LABEL_MAX } from '../../../../core/project-templates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { plural } from '../../../components/text';
import { KeepTemplateDialog } from '../../../components/work-templates/KeepTemplateDialog';
import type { CopyCall } from '../project-copy/project-copy-run';
import { contentCounts, keptOutSentences } from '../project-templates/template-texts';
import '../project-templates/project-templates.css';
import { readTaskTemplate } from './task-template-run';

export const KEEP_TASK_ENTRY = 'Garder pour tous les projets…';
const REREAD = 'Les titres, descriptions et autres réponses restent tels quels : relisez les noms, dates et montants écrits dedans.';
const NOT_KEPT = 'Les statuts, commentaires, fichiers, temps passés et automatismes ne sont pas gardés. Les cases sont décochées.';

export function KeepTaskDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(new Map());
  // Lue une fois : une relecture pendant la saisie déplacerait les rôles.
  const read = useQuery(() => readTaskTemplate(call as unknown as CopyCall, item.projectId, item.id), [item.id], () => false);
  const made = read.data ?? null;
  const task = useMemo(() => (made?.ok ? nameRoles(made.content, labels) : null), [made, labels]);
  const named = made?.ok ? made.named : [];
  return (
    <KeepTemplateDialog
      kind="task"
      name={item.title}
      projectId={item.projectId}
      content={task && { kind: 'task', task }}
      refusal={read.error?.message ?? (made && !made.ok ? made.message : null)}
      left={made?.ok ? [...(made.below > 0 ? [`${plural(made.below, 'sous-élément n’est pas repris', 'sous-éléments ne sont pas repris')} : réunions, éléments archivés, et ce qui est rangé dessous.`] : []), ...keptOutSentences(made.lost), NOT_KEPT, REREAD] : []}
      onClose={onClose}
    >
      {made?.ok && task && (
        <>
          {made.roles.length > 0 && (
            <fieldset className="project-template-choices">
              <legend>Rôles</legend>
              <p className="small muted">Le modèle garde le rôle, jamais le nom de la personne.</p>
              <ul className="project-template-roles">
                {made.roles.map((r) => (
                  <li key={r.key}>
                    <label htmlFor={`keep-task-${r.key}`}>
                      {r.person} {r.profile && <span className="small muted">(profil à pourvoir)</span>} <span className="small muted">({plural(r.held, 'tâche ou case', 'tâches ou cases')})</span>
                    </label>
                    <input id={`keep-task-${r.key}`} value={labels.get(r.key) ?? r.label} maxLength={PROJECT_TEMPLATE_ROLE_LABEL_MAX} placeholder="Sans rôle" onChange={(e) => setLabels(new Map(labels).set(r.key, e.target.value))} />
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <p role="status" data-testid="keep-task-counts">Le modèle aura {contentCounts(task)}.</p>
          {named.length > 0 && (
            <p className="rule rule-warning" role="status">
              <strong>Un texte cite peut-être une personne :</strong> {named.slice(0, 5).map((t) => `« ${t} »`).join(', ')}{named.length > 5 && ` et ${named.length - 5} de plus`}. Corrigez-le d’abord dans le projet.
            </p>
          )}
        </>
      )}
    </KeepTemplateDialog>
  );
}
