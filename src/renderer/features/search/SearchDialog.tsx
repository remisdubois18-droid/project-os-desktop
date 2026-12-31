/**
 * Fenêtre « Rechercher ou demander » (T10, puis S8 de l'audit de simplicité, D-444) : un champ où l'on écrit ce qu'on veut faire
 * ou ce qu'on cherche. En tête, « Aller à » : les gestes et les pages qui répondent, trouvés sans IA (`findGestures`), y compris
 * les rubriques du projet affiché ; puis les éléments trouvés, rangés par famille ; enfin « Demander à l'assistant », qui recopie
 * la question dans l'assistant (rien ne part sans la relire). Critères sous le champ (type, statut, responsable, date ; D-600), les autres
 * repliés. Entrée (la première réponse, ou celle qu'on a choisie) ou un clic ouvre l'élément et ferme la fenêtre ; Échap ferme sans rien faire et rend le focus au déclencheur.
 * Monté une seule fois par `WorkspaceLayout`, **démonté à la fermeture** : la fenêtre se rouvre vide, avec les recherches prêtes et celles
 * que la personne a enregistrées (D-600) ; rien d'autre n'est conservé.
 */
import { useEffect, useId, useMemo, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { Modal } from '../../components/ui';
import { call } from '../../api/client';
import { useNavigation, type Route } from '../../shell/navigation';
import { routeOf } from '../../shell/menu/model';
import { requestAssistantQuestion } from '../../shell/menu/assistant-request';
import { requestGuideSearch, requestHelpFunctions, requestHelpNews, requestHelpTopic } from '../../shell/menu/help-request';
import { requestReminders, requestReminderSettings } from '../../shell/menu/reminders-request';
import { askAddItem, currentProjectNav, subscribeProjectNav } from '../projects/current-project-nav';
import { usePeople } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { useQuery } from '../../api/hooks';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { SaveSearch, SearchShelf, type SearchToRun } from './SavedSearches';
import { SearchCriteriaBar } from './SearchCriteria';
import { readItemLink } from '../../../core/ui/launch-request';
import { routeOfLink } from '../../shell/open-link';
import { useSavedSearches } from './saved-searches';
import { findGestures, type FrameAct, type Gesture } from './gestures';
import { findPageActs, pressPageAct, readPageActs } from './page-acts';
import { readRecentNavs } from '../projects/recent-projects';
import { SearchResults } from './SearchResults';
import {
  SEARCH_ARCHIVED_LABEL,
  SEARCH_BUTTON,
  SEARCH_BUTTON_SHORT,
  SEARCH_CAPPED,
  SEARCH_REQUESTS_NOTE,
  SEARCH_DRAFT_REFUSAL,
  SEARCH_LOADING,
  SEARCH_MORE,
  SEARCH_NOT_KEPT,
  SEARCH_ENTER_HINT,
  SEARCH_PLACEHOLDER_HINT,
  SEARCH_SORT_LABEL,
  SEARCH_TITLE,
  SEARCH_INTRO,
  SEARCH_MORE_CRITERIA,
  ASK_ASSISTANT,
  ASK_ASSISTANT_NOTE,
  SEARCH_GUIDE,
  SEARCH_TRASH_LABEL,
  SORT_LABEL,
  noResultText,
  ANY_PROJECT,
  GONE_PROJECT,
  UNREAD_PROJECT,
  WITHOUT_LABEL,
  closeGesturesText,
  gesturesCountText,
  resultCountText,
} from './search-messages';
import { answerOfEnter, groupedHits, hasChoices, hasUnsavedDraft, requestOpening, searchedNames, useSearch } from './use-search';
import { askShownMeetings } from '../../shell/menu/meeting-request';
import type { SavedSearch } from '../../../core/domain/saved-searches';
import type { SearchHit } from '../../../core/contracts/api/search';
import { SEARCH_SORTS, type SearchSort } from '../../../core/domain/search-rank';
import { Sign } from '../../components/icons';
import './search.css';
import './search-s8.css';
import './search-criteres.css';
import './search-entree.css';

/** Bouton « Rechercher ou demander » de la barre du haut (S8, D-444 ; avant : petit bouton de la barre de gauche). */
export function SearchButton({ onOpen }: { onOpen(): void }) {
  return (
    <button type="button" className="search-open search-open-top" onClick={onOpen} aria-haspopup="dialog" aria-keyshortcuts="Control+K" title="Ctrl + K">
      <Sign kind="search" /> <span className="search-open-label">{SEARCH_BUTTON_SHORT}<span className="search-open-more">{SEARCH_BUTTON.slice(SEARCH_BUTTON_SHORT.length)}</span></span>
      <kbd className="search-open-kbd" aria-hidden="true">Ctrl K</kbd>
    </button>
  );
}

/** Un projet ou une méthode a changé ; le contenu d'un projet ne change ni les noms ni les types proposés. */
const projectsChanged = (notices: readonly ChangeNotice[]): boolean => notices.some((n) => ['project', 'method', 'workspace'].includes(n.entityKind));

/** Types des méthodes des projets, pour chercher par type avant toute réponse */
async function readTypes(): Promise<string[]> {
  const used = new Map((await call('projects.list', {})).map((p) => [`${p.methodKey}@${p.methodVersion}`, { key: p.methodKey, version: p.methodVersion }]));
  const methods = await Promise.all([...used.values()].map((m) => call('methods.get', m)));
  return [...new Set(methods.flatMap((m) => m.definition.objectTypes.map((t) => t.label)))].sort((a, b) => a.localeCompare(b, 'fr'));
}

const NO_GESTURES: readonly Gesture[] = [];
/** Les gestes de la page d'abord ; « au plus proche » n'a plus lieu d'être quand la page répond. */
const withPageActs = (page: readonly Gesture[], others: readonly Gesture[]): readonly Gesture[] => (page.length > 0 ? [...page, ...others.filter((g) => !g.close)] : others);

export function SearchDialog({
  onClose,
  entries = [],
  acts,
  onAct,
}: {
  onClose(): void;
  /** Rubriques de l'application présentes (S8). */
  entries?: readonly { key: string; label: string }[];
  /** Gestes du cadre possibles maintenant (favoris, verrouiller, fermer), et ce qui les fait. */
  acts?: readonly FrameAct[];
  onAct?(act: FrameAct): void;
}) {
  const people = usePeople() ?? [];
  const { state, controller } = useSearch(undefined, (who) => searchedNames(people, who));
  const saved = useSavedSearches();
  const toast = useToast();
  const projects = useQuery(() => call('projects.list', {}), [], projectsChanged);
  const allTypes = useQuery(readTypes, [], projectsChanged);
  // Personnes arrivées après le clic sur une recherche : elle est refaite avec leurs noms.
  const peopleKey = people.map((p) => [p.name, p.self, ...(p.aliases ?? [])].join('|')).join('\n');
  useEffect(() => controller.peopleRead(), [controller, peopleKey]);
  const { navigate, route: shownRoute } = useNavigation();
  // D-1416 : les gestes que la page montrait quand la fenêtre s'est ouverte.
  const [pageActs] = useState(readPageActs);
  const listId = useId();
  const headId = `${listId}-head`;
  const [active, setActive] = useState(-1);
  const [refusal, setRefusal] = useState('');
  const hits = groupedHits(state.hits);
  // S8 (D-444) : gestes et pages trouvés sans IA, en tête de la liste ; les éléments viennent ensuite (indices décalés).
  const shownProject = useSyncExternalStore(subscribeProjectNav, currentProjectNav);
  // UX-01 (D-640) : hors d'un projet, les gestes d'un projet sont proposés dans les derniers projets ouverts.
  const recents = useQuery(() => (shownProject ? Promise.resolve([]) : readRecentNavs()), [shownProject === null], projectsChanged).data;
  // D-1105 : un lien de fiche collé ici s'ouvre, comme d'un clic dans un message.
  const link = useMemo(() => readItemLink(state.query), [state.query]);
  const found = useMemo<readonly Gesture[]>(
    () => (link ? [{ id: 'lien', label: 'Ouvrir la fiche de ce lien', where: 'Lien copié depuis une fiche', route: { kind: 'project', projectId: link.projectId, itemId: link.itemId } }] : withPageActs(findPageActs(state.query, pageActs.map((a) => a.name), shownRoute), findGestures(state.query, { entries, project: shownProject, recents: recents ?? [], acts, routeOf }))),
    [link, state.query, entries, shownProject, recents, acts, pageActs, shownRoute],
  );
  // D-812 : les gestes « au plus proche » n'arrivent que si rien d'autre ne répond, jamais devant un élément trouvé.
  const close = found.some((g) => g.close);
  const nothingElse = state.status === 'ready' && state.answered.trim() === state.query.trim() && state.total === 0;
  const gestures = close && !nothingElse ? NO_GESTURES : found;
  // Les gestes des projets arrivent après l'ouverture, en tête : la ligne choisie ne glisse pas sur une autre.
  useEffect(() => setActive(-1), [recents]);
  const total = gestures.length + hits.length;
  const activeIndex = Math.min(active, total - 1);
  const question = state.query.trim();
  const firstIndex = activeIndex >= 0 ? -1 : answerOfEnter(state, gestures, hits.length);
  // « Demander » seulement quand un assistant est branché (connexion activée) : sinon la question n'aurait personne à qui aller.
  const [assistantReady, setAssistantReady] = useState(false);
  useEffect(() => {
    let live = true;
    call('providers.list', {})
      .then((configs) => {
        if (live) setAssistantReady(configs.some((c) => c.enabled && c.capability !== 'transcription'));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const canAsk = assistantReady && question.length >= 2 && entries.some((e) => e.key === 'assistant-ia');

  const go = (route: Route) => {
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    onClose();
    navigate(route);
  };
  const openGesture = (g: Gesture) => {
    if (link) return void routeOfLink(link).then((r) => ('why' in r ? setRefusal(r.why) : go(r.route)));
    // Résultat « Aide : … » (NOV-02) : la fiche est demandée à l'Aide, qui l'ouvre.
    if (g.helpTopic) {
      if (hasUnsavedDraft()) {
        setRefusal(SEARCH_DRAFT_REFUSAL);
        return;
      }
      requestHelpTopic(g.helpTopic);
      go(g.route);
      return;
    }
    if (g.action?.kind === 'page') {
      // Comme un clic sur la page : une saisie en cours y reste, rien n'est quitté.
      const { name } = g.action;
      onClose();
      pressPageAct(pageActs.find((a) => a.name === name)!);
      return;
    }
    if (g.action) {
      if (hasUnsavedDraft()) {
        setRefusal(SEARCH_DRAFT_REFUSAL);
        return;
      }
      onClose();
      if (g.action.kind === 'add-item') {
        const { projectId, typeKey } = g.action;
        const here = currentProjectNav();
        if (here?.projectId === projectId && g.route.kind === 'project' && g.route.tab) {
          here.openTab(g.route.tab);
          here.add?.(typeKey);
        } else {
          navigate(g.route);
          askAddItem(projectId, typeKey);
        }
      } else if (g.action.kind === 'news' || g.action.kind === 'functions') {
        if (g.action.kind === 'news') requestHelpNews();
        else requestHelpFunctions();
        navigate(g.route);
      } else if (g.action.kind === 'frame') onAct?.(g.action.act);
      else if (g.action.kind === 'reminder-settings') requestReminderSettings();
      else currentProjectNav()?.addSpace?.(g.action.space);
      return;
    }
    // Projet déjà affiché : la rubrique est ouverte sur l'écran (la route peut déjà la nommer, naviguer ne changerait rien).
    const shown = currentProjectNav();
    if (g.route.kind === 'project' && g.route.tab && shown?.projectId === g.route.projectId) {
      if (hasUnsavedDraft()) {
        setRefusal(SEARCH_DRAFT_REFUSAL);
        return;
      }
      onClose();
      shown.openTab(g.route.tab);
      return;
    }
    go(g.route);
  };
  const ask = () => {
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    requestAssistantQuestion(question);
    go(routeOf('assistant-ia'));
  };
  // D-813 : le guide n'est pas chargé ici ; l'Aide s'ouvre sur sa recherche, déjà remplie.
  const canSearchGuide = question.length >= 2 && entries.some((e) => e.key === 'shell:help');
  const openGuide = () => {
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    requestGuideSearch(question);
    go(routeOf('shell:help'));
  };
  const openAt = (index: number) => {
    if (index < gestures.length) openGesture(gestures[index]!);
    else if (hits[index - gestures.length]) open(hits[index - gestures.length]!);
  };

  const open = (hit: SearchHit) => {
    // Un brouillon non enregistré n'est jamais perdu : l'ouverture est refusée avec une phrase.
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    // Rappel qui n'est posé sur aucun élément (D-1380) : le panneau « Rappels », sans changer d'écran.
    if (hit.kind === 'reminder' && hit.itemId === null) {
      onClose();
      requestReminders();
      return;
    }
    // Demande de la réunion ou de la version d'un document (X-S) déposée pour l'onglet du projet ; rien n'est restauré ni désarchivé.
    const route = requestOpening(hit);
    onClose();
    navigate(route);
    askShownMeetings();
  };

  const move = (e: KeyboardEvent): boolean => {
    if (e.key === 'ArrowDown' && total > 0) {
      e.preventDefault();
      setActive(Math.min(total - 1, activeIndex + 1));
      return true;
    }
    if (e.key === 'ArrowUp' && total > 0) {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
      return true;
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (link) openGesture(found[0]!);
      else if (activeIndex >= 0 && activeIndex < total) openAt(activeIndex);
      else if (firstIndex >= 0) openAt(firstIndex);
      else controller.submit();
      return true;
    }
    return false;
  };

  const { choices } = state;
  const asked = question !== '' || hasChoices(choices);
  const current: SearchToRun = { query: question, ...choices, ...(state.includeArchived ? { includeArchived: true } : {}), ...(state.includeTrash ? { includeTrash: true } : {}), sort: state.sort };
  const runSaved = (s: SearchToRun) => {
    setRefusal('');
    setActive(-1);
    controller.apply(s);
    document.getElementById(`${listId}-q`)?.focus();
  };

  const restore = async (s: SavedSearch) => {
    const refused = await saved.put(s).catch(() => 'La recherche n’a pas pu être remise.');
    if (refused) toast.error(refused);
  };

  const count = state.status === 'ready' && state.total > 0 ? resultCountText(state.total) : '';
  // Des gestes proposés : « aucun résultat » ne contredit pas la liste ; l'annonce les compte.
  const empty =
    state.status === 'ready' && state.total === 0 ? (gestures.length > 0 ? (close ? closeGesturesText(state.answered) : gesturesCountText(gestures.length)) : noResultText(state.answered, state.includeArchived, state.includeTrash)) : '';

  return (
    <Modal title={SEARCH_TITLE} onClose={onClose} wide>
      <div className="search-body">
        <label htmlFor={`${listId}-q`} className="search-label">
          {SEARCH_TITLE}
        </label>
        <input
          id={`${listId}-q`}
          data-autofocus
          type="text"
          role="combobox"
          aria-expanded={total > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `${listId}-opt-${activeIndex}` : undefined}
          aria-describedby={`${listId}-hint`}
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          value={state.query}
          onChange={(e) => {
            setRefusal('');
            setActive(-1);
            controller.setQuery(e.target.value);
          }}
          onKeyDown={move}
        />
        <p id={`${listId}-hint`} className="small muted">
          {SEARCH_INTRO} {SEARCH_PLACEHOLDER_HINT} {SEARCH_ENTER_HINT} {SEARCH_NOT_KEPT}
        </p>
        <SearchCriteriaBar
          choices={choices}
          types={state.types.length > 0 ? state.types : (allTypes.data ?? [])}
          people={people}
          onChange={(patch) => {
            setActive(-1);
            controller.setChoices(patch);
          }}
        />
        <div className="search-found">
        <div role="status" aria-live="polite" className="search-status">
          {state.status === 'loading' ? SEARCH_LOADING : state.status === 'ready' ? count || empty : state.message}
        </div>
        {asked && state.status === 'ready' && <SaveSearch saved={saved} search={current} onSaved={(name) => toast.success(`Recherche « ${name} » enregistrée`)} />}
        </div>
        {!asked && (
          <SearchShelf
            saved={saved}
            onRun={runSaved}
            onRemoved={(gone) => toast.success(`Recherche « ${gone.name} » supprimée`, { actions: [{ label: 'Annuler', run: () => void restore(gone) }] })}
            onFailed={() => toast.error('La recherche n’a pas pu être supprimée.')}
          />
        )}
        {refusal && (
          <p role="alert" className="search-refusal">
            {refusal}
          </p>
        )}
        {total > 0 && (
          <>
            <span id={headId} className="sr-only">
              {count || SEARCH_TITLE}
            </span>
            <SearchResults
              gestures={gestures}
              onGesture={openGesture}
              hits={hits}
              listId={listId}
              activeIndex={activeIndex}
              firstIndex={firstIndex}
              labelledBy={headId}
              onActive={setActive}
              onOpen={open}
              onKeyDown={(e) => void move(e)}
            />
          </>
        )}
        {canSearchGuide && (
          <div className="search-ask" data-search-guide>
            <button type="button" className="btn btn-sm" onClick={openGuide}>
              {SEARCH_GUIDE} : « {question.length > 80 ? `${question.slice(0, 79)}…` : question} »
            </button>
          </div>
        )}
        {canAsk && (
          <div className="search-ask" data-search-ask>
            <button type="button" className="btn btn-sm" onClick={ask}>
              {ASK_ASSISTANT} : « {question.length > 80 ? `${question.slice(0, 79)}…` : question} »
            </button>
            <span className="small muted">{ASK_ASSISTANT_NOTE}</span>
          </div>
        )}
        {state.more && (
          <button type="button" className="btn btn-sm search-more" onClick={() => controller.loadMore()}>
            {SEARCH_MORE}
          </button>
        )}
        {state.capped && <p className="small">{SEARCH_CAPPED}</p>}
        {/* NOV-16 (audit du 21/12/2026) : les critères passent après les résultats, repliés sous « Plus de critères ». */}
        <details className="search-more-criteria" data-search-criteria>
          <summary>{SEARCH_MORE_CRITERIA}</summary>
          <div className="search-options" data-typing-ignored>
            <label className="search-sort">
              Projet{' '}
              <select aria-label="Projet" value={choices.projectId ?? ''} onChange={(e) => controller.setChoices({ projectId: e.target.value || undefined })}>
                <option value="">{ANY_PROJECT}</option>
                {choices.projectId && !projects.data?.some((p) => p.id === choices.projectId) && <option value={choices.projectId}>{projects.data ? GONE_PROJECT : UNREAD_PROJECT}</option>}
                {(projects.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="search-sort">
              {WITHOUT_LABEL} <input type="text" maxLength={200} value={choices.without ?? ''} onChange={(e) => controller.setChoices({ without: e.target.value })} />
            </label>
            <label className="search-sort">
              {SEARCH_SORT_LABEL}{' '}
              <select value={state.sort} onChange={(e) => controller.setSort(e.target.value as SearchSort)}>
                {SEARCH_SORTS.map((s) => (
                  <option key={s} value={s}>
                    {SORT_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={state.includeArchived} onChange={(e) => controller.setIncludeArchived(e.target.checked)} /> {SEARCH_ARCHIVED_LABEL}
            </label>
            <label className="check">
              <input type="checkbox" checked={state.includeTrash} onChange={(e) => controller.setIncludeTrash(e.target.checked)} /> {SEARCH_TRASH_LABEL}
            </label>
          </div>
        </details>
        <p className="small muted">
          {SEARCH_REQUESTS_NOTE}
        </p>
      </div>
    </Modal>
  );
}
