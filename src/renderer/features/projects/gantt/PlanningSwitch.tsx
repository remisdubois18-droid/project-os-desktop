/**
 * Bascule « Frise | Gantt | Réseau | Équipe » d'une vue Planning (BAO-3, UC-16 ; proposition retenue pour avancer, question 1 de la fiche). La frise reste la vue par
 * défaut et est rendue **telle quelle** (`TimelineView`, inchangée). Le choix est gardé pour la session de l'application, par projet et par vue, dans un
 * petit état propre à ce dossier : jamais écrit, jamais envoyé.
 */
import { lazy, Suspense, useState } from 'react';
import type { ViewDef } from '../../../../core/contracts/method';
import { useWorkcal } from '../../../api/workcal';
import { Spinner } from '../../../components/ui';
import { projectDaysWindow } from '../../registry';
import type { ProjectContext } from '../../types';
import { projectWritable, typesWritable } from '../../../../core/domain/project-writable';
import { isCopy } from '../copy-text';
import type { PlanDesk } from '../views/variant-calls';
import { createVariant, useVariants, VariantNameDialog, VariantPlanning, VariantsMenu } from '../views/PlanVariants';
import { TimelineView } from '../views/TimelineView';
import { LOAD_DEFAULT, useDisplay, type LoadDisplay } from '../views/view-display-memory';
import { PlanAnalyse, type Analysis } from './PlanAnalyse';
import { PROJECT_DAYS, readOnlySentence, SWITCH_GANTT, SWITCH_LABEL, SWITCH_NETWORK, SWITCH_TEAM, SWITCH_TIMELINE } from './gantt-messages';
import { planningMode, rememberPlanningMode, type PlanningMode } from './planning-mode';
import './gantt-switch.css';
import './gantt-switch-col.css';

const GanttView = lazy(() => import('./GanttView').then((m) => ({ default: m.GanttView })));
const PlanTrendDialog = lazy(() => import('../views/PlanTrendDialog').then((m) => ({ default: m.PlanTrendDialog })));
const TeamView = lazy(() => import('../views/TeamView').then((m) => ({ default: m.TeamView })));

/** La clé (projet et vue) remet l'état à zéro quand la page passe à un autre Planning : le choix relu est celui de ce projet et de cette vue. */
export function PlanningSwitch({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  return <PlanningSwitchFor key={`${ctx.project.id}\u0000${view.key}`} view={view} ctx={ctx} />;
}

function PlanningSwitchFor({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const [mode, setMode] = useState<PlanningMode>(() => planningMode(ctx.project.id, view.key));
  const choose = (next: PlanningMode) => {
    rememberPlanningMode(ctx.project.id, view.key, next);
    setMode(next);
  };
  // Variantes (D-1050) : essayées dans le Gantt et le Réseau, sans toucher au projet.
  const drawn = mode === 'gantt' || mode === 'network';
  const copy = isCopy(ctx.project);
  const variants = useVariants(ctx.project.id, drawn && !copy);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const variant = drawn ? (variants.data?.find((v) => v.id === variantId) ?? null) : null;
  const canManage = !copy && projectWritable(ctx.project, 'pilotage');
  // « Analyser » (D-1290), le même dans tous les affichages. Une vérification se lit sur le Gantt : ouverte d'ailleurs, elle rend l'affichage d'avant en se fermant.
  const [load, setLoad] = useDisplay<LoadDisplay>('load', ctx.project.id, view.key, LOAD_DEFAULT);
  const [analysis, setAnalysis] = useState<Exclude<Analysis, 'load'> | null>(null);
  const [back, setBack] = useState<{ mode: PlanningMode; variantId: string | null } | null>(null);
  const loadShown = load.shown && mode === 'gantt';
  const analyse = (what: Analysis) => {
    if (what === 'load') {
      setLoad({ shown: !loadShown });
      if (!loadShown && mode !== 'gantt') choose('gantt');
      return;
    }
    if (what !== 'trend' && !drawn) {
      setBack({ mode, variantId });
      // C'est le planning du projet qui se vérifie d'ici, pas une variante laissée ouverte dans le Gantt : elle y est rendue ensuite.
      setVariantId(null);
      setMode('gantt');
    }
    setAnalysis(what);
  };
  const analysed = () => {
    setAnalysis(null);
    if (back) {
      setMode(back.mode);
      setVariantId(back.variantId);
    }
    setBack(null);
  };
  // Jours propres au projet (D-1367) : rien ne se montre ici tant qu'il suit ceux de l'équipe.
  const workcal = useWorkcal();
  const ownDays = workcal.data?.state.projects?.some((p) => p.projectId === ctx.project.id) === true;
  const [daysOpen, setDaysOpen] = useState<boolean | null>(null);
  const openDays = () => setDaysOpen(true);
  const refusal = typesWritable(ctx.project, ctx.method.definition, view.typeKeys) ? null : readOnlySentence(copy);
  const drawing = (of: ProjectContext, desk?: PlanDesk) => (
    <GanttView key={`${mode} ${variant?.id ?? ''}`} view={view} ctx={of} desk={desk} load={load.shown} analysis={analysis === 'trend' ? null : analysis} onAnalysed={analysed} onProjectDays={canManage && workcal.data ? openDays : undefined} {...(mode === 'network' ? { drawing: 'network' as const } : {})} />
  );
  return (
    <>
      <div className="gantt-switch-col">
        {drawn && variants.data && <VariantsMenu variants={variants.data} current={variant?.id ?? null} canCreate={canManage} onOpen={setVariantId} onNew={() => setNaming(true)} />}
        {ownDays && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={openDays} data-testid="plan-project-days">
            {PROJECT_DAYS}
          </button>
        )}
        <PlanAnalyse def={ctx.method.definition} load={copy ? null : loadShown} trend={!variant} onChoose={analyse} />
        <div className="gantt-switch" role="radiogroup" aria-label={SWITCH_LABEL} data-testid="planning-switch">
          {(['timeline', 'gantt', 'network', 'team'] as const).map((m) => (
            <label key={m} className={`gantt-switch-option${mode === m ? ' is-checked' : ''}`}>
              <input type="radio" name={`planning-mode-${view.key}`} checked={mode === m} onChange={() => choose(m)} />
              <span>{m === 'timeline' ? SWITCH_TIMELINE : m === 'gantt' ? SWITCH_GANTT : m === 'network' ? SWITCH_NETWORK : SWITCH_TEAM}</span>
            </label>
          ))}
        </div>
      </div>
      {daysOpen !== null && workcal.data && projectDaysWindow({ project: ctx.project, state: workcal.data.state, canEdit: canManage, open: daysOpen, onClose: () => setDaysOpen(false) })}
      {analysis === 'trend' && (
        <Suspense fallback={null}>
          <PlanTrendDialog
            ctx={ctx}
            onOpen={(id) => {
              analysed();
              ctx.openItem(id);
            }}
            onClose={analysed}
          />
        </Suspense>
      )}
      {naming && (
        <VariantNameDialog
          title="Nouvelle variante du planning"
          initial=""
          action="Créer la variante"
          onSave={async (name) => setVariantId(await createVariant(ctx.project.id, name))}
          onClose={() => setNaming(false)}
        />
      )}
      {mode === 'timeline' ? (
        <TimelineView view={view} ctx={ctx} />
      ) : (
        <Suspense fallback={<Spinner />}>
          {/* D-744 : le réseau prend la place des barres ; tout le reste du Gantt sert tel quel. */}
          {drawn &&
            (variant ? (
              <VariantPlanning key={variant.id} study={variant} ctx={ctx} canManage={canManage} refusal={refusal} onClose={() => setVariantId(null)}>
                {drawing}
              </VariantPlanning>
            ) : (
              drawing(ctx)
            ))}
          {mode === 'team' && <TeamView view={view} ctx={ctx} />}
        </Suspense>
      )}
    </>
  );
}
