/**
 * Bascule « Tableau / Dessin » d'une Ishikawa ou d'une matrice de décision, et « Barres des scores / Grille colorée » pour la
 * matrice dessinée (ANALYSES-DESSIN, étape AD-1 ; D-264 question 1, D-274). Le choix est **une préférence de la personne**
 * (portée `analyses` du module `ui`), jamais une donnée de l'analyse : rien n'entre dans son contenu.
 *
 * - **Lecture et écriture par `callIfAllowed`** : aucun appel qui serait refusé, donc aucun refus inscrit au Journal.
 * - L'écriture suit `writesTo` (comme les favoris, `use-project-marks.ts`) : `ui.setPreferences` pour l'espace,
 *   `ui.setStationPreferences` pour le poste. Chaque écriture relit le document juste avant et passe par une file unique.
 * - Sans compte choisi, aucune écriture n'est tentée : la bascule vaut pour la session, et l'écran le dit.
 * - Un échec d'écriture est dit ; la vue reste choisie pour la session.
 * Le tableau reste la vue par défaut, toujours atteignable par la bascule.
 */
import { useCallback, useMemo, useState } from 'react';
import {
  analysesViewOf,
  preferenceTarget,
  resolveAnalysesView,
  withAnalysisView,
  withMatrixDrawing,
  ANALYSES_SCOPE,
  type AnalysesView,
  type AnalysisView,
  type DrawableKind,
  type MatrixDrawing,
  type ResolvedAnalysesView,
} from '../../../core/analyses/view-preference';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import './analyses-dessin.css';

export const VIEW_SESSION_ONLY = 'Ce choix d’affichage vaut pour cette session seulement : choisissez votre compte pour le garder.';
export const VIEW_SAVE_FAILED = 'Ce choix d’affichage n’a pas pu être enregistré ; il vaut pour cette session.';

type Choice = Partial<ResolvedAnalysesView>;
/** Choix faits pendant la session, par compte (`''` : aucun compte connu). Jamais écrits ailleurs qu'en mémoire. */
const sessionChoices = new Map<string, Choice>();
let queue: Promise<unknown> = Promise.resolve();

/** Vide les choix de la session (essais). */
export function resetAnalysisViewSession(): void {
  sessionChoices.clear();
  queue = Promise.resolve();
}

type SaveOutcome = 'saved' | 'session' | 'failed';

/** Relit le document du compte, applique le changement, puis l'écrit à la cible que l'espace indique ; sans cible, rien. */
async function save(change: (doc: AnalysesView | null) => AnalysesView): Promise<SaveOutcome> {
  const prefs = await callIfAllowed('ui.getPreferences', undefined);
  const target = preferenceTarget(prefs);
  if (!prefs || target === null) return 'session';
  const data = change(analysesViewOf(prefs.entries));
  const done = target === 'station' ? await callIfAllowed('ui.setStationPreferences', { scope: ANALYSES_SCOPE, data }) : await callIfAllowed('ui.setPreferences', { scope: ANALYSES_SCOPE, data });
  return done === null ? 'session' : 'saved';
}

/** Écriture en file unique ; `failed` si l'écriture échoue (la suivante passe quand même). */
export function saveAnalysesView(change: (doc: AnalysesView | null) => AnalysesView): Promise<SaveOutcome> {
  const next = queue.then(
    () => save(change),
    () => save(change),
  );
  const outcome = next.catch((): SaveOutcome => 'failed');
  queue = outcome;
  return outcome;
}

/** Garde un choix pour la session, pour ce compte seulement. */
export function rememberChoice(accountKey: string | null, choice: Choice): void {
  const key = accountKey ?? '';
  sessionChoices.set(key, { ...sessionChoices.get(key), ...choice });
}

/** Choix effectifs : préférence enregistrée du compte, puis choix de la session pour ce même compte. */
export function viewFor(prefs: { accountKey: string | null; entries: readonly { scope: string; data: unknown }[] } | null): ResolvedAnalysesView {
  const stored = resolveAnalysesView(prefs ? analysesViewOf(prefs.entries) : null);
  return { ...stored, ...sessionChoices.get(prefs?.accountKey ?? '') };
}

type Prefs = NonNullable<Awaited<ReturnType<typeof callIfAllowed<'ui.getPreferences'>>>>;
const isPreferences = (v: unknown): v is Prefs => typeof v === 'object' && v !== null && Array.isArray((v as { entries?: unknown }).entries);

export interface AnalysisViewState {
  /** Vrai une fois la préférence lue (ou sa lecture en échec) : la bascule ne montre jamais un faux état. */
  ready: boolean;
  view: ResolvedAnalysesView;
  /** Phrase dite près de la bascule : choix gardé pour la session seulement, ou échec d'écriture. */
  notice: string | null;
  setView(kind: DrawableKind, view: AnalysisView): Promise<void>;
  setMatrixDrawing(drawing: MatrixDrawing): Promise<void>;
}

export function useAnalysisView(): AnalysisViewState {
  const q = useQuery(
    () => callIfAllowed('ui.getPreferences', undefined),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('ui_') || x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  // Réponse réelle de `ui.getPreferences` seulement (lecture toujours permise, catalogue `always`) ; `null` : rien de lu.
  const prefs = isPreferences(q.data) ? q.data : null;
  const key = prefs?.accountKey ?? null;
  const [, setTick] = useState(0);
  const [failed, setFailed] = useState(false);
  const view = viewFor(prefs);
  const ready = prefs !== null || q.error !== null;
  const sessionOnly = ready && preferenceTarget(prefs) === null;
  const reload = q.reload;

  const apply = useCallback(
    async (choice: Choice, change: (doc: AnalysesView | null) => AnalysesView) => {
      rememberChoice(key, choice);
      setTick((t) => t + 1);
      const outcome = await saveAnalysesView(change);
      setFailed(outcome === 'failed');
      if (outcome === 'saved') reload();
    },
    [key, reload],
  );
  const setView = useCallback((kind: DrawableKind, v: AnalysisView) => apply({ [kind]: v }, (doc) => withAnalysisView(doc, kind, v)), [apply]);
  const setMatrixDrawing = useCallback((d: MatrixDrawing) => apply({ matrixDrawing: d }, (doc) => withMatrixDrawing(doc, d)), [apply]);
  const notice = failed ? VIEW_SAVE_FAILED : sessionOnly ? VIEW_SESSION_ONLY : null;
  const viewKey = `${view.ishikawa}|${view.decision_matrix}|${view.matrixDrawing}`;
  return useMemo(() => ({ ready, view, notice, setView, setMatrixDrawing }), [ready, viewKey, notice, setView, setMatrixDrawing]);
}

const KIND_NAMES: Record<DrawableKind, string> = { ishikawa: 'de l’Ishikawa', decision_matrix: 'de la matrice de décision' };

interface ToggleProps {
  kind: DrawableKind;
  state: AnalysisViewState;
}

/**
 * Boutons à bascule (`aria-pressed`), utilisables au clavier ; « Barres / Grille » seulement pour la matrice dessinée. Montrée
 * une fois la préférence lue : avant, la vue choisie dans la session (ou le tableau) s'affiche sans bascule.
 */
export function AnalysisViewToggle({ kind, state }: ToggleProps) {
  if (!state.ready) return null;
  const current = state.view[kind];
  const press = (v: AnalysisView) => () => void state.setView(kind, v);
  const draw = (d: MatrixDrawing) => () => void state.setMatrixDrawing(d);
  return (
    <div className="analyses-dessin-toggles" data-analyses-vue={kind}>
      <div className="analyses-dessin-toggle" role="group" aria-label={`Affichage ${KIND_NAMES[kind]}`}>
        <button type="button" className="btn btn-secondary btn-sm" aria-pressed={current === 'table'} data-vue="table" onClick={press('table')}>
          Tableau
        </button>
        <button type="button" className="btn btn-secondary btn-sm" aria-pressed={current === 'drawing'} data-vue="drawing" onClick={press('drawing')}>
          Dessin
        </button>
      </div>
      {kind === 'decision_matrix' && current === 'drawing' && (
        <div className="analyses-dessin-toggle" role="group" aria-label="Dessin de la matrice">
          <button type="button" className="btn btn-secondary btn-sm" aria-pressed={state.view.matrixDrawing === 'bars'} data-dessin="bars" onClick={draw('bars')}>
            Barres des scores
          </button>
          <button type="button" className="btn btn-secondary btn-sm" aria-pressed={state.view.matrixDrawing === 'grid'} data-dessin="grid" onClick={draw('grid')}>
            Grille colorée
          </button>
        </div>
      )}
      {state.notice && (
        <p className="small muted" role="status" data-analyses-vue-avis="">
          {state.notice}
        </p>
      )}
    </div>
  );
}
