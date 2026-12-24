/**
 * Tâches Planner d'un compte Microsoft 365 (D-358 ; US-039) : choisir un plan et un projet, lire ses tâches (terminées
 * écartées par défaut), **cocher** celles à reprendre, puis accepter : les actions sont créées dans le projet, tout ou
 * rien. Une tâche déjà reprise est montrée avec sa référence et n'est jamais reproposée. Rien n'est écrit dans Planner.
 */
import { useId, useState } from 'react';
import type { M365Account, M365PlannerPreview } from '../../../../core/contracts/api/connectors';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { plural } from '../../../components/text';
import { Button, ErrorBanner, FormField } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

export function MicrosoftPlanner({ account }: { account: M365Account }) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const [plans, setPlans] = useState<{ id: string; title: string }[] | null>(null);
  const [planId, setPlanId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [includeDone, setIncludeDone] = useState(false);
  const [preview, setPreview] = useState<M365PlannerPreview | null>(null);
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const chosenProject = projectId || projects.data?.[0]?.id || '';
  const chosenPlan = planId || plans?.[0]?.id || '';
  const reset = () => {
    setPreview(null);
    setKept(new Set());
    setConsent(false);
  };
  const input = { id: account.id, projectId: chosenProject, planId: chosenPlan, ...(includeDone ? { includeDone: true } : {}) };
  const toggle = (taskId: string, on: boolean) => {
    const next = new Set(kept);
    if (on) next.add(taskId);
    else next.delete(taskId);
    setKept(next);
    setConsent(false);
  };
  return (
    <fieldset className="connectors-fieldset" data-m365-planner={account.id}>
      <legend>Reprendre des tâches Planner comme actions d’un projet</legend>
      <p className="hint">Lecture seule : rien n’est modifié dans Planner. Aucune tâche n’entre dans le projet sans que vous l’ayez cochée, puis accepté.</p>
      {plans === null ? (
        <div className="connectors-actions">
          <Button disabled={busy} onClick={() => void run(async () => setPlans(await call('connectors.m365Plans', { id: account.id })))}>
            Voir mes plans
          </Button>
        </div>
      ) : plans.length === 0 ? (
        <p className="small">Aucun plan Planner ne vous est ouvert.</p>
      ) : (
        <>
          <FormField label="Plan Planner" htmlFor={`${uid}-plan`}>
            <select id={`${uid}-plan`} value={chosenPlan} onChange={(e) => { setPlanId(e.target.value); reset(); }}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Projet" htmlFor={`${uid}-project`}>
            <select id={`${uid}-project`} value={chosenProject} onChange={(e) => { setProjectId(e.target.value); reset(); }}>
              {(projects.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <label className="connectors-check">
            <input type="checkbox" checked={includeDone} onChange={(e) => { setIncludeDone(e.target.checked); reset(); }} /> Montrer aussi les tâches terminées
          </label>
          <div className="connectors-actions">
            <Button disabled={busy || !chosenPlan || !chosenProject} onClick={() => void run(async () => { reset(); setNotice(null); setPreview(await call('connectors.m365PlannerPreview', input)); })}>
              Lire les tâches
            </Button>
          </div>
        </>
      )}
      {preview && (
        <div aria-label="Tâches proposées" className="connectors-form" data-m365-planner-preview>
          <p className="small">
            Plan « {preview.planTitle} » : {plural(preview.tasks.length, 'tâche', 'tâches')}, à reprendre comme « {preview.typeLabel} »
            {preview.filled.length ? ` (champs remplis : ${preview.filled.join(', ')})` : ''}.
            {preview.doneWithheld > 0 ? ` ${plural(preview.doneWithheld, 'tâche terminée écartée', 'tâches terminées écartées')}.` : ''}
          </p>
          {preview.problems.map((p) => (
            <p key={p} role="status" className="small">
              {p}
            </p>
          ))}
          <table className="table" aria-label="Tâches du plan">
            <thead>
              <tr>
                <th>Reprendre</th>
                <th>Tâche</th>
                <th>Compartiment</th>
                <th>Échéance</th>
                <th>Avancement</th>
              </tr>
            </thead>
            <tbody>
              {preview.tasks.map((t) => (
                <tr key={t.taskId}>
                  <td>{t.already ? `Déjà reprise (${t.already.ref}${t.already.inTrash ? ', à la corbeille' : ''})` : <input type="checkbox" aria-label={`Reprendre « ${t.title} »`} disabled={busy} checked={kept.has(t.taskId)} onChange={(e) => toggle(t.taskId, e.target.checked)} />}</td>
                  <td>{t.title}</td>
                  <td>{t.bucket ?? ''}</td>
                  <td>{t.due ?? ''}</td>
                  <td>{t.progress}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {kept.size > 0 ? (
            <>
              <label className="connectors-check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que {plural(kept.size, 'action soit créée', 'actions soient créées')} dans ce projet.
              </label>
              <Button
                variant="primary"
                disabled={busy || !consent}
                onClick={() =>
                  void run(async () => {
                    const done = await call('connectors.m365PlannerImport', { ...input, taskIds: [...kept], fingerprint: preview.fingerprint, consent: true });
                    setNotice(`${plural(done.created.length, 'action créée', 'actions créées')} : ${done.created.map((c) => c.ref).join(', ')}.`);
                    setPreview(await call('connectors.m365PlannerPreview', input));
                    setKept(new Set());
                    setConsent(false);
                  })
                }
              >
                Ajouter au projet
              </Button>
            </>
          ) : (
            <p className="small">Cochez les tâches à reprendre.</p>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </fieldset>
  );
}
