/**
 * Rubrique « Risques et problèmes » du Portefeuille (D-638 ; UC-17, UC-21) : ceux de tous les projets actifs, du plus critique au moins critique.
 * La fiche s'ouvre dans son projet et se referme ici. Les filtres restent en place tant que l'application est ouverte.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { toIsoDate } from '../../../core/domain/dates';
import { projectPrefix } from '../../../core/domain/qualified-ref';
import type { SortColumns } from '../../../core/domain/table-sort';
import { searchFold } from '../../../core/domain/search-text';
import { compareRiskLines, kindOfRisk, type RiskLine } from '../../../core/raid/all-projects';
import { call } from '../../api/client';
import { focusLost } from '../../components/focus-back';
import { ListFilters } from '../../components/ListFilters';
import { OverdueTag } from '../../components/overdue';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';
import { MoreButton, sliceWith, SLICE } from '../../components/slices';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { formatDateFr } from '../../../core/domain/dates';
import { sectionAnchorOf, useNavigation } from '../../shell/navigation';
import { LevelTag } from '../../components/risk-level';
import { ItemMenu } from '../projects/item-menu/ItemMenu';
import { useItemChoice } from '../projects/item-menu/use-item-choice';
import { useAllRisks, type ProjectRisks } from './data';

type Kind = '' | 'risk' | 'problem' | 'opportunity';
interface Filters {
  kind: Kind;
  project: string;
  person: string;
  due: '' | 'late' | 'none';
  text: string;
  closed: boolean;
}
const NO_FILTER: Filters = { kind: '', project: '', person: '', due: '', text: '', closed: false };
const NOBODY = '\u0000';
let remembered: Filters = NO_FILTER;

interface Line extends RiskLine {
  project: ProjectRisks['project'];
}
const isLate = (l: RiskLine, today: string) => l.open && l.date !== null && l.date < today;

/** Statuts de méthodes différentes : par famille (à faire, en cours, terminé, annulé), puis par nom. */
const STATE_FAMILIES: readonly (string | null)[] = ['todo', 'active', 'done', 'cancelled'];
const SORTS: SortColumns<Line> = {
  title: { value: (l) => l.title },
  project: { value: (l) => l.project.name },
  kind: { value: kindOfRisk },
  level: { value: (l) => (l.kind === 'problem' || l.opportunity || !l.level ? null : l.rank), first: -1 },
  state: { value: (l) => (l.stateLabel === null ? null : [STATE_FAMILIES.indexOf(l.category), l.stateLabel]) },
  person: { value: (l) => l.assignee },
  due: { value: (l) => l.date },
};
const NO_LINE: readonly Line[] = [];

function matches(l: Line, f: Filters, today: string, words: readonly string[]): boolean {
  if (!f.closed && !l.open) return false;
  if (f.kind === 'opportunity' ? !l.opportunity : f.kind !== '' && (l.kind !== f.kind || l.opportunity)) return false;
  if (f.project && l.project.id !== f.project) return false;
  if (f.person && (f.person === NOBODY ? l.assignee !== null : l.assignee !== f.person)) return false;
  if (f.due === 'late' ? !isLate(l, today) : f.due === 'none' && l.date !== null) return false;
  const text = words.length > 0 ? searchFold(`${projectPrefix(l.project)} ${l.ref} ${l.title}`) : '';
  return words.every((w) => text.includes(w));
}

export function AllRisksPage() {
  const { navigate, route } = useNavigation();
  const q = useAllRisks();
  const [filters, setFilters] = useState(remembered);
  const change = (next: Partial<Filters>) => {
    remembered = { ...filters, ...next };
    setFilters(remembered);
  };
  const today = toIsoDate(new Date());
  const all = useMemo(() => q.data?.projects.flatMap((p) => p.lines.map((l): Line => ({ ...l, project: p.project }))).sort(compareRiskLines), [q.data]);
  const words = searchFold(filters.text).split(/\s+/).filter(Boolean);
  const sort = useTableSort('all-risks', (all ?? NO_LINE).filter((l) => matches(l, filters, today, words)), SORTS);
  const shown = sort.rows;
  const owners = q.data?.projects ?? [];
  const total = (all ?? []).filter((l) => filters.closed || l.open).length;
  const people = useMemo(() => [...new Set((all ?? []).flatMap((l) => (l.assignee ? [l.assignee] : [])))].sort((a, b) => a.localeCompare(b, 'fr')), [all]);
  const projects = (q.data?.projects ?? []).filter((p) => p.lines.length > 0);
  // Un projet clôturé depuis, ou une personne qui n'a plus rien : le filtre garde un choix lisible.
  const lostProject = filters.project !== '' && all !== undefined && !projects.some((p) => p.project.id === filters.project);
  const lostPerson = filters.person !== '' && filters.person !== NOBODY && !people.includes(filters.person);
  const active = filters.kind !== '' || filters.project !== '' || filters.person !== '' || filters.due !== '' || words.length > 0;

  const [back, setBack] = useState(() => sectionAnchorOf(route, 'all-risks'));
  const heading = useRef<HTMLHeadingElement>(null);
  // Au retour d'une fiche, sa ligne est dessinée d'emblée, même loin dans la liste.
  const [limit, setLimit] = useState(SLICE);
  const drawn = back === null ? limit : Math.max(limit, sliceWith(shown.findIndex((l) => l.id === back), SLICE));
  const shownIds = shown.map((l) => l.id);
  const choice = useItemChoice(owners, shownIds);
  useEffect(() => {
    if (!all || back === null) return;
    setLimit(drawn);
    setBack(null);
    if (!focusLost()) return;
    const line = document.querySelector<HTMLElement>(`.all-risks [data-item-id="${CSS.escape(back)}"] .link-button`);
    line?.scrollIntoView({ block: 'center' });
    (line ?? heading.current)?.focus({ preventScroll: true });
  }, [all, back, drawn]);

  return (
    <div className="page all-risks">
      <header className="page-header">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Risques et problèmes
          </h1>
          <p className="muted">Ceux de tous vos projets actifs{sort.sorts.length === 0 && ', le niveau le plus haut en premier'}.</p>
        </div>
        {shown.length > 0 && (
          <div className="page-header-actions">
            <ScreenExportButton
              testId="all-risks"
              title="Exporter les risques et les problèmes"
              intro={`${plural(shown.length, 'ligne', 'lignes')} : projet, niveau, statut, responsable et échéance.`}
              notes={['Les filtres de la page s’appliquent au fichier.']}
              formatDetails={{ xlsx: 'classeur d’une feuille, avec de vraies dates' }}
              fileStem={`risques-${today}`}
              onExport={(format, target) => call('documents.exportSheet', { sheet: { kind: 'risks', rows: shown.map((l) => ({ projectId: l.project.id, id: l.id })) }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed })}
            />
          </div>
        )}
      </header>
      <ErrorBanner error={q.error} />
      {q.loading && !q.data && <Spinner />}
      {q.data && q.data.failed.length > 0 && (
        <p className="muted small" role="status">
          {plural(q.data.failed.length, 'projet n’a pas pu être lu', 'projets n’ont pas pu être lus')} : {q.data.failed.join(', ')}. {q.data.failed.length > 1 ? 'Leurs' : 'Ses'} risques ne sont pas montrés.
        </p>
      )}
      {all && all.length === 0 && !q.error && (
        <EmptyState title="Aucun risque ni problème">Ceux de vos projets apparaîtront ici. Ils se créent dans la rubrique « Risques » d’un projet.</EmptyState>
      )}
      {all && all.length > 0 && (
        <>
          <div className="all-tasks-filters" role="group" aria-label="Filtrer les risques et les problèmes">
            <input type="search" aria-label="Rechercher" placeholder="Rechercher" value={filters.text} onChange={(e) => change({ text: e.target.value })} />
            <ListFilters active={[filters.kind, filters.project, filters.person, filters.due].filter(Boolean).length}>
              <select aria-label="Nature" value={filters.kind} onChange={(e) => change({ kind: e.target.value as Kind })}>
                <option value="">Risques et problèmes</option>
                <option value="risk">Risques</option>
                <option value="problem">Problèmes</option>
                <option value="opportunity">Opportunités</option>
              </select>
              <select aria-label="Projet" value={filters.project} onChange={(e) => change({ project: e.target.value })}>
                <option value="">Tous les projets</option>
                {lostProject && <option value={filters.project}>Projet absent de cette page</option>}
                {projects.map((p) => (
                  <option key={p.project.id} value={p.project.id}>
                    {p.project.name}
                  </option>
                ))}
              </select>
              <select aria-label="Responsable" value={filters.person} onChange={(e) => change({ person: e.target.value })}>
                <option value="">Tout le monde</option>
                <option value={NOBODY}>Sans responsable</option>
                {lostPerson && <option value={filters.person}>{filters.person}</option>}
                {people.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select aria-label="Échéance" value={filters.due} onChange={(e) => change({ due: e.target.value as Filters['due'] })}>
                <option value="">Toutes les échéances</option>
                <option value="late">En retard</option>
                <option value="none">Sans échéance</option>
              </select>
            </ListFilters>
            <label className="check">
              <input type="checkbox" checked={filters.closed} onChange={(e) => change({ closed: e.target.checked })} /> Montrer les terminés
            </label>
            {active && (
              <Button variant="ghost" size="sm" onClick={() => change({ ...NO_FILTER, closed: filters.closed })}>
                Tout montrer
              </Button>
            )}
            <span className="muted small" role="status" data-testid="all-risks-count">
              {active ? `${shown.length} sur ${plural(total, 'ligne', 'lignes')}` : plural(total, 'ligne', 'lignes')}
            </span>
          </div>
          {choice.bar}
          {shown.length === 0 ? (
            <p className="muted">{active ? 'Rien ne correspond à ces filtres.' : 'Aucun risque ni problème ouvert.'}</p>
          ) : (
            <div className="table-wrap" data-item-menu="">
              <table {...choice.table} className={`table ${choice.table.className ?? ''}`.trim()} aria-label="Risques et problèmes de tous les projets">
                <thead>
                  <tr>
                    <SortTh by={sort} id="title" className="col-title" lead={choice.all(shownIds)}>Titre</SortTh>
                    <SortTh by={sort} id="project">Projet</SortTh>
                    <SortTh by={sort} id="kind">Nature</SortTh>
                    <SortTh by={sort} id="level">Niveau</SortTh>
                    <SortTh by={sort} id="state">Statut</SortTh>
                    <SortTh by={sort} id="person">Responsable</SortTh>
                    <SortTh by={sort} id="due">Échéance</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, drawn).map((l) => (
                    <tr key={l.id} data-item-id={l.id} data-item-ref={l.ref} className={choice.chosen(l.id) ? 'is-chosen' : undefined}>
                      <td>
                        {choice.one(l.id, shownIds)}
                        <button type="button" className="link-button" aria-label={`${l.ref} ${l.title} — ouvrir la fiche`} onClick={() => navigate({ kind: 'project', projectId: l.project.id, itemId: l.id, returnTo: 'all-risks' })}>
                          <span className="ref">{l.ref}</span> {l.title}
                        </button>
                      </td>
                      <td>{l.project.name}</td>
                      <td>{kindOfRisk(l)}</td>
                      <td>{l.kind === 'problem' || l.opportunity ? <span className="muted">—</span> : <LevelTag level={l.level} />}</td>
                      <td>{l.stateLabel ?? <span className="muted">—</span>}</td>
                      <td>{l.assignee ?? <span className="muted">—</span>}</td>
                      <td>
                        {l.date ? formatDateFr(l.date) : <span className="muted">—</span>}
                        {isLate(l, today) && (
                          <>
                            {' '}
                            <OverdueTag compact due={l.date ?? undefined} who={l.assignee} projectId={l.project.id} />
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {shown.length > drawn && (
                    <tr>
                      <td colSpan={7}>
                        <MoreButton what="lignes" rest={shown.length - drawn} onMore={() => setLimit(drawn + SLICE)} />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <ItemMenu owners={owners} onOpen={(i) => navigate({ kind: 'project', projectId: i.projectId, itemId: i.id, returnTo: 'all-risks' })} />
        </>
      )}
    </div>
  );
}
