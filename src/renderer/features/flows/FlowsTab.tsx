/**
 * Onglet « Automatismes » (D-603) : chaque automatisme se lit comme une phrase et s'arrête d'un clic ; en dessous, des modèles prêts à ajouter,
 * puis ce qui vient de se passer. Les règles des cartes sans statut du Kanban restent dans le tableau (D-112).
 */
import { useId, useRef, useState } from 'react';
import { type FlowDuty, type FlowRecord, type FlowRun, type FlowSpec, type FlowsState } from '../../../core/contracts/api/flows';
import type { MethodDefinition } from '../../../core/contracts/method';
import { weekdayOf } from '../../../core/domain/automation-dates';
import { formatDateFr } from '../../../core/domain/dates';
import { hourText, WEEKDAYS } from '../../../core/domain/flow-times';
import { flowRecipes, flowSentence, seemsToWake } from '../../../core/domain/flows';
import { flowText, offeredFlows, type MethodFlow } from '../../../core/domain/method-flows';
import { projectWritable } from '../../../core/domain/project-writable';
import { plural } from '../../../core/domain/text';
import { call, toApiError, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDateTime } from '../../components/dates';
import { Sign } from '../../components/icons';
import { ReadFailed } from '../../components/query-state';
import { useToast } from '../../components/toast';
import { PROPOSE_ENTRY, useHasAssistant } from '../../components/ai-propose/use-proposal';
import { Button, EmptyState, Spinner } from '../../components/ui';
import { PageActions } from '../../components/page-actions';
import { PROJECT_PAUSE, PROJECT_RESUME } from '../projects/views/automation-messages';
import type { ProjectContext } from '../types';
import { changedElsewhere, newSpec, shapeOf } from './flow-draft';
import { FlowEditor, type FlowDraft } from './FlowEditor';
import { ProposeFlowDialog } from './ProposeFlowDialog';
import { FlowTrialDialog } from './FlowTrial';
import { kanbanAutomations } from './kanban-automations';
import { KanbanAutomationsLine } from './KanbanAutomationsLine';
import './flows.css';
import './flows-method.css';

const RUNS_SHOWN = 8;
const RUN_WORDS: Record<FlowRun['status'], string> = { done: 'Fait', failed: 'Pas fait', capped: 'Limite atteinte' };

/** Automatisme ouvert dans la fenêtre : un nouveau (`flow` absent), ou celui de la liste. */
interface Editing {
  flow?: FlowRecord;
  start: FlowDraft;
  /** Proposé par l'IA : ce qu'elle n'a pas repris. */
  proposed?: readonly string[];
}

export function FlowsTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const def = ctx.method.definition;
  const writable = projectWritable(ctx.project, 'pilotage');
  const removable = projectWritable(ctx.project, 'pilotage', 'delete');
  const toast = useToast();
  const id = useId();
  // Le bouton de création est dans l'en-tête du projet (D-646), hors de cette page ; `Button` ne donne pas de `ref`.
  const newButtonId = `${id}-new`;
  const focusNew = () => document.getElementById(newButtonId)?.focus();
  const [editing, setEditing] = useState<Editing | null>(null);
  /** Essai ouvert depuis une ligne : un automatisme de la liste (`id`), ou proposé par la méthode. */
  const [trying, setTrying] = useState<{ name: string; spec: FlowSpec; id?: string } | null>(null);
  const [describing, setDescribing] = useState(false);
  const hasAssistant = useHasAssistant();
  const [allRuns, setAllRuns] = useState(false);
  // Jamais de bouton désactivé pendant l'attente : il perdrait le focus du clavier. Un second geste est ignoré.
  const busy = useRef(false);
  const q = useQuery<FlowsState>(() => call('flow.list', { projectId }), [projectId], (notices) => notices.some((n) => n.projectId === projectId || n.entityId === projectId));

  // Lecture à part : son échec est dit par l'encart commun de la page, et les automatismes restent affichés.
  const kanban = useQuery(
    async () => kanbanAutomations(def, ...(await Promise.all([call('automation.list', { projectId }), call('rule.list', { projectId })]))),
    [projectId, def],
    (notices) => notices.some((n) => n.projectId === projectId && n.entityKind === 'board'),
  );
  const kanbanLine = <KanbanAutomationsLine found={kanban.data ?? null} onOpen={ctx.showView} />;

  /** Rend la raison d'un refus, ou `null`. */
  const attempt = async (run: () => Promise<unknown>): Promise<string | null> => {
    busy.current = true;
    try {
      await run();
      q.reload();
      return null;
    } catch (e) {
      return toApiError(e).message;
    } finally {
      busy.current = false;
    }
  };
  const act = async (run: () => Promise<unknown>, refusedTitle: string): Promise<boolean> => {
    if (busy.current) return false;
    const refused = await attempt(run);
    if (refused) toast.error(refusedTitle, [refused]);
    return refused === null;
  };
  const save = ({ flow, start, proposed }: Editing, d: FlowDraft) =>
    attempt(async () => {
      const send = (at?: FlowRecord) => call('flow.save', { projectId, ...(at ? { id: at.id, rev: at.rev } : {}), name: d.name, spec: d.spec, ...(d.enabled === undefined ? {} : { enabled: d.enabled }) });
      if (!flow) return send();
      try {
        return await send(flow);
      } catch (e) {
        const { code } = toApiError(e);
        if (code !== 'CONFLICT' && code !== 'NOT_FOUND') throw e;
        // Changé pendant la saisie : la fenêtre garde ce qui est tapé et repart de la version à jour, sinon chaque appui serait refusé.
        const latest = (await call('flow.list', { projectId })).flows.find((f) => f.id === flow.id);
        const said = changedElsewhere(flow, latest, def);
        if (said === null) return send(latest);
        setEditing({ start, ...(proposed ? { proposed } : {}), ...(latest ? { flow: latest } : {}) });
        throw new Error(said);
      }
    });
  /** Automatismes de la méthode (D-634) : tous ou aucun, actifs dès leur ajout. */
  const addOffered = async (list: MethodFlow[]) => {
    const added = await act(
      () => withBatch(async (inBatch) => { for (const f of list) await inBatch('flow.save', { projectId, name: f.name, spec: f.spec }); }),
      list.length > 1 ? 'Les automatismes n’ont pas pu être ajoutés.' : 'L’automatisme n’a pas pu être ajouté.',
    );
    if (!added) return;
    focusNew();
    toast.success(list.length > 1 ? `${list.length} automatismes ajoutés` : 'Automatisme ajouté');
  };
  const remove = async (f: FlowRecord) => {
    if (!(await act(() => call('flow.remove', { projectId, id: f.id, rev: f.rev }), 'L’automatisme n’a pas pu être supprimé.'))) return;
    // Sa ligne disparaît avec son bouton : le focus va au bouton de création.
    focusNew();
    const undo = () => void act(() => call('flow.restore', { projectId, id: f.id }), 'L’automatisme n’a pas pu être remis.');
    toast.success('Automatisme supprimé', { actions: [{ label: 'Annuler', run: undo }] });
  };

  const tryOut = (spec: FlowSpec, flowId?: string) => call('flow.preview', { projectId, spec, ...(flowId ? { id: flowId } : {}) });

  const state = q.data;
  if (!state) return q.failed ? <ReadFailed what="les automatismes" error={q.error!} onRetry={q.reload} /> : <Spinner />;
  const firstType = def.objectTypes.find((t) => t.traits.includes('action')) ?? def.objectTypes[0];
  const create = () => firstType && setEditing({ start: { name: '', spec: newSpec(firstType.key) } });
  // Un modèle déjà ajouté tel quel n'est plus proposé.
  const known = new Set(state.flows.map((f) => f.spec && shapeOf(f.spec)));
  const offered = writable ? offeredFlows(def).filter((f) => !known.has(shapeOf(f.spec))) : [];
  const recipes = writable ? flowRecipes(def).filter((r) => !known.has(shapeOf(r.spec)) && !offered.some((f) => shapeOf(f.spec) === shapeOf(r.spec))) : [];
  const runs = allRuns ? state.runs : state.runs.slice(0, RUNS_SHOWN);

  // Fenêtre hors de la page : les styles de la page ne l'atteignent pas.
  return (
    <>
      <div className="flows-page" data-testid="flows">
        <div className="flows-head">
          <p className="muted">Quand quelque chose arrive dans ce projet, l’application agit pour vous.</p>
          {writable && (
            <PageActions>
              {state.flows.length > 0 && (
                <Button onClick={() => void act(() => call('automation.setPaused', { projectId, paused: !state.paused }), 'La pause n’a pas pu être changée.')}>
                  {state.paused ? PROJECT_RESUME : PROJECT_PAUSE}
                </Button>
              )}
              <Button variant="primary" id={newButtonId} data-shortcut="new" aria-keyshortcuts="Control+N" onClick={create}>
                Nouvel automatisme
              </Button>
            </PageActions>
          )}
        </div>
        {q.failed && <ReadFailed what="les automatismes" error={q.error!} onRetry={q.reload} stale />}
        {!projectWritable(ctx.project) && <p className="muted">Ce projet se consulte seulement : ses automatismes n’agissent pas ici.</p>}
        {writable && state.paused && (
          <p className="flows-paused" role="status">
            <Sign kind="paused" /> En pause : aucun automatisme n’agit dans ce projet, y compris ceux du Kanban.
          </p>
        )}

        {state.flows.length === 0 ? (
          <EmptyState title="Aucun automatisme">
            {writable && <p>Choisissez un modèle ci-dessous, ou composez le vôtre.</p>}
            {kanbanLine}
          </EmptyState>
        ) : (
          <>
            <ul className="flows-list">
              {state.flows.map((f) => (
                <FlowLine
                  key={f.id}
                  flow={f}
                  def={def}
                  active={!state.paused && projectWritable(ctx.project)}
                  writable={writable}
                  removable={removable}
                  unwoken={f.enabled && f.spec ? state.flows.filter((o) => o.id !== f.id && o.enabled && !o.problem && o.spec && seemsToWake(f.spec!, o.spec)) : []}
                  onTry={() => f.spec && setTrying({ name: f.name, spec: f.spec, id: f.id })}
                  onTakeOver={() => void act(() => call('flow.takeOver', { projectId, id: f.id, rev: f.rev }), 'L’automatisme n’a pas pu être changé.')}
                  onToggle={() => void act(() => call('flow.setEnabled', { projectId, id: f.id, rev: f.rev, enabled: !f.enabled }), 'L’automatisme n’a pas pu être changé.')}
                  onEdit={() => f.spec && setEditing({ flow: f, start: { name: f.name, spec: f.spec } })}
                  onRemove={() => void remove(f)}
                />
              ))}
            </ul>
            {kanbanLine}
          </>
        )}

        {offered.length > 0 && (
          <section aria-labelledby={`${id}-offered`} data-testid="flows-offered">
            <div className="flows-offered-head">
              <h2 id={`${id}-offered`}>Proposés par la méthode</h2>
              {offered.length > 1 && <Button onClick={() => void addOffered(offered)}>Tout ajouter</Button>}
            </div>
            <ul className="flows-list">
              {offered.map((f) => (
                <li key={f.key} className="flow-row is-offered" data-flow-offered={f.key}>
                  <div className="flow-body">
                    <strong>{f.name}</strong>
                    <p className="flow-sentence">{flowText(f.spec, def)}</p>
                  </div>
                  <div className="flow-gestures">
                    <Button size="sm" variant="ghost" aria-label={`Essayer : ${f.name}`} onClick={() => setTrying({ name: f.name, spec: f.spec })}>
                      Essayer
                    </Button>
                    <Button size="sm" aria-label={`Ajouter : ${f.name}`} onClick={() => void addOffered([f])}>
                      Ajouter
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(recipes.length > 0 || (writable && hasAssistant)) && (
          <section aria-labelledby={`${id}-recipes`}>
            <h2 id={`${id}-recipes`}>Modèles prêts</h2>
            <ul className="flows-recipes">
              {recipes.map((r) => (
                <li key={r.key}>
                  <button type="button" className="flow-recipe" onClick={() => setEditing({ start: { name: r.label, spec: r.spec } })}>
                    {r.label}
                  </button>
                </li>
              ))}
              {writable && hasAssistant && (
                <li>
                  <button type="button" className="flow-recipe" onClick={() => setDescribing(true)}>
                    {PROPOSE_ENTRY}
                  </button>
                </li>
              )}
            </ul>
          </section>
        )}

        {state.runs.length > 0 && (
          <section aria-labelledby={`${id}-runs`}>
            <h2 id={`${id}-runs`}>Ce qui s’est passé</h2>
            <ul className="flows-runs">
              {runs.map((r) => (
                <li key={r.id} data-flow-run={r.status}>
                  <Sign kind={r.status === 'done' ? 'yes' : 'warning'} />
                  <span className="flow-run-text">
                    <span className="sr-only">{RUN_WORDS[r.status]} : </span>
                    {r.itemId === null ? (
                      'Pour tout le projet'
                    ) : r.itemRef ? (
                      <button type="button" className="link-button" onClick={() => ctx.openItem(r.itemId!)}>
                        {r.itemRef} {r.itemTitle}
                      </button>
                    ) : (
                      'Élément effacé'
                    )}
                    <span className="muted"> par « {r.flowName} »</span>
                    {r.detail && <span className={r.status === 'done' ? 'flow-run-part muted small' : 'flow-run-why'}>{r.detail}</span>}
                  </span>
                  <time className="muted small" dateTime={r.at}>
                    {formatDateTime(r.at)}
                  </time>
                </li>
              ))}
            </ul>
            {state.runs.length > RUNS_SHOWN && (
              <Button size="sm" variant="ghost" onClick={() => setAllRuns((v) => !v)}>
                {allRuns ? 'Montrer moins' : `Montrer les ${state.runs.length} dernières`}
              </Button>
            )}
            <p className="small muted">
              {plural(state.usedInHour, 'fois', 'fois')} depuis une heure, {state.capPerHour} au plus.
            </p>
          </section>
        )}
      </div>
      {editing && <FlowEditor def={def} start={editing.start} isNew={!editing.flow} proposed={editing.proposed} onTry={(spec) => tryOut(spec, editing.flow?.id)} onSave={(d) => save(editing, d)} onClose={() => setEditing(null)} />}
      {describing && (
        <ProposeFlowDialog
          projectId={projectId}
          def={def}
          onClose={() => setDescribing(false)}
          onPick={(start, proposed) => {
            setDescribing(false);
            setEditing({ start, proposed });
          }}
        />
      )}
      {trying && <FlowTrialDialog name={trying.name} spec={trying.spec} def={def} run={() => tryOut(trying.spec, trying.id)} onClose={() => setTrying(null)} />}
    </>
  );
}

/** « lundi 28/12/2026 à 9 h ». */
const momentText = (at: string): string => `${WEEKDAYS[weekdayOf(at.slice(0, 10))]} ${formatDateFr(at.slice(0, 10))} à ${hourText(at.slice(11))}`;

/** Projet partagé : un seul ordinateur vérifie les échéances ou lance l'automatisme, et il doit être ouvert. */
function dutyText(duty: FlowDuty, timed: boolean): string {
  if (timed) {
    if (duty.by === 'here') return duty.waiting ? 'Lancé par cet ordinateur, après le prochain échange avec l’équipe.' : 'Lancé par cet ordinateur.';
    return duty.by === 'nobody' ? 'Aucun ordinateur ne lance cet automatisme.' : `Lancé par l’ordinateur de ${duty.owner} (${duty.label}).`;
  }
  if (duty.by === 'here') return duty.waiting ? 'Échéances vérifiées par cet ordinateur, après le prochain échange avec l’équipe.' : 'Échéances vérifiées par cet ordinateur.';
  if (duty.by === 'nobody') return 'Aucun ordinateur ne vérifie ces échéances.';
  return `Échéances vérifiées par l’ordinateur de ${duty.owner} (${duty.label}).`;
}

function FlowLine({ flow: f, def, active, writable, removable, unwoken, onTry, onToggle, onEdit, onRemove, onTakeOver }: { flow: FlowRecord; def: MethodDefinition; /** Le projet est en cours, sans pause. */ active: boolean; writable: boolean; removable: boolean; /** Automatismes qu'on croirait lancés par celui-ci. */ unwoken: FlowRecord[]; onTry(): void; onTakeOver(): void; onToggle(): void; onEdit(): void; onRemove(): void }) {
  const timed = f.spec?.when.kind === 'schedule';
  const take = timed ? 'Lancer depuis cet ordinateur' : 'Vérifier depuis cet ordinateur';
  const name = f.name || (f.spec ? flowSentence(f.spec, def).when : 'Automatisme illisible');
  return (
    <li className={f.enabled ? 'flow-row' : 'flow-row is-off'} data-flow={f.id}>
      <input type="checkbox" role="switch" className="flow-switch" checked={f.enabled} disabled={!writable} aria-label={`Actif : ${name}`} onChange={onToggle} />
      <div className="flow-body">
        {f.name && <strong>{f.name}</strong>}
        {f.spec && <p className="flow-sentence">{flowText(f.spec, def)}</p>}
        {f.problem && (
          <p className="flow-problem">
            <Sign kind="warning" /> N’agit plus : {f.problem}
          </p>
        )}
        {!f.problem && unwoken.length > 0 && (
          <p className="muted small" data-flow-unwoken="">
            Ce qu’il fait ne lance pas {unwoken.map((o) => `« ${o.name || flowSentence(o.spec!, def).when} »`).join(', ')} : un automatisme n’en lance jamais un autre.
          </p>
        )}
        {active && f.enabled && !f.problem && f.next && <p className="muted small" data-flow-next="">Prochaine fois : {momentText(f.next)}.</p>}
        {f.enabled && !f.problem && f.duty && (
          <p className={f.duty.by === 'nobody' ? 'flow-problem' : 'muted small'} data-flow-duty={f.duty.by}>
            {f.duty.by === 'nobody' && <Sign kind="warning" />} {dutyText(f.duty, timed)}{' '}
            {writable && f.duty.by !== 'here' && (
              <button type="button" className="link-button" aria-label={`${take} : ${name}`} onClick={onTakeOver}>
                {take}
              </button>
            )}
          </p>
        )}
      </div>
      {writable && (
        <div className="flow-gestures">
          {f.spec && !f.problem && (
            <Button size="sm" variant="ghost" aria-label={`Essayer : ${name}`} onClick={onTry}>
              Essayer
            </Button>
          )}
          {f.spec && (
            <Button size="sm" aria-label={`Modifier : ${name}`} onClick={onEdit}>
              Modifier
            </Button>
          )}
          {removable && (
            <Button size="sm" variant="ghost" aria-label={`Supprimer : ${name}`} onClick={onRemove}>
              Supprimer
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
