/** Plan de projet proposé par l'IA (D-720) : à relire, puis à créer comme projet ou à garder comme modèle. */
import { useState } from 'react';
import type { ProjectTemplate } from '../../../../core/contracts/api/projecttemplates';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dayLabel, shownSpans, type ProjectTemplateContent } from '../../../../core/project-templates';
import { PLAN_NO_TYPE, planTypes } from '../../../../core/providers/propose';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { ProposalDialog } from '../../../components/ai-propose/ProposalDialog';
import { useProposal } from '../../../components/ai-propose/use-proposal';
import { Button, ErrorBanner, FormField } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { latestPublishedMethods } from '../method-choices';
import { CreateFromTemplateDialog } from './CreateFromTemplateDialog';
import { contentCounts } from './template-texts';

export const PROPOSED_PLAN_NAME = 'Plan proposé';

/** Le plan, étape par étape : jours, rôles et ce qu'il faut finir avant. */
export function PlanView({ content, def }: { content: ProjectTemplateContent; def: MethodDefinition }) {
  const spans = shownSpans(content, def);
  const role = new Map(content.roles.map((r) => [r.key, r.label]));
  const title = new Map(content.items.map((i) => [i.key, i.title]));
  const labels = new Map(def.phases.map((p) => [p.key, p.label]));
  const groups = [...def.phases.map((p) => p.key as string | null), null].flatMap((phase) => {
    const items = content.items.filter((i) => (i.phase !== null && labels.has(i.phase) ? i.phase : null) === phase);
    return items.length > 0 ? [{ phase, items }] : [];
  });
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Plan proposé">
      <table className="table" aria-label="Plan proposé">
        <thead>
          <tr>
            <th scope="col">À faire</th>
            <th scope="col">Jours</th>
            <th scope="col">Rôles</th>
            <th scope="col">Après</th>
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.phase ?? ''}>
            {g.phase !== null && <tr><th scope="rowgroup" colSpan={4}>{labels.get(g.phase)}</th></tr>}
            {g.items.map((i) => {
              const span = spans.get(i.key);
              return (
                <tr key={i.key} data-proposed-item={i.title}>
                  <td>{i.title}</td>
                  <td>{!span ? '' : span.start === span.end ? dayLabel(span.start) : `${dayLabel(span.start)} à ${span.end + 1}`}</td>
                  <td>{Object.values(i.people).flat().map((r) => role.get(r)).join(', ')}</td>
                  <td>{content.links.filter((l) => l.from === i.key).map((l) => title.get(l.to)).join(', ')}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

export function ProposePlanDialog({ onClose, onOpen, onKept }: {
  onClose: () => void;
  onOpen: (projectId: string) => void;
  onKept: (template: ProjectTemplate) => void;
}) {
  const proposal = useProposal('plan');
  const [methodKey, setMethodKey] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const { run, error, busy } = useRunner({ once: true });
  const methods = useQuery(() => call('methods.list'), [], (n) => n.some((x) => x.entityKind === 'method'));
  const choices = latestPublishedMethods(methods.data ?? []);
  const method = choices.find((m) => m.key === methodKey) ?? choices[0];
  const record = useQuery(async () => (method ? await call('methods.get', { key: method.key, version: method.version }) : null), [method?.key, method?.version], () => false);
  const def = record.data && method && record.data.key === method.key && record.data.version === method.version ? record.data.definition : null;
  const isUsable = def !== null && planTypes(def).length > 0;
  const plan = proposal.result;
  if (plan && isCreating) return <CreateFromTemplateDialog proposed={plan} onClose={() => setIsCreating(false)} onMade={onClose} onOpen={onOpen} />;
  const keep = async () => {
    if (!plan) return;
    const made = await run(() => call('projecttemplate.create', { title: plan.title || PROPOSED_PLAN_NAME, content: plan.content }), 'Modèle créé');
    if (made) onKept(made);
  };
  return (
    <ProposalDialog
      title="Décrire un projet et laisser l’IA proposer"
      proposal={proposal}
      label="Que voulez-vous faire ?"
      example="Par exemple : ouvrir une salle de réunion partagée en trois mois, avec des travaux, un achat de matériel et une formation. Dites ce que vous attendez, les délais et les métiers concernés."
      subject={method && isUsable ? { kind: 'plan', methodKey: method.key, methodVersion: method.version } : null}
      extras={
        <>
          {(methods.failed || record.failed) && <ErrorBanner error={toApiError(methods.error ?? record.error)} />}
          <FormField label="Méthode" htmlFor="propose-method" hint="Elle donne les étapes et les sortes de tâches du plan." error={def && !isUsable ? PLAN_NO_TYPE : undefined}>
            <select id="propose-method" value={method?.key ?? ''} onChange={(e) => setMethodKey(e.target.value)}>
              {choices.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
            </select>
          </FormField>
        </>
      }
      result={
        plan && def && (
          <>
            <ErrorBanner error={error} />
            <p><strong>{plan.title || PROPOSED_PLAN_NAME}</strong> : {contentCounts(plan.content)}. Les jours sont des jours de travail depuis le début.</p>
            <PlanView content={plan.content} def={def} />
          </>
        )
      }
      actions={
        <>
          <Button disabled={busy} onClick={() => void keep()}>Garder comme modèle</Button>
          <Button variant="primary" disabled={busy} onClick={() => setIsCreating(true)}>Créer le projet…</Button>
        </>
      }
      onClose={onClose}
    />
  );
}
