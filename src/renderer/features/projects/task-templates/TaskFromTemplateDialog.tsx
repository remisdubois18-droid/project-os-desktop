/**
 * « Depuis un modèle… » dans le menu de création d'un projet (D-716) : le modèle, la date de début et la personne de chaque rôle. La tâche et ses
 * sous-tâches sont créées ensemble, ou pas du tout.
 */
import { useMemo, useState, type FormEvent } from 'react';
import { toIsoDate } from '../../../../core/domain/dates';
import { neededRoles, openRoles } from '../../../../core/project-templates';
import { fitTask, planTask, rootOf } from '../../../../core/work-templates';
import { workTemplateOutline } from '../../../../core/work-templates/model';
import type { Atomic } from '../../../api/atomic';
import { call, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { formatDate } from '../../../components/dates';
import { PersonInput } from '../../../components/PersonInput';
import { notifyPeopleChanged, usePeople } from '../../../components/people-context';
import { useToast } from '../../../components/toast';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { useWorkTemplates } from '../../../components/work-templates/use-work-templates';
import type { CopyCall } from '../project-copy/project-copy-run';
import { leftOutSentences, runsheetsRefusedText } from '../project-copy/project-copy-messages';
import { contentCounts, lossSentences } from '../project-templates/template-texts';
import '../../../components/work-templates/work-templates.css';
import '../project-templates/project-templates.css';
import { createTaskFromTemplate, readTaskTarget, targetRefusal } from './task-template-run';

export const FROM_TASK_TEMPLATE_ENTRY = 'Depuis un modèle…';
const callAny = call as unknown as CopyCall;
const atomic = withBatch as unknown as Atomic<CopyCall>;

export function TaskFromTemplateDialog({ projectId, onClose, onCreated }: { projectId: string; onClose: () => void; onCreated: (itemId: string) => void }) {
  const [chosen, setChosen] = useState('');
  const [startsOn, setStartsOn] = useState(() => toIsoDate(new Date()));
  const [people, setPeople] = useState<ReadonlyMap<string, string>>(new Map());
  const { run, error, busy } = useRunner({ once: true });
  const toast = useToast();
  const choices = usePeople();
  const list = useWorkTemplates('task');
  // Lu une fois par modèle : ce que la personne a sous les yeux est ce qui sera créé.
  const read = useQuery(async () => {
    if (!chosen) return null;
    const [{ content }, target] = await Promise.all([call('worktemplate.read', { id: chosen }), readTaskTarget(callAny, projectId)]);
    return content.kind === 'task' ? { id: chosen, target, fitted: fitTask(content.task, target.method.definition) } : null;
  }, [chosen, projectId], () => false);
  const data = read.data?.id === chosen ? read.data : null;
  const fitted = data?.fitted.ok ? data.fitted : null;
  const base = useMemo(() => data && fitted && { content: fitted.content, def: data.target.method.definition, startsOn, calendar: data.target.calendar }, [data, fitted, startsOn]);
  const needed = useMemo(() => (base ? neededRoles(base.content, base.def, base.calendar, base.startsOn) : new Set<string>()), [base]);
  // Un rôle laissé vide revient au profil à pourvoir du même nom (D-728).
  const filled = useMemo(() => (base ? openRoles(base.content, people, choices) : { people, profiles: [] }), [base, people, choices]);
  const opens = useMemo(() => (base ? openRoles(base.content, new Map(), choices).people : new Map<string, string>()), [base, choices]);
  const planned = useMemo(() => (base ? planTask({ ...base, people: filled.people }) : null), [base, filled]);
  const refusal = data && !data.fitted.ok ? data.fitted.message : data && fitted ? targetRefusal(data.target, fitted.content) : null;
  const obstacles = planned?.ok ? planned.obstacles : [];
  const canCreate = planned?.ok === true && refusal === null && obstacles.length === 0;
  const losses = fitted ? lossSentences(fitted.lost) : [];
  const hasDates = !!base && base.content.items.some((i) => Object.keys(i.days).length > 0 || i.scheduling !== undefined || i.lists.some((l) => l.entries.some((e) => e.day !== undefined)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCreate || !data || !planned?.ok) return;
    const made = await run(async () => {
      const r = await createTaskFromTemplate(callAny, data.target, planned, atomic, filled.profiles);
      if (!r.complete || r.rootId === null) throw new Error(r.failure?.message ?? 'Rien n’a été créé.');
      return { ...r, rootId: r.rootId };
    });
    if (!made || !base) return;
    if (filled.profiles.length > 0) notifyPeopleChanged();
    const title = rootOf(base.content).title;
    const said = base.content.items.length > 1 ? `« ${title} » et ce qui est rangé dessous : créés.` : `« ${title} » : créé.`;
    if (made.peopleLeftOut.length > 0 || made.runsheetsRefused > 0) toast.info([said, runsheetsRefusedText(made.runsheetsRefused), ...leftOutSentences(made.peopleLeftOut)].filter(Boolean).join(' '));
    else toast.success(said);
    onCreated(made.rootId);
  };

  if (list.data && list.data.length === 0) {
    return (
      <Modal title="Créer depuis un modèle" onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
        <EmptyState title="Aucun modèle de tâche">Ouvrez une tâche qui a des sous-tâches. Sous « Plus d’options », choisissez « Garder pour tous les projets… ».</EmptyState>
      </Modal>
    );
  }
  return (
    <Modal
      title="Créer depuis un modèle"
      // La création va au bout : fermer pendant l'attente n'annulerait rien.
      onClose={busy ? () => undefined : onClose}
      wide
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Annuler</Button>
          <Button variant="primary" type="submit" form="task-from-template" disabled={busy || !canCreate}>Créer</Button>
        </>
      }
    >
      <form id="task-from-template" onSubmit={submit}>
        <ErrorBanner error={error ?? list.error ?? read.error} />
        <FormField label="Modèle" htmlFor="tft-template" required>
          <select
            id="tft-template"
            value={chosen}
            data-autofocus
            onChange={(e) => {
              setChosen(e.target.value);
              setPeople(new Map());
            }}
          >
            <option value="">Choisir…</option>
            {(list.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </FormField>
        {chosen && !data && !read.error && <Spinner label="Lecture du modèle…" />}
        {refusal && <p className="rule rule-warning" role="alert">{refusal}</p>}
        {!refusal && base && (
          <>
            {losses.length > 0 && <p className="rule rule-warning" role="status">Sans place dans ce projet, donc non repris : {losses.join(' ')}</p>}
            {hasDates && (
              <FormField label="Date de début" htmlFor="tft-start" required hint="Les dates du modèle se comptent en jours de travail depuis ce jour.">
                <input id="tft-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
              </FormField>
            )}
            {base.content.roles.length > 0 && (
              <fieldset className="project-template-choices">
                <legend>Qui tient chaque rôle ?</legend>
                <ul className="project-template-roles">
                  {base.content.roles.map((r) => (
                    <li key={r.key}>
                      <label htmlFor={`tft-role-${r.key}`}>{r.label}{needed.has(r.key) && !opens.has(r.key) && <span className="small muted"> (obligatoire)</span>}</label>
                      <div>
                        <PersonInput id={`tft-role-${r.key}`} value={people.get(r.key) ?? ''} choices={choices} emptyLabel={opens.has(r.key) ? 'À pourvoir plus tard' : needed.has(r.key) ? 'Choisir…' : 'Personne'} onChange={(v) => setPeople(new Map(people).set(r.key, v))} />
                      </div>
                    </li>
                  ))}
                </ul>
                {opens.size > 0 && <p className="small muted">Un rôle « À pourvoir plus tard » devient un profil à pourvoir. « Confier… », dans la liste des personnes, donnera ensuite son travail à quelqu’un.</p>}
              </fieldset>
            )}
            {planned && !planned.ok && <p className="rule rule-warning" role="alert">{planned.message}</p>}
            {obstacles.length > 0 && (
              <div className="rule rule-warning" role="status" data-testid="task-template-obstacles">
                <strong>À régler avant de créer :</strong>
                <ul>
                  {obstacles.slice(0, 5).map((o, n) => <li key={n}>{`« ${o.title} » : ${o.roles.length > 0 ? `choisissez qui est « ${base.content.roles.find((r) => r.key === o.roles[0])?.label} ».` : `${o.message} Ce projet demande une information que le modèle n’a pas.`}`}</li>)}
                </ul>
                {obstacles.length > 5 && <p>Et {obstacles.length - 5} de plus.</p>}
              </div>
            )}
            {planned?.ok && (
              <p role="status" data-testid="task-template-preview">
                {contentCounts(base.content)}. {planned.finish === null ? 'Ce modèle n’a pas de date.' : `Du ${formatDate(planned.start)} au ${formatDate(planned.finish)}.`}
              </p>
            )}
            <details className="work-template-outline">
              <summary>Voir ce qui sera créé</summary>
              <p>{workTemplateOutline({ kind: 'task', task: base.content })}</p>
            </details>
          </>
        )}
      </form>
    </Modal>
  );
}
