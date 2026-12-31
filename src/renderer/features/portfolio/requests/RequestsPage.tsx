/**
 * Rubrique « Demandes » (audit du 2026-12-11, FUN-02 / US-030 ; D-575) : les besoins reçus avant tout projet. On saisit une demande,
 * on la qualifie, on décide (justification obligatoire), puis une demande acceptée devient un projet, créé rattaché à elle (même lot).
 * Deux présentations des mêmes demandes : la liste et le tableau par statut. En tête, ce qui attend une réponse en retard.
 */
import { useMemo, useState } from 'react';
import { REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS, type PortfolioRequest, type PortfolioRequests, type PortfolioPrograms, type RequestOutcome, type RequestStatus } from '../../../../core/contracts/api/portfolio-demand';
import type { SortColumns } from '../../../../core/domain/table-sort';
import { searchFold } from '../../../../core/domain/search-text';
import { formatAmount, formatMoney, sumAmounts } from '../../../../core/finance/format';
import { answerLateDays, requestMove, requestTotals, sortRequests, type RequestColumnKey, type RequestSort } from '../../../../core/portfolio/request-follow';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import type { MenuEntry } from '../../../components/Menu';
import { useAnchorFocus } from '../../../components/anchor-focus';
import { FormsPanel } from '../../../components/forms/FormsPanel';
import { OtherActions } from '../../../components/OtherActions';
import { ScreenExportButton } from '../../../components/print/ScreenExportDialog';
import { useRowMenu } from '../../../components/RowMenu';
import { keepSorts } from '../../../components/table-sort/kept-sorts';
import { SortTh, useTableSort, type TableSort } from '../../../components/table-sort/TableSort';
import { plural } from '../../../components/text';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { FORMS_ANCHOR, NEW_FORM_ANCHOR, readFormAnchor, sectionAnchorOf, useNavigation } from '../../../shell/navigation';
import { SharingNote } from '../SharingNote';
import { Rules, todayIso } from '../shared';
import { AnswerTag, costLabel, scoreLabel, StatusTag } from './request-text';
import { RequestBoard } from './RequestBoard';
import { RequestDialog } from './RequestDialog';
import { RequestFormDialog } from './RequestForm';
import '../demand.css';
import '../demand-frise.css';

type StatusFilter = 'open' | 'late' | 'all' | RequestStatus;
const OPEN: ReadonlySet<RequestStatus> = new Set(['new', 'qualifying', 'postponed', 'accepted']);

const SORTS: Record<RequestSort, string> = { todo: 'À traiter d’abord', score: 'Meilleur score', cost: 'Coût le plus élevé', received: 'Reçues en dernier' };

const STATUSES = Object.keys(REQUEST_STATUS_LABELS);
const COLUMNS: SortColumns<PortfolioRequest> = {
  title: { value: (r) => r.title },
  status: { value: (r) => STATUSES.indexOf(r.status) },
  answer: { value: (r) => r.answerBy },
  owner: { value: (r) => r.owner },
  score: { value: (r) => r.score, first: -1 },
  cost: { value: (r) => (r.cost === null ? null : [r.currency, r.cost]), first: -1 },
};
/** Choix de « Trier » qui dit que l'ordre vient d'un titre de la liste. */
const BY_COLUMN = 'column';

/** Présentation gardée sur ce poste d'une ouverture à l'autre ; sans mémoire disponible, la liste. */
const VIEW_KEY = 'project-os.demandes.vue';
function rememberedView(): 'list' | 'board' {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'board' ? 'board' : 'list';
  } catch {
    return 'list';
  }
}

/**
 * Filtre de la liste : statut, puis recherche sans casse ni accents sur la référence, l'intitulé, les personnes, la direction,
 * et (audit du 2026-12-16, FUN-N22) le besoin, le résultat attendu et les contraintes.
 */
export function filterRequests(list: readonly PortfolioRequest[], status: StatusFilter, query: string, today: string): PortfolioRequest[] {
  const q = searchFold(query.trim());
  return list.filter(
    (r) =>
      (status === 'all' || (status === 'open' ? OPEN.has(r.status) : status === 'late' ? answerLateDays(r, today) > 0 : r.status === status)) &&
      (!q || searchFold(`${r.ref} ${r.title} ${r.requester} ${r.direction} ${r.sponsor} ${r.owner} ${r.need} ${r.expectedResult} ${r.constraints}`).includes(q)),
  );
}

/** « 3 demandes affichées sur 12 · 45 000,00 € · 60 j » ; ce qui manque est dit, jamais compté pour 0. */
function totalsText(shown: readonly PortfolioRequest[], total: number): string {
  const t = requestTotals(shown, sumAmounts);
  const costs = t.costs.map((c) => `${formatMoney(c.total)} ${c.currency}`);
  return [
    `${plural(t.count, 'demande affichée', 'demandes affichées')} sur ${total}`,
    ...costs,
    ...(t.loadDays > 0 ? [`${formatAmount(t.loadDays)} j`] : []),
    ...(costs.length > 0 && t.uncosted > 0 ? [`${t.uncosted} sans coût`] : []),
  ].join(' · ');
}

export function RequestsPage() {
  const today = todayIso();
  const requests = useQuery<PortfolioRequests>(() => call('portfolio.requests'), []);
  const programs = useQuery<PortfolioPrograms>(() => call('portfolio.programs'), []);
  const [status, setStatus] = useState<StatusFilter>('open');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<RequestSort>('todo');
  const [view, setView] = useState(rememberedView);
  const [creating, setCreating] = useState(false);
  const moves = useRunner({ once: true });
  // D-332 : arrivée depuis le registre des décisions (suite donnée à une demande) → la fiche de la demande s'ouvre d'emblée.
  const { route } = useNavigation();
  // Accueil du Studio : l'ancre demande un nouveau formulaire, pas une fiche.
  const form = readFormAnchor(sectionAnchorOf(route, 'requests'));
  const [newForm] = useState(() => sectionAnchorOf(route, 'requests') === NEW_FORM_ANCHOR);
  const [opening, setOpening] = useState<{ id: string; deciding?: RequestOutcome | boolean } | null>(() => {
    const id = sectionAnchorOf(route, 'requests');
    return id && id !== NEW_FORM_ANCHOR && id !== FORMS_ANCHOR && !readFormAnchor(id) ? { id } : null;
  });
  // Un brouillon de formulaire attend (D-1401) : la partie repliée s'ouvre et se montre.
  const toForms = sectionAnchorOf(route, 'requests') === FORMS_ANCHOR;
  useAnchorFocus(toForms ? FORMS_ANCHOR : null, requests.data !== undefined, route);
  const all = useMemo(() => requests.data?.requests ?? [], [requests.data]);
  // Le tableau montre toutes les colonnes : seul le filtre « en retard » et la recherche y comptent.
  const chosen = useMemo(
    () => sortRequests(filterRequests(all, view === 'board' && status !== 'late' ? 'all' : status, query, today), sort, today),
    [all, status, query, sort, view, today],
  );
  // Les titres ne trient que la liste ; le tableau garde l'ordre de « Trier ».
  const list = useTableSort('requests', chosen, COLUMNS);
  const byColumn = view === 'list' && list.sorts.length > 0;
  const shown = byColumn ? list.rows : chosen;
  const opened = all.find((r) => r.id === opening?.id) ?? null;
  const late = all.filter((r) => answerLateDays(r, today) > 0).length;

  const choose = (next: 'list' | 'board') => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* Sans mémoire, le choix vaut pour cette fois. */
    }
  };
  const move = (r: PortfolioRequest, to: RequestColumnKey) => {
    const kind = requestMove(r.status, to);
    if (kind === 'decide') setOpening({ id: r.id, deciding: to === 'accepted' || to === 'postponed' ? to : true });
    else if (kind === 'start') void moves.run(() => call('portfolio.startQualification', { id: r.id, rev: r.rev }), `${r.ref} en qualification`);
    else if (kind === 'reopen') void moves.run(() => call('portfolio.reopenRequest', { id: r.id, rev: r.rev }), `${r.ref} reprise en qualification`);
  };

  return (
    <div className="page demand">
      <header className="page-header">
        <div>
          <h1>Demandes</h1>
          <p className="muted">Les besoins reçus, avant qu’ils deviennent des projets.</p>
          <SharingNote />
        </div>
        <div className="page-header-actions">
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
            Nouvelle demande
          </Button>
          {shown.length > 0 && (
            <ScreenExportButton
              testId="demandes"
              title="Exporter les demandes"
              intro={`${plural(shown.length, 'demande affichée', 'demandes affichées')}, avec leurs totaux, leurs besoins et leur dernière décision.`}
              fileStem={`Demandes ${today}`}
              onExport={(format, target) => call('documents.exportSheet', { sheet: { kind: 'requests', ids: shown.map((r) => r.id) }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed })}
            />
          )}
        </div>
      </header>
      <ErrorBanner error={requests.error} />
      <ErrorBanner error={moves.error} />
      {!requests.data ? (
        !requests.error && <Spinner />
      ) : all.length === 0 ? (
        <EmptyState title="Aucune demande pour l’instant">Saisissez la première demande reçue (courriel, appel, réunion) pour la qualifier ici.</EmptyState>
      ) : (
        <>
          <div className="demand-toolbar">
            <span role="group" aria-label="Présentation" className="view-choice">
              <Button size="sm" aria-pressed={view === 'list'} onClick={() => choose('list')}>
                Liste
              </Button>
              <Button size="sm" aria-pressed={view === 'board'} onClick={() => choose('board')}>
                Tableau
              </Button>
            </span>
            {(late > 0 || status === 'late') && (
              <button type="button" className="demand-late" aria-pressed={status === 'late'} onClick={() => setStatus(status === 'late' ? 'open' : 'late')} data-demandes-retard="">
                {plural(late, 'réponse en retard', 'réponses en retard', 'Aucune réponse en retard')}
              </button>
            )}
            {view === 'list' && (
              <>
                <label htmlFor="demand-status">Afficher</label>
                <select id="demand-status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
                  <option value="open">À traiter</option>
                  <option value="late">Réponses en retard</option>
                  <option value="all">Toutes</option>
                  {(Object.keys(REQUEST_STATUS_LABELS) as RequestStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {REQUEST_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </>
            )}
            <label htmlFor="demand-sort">Trier</label>
            <select id="demand-sort" value={byColumn ? BY_COLUMN : sort}
              onChange={(e) => {
                if (e.target.value === BY_COLUMN) return;
                keepSorts('requests', []);
                setSort(e.target.value as RequestSort);
              }}
            >
              {byColumn && <option value={BY_COLUMN}>Par la colonne choisie</option>}
              {(Object.keys(SORTS) as RequestSort[]).map((k) => (
                <option key={k} value={k}>
                  {SORTS[k]}
                </option>
              ))}
            </select>
            <label htmlFor="demand-search" className="sr-only">
              Rechercher une demande
            </label>
            <input id="demand-search" type="search" placeholder="Rechercher une demande" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <p className="muted small demand-totals" role="status">
            {totalsText(shown, all.length)}
          </p>
          {shown.length === 0 ? (
            <p className="muted">Aucune demande ne correspond à ce choix.</p>
          ) : view === 'board' ? (
            <RequestBoard requests={shown} today={today} busy={moves.busy} onOpen={(id) => setOpening({ id })} onMove={move} />
          ) : (
            <RequestList by={list} today={today} onOpen={(id) => setOpening({ id })} onMove={move} />
          )}
          <Rules rules={requests.data.rules} />
        </>
      )}
      <OtherActions label="Faire remplir une demande par quelqu’un qui n’a pas Project OS" testId="demand-forms" openWhen={newForm || form !== null || toForms}>
        <div data-anchor={FORMS_ANCHOR}>
          <FormsPanel projectId={null} startNew={newForm} show={form} onMade={(id) => setOpening({ id })} />
        </div>
      </OtherActions>
      {creating && (
        <RequestFormDialog
          others={all}
          programs={programs.data ?? null}
          onClose={() => setCreating(false)}
          onSaved={(r) => {
            setCreating(false);
            setOpening({ id: r.id });
          }}
        />
      )}
      {opened && requests.data && (
        <RequestDialog
          key={opened.id}
          request={opened}
          others={all}
          criteria={requests.data.criteria}
          programs={programs.data ?? null}
          deciding={opening?.deciding ?? false}
          onClose={() => setOpening(null)}
        />
      )}
    </div>
  );
}

/** Clic droit sur une demande : les gestes de sa fiche et du tableau par statut. */
export function requestEntries(r: PortfolioRequest, onOpen: (id: string) => void, onMove: (r: PortfolioRequest, to: RequestColumnKey) => void): MenuEntry[] {
  const qualify = requestMove(r.status, 'qualifying');
  return [
    { key: 'open', label: 'Ouvrir la demande', onSelect: () => onOpen(r.id) },
    ...(qualify ? [{ key: 'qualify', label: qualify === 'start' ? 'Mettre en qualification' : 'Reprendre en qualification', onSelect: () => onMove(r, 'qualifying') }] : []),
    // « Terminées » : la fiche s'ouvre sur la décision, sans issue choisie d'avance.
    ...(requestMove(r.status, 'done') === 'decide' ? [{ key: 'decide', label: 'Décider…', onSelect: () => onMove(r, 'done') }] : []),
  ];
}

function RequestList({ by, today, onOpen, onMove }: { by: TableSort<PortfolioRequest>; today: string; onOpen: (id: string) => void; onMove: (r: PortfolioRequest, to: RequestColumnKey) => void }) {
  const menu = useRowMenu();
  return (
    <>
    {menu.menu}
    <div className="table-wrap">
      <table className="table demand-table" aria-label="Demandes">
        <thead>
          <tr>
            <SortTh by={by} id="title">Demande</SortTh>
            <SortTh by={by} id="status">Statut</SortTh>
            <SortTh by={by} id="answer">Réponse promise</SortTh>
            <SortTh by={by} id="owner">Responsable</SortTh>
            <SortTh by={by} id="score">Score</SortTh>
            <SortTh by={by} id="cost">Coût prévu</SortTh>
          </tr>
        </thead>
        <tbody>
          {by.rows.map((r) => (
            <tr key={r.id} data-demande={r.ref} onContextMenu={menu.on(r.ref, () => requestEntries(r, onOpen, onMove))}>
              <th scope="row">
                <button type="button" className="link-button" onClick={() => onOpen(r.id)}>
                  {r.title}
                </button>
                <span className="demand-from">
                  {[r.ref, r.direction, r.requester].filter(Boolean).join(' · ')}
                  {r.urgency === 'high' && <span className="demand-tag">Urgence {REQUEST_URGENCY_LABELS.high.toLowerCase()}</span>}
                </span>
              </th>
              <td>
                <StatusTag status={r.status} />
              </td>
              <td>
                <AnswerTag request={r} today={today} />
              </td>
              <td>{r.owner || '—'}</td>
              <td>{scoreLabel(r)}</td>
              <td className="portfolio-num">{costLabel(r) ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
