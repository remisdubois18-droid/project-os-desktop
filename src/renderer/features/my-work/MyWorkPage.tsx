/**
 * « Mon travail », écran d'arrivée (chantier U, lot U3 ; R-50 Q2) : retards, réunions de la semaine, décisions à
 * prendre, propositions à valider, tous projets actifs lisibles. Encarts personnalisables (ordre, affichage), selon la
 * disposition du compte (ADR-U1 v3). Le bouton « Nouveau projet » garde son nom ; les panneaux d'espace des extensions
 * restent affichés (jamais masqués, R-51). Au-delà de douze éléments, « Voir les N éléments » ouvre la liste complète
 * de la catégorie (UI-09, `MyWorkFullList`) — le treizième élément est atteignable comme le premier.
 *
 * « Ce qui me concerne » d'abord (tranche PIL-M, REV-PI-5 c) : à l'ouverture, l'écran montre ce qui concerne la personne
 * (`scopeWork`) ; « Tous mes projets » montre tout. Le choix est gardé tant que l'application est ouverte (`keepScope`). Si rien ne la concerne, le premier affichage montre tous
 * ses projets avec une note ; le bouton « Ce qui me concerne » reste disponible.
 *
 * Extension F (tranche X-F1, mandat D-288) : « Décisions à prendre » commence par la fin d'étape à décider de chaque projet à étapes
 * (une ligne par projet, qui ouvre « Étapes et jalons ») ; chaque ligne dit son décideur et sa date attendue ; étapes non lues : dit.
 *
 * Tranche X-F2 : encart « Jalons à surveiller » (« quel jalon risque de glisser ») — jalons dépassés ou proches, sortie d'étape dépassée ou
 * proche, jalons menacés par un prédécesseur en retard, chacun avec son projet et son responsable ; le prédécesseur (l'objet bloquant) s'ouvre
 * depuis la ligne. Placé après « Décisions à prendre » quand la disposition enregistrée ne le connaît pas encore.
 *
 * D-454 (audit de simplicité du 17/12/2026, « Ma journée ») : une seule colonne ; en tête, « À faire aujourd’hui » (retards et jour
 * même, puis « Plus tard cette semaine », ERG-15) remplace les encarts « En retard » et « À faire cette semaine » ; les autres familles ne paraissent qu’avec un élément.
 *
 * D-516 (apparence « Frise ») : le jour et trois nombres en tête, les sept jours, ce qui est bloqué (`MyWorkBlocked.tsx`), puis deux colonnes :
 * à gauche « À faire aujourd’hui », à droite les autres encarts dans l’ordre choisi et « Mes projets ».
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { lineRef, qualifiedRef } from '../../../core/domain/qualified-ref';
import type { HomeLayout } from '../../../core/ui/layout';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { onAppEvent } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useToast } from '../../components/toast';
import { RetentionLine } from '../../components/RetentionReminder';
import { dayInWords } from '../../components/dates';
import { stepRoute, useRunsheetSteps } from '../../components/runsheet-steps';
import { TodaySteps } from './MyWorkSteps';
import { MeetingTime } from '../../components/MeetingTime';
import { usePeopleChanged } from '../../components/people-context';
import { Sign } from '../../components/icons';
import { plural } from '../../components/text';
import { Button, DashboardCard, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';
import { useNavigation } from '../../shell/navigation';
import { requestMeeting } from '../../shell/menu/meeting-request';
import { ModulePanels } from '../projects/module-panels';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const NewProjectWizard = lazyScreen(() => import('../projects/NewProjectWizard'), 'NewProjectWizard');
import {
  cancelMyWork,
  currentPerson,
  exitsUnreadProjects,
  exitMeta,
  exitReservation,
  hasDeciding,
  hasMine,
  hasWatching,
  keepScope,
  keptScope,
  loadMyWork,
  mineIncomplete,
  myWorkEncarts,
  MY_WORK_FOLLOWS,
  MY_WORK_PLAN,
  MY_WORK_TIMES,
  MY_WORK_HANDED,
  MY_WORK_MILESTONES,
  MY_WORK_PROJECTS,
  MY_WORK_WEEK,
  nextScopeMemory,
  personKeyOf,
  rowMeta,
  scopeOf,
  scopeWork,
  watchDue,
  watchMeta,
  watchRows,
  watchUnreadOf,
  withoutBlocked,
  lateToAcceptCount,
  workRows,
  type MyWork,
  type MyWorkListKind,
  type MyWorkScope,
  type ProjectWork,
  type ScopeMemory,
} from './data';
import { WorkCache } from './work-cache';
import { MyWorkFullList } from './MyWorkFullList';
import { dayView } from '../../../core/domain/day-plan';
import { call } from '../../api/client';
import { StatusRepeatWatcher } from '../projects/status-repeat/StatusRepeatWatcher';
import { useMyDay } from '../projects/time/my-day-store';
import { DayPlan } from './DayPlan';
import { keepPlace, useReturnToPlace } from './return-place';
import { BlockedSection } from './MyWorkBlocked';
import { afterLeaveGuards } from '../../components/leave-guard';
import { HANDED_TITLE, HandedOver, useHandedOver } from './MyWorkHanded';
import { FollowedItems, FOLLOWS_TITLE } from './FollowedItems';
import { MyProjects } from './MyWorkProjects';
import { OpenExampleButton } from '../projects/OpenExampleButton';
import { useCreateProject } from '../projects/use-create-project';
import { TodaySection } from './MyWorkToday';
import { weekMeetings, weekOf, WeekStrip } from './MyWorkWeek';
import { LIST_TITLES, UpcomingSection } from './MyWorkUpcoming';
import { lazyScreen } from '../../components/lazy-screen';
import { LateMark } from './LateMark';
import './my-work-today.css';
import './my-work-frise.css';
import { useLateUnit } from '../../components/late-days';

const ENCART_LABELS: Record<string, string> = {
  [MY_WORK_PLAN]: 'Mon plan du jour',
  overdue: 'Bloqué et en retard',
  'meetings-week': 'Réunions de la semaine',
  decisions: 'Décisions à prendre',
  proposals: 'Propositions à valider',
  [MY_WORK_WEEK]: 'Aujourd’hui et cette semaine',
  [MY_WORK_MILESTONES]: 'Jalons à surveiller',
  [MY_WORK_HANDED]: HANDED_TITLE,
  [MY_WORK_FOLLOWS]: FOLLOWS_TITLE,
  [MY_WORK_PROJECTS]: 'Mes projets',
  [MY_WORK_TIMES]: 'Mes temps de la semaine',
};

/** Panneau du module des temps passés que « Mes temps de la semaine » masque (`timesheets/index.tsx`). */
const WEEK_TIMES_PANEL = 'timesheets-week-all';

/** Encarts qui ont leur place à eux dans la page : ils se masquent sans se déplacer. */
const PLACED: ReadonlySet<string> = new Set([MY_WORK_PLAN, MY_WORK_TIMES]);

/** UXE-26 : la colonne principale a son ordre à elle ; seules les listes d'à côté se rangent, les flèches des autres ne changeaient rien. */
const MAIN: ReadonlySet<string> = new Set([...PLACED, 'overdue', MY_WORK_WEEK]);

/** Échange une liste d'à côté avec sa voisine ; les autres encarts gardent leur place dans la disposition. */
export function moveBeside<T extends { key: string }>(list: readonly T[], key: string, by: 1 | -1): T[] {
  const free = list.flatMap((e, i) => (MAIN.has(e.key) ? [] : [i]));
  const from = free.findIndex((i) => list[i]!.key === key);
  const to = free[from + by];
  if (from < 0 || to === undefined) return [...list];
  const next = [...list];
  [next[free[from]!], next[to]] = [next[to]!, next[free[from]!]!];
  return next;
}

/**
 * Tous les encarts connus, dans l'ordre de la disposition, avec leur masquage ; un encart inconnu de l'application est ignoré. Un encart que
 * la disposition ne connaît pas encore s'ajoute à la fin, sauf « Jalons à surveiller » (X-F2), placé juste après « Décisions à prendre »
 * pour répondre dès l'ouverture à « quel jalon risque de glisser » (à la fin si « Décisions à prendre » n'est pas dans la disposition), et
 * « Mon plan du jour », en tête comme à l'écran.
 */
export function orderedEncarts(home: HomeLayout): { key: string; hidden: boolean }[] {
  const known = new Set<string>(myWorkEncarts());
  const out = home.encarts.filter((e) => known.has(e.key)).map((e) => ({ key: e.key, hidden: !!e.hidden }));
  for (const key of myWorkEncarts().filter((k) => !out.some((e) => e.key === k))) {
    const after = key === MY_WORK_MILESTONES ? out.findIndex((e) => e.key === 'decisions') : -1;
    if (after >= 0) out.splice(after + 1, 0, { key, hidden: false });
    else if (key === MY_WORK_PLAN) out.unshift({ key, hidden: false });
    else out.push({ key, hidden: false });
  }
  return out;
}

/** Encarts à afficher, dans l'ordre de la disposition (`orderedEncarts`). */
export function visibleEncarts(home: HomeLayout): string[] {
  return orderedEncarts(home)
    .filter((e) => !e.hidden)
    .map((e) => e.key);
}

/**
 * Encarts à enregistrer après la personnalisation : l'ordre et le masquage choisis ; les options d'un encart connu et les
 * encarts que l'application ne connaît pas (extension retirée, version plus récente) sont conservés, après les autres
 * (`layout.ts` : une clé inconnue est acceptée et conservée).
 */
export function encartsToSave(home: HomeLayout, list: { key: string; hidden: boolean }[]): HomeLayout['encarts'] {
  const known = new Set<string>(myWorkEncarts());
  const kept = list.map((e) => {
    const options = home.encarts.find((x) => x.key === e.key)?.options;
    return { key: e.key, ...(e.hidden ? { hidden: true as const } : {}), ...(options ? { options } : {}) };
  });
  return [...kept, ...home.encarts.filter((x) => !known.has(x.key))];
}

/**
 * S1 (D-431) : un encart a-t-il quelque chose à montrer (élément, ou note sur ce qui n'a pas pu être lu) ? Mêmes calculs que
 * son rendu ; un encart inconnu (extension) est toujours montré.
 */
export function encartHasContent(key: string, w: MyWork, loaded: MyWork | undefined, scope: MyWorkScope): boolean {
  const exitNote = exitsUnreadProjects(w) > 0;
  switch (key) {
    case 'overdue':
      return workRows(w, 'overdue').length > 0;
    case MY_WORK_WEEK:
      // L'encart porte aussi « À venir (30 jours) » et « Tous mes éléments ouverts » (D-422) : montré dès qu'un élément est ouvert.
      return workRows(w, 'week').length > 0 || workRows(w, 'open').length > 0;
    case 'meetings-week':
      return w.projects.some((p) => p.meetings.length > 0);
    case 'decisions':
      return workRows(w, 'decisions').length > 0 || w.projects.some((p) => (p.exits ?? []).length > 0) || exitNote;
    case MY_WORK_MILESTONES: {
      const hidden = scope === 'mine' && loaded ? watchRows(loaded).length - watchRows(w).length : 0;
      return watchRows(w).length > 0 || hidden > 0 || exitNote || watchUnreadOf(w).dependencies > 0;
    }
    case 'proposals':
      return w.projects.some((p) => p.proposals.length > 0);
    default:
      return true;
  }
}

/** D-454 : clé d’affichage de la liste unique « À faire aujourd’hui » (retards et semaine) ; les deux clés de la disposition restent. */
export const TODAY = 'today';

/** Ordre d’affichage : « À faire aujourd’hui » à la place du premier des encarts « En retard » et « À faire cette semaine », l’autre retiré. */
export function todayLayout(encarts: readonly string[]): string[] {
  const out: string[] = [];
  for (const k of encarts) {
    if (k === 'overdue' || k === MY_WORK_WEEK) {
      if (!out.includes(TODAY)) out.push(TODAY);
    } else out.push(k);
  }
  return out;
}

/** La liste « À faire aujourd’hui » a-t-elle quelque chose à montrer (une des deux familles visibles, non vide) ? */
export function todayHasContent(encarts: readonly string[], w: MyWork, loaded: MyWork | undefined, scope: MyWorkScope): boolean {
  return (['overdue', MY_WORK_WEEK] as const).some((k) => encarts.includes(k) && encartHasContent(k, w, loaded, scope));
}

/** `handed`, `follows` : un collègue a confié quelque chose, une fiche est suivie ; sinon l'encart n'est pas proposé (D-540, D-1105). */
function Customizer({ home, handed, follows, onSave, onReset, onClose, canSave, reason }: { home: HomeLayout; handed: boolean; follows: boolean; onSave: (h: HomeLayout) => void; onReset: () => void; onClose: () => void; canSave: boolean; reason: string | null }) {
  // Même ordre que l'écran (`orderedEncarts`), chaque encart une fois.
  const all = orderedEncarts(home).filter((e, i, every) => every.findIndex((x) => x.key === e.key) === i);
  const [list, setList] = useState(all.filter((e) => (handed || e.key !== MY_WORK_HANDED) && (follows || e.key !== MY_WORK_FOLLOWS)));
  const beside = list.filter((e) => !MAIN.has(e.key));
  // L'encart pas proposé garde sa place et son masquage.
  const saved = all.reduce((l, e, i) => (l.some((x) => x.key === e.key) ? l : l.toSpliced(i, 0, e)), list);
  const shownBox = (e: { key: string; hidden: boolean }) => (
    <label className="checkbox">
      <input type="checkbox" checked={!e.hidden} onChange={(ev) => setList(list.map((x) => (x.key === e.key ? { ...x, hidden: !ev.target.checked } : x)))} />
      {ENCART_LABELS[e.key]}
    </label>
  );
  return (
    <section className="my-work-customize" aria-labelledby="my-work-customize-h" data-testid="my-work-customize">
      <h2 id="my-work-customize-h">Personnaliser cette page</h2>
      {!canSave && reason && <p className="muted small">{reason}</p>}
      <div className="my-work-customize-parts">
        <fieldset>
          <legend>À montrer, à leur place</legend>
          <ul className="plain-list">
            {[MY_WORK_PLAN, 'overdue', MY_WORK_WEEK, MY_WORK_TIMES]
              .flatMap((key) => list.find((e) => e.key === key) ?? [])
              .map((e) => (
                <li key={e.key}>{shownBox(e)}</li>
              ))}
          </ul>
        </fieldset>
        <fieldset>
          <legend>À côté, dans l’ordre que vous voulez</legend>
          <ul className="plain-list">
            {beside.map((e, i) => (
              <li key={e.key} className="my-work-customize-row">
                {shownBox(e)}
                <span className="my-work-customize-moves">
                  <Button size="sm" variant="ghost" atEdge={i === 0} onClick={() => setList(moveBeside(list, e.key, -1))} aria-label={`Monter « ${ENCART_LABELS[e.key]} »`}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" atEdge={i === beside.length - 1} onClick={() => setList(moveBeside(list, e.key, 1))} aria-label={`Descendre « ${ENCART_LABELS[e.key]} »`}>
                    ↓
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </fieldset>
      </div>
      <div className="my-work-customize-actions">
        <Button data-shortcut="save" variant="primary" disabled={!canSave} onClick={() => onSave({ ...home, encarts: encartsToSave(home, saved) })}>
          Enregistrer la disposition
        </Button>
        <Button disabled={!canSave} onClick={onReset}>
          Revenir au modèle
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </section>
  );
}

/** Prénom à saluer : le premier mot du nom qui n'est pas tout en majuscules (« DUPONT Marie »), sinon le premier mot ; sans nom, rien. */
export function firstNameOf(name: string | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.find((x) => x.length > 1 && x !== x.toLocaleUpperCase('fr')) ?? words[0] ?? '';
}

const RELOAD_KINDS = /^(project|item|board|link|meeting.*|proposal|workspace|method)$/;

export function MyWorkPage() {
  const { navigate, route } = useNavigation();
  const prefs = usePrefs();
  const toast = useToast();
  // Écran quitté : le chargement en cours cesse d'appeler le noyau (LIV-20261006-0735-U).
  useEffect(() => () => cancelMyWork(), []);
  // Inscrit avant `useQuery` : un changement périme ce qui était gardé, puis la relecture part (D-621).
  const [cache] = useState(() => new WorkCache<ProjectWork>());
  useEffect(() => onAppEvent('data.changed', (notices) => cache.changed(notices)), [cache]);
  const forget = useCallback(() => cache.forgetAll(), [cache]);
  usePeopleChanged(forget);
  // Relu seulement quand ce qu'il montre peut changer : projets, éléments, réunions, propositions, espace
  // (MC73-UB-7) ; jamais pour une préférence d'interface.
  const data = useQuery(() => loadMyWork(currentPerson, { stageExits: true, milestones: true, cache }), [], (n) => n.some((x) => RELOAD_KINDS.test(x.entityKind)), { everyMs: 500 });
  // Minuit, écran resté ouvert : le jour change, et « demain » avec lui.
  const shownDay = data.data?.today;
  const { reload } = data;
  useEffect(() => {
    if (!shownDay) return;
    const t = setInterval(() => {
      if (toIsoDate(new Date()) !== shownDay) reload();
    }, 30_000);
    return () => clearInterval(t);
  }, [shownDay, reload]);
  // Plan du jour (D-563), et noms pour « @ » dans l'ajout rapide.
  const day = useMyDay();
  const people = useQuery(() => call('people.list', undefined), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  usePeopleChanged(people.reload);
  const lateUnit = useLateUnit();
  const [creating, setCreating] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  // Liste complète ouverte (UI-09) : catégorie de l'encart tronqué, ou rien.
  const [fullList, setFullList] = useState<MyWorkListKind | null>(null);
  const home = prefs?.home;
  const encarts = home ? visibleEncarts(home) : [...myWorkEncarts()];
  // Fiche ouverte depuis « Mon travail » (suites-v2, S33) : sa fermeture y ramène (`returnTo`) ; une sortie d'étape (onglet) n'en a pas.
  const openItem = (projectId: string, itemId: string) => {
    keepPlace(itemId);
    navigate({ kind: 'project', projectId, itemId, returnTo: 'my-work' });
  };
  useReturnToPlace(route.kind === 'my-work' ? route.anchor : undefined, !!data.data && (!!day.data || day.failed));
  // Mode (PIL-M) : choix de la personne depuis l'ouverture de l'application, sinon mode par défaut figé au premier chargement de cette personne
  // qui a des projets ; jamais changé seul par une relecture ; remis à zéro quand la personne change (`nextScopeMemory`).
  const loaded: MyWork | undefined = data.data;
  const [memory, setMemory] = useState<ScopeMemory | null>(keptScope);
  const nextMemory = nextScopeMemory(memory, loaded, encarts);
  useEffect(() => {
    if (nextMemory !== memory) setMemory(nextMemory);
  }, [nextMemory, memory]);
  const scope: MyWorkScope = scopeOf(nextMemory, loaded, encarts);
  const setChosenScope = (chosen: MyWorkScope) => {
    const next = { person: (loaded && personKeyOf(loaded)) ?? '', initial: nextMemory?.initial ?? null, chosen };
    keepScope(next);
    setMemory(next);
  };
  // Note de repli (G2) : seulement quand, sur les données du moment, rien de ce qui est affiché ne concerne la personne.
  const fallback =
    !!loaded && scope === 'all' && nextMemory?.chosen == null && loaded.activeCount > 0 && !hasMine(loaded, encarts) && !hasDeciding(loaded, encarts) && !hasWatching(loaded, encarts);
  const incomplete = !!loaded && mineIncomplete(loaded);
  const all: MyWork | undefined = loaded ? scopeWork(loaded, scope) : undefined;
  // Blocages montrés à part (D-516) : retirés des retards et de la semaine, partout où cet écran les liste ou les compte.
  const w = all && encarts.includes('overdue') ? withoutBlocked(all) : all;
  const otherExist = (w?.otherCount ?? 0) > 0;
  // Blocages (D-516) : en tête de l'écran ; masquer « À faire aujourd'hui : bloqué et en retard » les retire aussi.
  const blocked = encarts.includes('overdue') ? workRows(w, 'blocked') : [];
  const openMeeting = (projectId: string, meetingId: string) => {
    requestMeeting(projectId, meetingId);
    navigate({ kind: 'project', projectId, tab: 'tab:meetings' });
  };
  // Confié par un collègue (D-540) : toujours pour la personne de l'écran, quelle que soit l'étendue choisie.
  const handed = useHandedOver(loaded);
  const runsheets = useRunsheetSteps(1);
  const mineTail = scope === 'mine' ? ' qui vous concerne' : '';

  const planned = new Set(day.data && w ? dayView(day.data, w.today).today.flatMap((l) => (l.item ? [l.id] : [])) : []);
  // Temps libre (D-1100) : les réunions où la personne participe, quelle que soit l'étendue affichée ; sans nom connu, toutes.
  const attended = loaded && (loaded.me ? scopeWork(loaded, 'mine') : loaded);
  const follows = day.data?.follows ?? [];
  const plan = encarts.includes(MY_WORK_PLAN) && w && all && attended && day.data && <DayPlan work={w} whole={all} everything={scope === 'all'} attended={attended} day={day.data} people={people.data?.people.map((p) => p.name) ?? []} steps={loaded.me ? runsheets.mine : runsheets.all} onOpen={openItem} onMeeting={openMeeting} onStep={(s) => navigate(stepRoute(s))} />;

  const render: Record<string, () => ReactNode> = {
    // D-454 (audit de simplicité, « Ma journée ») et ERG-15 : retards et jour même sous « À faire aujourd’hui », puis « Plus tard cette
    // semaine » (`MyWorkToday.tsx`). La partie prend la place du premier des deux encarts « En retard » et « À faire cette semaine » dans la
    // disposition ; masquer l’un retire ses lignes.
    [TODAY]: () => (
      <TodaySection
        today={w?.today}
        offAhead={w?.offAhead}
        overdue={encarts.includes('overdue') ? workRows(w, 'overdue') : []}
        week={encarts.includes(MY_WORK_WEEK) ? workRows(w, 'week') : []}
        hasBlocked={blocked.length > 0}
        lateShown={encarts.includes('overdue')}
        planned={planned}
        mineTail={mineTail}
        onOpen={openItem}
        onFull={setFullList}
      >
        {encarts.includes(MY_WORK_WEEK) && (
          <UpcomingSection w={w} mine={scope === 'mine'} onOpen={openItem} onAll={() => setFullList('open')} onFull={() => setFullList('upcoming')} />
        )}
      </TodaySection>
    ),
    'meetings-week': () => {
      const rows = w ? weekMeetings(w) : [];
      return (
        <DashboardCard title="Réunions de la semaine" count={rows.length} testId="my-work-meetings">
          {rows.length === 0 ? (
            <p className="muted small">
              {w?.projects.some((p) => p.failed.includes('meetings.list'))
                ? `Aucune réunion${mineTail} dans les sept prochains jours, parmi les projets dont les réunions ont pu être lues.`
                : `Aucune réunion${mineTail} dans les sept prochains jours.`}
            </p>
          ) : (
            <ul className="cockpit-list">
              {rows.map(({ p, m }) => (
                <li key={m.item.id} className="cockpit-entry" data-item-ref={m.item.ref}>
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => openMeeting(p.project.id, m.item.id)}
                  >
                    <MeetingTime hours={m.hours} away={m.away} />
                    <span className="ref">{qualifiedRef(p.project, m.item.ref)}</span> {m.item.title}
                  </button>
                  {w?.today === m.date && <strong className="my-work-when">Aujourd’hui</strong>}
                  <span className="small muted">
                    {p.project.name} · {formatDateFr(m.date!)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>
      );
    },
    decisions: () => {
      const rows = workRows(w, 'decisions');
      // Fins d'étape à décider (X-F1, EXT-F-1) : une ligne par projet, avant les décisions ; ouvre « Étapes et jalons ».
      const exits = w?.projects.flatMap((p) => (p.exits ?? []).map((x) => ({ p, x }))) ?? [];
      const unread = w ? exitsUnreadProjects(w) : 0;
      return (
        <DashboardCard title="Décisions à prendre" count={rows.length + exits.length} testId="my-work-decisions">
          {rows.length === 0 && exits.length === 0 ? (
            <p className="muted small">Aucune décision en attente{mineTail}.</p>
          ) : (
            <ul className="cockpit-list">
              {exits.map(({ p, x }) => (
                <li key={`exit:${p.project.id}`} className="cockpit-entry" data-stage-exit={x.phaseKey}>
                  <button type="button" className="link-button" onClick={() => navigate({ kind: 'project', projectId: p.project.id, tab: 'phases' })}>
                    {x.label}
                  </button>
                  <LateMark date={x.plannedEnd} today={w?.today} who={x.decider?.person ?? null} projectId={p.project.id} />
                  <span className="small muted">{exitMeta(p, x)}</span>
                  {exitReservation(x) && (
                    <span className="small" data-stage-exit-absence={x.phaseKey}>
                      {exitReservation(x)}
                    </span>
                  )}
                </li>
              ))}
              {rows.slice(0, 12).map(({ p, e }) => (
                <li key={e.id} className="cockpit-entry" data-item-ref={e.ref}>
                  <button type="button" className="link-button" onClick={() => openItem(p.project.id, e.id)}>
                    <span className="ref">{qualifiedRef(p.project, e.ref)}</span> {e.title}
                  </button>
                  <LateMark date={e.date} today={w?.today} who={e.assignee} projectId={p.project.id} />
                  <span className="small muted">{rowMeta('decisions', { p, e })}</span>
                </li>
              ))}
              {rows.length > 12 && (
                <li className="cockpit-entry">
                  <Button variant="ghost" size="sm" onClick={() => setFullList('decisions')}>
                    Voir les {rows.length} éléments
                    <span className="sr-only"> à prendre (décisions)</span>
                  </Button>
                </li>
              )}
            </ul>
          )}
          {unread > 0 && (
            <p className="muted small" role="status" data-testid="my-work-exits-note">
              Fins d’étape non lues pour {plural(unread, 'projet', 'projets')} (erreur).
            </p>
          )}
        </DashboardCard>
      );
    },
    [MY_WORK_MILESTONES]: () => {
      // Jalons à surveiller (X-F2, EXT-F-3) : tous affichés (aucune liste complète à ouvrir), chacun avec son projet et son responsable.
      const rows = watchRows(w);
      const hidden = scope === 'mine' && loaded ? watchRows(loaded).length - rows.length : 0;
      const watchUnread = w ? watchUnreadOf(w) : { dependencies: 0, workdays: false };
      const exitsUnread = w ? exitsUnreadProjects(w) : 0;
      const notes = [
        watchUnread.dependencies > 0 ? `Jalons menacés non vérifiés pour ${plural(watchUnread.dependencies, 'projet', 'projets')} (erreur).` : null,
        exitsUnread > 0 ? `Sorties d’étape non vérifiées pour ${plural(exitsUnread, 'projet', 'projets')} (erreur).` : null,
        watchUnread.workdays ? 'Les jours de travail n’ont pas pu être lus : la proximité des jalons est comptée en jours du calendrier.' : null,
      ].filter(Boolean);
      return (
        <DashboardCard title="Jalons à surveiller" count={rows.length} testId="my-work-milestones">
          {rows.length === 0 ? (
            <p className="muted small">Aucun jalon dépassé, proche ou menacé{mineTail}.</p>
          ) : (
            <ul className="cockpit-list">
              {rows.map(({ p, l }) => (
                <li key={`${p.project.id}:${l.itemId ?? `exit:${l.phaseKey}`}`} className="cockpit-entry" {...(l.ref ? { 'data-milestone-ref': l.ref } : { 'data-milestone-exit': l.phaseKey ?? '' })}>
                  <button type="button" className="link-button" onClick={() => (l.itemId === null ? navigate({ kind: 'project', projectId: l.projectId, tab: 'phases' }) : openItem(l.projectId, l.itemId))}>
                    {l.ref && <span className="ref">{lineRef(l, l.ref)}</span>} {l.title}
                  </button>
                  <span className="small muted">{watchMeta(l)}</span>
                  {/* Échéance à part (suites-v2, EXT-F-3) : jours de travail de la personne responsable, sinon de l'équipe ; non lus, jours du calendrier. */}
                  {watchDue(l, lateUnit) !== null && (
                    <span className="small muted" data-milestone-due="">
                      {watchDue(l, lateUnit)}
                    </span>
                  )}
                  {l.threats.length > 0 && (
                    <ul className="plain-list my-work-threats" aria-label={`Prédécesseurs en retard de ${l.ref ?? ''} ${l.title}`.replace(/\s+/g, ' ')}>
                      {l.threats.map((t) => (
                        <li key={t.itemId} data-threat-ref={t.ref}>
                          <button type="button" className="link-button small" onClick={() => openItem(t.projectId, t.itemId)}>
                            Prédécesseur en retard : <span className="ref">{lineRef(t, t.ref)}</span> {t.title}
                          </button>
                          <span className="small muted">{t.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          {hidden > 0 && (
            <p className="muted small" data-testid="my-work-milestones-others">
              {plural(hidden, 'autre jalon à surveiller est affiché', 'autres jalons à surveiller sont affichés')} dans « Tous mes projets ».
            </p>
          )}
          {notes.length > 0 && (
            <p className="muted small" role="status" data-testid="my-work-milestones-note">
              {notes.join(' ')}
            </p>
          )}
        </DashboardCard>
      );
    },
    proposals: () => {
      const rows = w?.projects.filter((p) => p.proposals.length > 0) ?? [];
      const total = rows.reduce((n, p) => n + p.proposals.length, 0);
      return (
        <DashboardCard title="Propositions à valider" count={total} testId="my-work-proposals">
          {rows.length === 0 ? (
            <p className="muted small">Aucune proposition en attente{mineTail}.</p>
          ) : (
            <ul className="cockpit-list">
              {rows.map((p) => (
                <li key={p.project.id} className="cockpit-entry">
                  <button type="button" className="link-button" onClick={() => navigate({ kind: 'project', projectId: p.project.id, tab: 'proposals' })}>
                    {p.project.name}
                  </button>
                  <span className="small muted">{plural(p.proposals.length, 'proposition en attente', 'propositions en attente')}</span>
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>
      );
    },
  };

  // D-814 : créer un projet se fait aussi d'ici, sans passer par le Portefeuille.
  const createProject = useCreateProject({ quiet: true });
  // « Mes projets » (D-516) accompagne le reste : à lui seul, il ne remplace pas la phrase « rien ne demande votre attention ».
  render[MY_WORK_PROJECTS] = () => loaded && <MyProjects work={loaded} mine={scope === 'mine'} onOpen={(projectId) => navigate({ kind: 'project', projectId })} onAll={() => navigate({ kind: 'projects' })} create={createProject.button} />;

  render[MY_WORK_HANDED] = () => <HandedOver rows={handed} onOpen={openItem} />;

  render[MY_WORK_FOLLOWS] = () => w && <FollowedItems rows={follows} today={w.today} onOpen={openItem} />;

  // S1 (D-431, règle C5 « rien de vide affiché ») : un encart sans élément ni note ne s'affiche pas ; tous vides, une phrase les remplace.
  const shown = w ? todayLayout(encarts).filter((k) => k !== MY_WORK_PROJECTS && !PLACED.has(k) && (k === TODAY ? todayHasContent(encarts, w, loaded, scope) : k === MY_WORK_HANDED ? handed.length > 0 : k === MY_WORK_FOLLOWS ? follows.length > 0 : encartHasContent(k, w, loaded, scope))) : [];

  // Étapes de déroulé du jour (D-819) : une opération à la minute passe avant une liste de la journée ; « Personnaliser » les masque avec la semaine.
  const steps = encarts.includes(MY_WORK_WEEK) ? (scope === 'mine' ? runsheets.mine : runsheets.all) : [];

  const active = !!w && w.activeCount > 0;
  const side = active ? todayLayout(encarts).filter((k) => k === MY_WORK_PROJECTS || (k !== TODAY && shown.includes(k))) : [];
  const calm = shown.length === 0 && blocked.length === 0 && steps.length === 0;
  const lateRows = encarts.includes('overdue') ? workRows(w, 'overdue') : [];
  const lateToAccept = encarts.includes('overdue') && encarts.includes('decisions') ? lateToAcceptCount(w) : 0;
  const lateCount = lateRows.length + lateToAccept;
  const todayCount = encarts.includes(MY_WORK_WEEK) ? workRows(w, 'week').filter(({ e }) => e.date === w?.today).length : 0;
  const firstName = firstNameOf(loaded?.me?.name);

  const failed = w ? w.projects.filter((p) => p.failed.length > 0).length : 0;
  // Projets tenus en copie partielle (L5-3) : leurs nombres ne couvrent que les éléments reçus, et c'est dit.
  const copies = w ? w.projects.filter((p) => p.project.copy === true).length : 0;

  return (
    <div className="page my-work">
      <header className={`page-header${active ? ' my-work-header' : ''}`}>
        <div>
          <h1>Mon travail</h1>
          {active && <p className="my-work-hello">Bonjour{firstName && ` ${firstName}`}</p>}
          {active && <p className="muted my-work-date">{dayInWords(w.today)}</p>}
        </div>
        {/* S1 (D-431) : « Nouveau projet » n'est pas dans l'en-tête, mais sous « Mes projets » (D-814 ; un espace vide garde « Créer mon premier projet ») ;
            « Personnaliser » n'apparaît qu'avec quelque chose à personnaliser. */}
        {active && (
          <div className="page-header-actions">
            <div className="my-work-scope" role="group" aria-label="Étendue de « Mon travail »">
              <Button size="sm" variant="ghost" aria-pressed={scope === 'mine'} onClick={() => setChosenScope('mine')}>
                Ce qui me concerne
              </Button>
              <Button size="sm" variant="ghost" aria-pressed={scope === 'all'} onClick={() => setChosenScope('all')}>
                Tous mes projets
              </Button>
            </div>
            <Button variant="ghost" onClick={() => setCustomizing(!customizing)} aria-expanded={customizing}>
              Personnaliser
            </Button>
          </div>
        )}
      </header>
      {createProject.dialog}
      {customizing && home && prefs && (
        <Customizer
          home={home}
          handed={handed.length > 0}
          follows={follows.length > 0}
          canSave={prefs.canSave}
          reason={prefs.cannotSaveReason}
          onClose={() => setCustomizing(false)}
          onSave={(h) => {
            const save = () =>
              void prefs
                .save('home', h)
                .then(() => {
                  toast.success('Disposition enregistrée');
                  setCustomizing(false);
                })
                .catch((e: Error) => toast.error('Impossible d’enregistrer la disposition', [e.message]));
            // Masquer « Mon plan du jour » ou « Mes temps » efface ce qui y est en train de s'écrire : demandé avant.
            if (h.encarts.some((e) => e.hidden && PLACED.has(e.key) && encarts.includes(e.key))) afterLeaveGuards(save);
            else save();
          }}
          onReset={() =>
            void prefs
              .reset('home')
              .then(() => setCustomizing(false))
              .catch((e: Error) => toast.error('Impossible de revenir au modèle', [e.message]))
          }
        />
      )}
      {/* Liste des projets refusée : message expliqué avec « Détails » (fiche `uc08-visibilite`, T0). */}
      <ErrorBanner error={data.error} />
      {/* FDP-09 (D-469) : projets clos arrivés à échéance ; rien sans durée choisie. */}
      <RetentionLine />
      {data.loading && !w && <Spinner />}
      {w && w.activeCount === 0 && (
        <EmptyState
          title={otherExist ? 'Aucun projet actif pour l’instant' : 'Aucun projet pour l’instant'}
          action={
            <>
              <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
                {otherExist ? 'Créer un projet' : 'Créer mon premier projet'}
              </Button>
              {!otherExist && <Button onClick={() => navigate({ kind: 'section', key: 'team' })}>J’ai reçu un code d’équipe…</Button>}
              {!otherExist && <OpenExampleButton today={w.today} />}
              {otherExist && <Button onClick={() => navigate({ kind: 'projects', filter: 'all' })}>Voir mes projets clôturés ou archivés</Button>}
            </>
          }
        >
          {otherExist
            ? 'Vos projets clôturés ou archivés restent dans « Projets ».'
            : 'Dites de quel projet il s’agit, puis donnez-lui un nom : ses rubriques sont prêtes.'}
        </EmptyState>
      )}
      {active && blocked.length + lateCount + todayCount > 0 && (
        <p className="my-work-summary" data-testid="my-work-summary">
          {blocked.length > 0 && (
            <span className="is-blocked">
              <Sign kind="blocked" /> {plural(blocked.length, 'bloqué', 'bloqués')}
            </span>
          )}
          {lateCount > 0 && (
            <span className="is-late">
              <Sign kind="late" /> {lateCount} en retard{lateToAccept > 0 && `, dont ${lateToAccept} à valider`}
            </span>
          )}
          {todayCount > 0 && <span>{todayCount} à rendre aujourd’hui</span>}
        </p>
      )}
      {fallback && loaded && handed.length === 0 && (
        <p className="muted small" role="status" data-testid="my-work-scope-note">
          {!loaded.me
            ? 'Votre nom n’est pas connu de cet écran : tous vos projets sont affichés.'
            : incomplete
              ? 'Rien de ce qui vous concerne ne demande votre attention, parmi ce qui a pu être lu : tous vos projets sont affichés.'
              : 'Rien de ce qui vous concerne ne demande votre attention dans vos projets actifs : tous vos projets sont affichés.'}
        </p>
      )}
      {scope === 'mine' && incomplete && (
        <p className="muted small" role="status" data-testid="my-work-scope-partial">
          « Ce qui me concerne » peut être incomplet : des données n’ont pas pu être lues.
        </p>
      )}
      {active && calm && !encarts.includes('overdue') && (
        <p className="muted" role="status" data-testid="my-work-all-clear">
          Rien à montrer{mineTail}. Les blocages et les retards sont masqués : « Personnaliser » les rétablit.
        </p>
      )}
      {active && calm && encarts.includes('overdue') && (
        <p className="muted" role="status" data-testid="my-work-all-clear">
          Rien ne demande votre attention{mineTail} : aucun blocage, aucun retard, rien à faire cette semaine, aucune réunion, décision, jalon ni proposition en attente.
        </p>
      )}
      {active && (
        <WeekStrip days={weekOf(all ?? w, { due: encarts.includes(MY_WORK_WEEK), meetings: encarts.includes('meetings-week') })} onOpen={openItem} onMeeting={openMeeting} />
      )}
      {active && <BlockedSection rows={blocked} today={w.today} onOpen={openItem} onFull={() => setFullList('blocked')} />}
      {active && <TodaySteps steps={steps} today={runsheets.today} everyone={scope === 'all'} onOpen={(s) => navigate(stepRoute(s))} />}
      {active && runsheets.failed && (
        <p className="muted small" role="status">
          Les étapes de déroulé n’ont pas pu être lues.
        </p>
      )}
      {/* D-563 : la répétition d'un élément terminé ici crée le suivant, comme depuis sa fiche. */}
      <StatusRepeatWatcher defOf={(projectId) => loaded?.projects.find((p) => p.project.id === projectId)?.def ?? null} />
      {!active && otherExist && plan}
      {active && (shown.length > 0 || side.length > 0 || plan) && (
        <div className="my-work-grid">
          {(plan || shown.includes(TODAY)) && (
            <div className="my-work-main">
              {plan}
              {shown.includes(TODAY) && render[TODAY]!()}
            </div>
          )}
          {side.length > 0 && (
            <div className="my-work-side">
              {side.map((k) => (
                <div key={k}>{render[k]?.()}</div>
              ))}
            </div>
          )}
        </div>
      )}
      {copies > 0 && (
        <p className="muted small" role="status" data-testid="my-work-copy-note">
          {plural(copies, 'projet affiché est une copie partielle : les nombres ne couvrent que les éléments visibles dans votre périmètre.', 'projets affichés sont des copies partielles : les nombres ne couvrent que les éléments visibles dans votre périmètre.')}
        </p>
      )}
      {failed > 0 && (
        <p className="muted small" role="status">
          {plural(failed, 'projet n’a pas pu être lu en entier (erreur).', 'projets n’ont pas pu être lus en entier (erreur).')}
        </p>
      )}
      {fullList && w && (
        <MyWorkFullList
          kind={fullList}
          title={LIST_TITLES[fullList]?.(scope) ?? ENCART_LABELS[fullList] ?? fullList}
          work={w}
          scope={scope}
          onClose={() => setFullList(null)}
          onOpen={(projectId, itemId) => {
            setFullList(null);
            openItem(projectId, itemId);
          }}
        />
      )}
      <ModulePanels placement="workspace" projectId={null} openItem={openItem} without={encarts.includes(MY_WORK_TIMES) ? undefined : WEEK_TIMES_PANEL} />
      {creating && (
        <NewProjectWizard
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            navigate({ kind: 'project', projectId: id });
          }}
        />
      )}
    </div>
  );
}
