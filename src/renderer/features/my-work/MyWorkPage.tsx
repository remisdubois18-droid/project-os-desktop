/**
 * « Mon travail », écran d'arrivée (chantier U, lot U3 ; R-50 Q2) : retards, réunions de la semaine, décisions à
 * prendre, propositions à valider, tous projets actifs lisibles. Encarts personnalisables (ordre, affichage), selon la
 * disposition du compte (ADR-U1 v3). Le bouton « Nouveau projet » garde son nom ; les panneaux d'espace des extensions
 * restent affichés (jamais masqués, R-51). Au-delà de douze éléments, « Voir les N éléments » ouvre la liste complète
 * de la catégorie (UI-09, `MyWorkFullList`) — le treizième élément est atteignable comme le premier.
 *
 * « Ce qui me concerne » d'abord (tranche PIL-M, REV-PI-5 c) : à chaque ouverture, l'écran montre ce qui concerne la personne
 * (`scopeWork`) ; « Tous mes projets » montre tout. Aucun choix mémorisé. Si rien ne la concerne, le premier affichage montre tous
 * ses projets avec une note ; le bouton « Ce qui me concerne » reste disponible.
 *
 * Extension F (tranche X-F1, mandat D-288) : « Décisions à prendre » commence par la fin d'étape à décider de chaque projet à étapes
 * (une ligne par projet, qui ouvre « Étapes et jalons ») ; chaque ligne dit son décideur et sa date attendue ; étapes non lues : dit.
 *
 * Tranche X-F2 : encart « Jalons à surveiller » (« quel jalon risque de glisser ») — jalons dépassés ou proches, sortie d'étape dépassée ou
 * proche, jalons menacés par un prédécesseur en retard, chacun avec son projet et son responsable ; le prédécesseur (l'objet bloquant) s'ouvre
 * depuis la ligne. Placé après « Décisions à prendre » quand la disposition enregistrée ne le connaît pas encore.
 *
 * D-454 (audit de simplicité du 17/12/2026, « Ma journée ») : une seule colonne ; en tête, la liste unique « À faire aujourd’hui » (retards
 * puis semaine, par date) remplace les encarts « En retard » et « À faire cette semaine » ; les autres familles ne paraissent qu’avec un élément.
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { HomeLayout } from '../../../core/ui/layout';
import { formatDateFr } from '../../../core/domain/dates';
import { useQuery } from '../../api/hooks';
import { usePeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { Button, DashboardCard, EmptyState, Spinner } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';
import { useNavigation } from '../../shell/navigation';
import { requestMeeting } from '../../shell/menu/meeting-request';
import { ModulePanels } from '../projects/module-panels';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const NewProjectWizard = lazyScreen(() => import('../projects/NewProjectWizard'), 'NewProjectWizard');
import { ListErrorNotice } from '../projects/partial-read-notice';
import {
  cancelMyWork,
  currentPerson,
  exitCoverage,
  exitMeta,
  exitReservation,
  hasDeciding,
  hasMine,
  hasWatching,
  hiddenOverdue,
  loadMyWork,
  mineCoverage,
  myWorkEncarts,
  MY_WORK_MILESTONES,
  MY_WORK_WEEK,
  nextScopeMemory,
  personKeyOf,
  refLabel,
  rowMeta,
  scopeOf,
  scopeWork,
  watchCoverage,
  watchDue,
  watchMeta,
  watchRows,
  workRows,
  type MyWork,
  type MyWorkListKind,
  type MyWorkScope,
  type ScopeMemory,
} from './data';
import { MyWorkFullList } from './MyWorkFullList';
import { ADD_TASK_LABEL, AddTaskDialog } from './AddTaskDialog';
import { projectWritable } from '../../../core/domain/project-writable';
import { LIST_TITLES, UpcomingSection } from './MyWorkUpcoming';
import { lazyScreen } from '../../components/lazy-screen';
import './my-work-today.css';

const ENCART_LABELS: Record<string, string> = {
  overdue: 'À faire cette semaine : en retard',
  'meetings-week': 'Réunions de la semaine',
  decisions: 'Décisions à prendre',
  proposals: 'Propositions à valider',
  [MY_WORK_WEEK]: 'À faire cette semaine : échéances',
  [MY_WORK_MILESTONES]: 'Jalons à surveiller',
};

/**
 * Tous les encarts connus, dans l'ordre de la disposition, avec leur masquage ; un encart inconnu de l'application est ignoré. Un encart que
 * la disposition ne connaît pas encore s'ajoute à la fin, sauf « Jalons à surveiller » (X-F2), placé juste après « Décisions à prendre »
 * pour répondre dès l'ouverture à « quel jalon risque de glisser » (à la fin si « Décisions à prendre » n'est pas dans la disposition).
 */
export function orderedEncarts(home: HomeLayout): { key: string; hidden: boolean }[] {
  const known = new Set<string>(myWorkEncarts());
  const out = home.encarts.filter((e) => known.has(e.key)).map((e) => ({ key: e.key, hidden: !!e.hidden }));
  for (const key of myWorkEncarts().filter((k) => !out.some((e) => e.key === k))) {
    const after = key === MY_WORK_MILESTONES ? out.findIndex((e) => e.key === 'decisions') : -1;
    if (after >= 0) out.splice(after + 1, 0, { key, hidden: false });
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
  const exitsUnread = exitCoverage(w);
  const exitNote = exitsUnread.rights > 0 || exitsUnread.errors > 0;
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
      const cov = watchCoverage(w);
      const hidden = scope === 'mine' && loaded ? watchRows(loaded).length - watchRows(w).length : 0;
      return watchRows(w).length > 0 || hidden > 0 || exitNote || cov.dependencies.rights > 0 || cov.dependencies.errors > 0;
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

function Customizer({ home, onSave, onReset, onClose, canSave, reason }: { home: HomeLayout; onSave: (h: HomeLayout) => void; onReset: () => void; onClose: () => void; canSave: boolean; reason: string | null }) {
  // Même ordre que l'écran (`orderedEncarts`), chaque encart une fois.
  const ordered = orderedEncarts(home).filter((e, i, all) => all.findIndex((x) => x.key === e.key) === i);
  const [list, setList] = useState(ordered);
  const move = (i: number, d: number) => {
    const next = [...list];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    setList(next);
  };
  return (
    <section className="my-work-customize" aria-labelledby="my-work-customize-h" data-testid="my-work-customize">
      <h2 id="my-work-customize-h">Personnaliser cette page</h2>
      {!canSave && reason && <p className="muted small">{reason}</p>}
      <ul className="plain-list">
        {list.map((e, i) => (
          <li key={e.key} className="my-work-customize-row">
            <label className="checkbox">
              <input type="checkbox" checked={!e.hidden} onChange={(ev) => setList(list.map((x) => (x.key === e.key ? { ...x, hidden: !ev.target.checked } : x)))} />
              {ENCART_LABELS[e.key]}
            </label>
            <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter « ${ENCART_LABELS[e.key]} »`}>
              ↑
            </Button>
            <Button size="sm" variant="ghost" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre « ${ENCART_LABELS[e.key]} »`}>
              ↓
            </Button>
          </li>
        ))}
      </ul>
      <div className="my-work-customize-actions">
        <Button variant="primary" disabled={!canSave} onClick={() => onSave({ ...home, encarts: encartsToSave(home, list) })}>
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

const RELOAD_KINDS = /^(project|item|link|meeting.*|proposal|access_.*|workspace|method)$/;

export function MyWorkPage() {
  const { navigate } = useNavigation();
  const prefs = usePrefs();
  const toast = useToast();
  // Écran quitté : le chargement en cours cesse d'appeler le noyau (LIV-20261006-0735-U).
  useEffect(() => () => cancelMyWork(), []);
  // Relu seulement quand ce qu'il montre peut changer : projets, éléments, réunions, propositions, droits, espace
  // (MC73-UB-7) ; jamais pour une préférence d'interface.
  const data = useQuery(() => loadMyWork(currentPerson, { stageExits: true, milestones: true }), [], (n) => n.some((x) => RELOAD_KINDS.test(x.entityKind)));
  // U2 (PAR-04) : le nom de la personne (profil ou liste des personnes) décide de « Ce qui me concerne » ; son changement n'écrit aucun
  // événement : l'écran qui l'écrit prévient (`notifyPeopleChanged`) et la page se relit aussitôt.
  usePeopleChanged(data.reload);
  const [creating, setCreating] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  // Liste complète ouverte (UI-09) : catégorie de l'encart tronqué, ou rien.
  const [fullList, setFullList] = useState<MyWorkListKind | null>(null);
  const home = prefs?.home;
  const encarts = home ? visibleEncarts(home) : [...myWorkEncarts()];
  // Fiche ouverte depuis « Mon travail » (suites-v2, S33) : sa fermeture y ramène (`returnTo`) ; une sortie d'étape (onglet) n'en a pas.
  const openItem = (projectId: string, itemId: string) => navigate({ kind: 'project', projectId, itemId, returnTo: 'my-work' });
  // Mode (PIL-M) : choix de la personne pendant cette visite, sinon mode par défaut figé au premier chargement de cette personne
  // qui a des projets ; jamais changé seul par une relecture ; remis à zéro quand la personne change (`nextScopeMemory`).
  const loaded: MyWork | undefined = data.data;
  const [memory, setMemory] = useState<ScopeMemory | null>(null);
  const nextMemory = nextScopeMemory(memory, loaded, encarts);
  useEffect(() => {
    if (nextMemory !== memory) setMemory(nextMemory);
  }, [nextMemory, memory]);
  const scope: MyWorkScope = scopeOf(nextMemory, loaded, encarts);
  const setChosenScope = (chosen: MyWorkScope) =>
    setMemory({ person: (loaded && personKeyOf(loaded)) ?? '', initial: nextMemory?.initial ?? null, chosen });
  // Note de repli (G2) : seulement quand, sur les données du moment, rien de ce qui est affiché ne concerne la personne.
  const fallback =
    !!loaded && scope === 'all' && nextMemory?.chosen == null && loaded.activeCount > 0 && !hasMine(loaded, encarts) && !hasDeciding(loaded, encarts) && !hasWatching(loaded, encarts);
  const coverage = loaded ? mineCoverage(loaded) : { rights: false, errors: false };
  const w: MyWork | undefined = loaded ? scopeWork(loaded, scope) : undefined;
  const otherExist = (w?.otherCount ?? 0) > 0;
  const mineTail = scope === 'mine' ? ' qui vous concerne' : '';
  // U2 (PAR-04) : retards des projets qui ne sont pas à la personne, quand « Ce qui me concerne » est affiché et la liste visible.
  const lateElsewhere = encarts.includes('overdue') ? hiddenOverdue(loaded, scope) : 0;
  const lateElsewhereText = `Aucun retard à votre nom ; ${plural(lateElsewhere, 'retard', 'retards')} dans vos projets, voir « Tous mes projets ».`;

  const render: Record<string, () => ReactNode> = {
    // D-454 (audit de simplicité, « Ma journée ») : une liste unique « À faire aujourd’hui » remplace les encarts « En retard » et
    // « À faire cette semaine » : les retards d’abord, puis la semaine, chacun par date ; douze lignes au plus, le surplus de chaque famille
    // s’ouvre en entier (UI-09). Elle prend la place du premier des deux encarts dans la disposition ; masquer l’un retire ses lignes.
    [TODAY]: () => {
      const overdue = encarts.includes('overdue') ? workRows(w, 'overdue') : [];
      const week = encarts.includes(MY_WORK_WEEK) ? workRows(w, 'week') : [];
      const lines = [...overdue.map((r) => ({ kind: 'overdue' as const, r })), ...week.map((r) => ({ kind: 'week' as const, r }))];
      const shownLines = lines.slice(0, 12);
      const shownOverdue = shownLines.filter((l) => l.kind === 'overdue').length;
      const shownWeek = shownLines.length - shownOverdue;
      // U2 (TRV-08) : deux intertitres — en retard ou à échéance aujourd’hui, puis le reste de la semaine (sept jours, comme les réunions).
      const today = w?.today ?? '';
      const groups = [
        { key: 'now', title: 'En retard ou pour aujourd’hui', lines: shownLines.filter((l) => l.kind === 'overdue' || (l.r.e.date ?? '') <= today) },
        { key: 'later', title: 'Plus tard dans la semaine', lines: shownLines.filter((l) => l.kind === 'week' && (l.r.e.date ?? '') > today) },
      ].filter((g) => g.lines.length > 0);
      const more = overdue.length > shownOverdue || week.length > shownWeek;
      return (
        <section className="my-work-today" aria-labelledby="my-work-today-title" data-cockpit="my-work-today">
          <h2 id="my-work-today-title">
            À faire cette semaine
            <span className="cockpit-count">{lines.length}</span>
          </h2>
          {/* U2 (PAR-04) : aucun retard à son nom, mais des retards dans ses projets : dit avec leur nombre, jamais « aucun retard ». */}
          {lateElsewhere > 0 && overdue.length === 0 && (
            <p className="muted small" role="status" data-testid="my-work-late-elsewhere">
              {lateElsewhereText}
            </p>
          )}
          {lines.length === 0 ? (
            lateElsewhere > 0 || !encarts.includes('overdue') ? (
              <p className="muted small">Rien à faire cette semaine{mineTail}.</p>
            ) : (
              <p className="muted small">Aucun élément en retard ni à faire cette semaine{mineTail}.</p>
            )
          ) : (
            <div className="my-work-today-list">
              {groups.map((g) => (
                <div key={g.key} data-today-group={g.key}>
                  <h3 className="my-work-today-sub">{g.title}</h3>
                  <ul className="cockpit-list">
                    {g.lines.map(({ kind, r: { p, e } }) => (
                      <li key={e.id} className="cockpit-entry" data-item-ref={e.ref} data-today={kind}>
                        <button type="button" className="link-button" onClick={() => openItem(p.project.id, e.id)}>
                          <span className="ref">{refLabel(w, p, e.ref)}</span> {e.title}
                        </button>
                        <span className="small muted">
                          {kind === 'overdue' && <strong className="my-work-late">En retard · </strong>}
                          {rowMeta(kind, { p, e })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {more && (
                <ul className="cockpit-list">
                  {overdue.length > shownOverdue && (
                    <li className="cockpit-entry">
                      <Button variant="ghost" size="sm" onClick={() => setFullList('overdue')}>
                        Voir les {overdue.length} éléments
                        <span className="sr-only"> en retard</span>
                      </Button>
                    </li>
                  )}
                  {week.length > shownWeek && (
                    <li className="cockpit-entry">
                      <Button variant="ghost" size="sm" onClick={() => setFullList('week')}>
                        Voir les {week.length} éléments
                        <span className="sr-only"> à faire cette semaine</span>
                      </Button>
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}
          {encarts.includes(MY_WORK_WEEK) && (
            <UpcomingSection w={w} mine={scope === 'mine'} onOpen={openItem} onAll={() => setFullList('open')} onFull={() => setFullList('upcoming')} />
          )}
        </section>
      );
    },
    'meetings-week': () => {
      const rows = (w?.projects.flatMap((p) => p.meetings.map((m) => ({ p, m }))) ?? []).sort((a, b) => (a.m.date! < b.m.date! ? -1 : 1));
      return (
        <DashboardCard title="Réunions de la semaine" count={rows.length} testId="my-work-meetings">
          {rows.length === 0 ? (
            <p className="muted small">
              {w?.projects.some((p) => p.skipped.includes('meetings.list') || p.failed.includes('meetings.list'))
                ? `Aucune réunion${mineTail} dans les sept prochains jours, dans les projets que votre compte peut lire.`
                : `Aucune réunion${mineTail} dans les sept prochains jours.`}
            </p>
          ) : (
            <ul className="cockpit-list">
              {rows.map(({ p, m }) => (
                <li key={m.item.id} className="cockpit-entry" data-item-ref={m.item.ref}>
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      requestMeeting(p.project.id, m.item.id);
                      navigate({ kind: 'project', projectId: p.project.id, tab: 'tab:meetings' });
                    }}
                  >
                    <span className="ref">{refLabel(w, p, m.item.ref)}</span> {m.item.title}
                  </button>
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
      const unread = w ? exitCoverage(w) : { rights: 0, errors: 0 };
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
                    <span className="ref">{refLabel(w, p, e.ref)}</span> {e.title}
                  </button>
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
          {(unread.rights > 0 || unread.errors > 0) && (
            <p className="muted small" role="status" data-testid="my-work-exits-note">
              {[
                unread.rights > 0 ? `Fins d’étape non affichées pour ${plural(unread.rights, 'projet', 'projets')} : votre compte ne lit pas les étapes.` : null,
                unread.errors > 0 ? `Fins d’étape non lues pour ${plural(unread.errors, 'projet', 'projets')} (erreur).` : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          )}
        </DashboardCard>
      );
    },
    [MY_WORK_MILESTONES]: () => {
      // Jalons à surveiller (X-F2, EXT-F-3) : tous affichés (aucune liste complète à ouvrir), chacun avec son projet et son responsable.
      const rows = watchRows(w);
      const hidden = scope === 'mine' && loaded ? watchRows(loaded).length - rows.length : 0;
      const cov = w ? watchCoverage(w) : null;
      const exitsUnread = w ? exitCoverage(w) : { rights: 0, errors: 0 };
      const notes = [
        cov && cov.dependencies.rights > 0
          ? `Jalons menacés non vérifiés pour ${plural(cov.dependencies.rights, 'projet', 'projets')} : votre compte ne lit pas les dépendances.`
          : null,
        cov && cov.dependencies.errors > 0 ? `Jalons menacés non vérifiés pour ${plural(cov.dependencies.errors, 'projet', 'projets')} (erreur).` : null,
        exitsUnread.rights > 0 ? `Sorties d’étape non vérifiées pour ${plural(exitsUnread.rights, 'projet', 'projets')} : votre compte ne lit pas les étapes.` : null,
        exitsUnread.errors > 0 ? `Sorties d’étape non vérifiées pour ${plural(exitsUnread.errors, 'projet', 'projets')} (erreur).` : null,
        cov?.workdays ? 'Les jours de travail ne sont pas lus par ce compte : la proximité des jalons est comptée en jours du calendrier.' : null,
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
                    {l.ref && <span className="ref">{refLabel(w, p, l.ref)}</span>} {l.title}
                  </button>
                  <span className="small muted">{watchMeta(l)}</span>
                  {/* Échéance à part (suites-v2, EXT-F-3) : jours de travail de la personne responsable, sinon de l'équipe ; non lus, jours du calendrier. */}
                  {watchDue(l) !== null && (
                    <span className="small muted" data-milestone-due="">
                      {watchDue(l)}
                    </span>
                  )}
                  {l.threats.length > 0 && (
                    <ul className="plain-list my-work-threats" aria-label={`Prédécesseurs en retard de ${l.ref ?? ''} ${l.title}`.replace(/\s+/g, ' ')}>
                      {l.threats.map((t) => (
                        <li key={t.itemId} data-threat-ref={t.ref}>
                          <button type="button" className="link-button small" onClick={() => openItem(t.projectId, t.itemId)}>
                            Prédécesseur en retard : <span className="ref">{t.ref}</span> {t.title}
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

  // S1 (D-431, règle C5 « rien de vide affiché ») : un encart sans élément ni note ne s'affiche pas ; tous vides, une phrase les remplace.
  const shown = w ? todayLayout(encarts).filter((k) => (k === TODAY ? todayHasContent(encarts, w, loaded, scope) : encartHasContent(k, w, loaded, scope))) : [];

  const skipped = w ? w.projects.filter((p) => p.skipped.length > 0).length : 0;
  const failed = w ? w.projects.filter((p) => p.failed.length > 0).length : 0;
  // Projets tenus en copie partielle (L5-3) : leurs totaux ne couvrent que le périmètre du compte — dit, pas un
  // compte global masqué (arbitrage REP-20261009-2200, adaptation de la coordination).
  const copies = w ? w.projects.filter((p) => p.project.copy === true).length : 0;

  // U1 : projets où une tâche peut être ajoutée (actifs, ni copie partielle ni copie rendue), dans l'ordre de « Mon travail ».
  const writableProjects = (loaded ?? w)?.projects.filter((p) => projectWritable(p.project)).map((p) => ({ id: p.project.id, name: p.project.name })) ?? [];

  return (
    <div className="page my-work">
      <header className="page-header">
        <div>
          <h1>Mon travail</h1>
          <p className="muted">
            {scope === 'mine' ? 'Ce qui vous concerne dans vos projets actifs.' : 'Ce qui demande votre attention dans vos projets actifs.'}
          </p>
        </div>
        {/* S1 (D-431) : « Nouveau projet » vit dans Portefeuille › Projets (un espace vide garde « Créer mon premier projet ») ;
            « Personnaliser » n'apparaît qu'avec quelque chose à personnaliser. U1 (audit du 18/12/2026, TRV-15) : « Ajouter une tâche »,
            seul bouton bleu de la page, ouvre la fiche de création dans le projet choisi. */}
        {w && w.activeCount > 0 && (
          <div className="page-header-actions">
            {writableProjects.length > 0 && (
              // D-434 : pendant « Personnaliser », le bouton bleu est celui du panneau (« Enregistrer la disposition »).
              <Button variant={customizing ? 'secondary' : 'primary'} onClick={() => setAddingTask(true)}>
                {ADD_TASK_LABEL}
              </Button>
            )}
            <Button onClick={() => setCustomizing(!customizing)} aria-expanded={customizing}>
              Personnaliser
            </Button>
          </div>
        )}
      </header>
      {customizing && home && prefs && (
        <Customizer
          home={home}
          canSave={prefs.canSave}
          reason={prefs.cannotSaveReason}
          onClose={() => setCustomizing(false)}
          onSave={(h) =>
            void prefs
              .save('home', h)
              .then(() => {
                toast.success('Disposition enregistrée');
                setCustomizing(false);
              })
              .catch((e: Error) => toast.error('Impossible d’enregistrer la disposition', [e.message]))
          }
          onReset={() =>
            void prefs
              .reset('home')
              .then(() => setCustomizing(false))
              .catch((e: Error) => toast.error('Impossible de revenir au modèle', [e.message]))
          }
        />
      )}
      {/* Liste des projets refusée : message expliqué avec « Détails » (fiche `uc08-visibilite`, T0). */}
      <ListErrorNotice error={data.error} />
      {data.loading && !w && <Spinner />}
      {w && w.activeCount === 0 && (
        <EmptyState
          title={otherExist ? 'Aucun projet actif pour l’instant' : 'Aucun projet pour l’instant'}
          action={
            <>
              <Button variant="primary" onClick={() => setCreating(true)}>
                {otherExist ? 'Créer un projet' : 'Créer mon premier projet'}
              </Button>
              {otherExist && <Button onClick={() => navigate({ kind: 'projects', filter: 'all' })}>Voir mes projets clôturés ou archivés</Button>}
            </>
          }
        >
          {otherExist
            ? 'Vos projets clôturés ou archivés restent dans « Projets ».'
            : 'Choisissez une méthode fournie ou la méthode vierge, puis donnez un nom au projet.'}
        </EmptyState>
      )}
      {w && w.activeCount > 0 && (
        <div className="view-toolbar" role="group" aria-label="Étendue de « Mon travail »">
          <Button size="sm" variant="secondary" aria-pressed={scope === 'mine'} onClick={() => setChosenScope('mine')}>
            Ce qui me concerne
          </Button>
          <Button size="sm" variant="secondary" aria-pressed={scope === 'all'} onClick={() => setChosenScope('all')}>
            Tous mes projets
          </Button>
        </div>
      )}
      {fallback && loaded && (
        <p className="muted small" role="status" data-testid="my-work-scope-note">
          {!loaded.me
            ? 'Votre compte ou votre nom n’est pas connu de cet écran : tous vos projets sont affichés.'
            : coverage.rights
              ? 'Rien de ce qui vous concerne ne demande votre attention, parmi ce que votre compte peut lire : tous vos projets sont affichés.'
              : 'Rien de ce qui vous concerne ne demande votre attention dans vos projets actifs : tous vos projets sont affichés.'}
        </p>
      )}
      {scope === 'mine' && loaded && coverage.rights && (
        <p className="muted small" role="status" data-testid="my-work-scope-partial">
          « Ce qui me concerne » ne couvre que ce que votre compte peut lire.
        </p>
      )}
      {w && w.activeCount > 0 && shown.length === 0 && (
        <p className="muted" role="status" data-testid="my-work-all-clear">
          {/* U2 (PAR-04) : « aucun retard » n'est jamais écrit quand des retards existent dans les projets, hors de ce qui concerne la personne. */}
          Rien ne demande votre attention{mineTail} :{' '}
          {lateElsewhere > 0
            ? `aucun retard à votre nom (${plural(lateElsewhere, 'retard', 'retards')} dans vos projets, voir « Tous mes projets »), `
            : encarts.includes('overdue')
              ? 'aucun retard, '
              : ''}
          rien à faire cette semaine, aucune réunion, décision, jalon ni proposition en attente.
        </p>
      )}
      {w && w.activeCount > 0 && shown.length > 0 && !shown.includes(TODAY) && lateElsewhere > 0 && (
        <p className="muted small" role="status" data-testid="my-work-late-elsewhere">
          {lateElsewhereText}
        </p>
      )}
      {w && w.activeCount > 0 && shown.length > 0 && (
        <div className="my-work-grid">
          {shown.map((k) => (
            <div key={k}>{render[k]?.()}</div>
          ))}
        </div>
      )}
      {copies > 0 && (
        <p className="muted small" role="status" data-testid="my-work-copy-note">
          {plural(copies, 'projet affiché est une copie partielle : les nombres ne couvrent que les éléments visibles dans votre périmètre.', 'projets affichés sont des copies partielles : les nombres ne couvrent que les éléments visibles dans votre périmètre.')}
        </p>
      )}
      {skipped > 0 && (
        <p className="muted small" role="status">
          {plural(skipped, 'projet est lu en partie : votre compte n’a pas le droit de lire tout son contenu.', 'projets sont lus en partie : votre compte n’a pas le droit de lire tout leur contenu.')}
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
      <ModulePanels placement="workspace" projectId={null} openItem={openItem} />
      {addingTask && <AddTaskDialog projects={writableProjects} onClose={() => setAddingTask(false)} />}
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
