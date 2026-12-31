/**
 * Registre unique des décisions (audit du 2026-12-11, FUN-07, D-317) : table filtrable commune à l'onglet du projet et à la rubrique
 * de l'espace. Lignes lues par `decisions.register` (lecture seule) ; filtres calculés par `filterDecisions` (`src/core/decisions`).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { DECISION_OUTCOMES, DECISION_OUTCOME_LABELS, decisionCounts, decisionSources, filterDecisions, type DecisionCounts, type DecisionEntry, type DecisionOutcome, type DecisionRegister } from '../../../core/decisions';
import type { SortColumns } from '../../../core/domain/table-sort';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { filterWord } from '../../components/ListFilters';
import { KeyFigures, type KeyFigure } from '../../components/KeyFigures';
import { DecisionDetails, DecisionSigns, type DecisionProject } from './DecisionFollow';
import { ItemMenu, type ItemMenuOwner } from '../projects/item-menu/ItemMenu';
import { useItemChoice } from '../projects/item-menu/use-item-choice';
import { call } from '../../api/client';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useRowMenu } from '../../components/RowMenu';
import { plural } from '../../components/text';
import { MoreButton, useSlices } from '../../components/slices';
import { PageExport } from '../../components/page-actions';
import { Badge, EmptyState, FormField } from '../../components/ui';

const TONES: Readonly<Record<DecisionOutcome, string>> = {
  pending: 'neutral',
  taken: 'success',
  reserves: 'warning',
  refused: 'danger',
  exception: 'warning',
  abandoned: 'neutral',
};

export interface DecisionRegisterProps {
  register: DecisionRegister;
  /** Vue de l'espace : colonne et filtre « Projet ». */
  workspace: boolean;
  /** Ouvre la décision là où elle vit (fiche, onglet ou rubrique). */
  onOpen(entry: DecisionEntry): void;
  /** Ouvre un projet (colonne « Projet » de la vue de l'espace). */
  onOpenProject?(projectId: string): void;
  /** Boutons au-dessus de la table (création d'une décision). */
  actions?: ReactNode;
  /** D-572 : ouvre la fiche d'une décision ou d'une action citée ; `project` : projet modifiable, pour les gestes. */
  onOpenItem(id: string, entry: DecisionEntry): void;
  project?: DecisionProject | null;
  /** Registre d'un projet : de quoi agir sur ses lignes, au clic droit et par leurs cases (D-1541, D-1542). */
  owner?: ItemMenuOwner;
  /** Élément dont la fiche vient d'être fermée : sa ligne reprend le clavier, puis `onBack`. */
  back?: string | null;
  onBack?(): void;
}

/** Décision pas encore prise : sa date est une attente, jamais une date de décision. L'échéance, qui fait le retard, passe d'abord. */
export function undecidedDate(e: Pick<DecisionEntry, 'date' | 'outcome' | 'followUp'>): string {
  if (e.outcome !== 'pending') return 'Non datée';
  if (e.followUp?.due) return `À décider avant le ${formatDateFr(e.followUp.due)}`;
  return e.date ? `Attendue le ${formatDateFr(e.date)}` : 'Non datée';
}

/** Décision prise dont la date n'est pas encore passée (D-1384) : une erreur de saisie, le plus souvent. */
const takenLater = (e: Pick<DecisionEntry, 'date' | 'outcome'>, today: string): boolean => e.outcome === 'taken' && e.date !== null && e.date > today;

/** Chiffres de tête : seulement ce qui demande un geste. */
function decisionFigures(c: DecisionCounts): KeyFigure[] {
  return [
    ...(c.pending > 0 ? [{ key: 'pending', label: 'À prendre', value: c.pending }] : []),
    ...(c.late > 0 ? [{ key: 'late', label: 'En retard', value: c.late, tone: 'warning' as const }] : []),
    ...(c.review > 0 ? [{ key: 'review', label: 'À relire', value: c.review, tone: 'warning' as const }] : []),
  ];
}

/** Élément qui porte la décision ; un jalon ou un visa n'en est pas une, même s'il cite un élément. */
const itemOf = (e: DecisionEntry): string | null => (e.source === 'item' && e.target?.kind === 'item' ? e.target.itemId : null);
const NO_OWNER: readonly ItemMenuOwner[] = [];

/** « Date » : celle qui est écrite, prise ou attendue. */
const decisionSorts = (names: ReadonlyMap<string, string>): SortColumns<DecisionEntry> => ({
  date: { value: (e) => (e.outcome === 'pending' ? (e.followUp?.due ?? e.date) : e.date), first: -1 },
  project: { value: (e) => e.projectIds.map((id) => names.get(id) ?? '').join(', ') },
  source: { value: (e) => e.sourceLabel },
  title: { value: (e) => e.title },
  outcome: { value: (e) => DECISION_OUTCOMES.indexOf(e.outcome) },
  person: { value: (e) => e.decidedBy },
});

export function DecisionRegisterTable({ register, workspace, onOpen, onOpenProject, actions, onOpenItem, project = null, owner, back = null, onBack }: DecisionRegisterProps) {
  const today = toIsoDate(new Date());
  const counts = useMemo(() => decisionCounts(register.entries, today), [register.entries, today]);
  const [alert, setAlert] = useState<'' | 'late' | 'review'>('');
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [outcome, setOutcome] = useState<DecisionOutcome | ''>('');
  const [projectId, setProjectId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [inMeeting, setInMeeting] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const sources = useMemo(() => decisionSources(register.entries), [register.entries]);
  const names = useMemo(() => new Map(register.projects.map((p) => [p.id, p.name])), [register.projects]);
  const codes = useMemo(() => new Map(register.projects.map((p) => [p.id, p])), [register.projects]);
  // RCD-19 : dans le registre de tous les projets, le code du projet précède la référence d'un élément. Un arbitrage ou une demande de
  // portefeuille garde sa référence propre, qui n'est pas celle d'un projet.
  const refIn = (e: DecisionEntry, ref: string): string => {
    const project = workspace && e.projectIds.length === 1 && e.target?.kind !== 'section' ? codes.get(e.projectIds[0]!) : undefined;
    return project ? qualifiedRef(project, ref) : ref;
  };
  const chosen = useMemo(
    () =>
      filterDecisions(register.entries, {
        text,
        sources: source ? [source] : [],
        outcomes: outcome ? [outcome] : [],
        projectId: projectId || null,
        from: from || null,
        to: to || null,
        inMeeting,
        alert: alert || null,
        today,
      }),
    [register.entries, text, source, outcome, projectId, from, to, inMeeting, alert, today],
  );
  const columns = useMemo(() => decisionSorts(names), [names]);
  const sort = useTableSort(`decisions ${owner?.project.id ?? ''}`, chosen, columns);
  const shown = sort.rows;
  // Affichage par tranches ; le compte, le tri et les filtres portent sur toute la liste.
  const slices = useSlices();
  const backAt = back === null ? -1 : shown.findIndex((e) => e.target?.kind === 'item' && e.target.itemId === back);
  // La ligne reprise reste dessinée après le retour : elle porte le focus.
  const [reached] = useState(backAt + 1);
  const rows = shown.slice(0, Math.max(slices.limitOf('decisions'), reached));
  const ids = shown.flatMap((e) => itemOf(e) ?? []);
  const choice = useItemChoice(owner ? [owner] : NO_OWNER, ids);
  const menu = useRowMenu();
  const menuOf = (e: DecisionEntry) =>
    menu.on(e.ref ?? e.title, (copyLink) => {
      const t = e.target;
      const projectId = e.projectIds[0];
      return [
        ...(t ? [{ key: 'open', label: 'Ouvrir', onSelect: () => onOpen(e) }] : []),
        ...(copyLink && projectId && t?.kind === 'item' ? [{ key: 'link', label: 'Copier le lien', onSelect: () => copyLink(projectId, t.itemId, e.ref ?? e.title) }] : []),
        ...(onOpenProject && projectId ? [{ key: 'project', label: 'Ouvrir le projet', onSelect: () => onOpenProject(projectId) }] : []),
      ];
    });
  const table = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (back === null) return;
    const line = backAt < 0 ? null : table.current?.querySelector<HTMLElement>(`[data-decision="${CSS.escape(shown[backAt]!.key)}"] .link-button[data-open]`);
    line?.scrollIntoView({ block: 'center' });
    // Un élément cité par une décision n'a pas de ligne à lui : le titre de la page prend le focus.
    (line ?? table.current?.closest('.page')?.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
    onBack?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- au retour seulement
  const filtered = shown.length !== register.entries.length;
  const reset = () => {
    setText('');
    setSource('');
    setOutcome('');
    setProjectId('');
    setFrom('');
    setTo('');
    setInMeeting(false);
    setAlert('');
  };

  return (
    <div className="decision-register" ref={table}>
      <KeyFigures figures={decisionFigures(counts)} label="Décisions en bref" testId="decisions" />
      {/* Audit de simplicité (S4, D-450) : sans décision, ni recherche ni filtres ; ensuite, la recherche seule, les filtres repliés sous « Filtrer ». */}
      {register.entries.length === 0 ? (
        actions && <div className="decision-register-actions">{actions}</div>
      ) : (
      <div className="decision-register-toolbar" role="search" aria-label="Filtrer les décisions">
        <FormField label="Rechercher" htmlFor="decisions-text">
          <input id="decisions-text" type="search" value={text} placeholder="Titre, décideur…" onChange={(e) => setText(e.target.value)} />
        </FormField>
        <details className="decision-register-more" open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
          <summary>{filterWord([source, outcome, alert, projectId, from, to, inMeeting].filter(Boolean).length)}</summary>
          <div className="decision-register-filters">
        <FormField label="Origine" htmlFor="decisions-source">
          <select id="decisions-source" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Toutes</option>
            {sources.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Issue" htmlFor="decisions-outcome">
          <select id="decisions-outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as DecisionOutcome | '')}>
            <option value="">Toutes</option>
            {DECISION_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {DECISION_OUTCOME_LABELS[o]}
              </option>
            ))}
          </select>
        </FormField>
        {(counts.late > 0 || counts.review > 0 || alert) && (
          <FormField label="À suivre" htmlFor="decisions-alert">
            <select id="decisions-alert" value={alert} onChange={(e) => setAlert(e.target.value as typeof alert)}>
              <option value="">Toutes</option>
              <option value="late">En retard</option>
              <option value="review">À relire</option>
            </select>
          </FormField>
        )}
        {workspace && (
          <FormField label="Projet" htmlFor="decisions-project">
            <select id="decisions-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">Tous</option>
              {register.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Du" htmlFor="decisions-from">
          <input id="decisions-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="Au" htmlFor="decisions-to">
          <input id="decisions-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </FormField>
        <label className="decision-register-check">
          <input type="checkbox" checked={inMeeting} onChange={(e) => setInMeeting(e.target.checked)} /> Prises en réunion seulement
        </label>
          </div>
        </details>
        {(actions || (workspace && shown.length > 0)) && (
          <div className="decision-register-actions">
            {workspace && shown.length > 0 && (
              <PageExport><ScreenExportButton
                testId="all-decisions"
                title="Exporter les décisions"
                intro={`${plural(shown.length, 'décision', 'décisions')} de tous vos projets, avec leur raison et leur suite.`}
                notes={['Les filtres de la page s’appliquent au fichier.', ...(shown.some((e) => e.projectIds.length === 0) ? ['Vos décisions du portefeuille y figurent.'] : [])]}
                fileStem={`decisions-${today}`}
                formatDetails={{ xlsx: 'classeur d’une feuille, avec de vraies dates' }}
                onExport={(format, target) => call('documents.exportSheet', { sheet: { kind: 'decisions', keys: shown.map((e) => e.key) }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed })}
              /></PageExport>
            )}
            {actions}
          </div>
        )}
      </div>
      )}
      <p className="muted small" aria-live="polite" data-decisions="compte" hidden={register.entries.length === 0}>
        {filtered ? `${shown.length} sur ${plural(register.entries.length, 'décision', 'décisions')}` : plural(register.entries.length, 'décision', 'décisions')}
        {filtered && (
          <>
            {' '}
            <button type="button" className="link-button" onClick={reset}>
              Tout montrer
            </button>
          </>
        )}
      </p>
      {choice.bar}
      {register.entries.length === 0 ? (
        <EmptyState title="Aucune décision pour l’instant">Les décisions, les jalons prononcés et les visas de documents apparaîtront ici.</EmptyState>
      ) : shown.length === 0 ? (
        <p className="muted">Aucune décision ne correspond à ces filtres.</p>
      ) : (
        <>
        {menu.menu}
        <div className="table-wrap">
          <table aria-label="Registre des décisions" {...choice.table} className={`table decision-register-table ${choice.table.className ?? ''}`.trim()}>
            <thead>
              <tr>
                <SortTh by={sort} id="date" lead={choice.all(ids)}>Date</SortTh>
                {workspace && <SortTh by={sort} id="project">Projet</SortTh>}
                <SortTh by={sort} id="source">Origine</SortTh>
                <SortTh by={sort} id="title" className="col-title">Décision</SortTh>
                <SortTh by={sort} id="outcome">Issue</SortTh>
                <SortTh by={sort} id="person">Décideur</SortTh>
                <th scope="col">Pourquoi</th>
                <th scope="col">Réunion</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const own = owner && itemOf(e);
                return (
                <tr
                  key={e.key}
                  data-decision={e.key}
                  data-decision-source={e.source}
                  data-item-ref={e.ref ?? undefined}
                  {...(own ? { 'data-item-menu': '', 'data-item-id': own, className: choice.chosen(own) ? 'is-chosen' : undefined } : { onContextMenu: menuOf(e) })}
                >
                  <td>{own && choice.one(own, ids)}{e.date && e.outcome !== 'pending' ? formatDateFr(e.date) : <span className="muted">{undecidedDate(e)}</span>}{takenLater(e, today) && <> <Badge tone="warning">Date à venir</Badge></>}</td>
                  {workspace && (
                    <td>
                      {e.projectIds.length === 0 ? (
                        <span className="muted">Portefeuille</span>
                      ) : (
                        e.projectIds.map((id, i) => (
                          <span key={id}>
                            {i > 0 && ', '}
                            {onOpenProject ? (
                              <button type="button" className="link-button" onClick={() => onOpenProject(id)}>
                                {names.get(id) ?? 'Projet'}
                              </button>
                            ) : (
                              (names.get(id) ?? 'Projet')
                            )}
                            {codes.get(id)?.status && <span className="muted small"> {codes.get(id)!.status === 'archived' ? '(archivé)' : '(clôturé)'}</span>}
                          </span>
                        ))
                      )}
                    </td>
                  )}
                  <td>{e.sourceLabel}</td>
                  <td>
                    {e.target ? (
                      <button type="button" className="link-button" data-open aria-label={`${e.ref ? `${refIn(e, e.ref)} ` : ''}${e.title} — ouvrir`} onClick={() => onOpen(e)}>
                        {e.ref && <span className="ref">{refIn(e, e.ref)} </span>}
                        {e.title}
                      </button>
                    ) : (
                      <>
                        {e.ref && <span className="ref">{refIn(e, e.ref)} </span>}
                        {e.title}
                      </>
                    )}
                    <DecisionSigns entry={e} today={today} onOpenItem={(id) => onOpenItem(id, e)} />
                  </td>
                  <td>
                    <Badge tone={TONES[e.outcome]} title={DECISION_OUTCOME_LABELS[e.outcome]}>
                      {e.outcomeLabel}
                    </Badge>
                  </td>
                  <td>{e.decidedBy ?? <span className="muted">—</span>}</td>
                  <td className="decision-register-why">
                    {e.reason ?? (e.reserves ? null : <span className="muted">—</span>)}
                    {e.reserves && (
                      <div className="small">
                        <strong>Réserves :</strong> {e.reserves}
                      </div>
                    )}
                    <DecisionDetails entry={e} project={project} onOpenItem={(id) => onOpenItem(id, e)} />
                  </td>
                  <td>{e.meetings.length === 0 ? <span className="muted">—</span> : e.meetings.map((m) => `${refIn(e, m.ref)} ${m.title}`).join(', ')}</td>
                </tr>
                );
              })}
              {shown.length > rows.length && (
                <tr>
                  <td colSpan={workspace ? 8 : 7}>
                    <MoreButton what="décisions" rest={shown.length - rows.length} onMore={() => slices.more('decisions')} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        </>
      )}
      {owner && <ItemMenu owners={[owner]} onOpen={(i) => onOpen(shown.find((e) => itemOf(e) === i.id)!)} />}
    </div>
  );
}
