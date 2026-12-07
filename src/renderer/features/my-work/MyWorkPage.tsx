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
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { HomeLayout } from '../../../core/ui/layout';
import { formatDateFr } from '../../../core/domain/dates';
import { useQuery } from '../../api/hooks';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { Button, DashboardCard, EmptyState, Spinner } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';
import { useNavigation } from '../../shell/navigation';
import { requestMeeting } from '../../shell/menu/meeting-request';
import { ModulePanels } from '../projects/module-panels';
import { NewProjectWizard } from '../projects/NewProjectWizard';
import { ListErrorNotice } from '../projects/partial-read-notice';
import {
  cancelMyWork,
  currentPerson,
  exitCoverage,
  exitMeta,
  hasDeciding,
  hasMine,
  loadMyWork,
  mineCoverage,
  myWorkEncarts,
  MY_WORK_WEEK,
  nextScopeMemory,
  personKeyOf,
  rowMeta,
  scopeOf,
  scopeWork,
  workRows,
  type MyWork,
  type MyWorkListKind,
  type MyWorkScope,
  type ScopeMemory,
} from './data';
import { MyWorkFullList } from './MyWorkFullList';

const ENCART_LABELS: Record<string, string> = {
  overdue: 'En retard',
  'meetings-week': 'Réunions de la semaine',
  decisions: 'Décisions à prendre',
  proposals: 'Propositions à valider',
  [MY_WORK_WEEK]: 'À faire cette semaine',
};

/** Encarts à afficher, dans l'ordre de la disposition ; un encart inconnu de l'application est ignoré. */
export function visibleEncarts(home: HomeLayout): string[] {
  const known = new Set<string>(myWorkEncarts());
  const listed = home.encarts.filter((e) => known.has(e.key));
  const missing = myWorkEncarts().filter((k) => !listed.some((e) => e.key === k)).map((key) => ({ key, hidden: false }));
  return [...listed, ...missing].filter((e) => !e.hidden).map((e) => e.key);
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

function Customizer({ home, onSave, onReset, onClose, canSave, reason }: { home: HomeLayout; onSave: (h: HomeLayout) => void; onReset: () => void; onClose: () => void; canSave: boolean; reason: string | null }) {
  const initial = myWorkEncarts().map((key) => ({ key, hidden: !!home.encarts.find((e) => e.key === key)?.hidden }));
  const ordered = [...initial].sort((a, b) => {
    const ia = home.encarts.findIndex((e) => e.key === a.key);
    const ib = home.encarts.findIndex((e) => e.key === b.key);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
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
  const data = useQuery(() => loadMyWork(currentPerson, { stageExits: true }), [], (n) => n.some((x) => RELOAD_KINDS.test(x.entityKind)));
  const [creating, setCreating] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  // Liste complète ouverte (UI-09) : catégorie de l'encart tronqué, ou rien.
  const [fullList, setFullList] = useState<MyWorkListKind | null>(null);
  const home = prefs?.home;
  const encarts = home ? visibleEncarts(home) : [...myWorkEncarts()];
  const openItem = (projectId: string, itemId: string) => navigate({ kind: 'project', projectId, itemId });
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
  const fallback = !!loaded && scope === 'all' && nextMemory?.chosen == null && loaded.activeCount > 0 && !hasMine(loaded, encarts) && !hasDeciding(loaded, encarts);
  const coverage = loaded ? mineCoverage(loaded) : { rights: false, errors: false };
  const w: MyWork | undefined = loaded ? scopeWork(loaded, scope) : undefined;
  const otherExist = (w?.otherCount ?? 0) > 0;
  const mineTail = scope === 'mine' ? ' qui vous concerne' : '';

  const render: Record<string, () => ReactNode> = {
    overdue: () => {
      const rows = workRows(w, 'overdue');
      return (
        <DashboardCard title="En retard" count={rows.length} testId="my-work-overdue">
          {rows.length === 0 ? (
            <p className="muted small">Aucun élément en retard{mineTail}.</p>
          ) : (
            <ul className="cockpit-list">
              {rows.slice(0, 12).map(({ p, e }) => (
                <li key={e.id} className="cockpit-entry" data-item-ref={e.ref}>
                  <button type="button" className="link-button" onClick={() => openItem(p.project.id, e.id)}>
                    <span className="ref">{e.ref}</span> {e.title}
                  </button>
                  <span className="small muted">{rowMeta('overdue', { p, e })}</span>
                </li>
              ))}
              {rows.length > 12 && (
                <li className="cockpit-entry">
                  <Button variant="ghost" size="sm" onClick={() => setFullList('overdue')}>
                    Voir les {rows.length} éléments
                    <span className="sr-only"> en retard</span>
                  </Button>
                </li>
              )}
            </ul>
          )}
        </DashboardCard>
      );
    },
    [MY_WORK_WEEK]: () => {
      const rows = workRows(w, 'week');
      return (
        <DashboardCard title="À faire cette semaine" count={rows.length} testId="my-work-week">
          {rows.length === 0 ? (
            <p className="muted small">Aucun élément à faire cette semaine{mineTail}.</p>
          ) : (
            <ul className="cockpit-list">
              {rows.slice(0, 12).map(({ p, e }) => (
                <li key={e.id} className="cockpit-entry" data-item-ref={e.ref}>
                  <button type="button" className="link-button" onClick={() => openItem(p.project.id, e.id)}>
                    <span className="ref">{e.ref}</span> {e.title}
                  </button>
                  <span className="small muted">{rowMeta('week', { p, e })}</span>
                </li>
              ))}
              {rows.length > 12 && (
                <li className="cockpit-entry">
                  <Button variant="ghost" size="sm" onClick={() => setFullList('week')}>
                    Voir les {rows.length} éléments
                    <span className="sr-only"> à faire cette semaine</span>
                  </Button>
                </li>
              )}
            </ul>
          )}
        </DashboardCard>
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
                    <span className="ref">{m.item.ref}</span> {m.item.title}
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
                </li>
              ))}
              {rows.slice(0, 12).map(({ p, e }) => (
                <li key={e.id} className="cockpit-entry" data-item-ref={e.ref}>
                  <button type="button" className="link-button" onClick={() => openItem(p.project.id, e.id)}>
                    <span className="ref">{e.ref}</span> {e.title}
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

  const skipped = w ? w.projects.filter((p) => p.skipped.length > 0).length : 0;
  const failed = w ? w.projects.filter((p) => p.failed.length > 0).length : 0;
  // Projets tenus en copie partielle (L5-3) : leurs totaux ne couvrent que le périmètre du compte — dit, pas un
  // compte global masqué (arbitrage REP-20261009-2200, adaptation de la coordination).
  const copies = w ? w.projects.filter((p) => p.project.copy === true).length : 0;

  return (
    <div className="page my-work">
      <header className="page-header">
        <div>
          <h1>Mon travail</h1>
          <p className="muted">
            {scope === 'mine' ? 'Ce qui vous concerne dans vos projets actifs.' : 'Ce qui demande votre attention dans vos projets actifs.'}
          </p>
        </div>
        <div className="page-header-actions">
          <Button onClick={() => setCustomizing(!customizing)} aria-expanded={customizing}>
            Personnaliser
          </Button>
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nouveau projet
          </Button>
        </div>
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
          <Button size="sm" variant={scope === 'mine' ? 'primary' : 'secondary'} aria-pressed={scope === 'mine'} onClick={() => setChosenScope('mine')}>
            Ce qui me concerne
          </Button>
          <Button size="sm" variant={scope === 'all' ? 'primary' : 'secondary'} aria-pressed={scope === 'all'} onClick={() => setChosenScope('all')}>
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
      {w && w.activeCount > 0 && (
        <div className="cockpit-grid cockpit-grid-2 my-work-grid">
          {encarts.map((k) => (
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
          title={ENCART_LABELS[fullList] ?? fullList}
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
