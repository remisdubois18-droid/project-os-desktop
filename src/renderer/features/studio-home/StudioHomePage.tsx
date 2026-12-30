/**
 * « Modèles » (D-735) : tout ce qui se prépare une fois pour le reprendre dans les projets. En haut, une carte par sorte à créer ; dessous, tous les
 * modèles de l'espace dans une seule liste, avec les mêmes gestes pour chacun. Un modèle s'ouvre dans l'éditeur de sa sorte.
 * Deux autres présentations au choix (D-757) : rangée par sorte, ou en vitrine. Mêmes modèles, mêmes gestes.
 */
import { useContext, useMemo, useState } from 'react';
import type { WorkTemplateKind } from '../../../core/work-templates/model';
import { plural } from '../../../core/domain/text';
import type { TemplateFamily } from '../../../core/templates';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { CreateCard } from '../../components/CreateCard';
import { formatDayOf } from '../../components/dates';
import { MenuIcon, Sign } from '../../components/icons';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { useInTeam } from '../../components/message-templates';
import { archiveTemplate, askShareTemplate, copyTitle, duplicateTemplate, exportTemplate, shareTemplate } from '../../components/templates/template-gestures';
import { TemplateContentDialog } from './TemplateContentDialog';
import { TemplateVersionsDialog } from '../../components/templates/TemplateVersionsDialog';
import { Badge, Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { useLook } from '../../shell/looks';
import { NavigationContext, NEW_FORM_ANCHOR, type Route } from '../../shell/navigation';
import { CreateFromTemplateDialog } from '../projects/project-templates/CreateFromTemplateDialog';
import { kindCounts, shownTemplates, TEMPLATE_KINDS, templateRows, type TemplateKind, type TemplateOrder, type TemplateRow } from './catalog';
import { ImportTemplateDialog } from './ImportTemplateDialog';
import { NewWorkTemplateDialog } from './NewWorkTemplateDialog';
import { RenameTemplateDialog } from './RenameTemplateDialog';
import { TemplateTile } from './TemplateTile';

const section = (key: string, anchor?: string): Route => ({ kind: 'section', key, ...(anchor ? { anchor } : {}) });

const HINTS: Record<TemplateKind, string> = {
  docx: 'Note, compte rendu',
  xlsx: 'Suivi, grille à remplir',
  pptx: 'Point d’avancement',
  message: 'Mail, Teams, relance',
  project: 'Tâches, durées et rôles',
  task: 'Avec ses sous-tâches',
  page: 'Écrite dans Project OS',
  diagram: 'Carte d’idées, procédure',
  report: 'Encarts et graphiques',
  survey: 'Questions prêtes',
  abacus: 'Charge selon la taille',
};
/** Ces sortes demandent un nom ici même ; les autres se créent dans leur page. */
const CREATED_ELSEWHERE: Partial<Record<TemplateKind, Route>> = {
  docx: section('documents', 'creer-docx'),
  xlsx: section('documents', 'creer-xlsx'),
  pptx: section('documents', 'creer-pptx'),
  message: section('documents', 'creer-message'),
  project: section('project-templates', 'creer'),
  diagram: section('diagram-templates', 'creer'),
};
const SECTION_OF: Record<Exclude<TemplateFamily, 'message'>, string> = { project: 'project-templates', diagram: 'diagram-templates', work: 'work-templates' };
export const routeOfTemplate = (family: TemplateFamily, id: string): Route => (family === 'message' ? section('documents', `message-${id}`) : section(SECTION_OF[family], `modele-${id}`));

const KEPT: ReadonlySet<string> = new Set(['document_template', 'message_template', 'diagram_template', 'project_template', 'work_template']);

function useTemplateRows() {
  const read = useQuery(
    async () => {
      // Une sorte illisible n'empêche pas de montrer les autres ; l'erreur reste dite.
      const failures: unknown[] = [];
      const list = <T,>(reading: Promise<T[]>): Promise<T[]> => reading.catch((e: unknown) => (failures.push(e), []));
      const [files, messages, diagrams, projects, others] = await Promise.all([
        list(call('documents.listTemplates', { includeArchived: true })),
        list(call('communications.listTemplates', { includeArchived: true })),
        list(call('documents.listDiagramTemplates', { includeArchived: true })),
        list(call('projecttemplate.list', { includeArchived: true })),
        list(call('worktemplate.list', { includeArchived: true })),
      ]);
      const rows = templateRows({ files, messages, diagrams, projects, others });
      if (rows.length === 0 && failures.length > 0) throw failures[0];
      return { rows, failure: failures[0] ?? null };
    },
    [],
    // Après un échange avec l'équipe, l'avis reçu ne dit pas ce qui a changé.
    (n) => n.some((x) => KEPT.has(x.entityKind) || (x.entityKind === 'project' && x.entityId === 'team')),
  );
  return { rows: read.data?.rows, error: read.error ?? (read.data?.failure as ApiError | null | undefined) ?? null };
}

type Opened = { what: 'create'; kind: WorkTemplateKind } | { what: 'import' } | { what: 'rename' | 'versions' | 'use' | 'content'; row: TemplateRow };

export function StudioHomePage() {
  const navigate = useContext(NavigationContext)?.navigate;
  const { rows, error: readError } = useTemplateRows();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<TemplateKind | null>(null);
  const [order, setOrder] = useState<TemplateOrder>('recent');
  const [archived, setArchived] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const { run, error } = useRunner();
  const look = useLook('templates');
  const inTeam = useInTeam();
  const kept = useMemo(() => (rows ?? []).filter((r) => archived || !r.archived), [rows, archived]);
  const counts = kindCounts(kept);
  // La dernière d'une sorte vient d'être archivée : le filtre ne montrerait plus rien.
  // Rangée par sorte, une sorte vide se montre : c'est là qu'on en crée le premier modèle.
  const filter = look === 'kinds' || counts.some((c) => c.kind === kind) ? kind : null;
  const shown = shownTemplates(kept, { query, kind: filter, order });
  const close = () => setOpened(null);
  const open = (route: Route) => {
    setOpened(null);
    navigate?.(route);
  };

  const create = (k: TemplateKind) => (CREATED_ELSEWHERE[k] ? open(CREATED_ELSEWHERE[k]) : setOpened({ what: 'create', kind: k as WorkTemplateKind }));
  const kinds = Object.keys(TEMPLATE_KINDS) as TemplateKind[];
  const createMenu = <MenuButton primary floating label="Créer un modèle" testId="template-create" entries={kinds.map((k) => ({ key: k, label: TEMPLATE_KINDS[k], testId: `template-create-${k}`, onSelect: () => create(k) }))} />;
  const importing = <Button onClick={() => setOpened({ what: 'import' })}>Importer un modèle…</Button>;
  const seeAlso = (
    <p className="studio-home-more small muted">
      Voir aussi :{' '}
      <button type="button" className="link-button" onClick={() => open(section('documents'))}>Modèles de documents</button> (exemples fournis, fichiers et réglages){' '}
      et{' '}
      <button type="button" className="link-button" onClick={() => open(section('requests', NEW_FORM_ANCHOR))}>Formulaire à remplir</button> (sans Project OS).
    </p>
  );

  const entriesOf = (r: TemplateRow): MenuEntry[] => {
    const { family } = r;
    const setArchive = (to: boolean) => run((): Promise<unknown> => (family === 'office' ? call('documents.updateTemplate', { templateId: r.id, archived: to }) : archiveTemplate(family, r.id, to)), to ? 'Modèle archivé' : 'Modèle restauré');
    const versions: MenuEntry = { key: 'versions', label: 'Versions précédentes…', onSelect: () => setOpened({ what: 'versions', row: r }) };
    if (r.archived) return [...(family === 'office' ? [] : [{ key: 'content', label: 'Voir son contenu…', onSelect: () => setOpened({ what: 'content', row: r }) }, versions]), { key: 'restore', label: 'Restaurer', onSelect: () => void setArchive(false) }];
    return [
      ...(family === 'project' ? [{ key: 'use', label: 'Créer un projet…', onSelect: () => setOpened({ what: 'use', row: r }), ...(r.usable ? {} : { disabled: 'Ce modèle est encore vide.' }) }] : []),
      { key: 'open', label: family === 'office' ? 'Ouvrir sa fiche' : 'Modifier', onSelect: () => open(r.route) },
      { key: 'rename', label: 'Renommer…', onSelect: () => setOpened({ what: 'rename', row: r }) },
      { key: 'copy', label: 'Dupliquer', onSelect: () => void run((): Promise<unknown> => (family === 'office' ? call('documents.copyTemplate', { templateId: r.id, name: copyTitle(r.title) }) : duplicateTemplate(family, r.id)), 'Copie ajoutée à la liste') },
      ...(family === 'office'
        ? []
        : [
            versions,
            { key: 'export', label: 'Exporter…', onSelect: () => void run(() => exportTemplate(family, r.id, r.title), (path) => (path ? 'Modèle exporté' : '')) },
          ]),
      ...(family !== 'office' && inTeam && !r.shared ? [{ key: 'share', label: 'Proposer à l’équipe…', onSelect: () => void askShareTemplate(r.title).then((yes) => (yes ? run(() => shareTemplate(family, r.id), 'Modèle proposé à l’équipe') : null)) }] : []),
      { key: 'archive', label: 'Archiver', separatorBefore: true, onSelect: () => void setArchive(true) },
    ];
  };

  const marksOf = (r: TemplateRow) => (
    <>
      {r.archived && <Badge tone="muted">Archivé</Badge>}
      {!r.archived && r.draft && <Badge tone="info">À finir</Badge>}
      {!r.archived && inTeam && !r.shared && <Badge tone="neutral">Sur cet ordinateur seulement</Badge>}
    </>
  );

  return (
    <div className="page studio-home" data-testid="templates-hub">
      <header className="page-header">
        <div>
          <h1>Modèles</h1>
          <p className="muted">Tout ce que vous préparez une fois pour le reprendre dans vos projets.</p>
        </div>
        {look === 'gallery' ? <div className="studio-home-actions">{importing}{createMenu}</div> : importing}
      </header>
      {look === 'cards' && <section aria-labelledby="templates-create">
        <h2 id="templates-create">Créer un modèle</h2>
        <div className="studio-home-cards">
          {kinds.map((k) => (
            <CreateCard key={k} kind={k} label={TEMPLATE_KINDS[k]} hint={HINTS[k]} onClick={() => create(k)} />
          ))}
        </div>
        {seeAlso}
      </section>}
      <div className={look === 'kinds' ? 'studio-home-by-kind' : undefined}>
      {look === 'kinds' && (
        <nav className="studio-home-nav" aria-label="Sortes de modèle">
          <button type="button" aria-pressed={filter === null} onClick={() => setKind(null)}><span /> Tous les modèles <span className="studio-home-count">{kept.length}</span></button>
          {kinds.map((k) => (
            <button key={k} type="button" data-kind={k} aria-pressed={filter === k} onClick={() => setKind(k)}>
              <MenuIcon entryKey={`creer:${k}`} /> {TEMPLATE_KINDS[k]} <span className="studio-home-count">{counts.find((c) => c.kind === k)?.count ?? 0}</span>
            </button>
          ))}
        </nav>
      )}
      <section aria-labelledby="templates-list">
        <div className="studio-home-list-head">
          <h2 id="templates-list" className={look === 'gallery' ? 'sr-only' : undefined}>{look === 'kinds' && filter ? `Modèles : ${TEMPLATE_KINDS[filter]}` : 'Vos modèles'}</h2>
          {look === 'kinds' && (filter ? <Button variant="primary" data-testid="template-create-kind" onClick={() => create(filter)}>Créer un modèle : {TEMPLATE_KINDS[filter]}</Button> : createMenu)}
        </div>
        <ErrorBanner error={readError ?? error} />
        {!rows && !readError && <Spinner />}
        {rows && rows.length === 0 && <EmptyState title="Aucun modèle pour l’instant">{look === 'cards' ? 'Choisissez ci-dessus ce que vous voulez préparer.' : 'Commencez avec le bouton « Créer un modèle ».'} Une page, un rapport, un sondage ou une tâche d’un projet peut aussi être gardé comme modèle.</EmptyState>}
        {rows && rows.length > 0 && (
          <>
            <div className="studio-home-tools">
              <input type="search" value={query} placeholder="Rechercher un modèle" aria-label="Rechercher un modèle" onChange={(e) => setQuery(e.target.value)} />
              {look !== 'kinds' && <div className="studio-home-kinds" role="group" aria-label="Sorte de modèle">
                <button type="button" aria-pressed={filter === null} onClick={() => setKind(null)}>Tous ({kept.length})</button>
                {counts.map((c) => <button key={c.kind} type="button" aria-pressed={filter === c.kind} onClick={() => setKind(filter === c.kind ? null : c.kind)}>{TEMPLATE_KINDS[c.kind]} ({c.count})</button>)}
              </div>}
              <select value={order} aria-label="Ordre de la liste" onChange={(e) => setOrder(e.target.value as TemplateOrder)}>
                <option value="recent">Les plus récents d’abord</option>
                <option value="name">Par nom</option>
              </select>
            </div>
            {/* Sans modèle montré, la liste reste vide sous sa phrase : la recherche garde sa place. */}
            <p className="sr-only" role="status">{plural(shown.length, 'modèle montré', 'modèles montrés')}</p>
            {shown.length === 0 && <p className="muted">{kept.length === 0 ? 'Tous vos modèles sont archivés.' : filter && query === '' ? 'Aucun modèle de cette sorte pour l’instant.' : 'Aucun modèle ne répond à cette recherche.'}</p>}
            {look === 'gallery' ? (
              <ul className="studio-home-tiles" aria-label="Vos modèles">
                {shown.map((r) => <TemplateTile inTeam={inTeam} key={`${r.family}-${r.id}`} row={r} marks={marksOf(r)} entries={entriesOf(r)} onOpen={() => open(r.route)} />)}
              </ul>
            ) : <ul className="studio-home-list" aria-label="Vos modèles">
              {shown.map((r) => (
                <li key={`${r.family}-${r.id}`} data-template={r.title}>
                  <button type="button" className="studio-home-row" disabled={r.archived} onClick={() => open(r.route)}>
                    <MenuIcon entryKey={`creer:${r.kind}`} />
                    <span className="studio-home-title">{r.title}</span>
                    <span className="small muted">{TEMPLATE_KINDS[r.kind]}{r.detail && ` · ${r.detail}`}</span>
                    <span className="studio-home-marks">{marksOf(r)}</span>
                    <span className="small muted" >{formatDayOf(r.at)}{inTeam && r.by && ` · ${r.by}`}</span>
                  </button>
                  <MenuButton size="sm" bare floating label={<Sign kind="more" />} ariaLabel={`Actions pour ${r.title}`} entries={entriesOf(r)} />
                </li>
              ))}
            </ul>}
            <label className="checkbox small">
              <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les modèles archivés
            </label>
          </>
        )}
        {look !== 'cards' && seeAlso}
      </section>
      </div>
      {opened?.what === 'create' && <NewWorkTemplateDialog kind={opened.kind} onClose={close} onDone={(t) => open(routeOfTemplate('work', t.id))} />}
      {opened?.what === 'import' && <ImportTemplateDialog onClose={close} onDone={(family, id) => open(routeOfTemplate(family, id))} onOfficeFile={() => open(section('documents'))} />}
      {opened?.what === 'rename' && <RenameTemplateDialog row={opened.row} onClose={close} />}
      {opened?.what === 'versions' && opened.row.family !== 'office' && <TemplateVersionsDialog family={opened.row.family} id={opened.row.id} title={opened.row.title} readOnly={opened.row.archived} onClose={close} />}
      {opened?.what === 'content' && opened.row.family !== 'office' && <TemplateContentDialog family={opened.row.family} id={opened.row.id} title={opened.row.title} onClose={close} />}
      {opened?.what === 'use' && <CreateFromTemplateDialog templateId={opened.row.id} onClose={close} onOpen={(projectId) => open({ kind: 'project', projectId })} />}
    </div>
  );
}
