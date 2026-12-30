/**
 * « Créer un projet depuis un modèle » (D-696) : le modèle, le nom, la date de début et la personne de chaque rôle. Les dates se calculent en jours
 * de travail de l'équipe ; la fin prévue est montrée avant de créer. Le projet est créé en entier, ou pas du tout.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, FieldValues } from '../../../../core/contracts/entities';
import { PROJECT_NAME_MAX } from '../../../../core/domain/board-copy';
import { toIsoDate } from '../../../../core/domain/dates';
import { changeField } from '../../../../core/domain/field-rules';
import { plural } from '../../../../core/domain/text';
import { neededRoles, openRoles, planFromTemplate, withExtras, type ProjectTemplateContent } from '../../../../core/project-templates';
import type { Atomic } from '../../../api/atomic';
import { call, toApiError, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { formatDate } from '../../../components/dates';
import { PersonInput } from '../../../components/PersonInput';
import { notifyPeopleChanged, usePeople } from '../../../components/people-context';
import { useToast } from '../../../components/toast';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../../components/ui';
import { WizardProjectField } from '../NewProjectWizard';
import type { CopyCall, ProjectCopyProgress, ProjectCopyResult } from '../project-copy/project-copy-run';
import { createFromTemplate, readTeamCalendar, readTemplateMethod } from './project-template-run';
import { contentCounts, lossSentences, METHOD_GONE, outcomeSentences, progressText } from './template-texts';
import '../views/board-models.css';
import './project-templates.css';

const callAny = call as unknown as CopyCall;
const atomic = withBatch as unknown as Atomic<CopyCall>;

const PROPOSED = 'propose';

export function CreateFromTemplateDialog({ templateId, proposed, onClose, onMade, onOpen, onManage }: {
  /** Modèle déjà choisi ; sinon il se choisit ici. */
  templateId?: string | undefined;
  /** Plan proposé par l'IA et relu (D-720), sans modèle enregistré. */
  proposed?: { title: string; content: ProjectTemplateContent } | undefined;
  onClose: () => void;
  /** Fermeture alors qu'un projet existe déjà, même incomplet ; sinon `onClose`. */
  onMade?: (() => void) | undefined;
  onOpen: (projectId: string) => void;
  /** Mène à la rubrique du Studio, quand il n'y a encore aucun modèle. */
  onManage?: (() => void) | undefined;
}) {
  const [chosen, setChosen] = useState(proposed ? PROPOSED : (templateId ?? ''));
  const [name, setName] = useState(proposed?.title.slice(0, PROJECT_NAME_MAX) ?? '');
  const [startsOn, setStartsOn] = useState(() => toIsoDate(new Date()));
  const [people, setPeople] = useState<ReadonlyMap<string, string>>(new Map());
  const [sheet, setSheet] = useState<FieldValues>({});
  const [phase, setPhase] = useState<'form' | 'running' | 'done'>('form');
  const [progress, setProgress] = useState<ProjectCopyProgress | null>(null);
  const [result, setResult] = useState<ProjectCopyResult | null>(null);
  const [refusal, setRefusal] = useState<{ message: string } | null>(null);
  const isStopping = useRef(false);
  const isRunning = useRef(false);
  const toast = useToast();
  const choices = usePeople();
  const list = useQuery(() => call('projecttemplate.list', {}), [], (n) => n.some((x) => x.entityKind === 'project_template'));
  // Lu une fois par modèle : ce que la personne a sous les yeux est ce qui sera créé.
  const read = useQuery(async () => {
    if (!chosen) return null;
    const [t, calendar] = await Promise.all([proposed ?? call('projecttemplate.read', { id: chosen }), readTeamCalendar(callAny)]);
    return { id: chosen, calendar, method: await readTemplateMethod(callAny, t.content) };
  }, [chosen], () => false);
  const data = read.data?.id === chosen ? read.data : null;
  const method = data?.method ?? null;
  const [withFlows, setWithFlows] = useState(true);
  const content = useMemo(() => method && (withFlows ? method.content : withExtras(method.content, { flows: [] })), [method, withFlows]);
  const base = useMemo(() => data && method && content && { content, def: method.record.definition, startsOn, calendar: data.calendar }, [data, method, content, startsOn]);
  const needed = useMemo(() => (base ? neededRoles(base.content, base.def, base.calendar, base.startsOn) : new Set<string>()), [base]);
  // Un rôle laissé vide revient au profil à pourvoir du même nom.
  const filled = useMemo(() => (base ? openRoles(base.content, people, choices) : { people, profiles: [] }), [base, people, choices]);
  const opens = useMemo(() => (base ? openRoles(base.content, new Map(), choices).people : new Map<string, string>()), [base, choices]);
  // Champs à remplir : ceux que ni le modèle ni les rôles ne remplissent. Un champ déjà rempli ici reste montré.
  const bare = useMemo(() => (base ? planFromTemplate({ ...base, people: filled.people }) : null), [base, filled]);
  const planned = useMemo(() => (base ? planFromTemplate({ ...base, people: filled.people, sheet }) : null), [base, filled, sheet]);
  const toFill = useMemo(() => {
    if (!base || !bare?.ok || !planned?.ok) return [];
    const keys = new Set([...[...bare.missing, ...planned.missing].map((f) => f.key), ...Object.keys(sheet).filter((k) => sheet[k] !== null)]);
    return base.def.projectFields.filter((f) => keys.has(f.key));
  }, [base, bare, planned, sheet]);
  const obstacles = planned?.ok ? planned.obstacles : [];
  const canCreate = method !== null && planned?.ok === true && obstacles.length === 0 && planned.missing.length === 0 && name.trim() !== '';

  useEffect(() => {
    if (phase !== 'form') document.querySelector<HTMLElement>(`[data-testid="${phase === 'running' ? 'from-template-stop' : result?.project ? 'from-template-open' : 'from-template-close'}"]`)?.focus();
  }, [phase, result]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isRunning.current || !canCreate || !method || !planned?.ok) return;
    isRunning.current = true;
    isStopping.current = false;
    setRefusal(null);
    setProgress(null);
    setPhase('running');
    try {
      const made = await createFromTemplate(callAny, { name: name.trim(), method: method.record, planned, profiles: filled.profiles }, atomic, { shouldStop: () => isStopping.current, onProgress: setProgress });
      if (made.project && filled.profiles.length > 0) notifyPeopleChanged();
      if (made.complete && made.project && made.peopleLeftOut.length === 0) {
        toast.success(outcomeSentences(made)[0]!);
        onOpen(made.project.id);
        return;
      }
      if (made.project === null && !made.stopped) {
        // Rien n'a été créé : la saisie reste, avec la raison.
        setRefusal({ message: outcomeSentences(made)[0]! });
        setPhase('form');
        return;
      }
      setResult(made);
      setPhase('done');
    } catch (err) {
      setRefusal(toApiError(err));
      setPhase('form');
    } finally {
      isRunning.current = false;
    }
  };

  const templates = (list.data ?? []).filter((t) => t.items > 0);
  const isChosen = proposed !== undefined || templateId !== undefined;
  const title = proposed ? 'Créer le projet proposé' : 'Partir d’un modèle de projet';
  if (!isChosen && list.data && templates.length === 0) {
    return (
      <Modal title="Partir d’un modèle de projet" onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
        <EmptyState title="Aucun modèle de projet" action={onManage && <Button variant="primary" onClick={onManage}>Créer un modèle</Button>}>
          Un modèle garde des tâches, des durées, des enchaînements et des rôles. Vous le tirez d’un projet, ou vous le composez.
        </EmptyState>
      </Modal>
    );
  }
  const close = result?.project && onMade ? onMade : onClose;
  const total = progress?.itemsTotal ?? 0;
  const losses = method ? lossSentences(method.lost) : [];
  return (
    <Modal
      title={title}
      onClose={phase === 'running' ? () => (isStopping.current = true) : close}
      ownQuestion={phase !== 'form'}
      wide
      footer={
        phase === 'form' ? (
          <>
            <Button onClick={onClose}>{proposed ? 'Retour au plan' : 'Annuler'}</Button>
            <Button variant="primary" type="submit" form="from-template" disabled={!canCreate}>Créer le projet</Button>
          </>
        ) : phase === 'running' ? (
          <Button onClick={() => (isStopping.current = true)} data-testid="from-template-stop">Arrêter</Button>
        ) : (
          <>
            <Button onClick={close} data-testid="from-template-close">Fermer</Button>
            {result?.project && <Button variant="primary" onClick={() => onOpen(result.project!.id)} data-testid="from-template-open">Ouvrir le projet</Button>}
          </>
        )
      }
    >
      {phase === 'running' && (
        <>
          <div className="board-copy-progress" role="progressbar" aria-label={progressText(progress)} aria-valuemin={0} aria-valuemax={Math.max(total, 1)} aria-valuenow={progress?.itemsDone ?? 0}>
            <span style={{ width: `${total > 0 ? Math.round(((progress?.itemsDone ?? 0) / total) * 100) : 5}%` }} />
          </div>
          <p role="status">{progressText(progress)}</p>
        </>
      )}
      {phase === 'done' && result && <div role="status" data-testid="from-template-outcome">{outcomeSentences(result).map((s) => <p key={s}>{s}</p>)}</div>}
      {phase === 'form' && (
        <form id="from-template" onSubmit={submit}>
          <ErrorBanner error={refusal ?? list.error ?? read.error} />
          {!isChosen && (
            <FormField label="Modèle" htmlFor="pft-template" required>
              <select
                id="pft-template"
                value={chosen}
                data-autofocus
                onChange={(e) => {
                  setChosen(e.target.value);
                  setPeople(new Map());
                  setSheet({});
                }}
              >
                <option value="">Choisir…</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{`${t.title} (${t.methodName})`}</option>)}
              </select>
            </FormField>
          )}
          {chosen && !data && !read.error && <Spinner label="Lecture du modèle…" />}
          {data && !method && <p className="rule rule-warning" role="alert">{METHOD_GONE}</p>}
          {method && base && (
            <>
              {losses.length > 0 && <p className="rule rule-warning" role="status">La méthode a changé depuis ce modèle. Ne sera pas repris : {losses.join(' ')}</p>}
              <FormField label="Nom du projet" htmlFor="pft-name" required>
                <input id="pft-name" value={name} maxLength={PROJECT_NAME_MAX} onChange={(e) => setName(e.target.value)} {...(isChosen ? { 'data-autofocus': true } : {})} />
              </FormField>
              <FormField label="Date de début" htmlFor="pft-start" required hint={`Les dates du ${proposed ? 'plan' : 'modèle'} se comptent en jours de travail depuis ce jour.`}>
                <input id="pft-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
              </FormField>
              {base.content.roles.length > 0 && (
                <fieldset className="project-template-choices">
                  <legend>Qui tient chaque rôle ?</legend>
                  <ul className="project-template-roles">
                    {base.content.roles.map((r) => (
                      <li key={r.key}>
                        <label htmlFor={`pft-role-${r.key}`}>{r.label}{needed.has(r.key) && !opens.has(r.key) && <span className="small muted"> (obligatoire)</span>}</label>
                        <div>
                          <PersonInput id={`pft-role-${r.key}`} value={people.get(r.key) ?? ''} choices={choices} emptyLabel={opens.has(r.key) ? 'À pourvoir plus tard' : needed.has(r.key) ? 'Choisir…' : 'Personne'} onChange={(v) => setPeople(new Map(people).set(r.key, v))} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  {opens.size > 0 && <p className="small muted">Un rôle « À pourvoir plus tard » devient un profil à pourvoir. « Confier… », dans la liste des personnes, donnera ensuite son travail à quelqu’un.</p>}
                </fieldset>
              )}
              {toFill.length > 0 && (
                <fieldset className="project-template-choices">
                  <legend>À remplir pour cette méthode</legend>
                  {toFill.map((f) => <WizardProjectField key={f.key} def={{ ...f, required: true }} value={sheet[f.key]} siblings={sheet} onChange={(v: FieldValue) => setSheet(changeField(base.def.projectFields, sheet, f.key, v))} />)}
                </fieldset>
              )}
              {method.content.flows && (
                <fieldset className="project-template-choices">
                  <legend>Automatismes</legend>
                  <label className="checkbox">
                    <input type="checkbox" checked={withFlows} aria-describedby="pft-flows" onChange={(e) => setWithFlows(e.target.checked)} /> {method.content.flows.length > 1 ? `Ajouter les ${method.content.flows.length} automatismes du modèle` : 'Ajouter l’automatisme du modèle'}
                  </label>
                  <p className="small muted" id="pft-flows">{method.content.flows.map((f) => `${f.name || 'Sans nom'}${f.off ? ' (arrêté)' : ''}`).join(' ; ')}. À régler ensuite dans « Automatismes ».</p>
                </fieldset>
              )}
              {planned && !planned.ok && <p className="rule rule-warning" role="alert">{planned.message}</p>}
              {obstacles.length > 0 && (
                <div className="rule rule-warning" role="status" data-testid="from-template-obstacles">
                  <strong>À compléter avant de créer :</strong>
                  <ul>
                    {obstacles.slice(0, 5).map((o, n) => <li key={n}>{`« ${o.title} » : ${o.roles.length > 0 ? `choisissez qui est « ${base.content.roles.find((r) => r.key === o.roles[0])?.label} ».` : `${o.message} ${proposed ? 'Gardez le plan comme modèle, puis complétez-le dans le Studio.' : 'Complétez le modèle dans le Studio.'}`}`}</li>)}
                  </ul>
                  {obstacles.length > 5 && <p>Et {obstacles.length - 5} de plus.</p>}
                </div>
              )}
              {planned?.ok && (
                <p role="status" data-testid="from-template-preview">
                  {contentCounts(base.content)}. {planned.finish === null ? 'Ce modèle n’a pas de date.' : `Du ${formatDate(planned.start)} au ${formatDate(planned.finish)}.`}
                  {planned.before && ` Attention : ${plural(planned.before.count, 'date tombe', 'dates tombent')} avant ce début, la première le ${formatDate(planned.before.first)}.`}
                </p>
              )}
            </>
          )}
        </form>
      )}
    </Modal>
  );
}
