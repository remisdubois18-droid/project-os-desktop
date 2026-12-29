/** Onglet « Documents » d'un projet (UC-25 à UC-28) : recherche, génération, document sélectionné. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocReviewPending } from '../../../core/contracts/api/docReviews';
import type { DocumentSummary, SearchHit } from '../../../core/contracts/api/documents';
import type { Project } from '../../../core/contracts/entities';
import { objectionsText } from '../../../core/doc-reviews';
import type { OpenedDocument } from '../../../core/contracts/api/documents-open';
import { HANDOVER_DELIVERABLE } from '../../../core/documents/library-deliverables';
import { DOCUMENT_SORTS, folderPaths, folderTree, sortDocuments, type DocumentSort } from '../../../core/documents/shelves';
import { findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { toIsoDate } from '../../../core/domain/dates';
import { formatDate } from '../../components/dates';
import { call, withBatch, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { Badge, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { useAskedOnce } from '../../components/asked-once';
import { peekRequestedDocument, takeRequestedDocument } from '../../shell/menu/document-request';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { AddDocumentDialog } from './AddDocumentDialog';
import { concernsDocuments } from './common';
import { CommonDocuments } from './CommonDocuments';
// D-288 (Doc-B2) : point d'entrée « Créer un livrable » ; le reste est dans CreateDeliverableDialog.tsx.
import { CreateDeliverableDialog } from './CreateDeliverableDialog';
import { attachDeliverable, attachSentence, type AttachCall, type AttachResult } from './deliverable-attach';
import { DocumentView } from './DocumentView';
import { DropZone } from '../../components/drop/DropZone';
import type { DropTarget } from '../../components/drop/DropDialog';
import { taskTypes } from '../../components/drop/drop-plan';
import { publishCardCreated } from '../projects/views/rules-events';
import { afterLeaveGuards } from '../../components/leave-guard';
import { PageActions } from '../../components/page-actions';
import { DocumentsTree, FolderDialog, type FolderDialogState } from './DocumentsTree';
import { ExampleModelCard } from './ExampleModelCard';
import { GenerateDialog } from './GenerateDialog';
import { MergeDialog } from './MergeDialog';
import { NewPageDialog } from './NewPageDialog';
import { MOTS } from './mots-modeles';
import { useOpenedDocuments } from './opened-documents';
import { openedLabel } from './opened-texts';
import './documents-frise.css';
import { projectWritable, teamRightNote } from '../../../core/domain/project-writable';

/**
 * x-e (EXT-E3) : après la génération du dossier d'exploitation, le geste de remise au support. L'accusé est un visa reçu daté (D-301)
 * sur la version remise, par l'encart « Visas » existant ; aucun nouveau type de visa. Mots des boutons de `visa-model.ts`, recopiés
 * (« documents » n'importe pas « docreviews », frontière des modules) et comparés par l'essai `mandat-x-e-remise`.
 */
export const HANDOVER_HINT =
  `Une fois le dossier complété, remettez-le au support, puis inscrivez son accusé comme visa reçu daté : « Fiche et statut », encart « Visas », « Ouvrir un circuit de visa » sur la version remise avec la personne du support comme relecteur, puis « Inscrire le visa reçu : … » avec la date du visa reçu et sa source.`;

/** Le livrable créé est-il le dossier d'exploitation ? Reconnu par sa clé (relance 1, passage P-2), jamais par son libellé. */
export const isHandover = (key: string | undefined): boolean => key === HANDOVER_DELIVERABLE;

/** Phrase de l'état vide : exacte sur ce que la visionneuse fait selon ce que le poste a (A2-METHODES-DOCUMENT). */
const EMPTY_TEXT =
  'Ici, vous rangez les fichiers du projet (PDF, images, Word, Excel, PowerPoint) et vous préparez des documents remplis avec les données du projet. Chaque nouvelle version est gardée. « Voir » affiche tout de suite un PDF ou une image. Un fichier Word, Excel ou PowerPoint s’affiche si ce logiciel, ou LibreOffice, est installé sur votre poste. Sinon, ouvrez-le dans l’éditeur de votre poste.';

/** Choix « Visas attendus » du filtre par statut (D-594) : aucun statut de méthode ne porte ce signe. */
const AWAITING = '*visas';

/**
 * Visas encore attendus : « Visas : 1 sur 3, 1 défavorable, en retard (21/12/2026) ». En jaune (`alert`) : un avis défavorable, ou la date
 * souhaitée passée. Un projet qui n'est plus actif ou un document archivé garde le compte, sans date : il n'y a plus de retard à rattraper.
 */
export function visasLabel(visas: DocReviewPending, project: Pick<Project, 'status' | 'copy' | 'handedBack'>, archived: boolean, today: string): { text: string; alert: boolean } {
  // Le droit d'équipe de la personne n'y change rien : un retard se dit aussi à qui ne fait que lire.
  const live = !archived && projectWritable({ status: project.status, copy: project.copy, handedBack: project.handedBack });
  const dueOn = live ? visas.dueOn : null;
  const late = dueOn !== null && dueOn < today;
  const due = dueOn === null ? '' : late ? `, en retard (${formatDate(dueOn)})` : `, pour le ${formatDate(dueOn)}`;
  return { text: `Visas : ${visas.given} sur ${visas.total}${objectionsText(visas)}${due}`, alert: late || visas.unfavorable > 0 };
}

function VisasBadge({ visas, project, archived }: { visas: DocReviewPending; project: Project; archived: boolean }) {
  const { text, alert } = visasLabel(visas, project, archived, toIsoDate(new Date()));
  return (
    <Badge {...(alert ? { tone: 'warning' } : {})} title={`Attendus : ${visas.waiting.join(', ')}`}>
      {text}
    </Badge>
  );
}

function DocumentRow({ d, ctx, selected, onSelect, excerpt, folder, visas, opened }: { opened?: OpenedDocument | undefined; visas?: DocReviewPending | undefined; d: DocumentSummary; ctx: ProjectContext; selected: boolean; onSelect: () => void; excerpt?: string | null; /** Chemin du dossier, dit quand la liste n'est pas en dossiers. */ folder?: string | undefined }) {
  return (
    <button type="button" className={`documents-row ${selected ? 'selected' : ''}`} aria-current={selected ? 'true' : undefined} onClick={onSelect} data-item-ref={d.item.ref}>
      <span className="documents-row-title">
        <span className="ref">{d.item.ref}</span> {d.item.title}
      </span>
      <span className="documents-row-meta small">
        {d.typeLabel}
        {d.currentVersion !== null ? ` · version ${d.currentVersion}` : ' · sans fichier'}
        {d.templateName ? ` · ${d.templateName}` : ''}
        {folder ? ` · ${folder}` : ''}
      </span>
      <span className="documents-row-badges">
        <StateBadge workflow={findWorkflow(ctx.method.definition, d.item.typeKey)} state={d.item.state} />
        {d.workingCopy === 'modified' && <Badge tone="warning">Modifié hors application</Badge>}
        {d.workingCopy === 'damaged' && <Badge tone="danger">Fichier abîmé</Badge>}
        {d.workingCopy === 'unreachable' && <Badge tone="warning">Fichier illisible pour l’instant</Badge>}
        {d.awaitingReview && <Badge tone="warning">Version {d.currentVersion} à examiner</Badge>}
        {d.apart && <Badge tone="warning">Versions faites en même temps</Badge>}
        {opened && <Badge tone="info">{openedLabel(opened)}</Badge>}
        {visas && <VisasBadge visas={visas} project={ctx.project} archived={d.archived} />}
        {d.common && <Badge tone="info">Dans tous les projets</Badge>}
        {d.archived && <Badge tone="muted">Archivé</Badge>}
      </span>
      {excerpt && <span className="documents-excerpt small">{excerpt}</span>}
    </button>
  );
}

/**
 * Relevé des fichiers modifiés dans l'éditeur du poste : ils deviennent de nouvelles versions. `retour` : ouverture de
 * l'onglet ou retour dans l'application, sans demande de la personne — relevé automatique (`automatic`), qui ne relit
 * pas une copie dont l'identité n'a pas bougé (coût borné à chaque retour) et n'annonce que les versions enregistrées.
 * `demande` : bouton « Vérifier les fichiers modifiés » — chaque copie est relue en entier ; sans nouvelle version, le
 * message le dit et rappelle qu'une copie verrouillée par l'éditeur n'est pas relue (elle est passée sans erreur :
 * relecture du correctif du 2026-10-16, « aucune modification » aurait été faux). Un refus du service (document que le relevé n'a pas pu enregistrer) est affiché tel quel.
 *
 * Doc-B3 : le relevé `retour`, que personne n'a demandé, part directement (`automatic: true`) ; le service décide de ce qu'il
 * relit.
 */
export async function syncExternalChanges(projectId: string, trigger: 'retour' | 'demande', toast: Pick<ReturnType<typeof useToast>, 'success' | 'info' | 'error'>): Promise<void> {
  try {
    const recorded = await call('documents.syncExternal', trigger === 'retour' ? { projectId, automatic: true } : { projectId });
    for (const r of recorded) toast.success(`${r.ref} : modification hors application enregistrée comme version ${r.version}`);
    if (trigger === 'demande' && recorded.length === 0) toast.info('Vérification faite : aucune nouvelle version enregistrée. Une copie encore ouverte ou verrouillée dans l’éditeur du poste n’a pas pu être relue : fermez-la, puis relancez la vérification.');
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
  }
}

export function DocumentsTab({ ctx }: { ctx: ProjectContext }) {
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const writable = projectWritable(ctx.project, 'documents');
  const list = useQuery(
    () =>
      query.trim()
        ? call('documents.search', { projectId: ctx.project.id, query, includeArchived: archived })
        : call('documents.list', { projectId: ctx.project.id, includeArchived: archived }).then((docs) => (docs ?? []).map<SearchHit>((d) => ({ document: d, matchedIn: [], excerpt: null }))),
    [ctx.project.id, query, archived],
    concernsDocuments(ctx.project.id),
  );
  // Mandat D-288, X-S (passage PI-3 de la coordination) : un résultat « Documents » de la recherche globale ouvre ce document sur la
  // version trouvée ; la demande est prise une seule fois au montage de l'onglet du même projet.
  const requested = useAskedOnce(() => peekRequestedDocument(ctx.project.id), () => takeRequestedDocument(ctx.project.id));
  const [selected, setSelected] = useState<string | null>(() => requested?.documentId ?? null);
  const [generating, setGenerating] = useState(false);
  /** D-345 (US-052) : « Générer depuis une liste » ouvert. */
  const [merging, setMerging] = useState(false);
  const [adding, setAdding] = useState(false);
  /** D-590 : fenêtre « Écrire une page » ouverte ; page tout juste créée, à ouvrir en écriture. */
  const [writing, setWriting] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  /** Modèle choisi pour ouvrir « Générer un document » directement (modèle d'exemple ajouté). */
  const [generateWith, setGenerateWith] = useState<string | null>(null);
  /**
   * Doc-B2 : choix « Créer un livrable », titre proposé à la génération, puis livrable généré sélectionné ; Doc-B3 : sa page
   * (`DocumentView`, `openNative`) ouvre d'office son éditeur natif (un seul, avec ses gardes).
   */
  const [deliverable, setDeliverable] = useState<{ step: 'choose'; start?: string } | { step: 'generate'; title: string; key: string } | { step: 'generated'; documentId: string; title: string; key: string } | null>(null);
  /** FUN-N15 (D-366) : élément « Livrable » relié au document généré par « Créer un livrable… » (créé ou retrouvé), ou la panne. */
  const [attached, setAttached] = useState<{ documentId: string; result: AttachResult } | null>(null);
  const doneLabel = (typeKey: string) => findWorkflow(ctx.method.definition, typeKey)?.states.find((st) => st.category === 'done')?.label ?? 'Terminé';
  const canAdd = writable && typesWithTrait(ctx.method.definition, 'document').length > 0;
  /**
   * NOV-01 (audit du 21/12/2026) : le projet a-t-il un modèle prêt (publié pour un de ses types Document) ? Même règle que la fenêtre
   * « Générer un document ». Tant qu'il n'en a aucun, « Créer un livrable (note de cadrage…) » est le bouton principal, en tête :
   * c'est le chemin qui aboutit. Pendant la lecture, rien ne change de place (« Générer un document » reste principal).
   */
  const docTypeKeys = typesWithTrait(ctx.method.definition, 'document').map((t) => t.key);
  const templates = useQuery(() => (writable ? call('documents.listTemplates', { projectId: ctx.project.id }) : Promise.resolve(null)), [ctx.project.id, ctx.project.methodKey, writable], concernsDocuments(null));
  const noTemplate = canAdd && !!templates.data && !templates.data.some((t) => t.publishedVersion !== null && !!t.typeKey && docTypeKeys.includes(t.typeKey));
  // D-591 : dossiers, tri et statut. Une recherche ou un statut choisi montre une seule liste, chaque ligne dit son dossier.
  const shelves = useQuery(() => call('documents.shelves', { projectId: ctx.project.id }), [ctx.project.id], concernsDocuments(ctx.project.id));
  const [sort, setSort] = useState<DocumentSort>('recent');
  const [state, setState] = useState('');
  const [folderDialog, setFolderDialog] = useState<FolderDialogState | null>(null);
  /** Dossier où ranger la page qui s'écrit. */
  const [writeIn, setWriteIn] = useState<string | null>(null);
  const states = [...new Set((list.data ?? []).flatMap((h) => (h.document.stateLabel ? [h.document.stateLabel] : [])))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (state && state !== AWAITING && !states.includes(state)) states.push(state);
  // D-594 : visas attendus, dits sur la ligne du document et réunis par le filtre. Lecture en échec : elle est dite, la liste reste.
  const pending = useQuery(() => call('docReview.pending', { projectId: ctx.project.id }), [ctx.project.id], concernsDocuments(ctx.project.id));
  const awaiting = new Map((pending.data ?? []).map((p) => [p.documentId, p]));
  const hits = sortDocuments((list.data ?? []).filter((h) => !state || (state === AWAITING ? awaiting.has(h.document.item.id) : h.document.stateLabel === state)), sort, (h) => h.document);
  const opened = useOpenedDocuments(ctx.project);
  const flat = query.trim() !== '' || state !== '';
  const folders = folderPaths(folderTree(shelves.data?.folders ?? []));
  const paths = new Map(folders.map((f) => [f.id, f.path]));
  const row = (h: SearchHit) => (
    <DocumentRow d={h.document} opened={opened.get(h.document.item.id)} visas={awaiting.get(h.document.item.id)} ctx={ctx} selected={h.document.item.id === current} onSelect={() => { if (h.document.item.id !== current) afterLeaveGuards(() => setSelected(h.document.item.id)); }} excerpt={h.excerpt} folder={flat ? paths.get(shelves.data?.places[h.document.item.id] ?? '') : undefined} />
  );
  // Le document ouvert le reste quand la recherche ou le statut choisi cache sa ligne : le fermer perdrait une saisie en cours.
  const current = selected;
  /** Ouvre un document : ce qui pourrait cacher sa ligne est effacé. */
  const open = (id: string) => {
    setQuery('');
    setState('');
    setSelected(id);
  };

  /**
   * Document généré (fenêtre « Générer un document », ou directement par « Créer ce livrable », NOV-01) : sélectionné ; pour un
   * livrable, sa page ouvre l'éditeur et l'élément « Livrable » du même nom est créé ou retrouvé (FUN-N15, D-366).
   */
  const generated = (id: string, from: { title: string; key: string } | null) => {
    open(id);
    setDeliverable(from ? { step: 'generated', documentId: id, title: from.title, key: from.key } : null);
    setAttached(null);
    if (from) {
      void attachDeliverable(call as unknown as AttachCall, withBatch as unknown as Atomic<AttachCall>, { def: ctx.method.definition, projectId: ctx.project.id, documentId: id, title: from.title }).then((result) =>
        setAttached({ documentId: id, result }),
      );
    }
  };

  /** Relevé des fichiers modifiés dans l'éditeur : automatique au retour dans l'application, ou demandé (bouton). */
  const sync = useCallback(
    async (trigger: 'retour' | 'demande') => {
      if (!writable) return;
      await syncExternalChanges(ctx.project.id, trigger, toastRef.current);
    },
    [ctx.project.id, writable],
  );

  useEffect(() => {
    void sync('retour');
    const onFocus = () => void sync('retour');
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [sync]);

  // D-930 : fichiers et courriels déposés sur la page, rangés ici ou repris en tâche.
  const dropTarget: DropTarget | null =
    canAdd || (projectWritable(ctx.project) && taskTypes(ctx.method.definition, ctx.project).length > 0)
      ? {
          projectId: ctx.project.id,
          def: ctx.method.definition,
          project: ctx.project,
          items: ctx.items,
          cue: canAdd ? 'pour ranger dans les documents ou créer une tâche' : 'pour créer une tâche',
          here: canAdd ? { kind: 'document', types: typesWithTrait(ctx.method.definition, 'document'), folders, onAdded: (ids) => { if (ids.length === 1) afterLeaveGuards(() => open(ids[0]!)); } } : null,
          onOpenItem: ctx.openItem,
          onTaskCreated: (id) => publishCardCreated(ctx.project.id, id),
        }
      : null;

  // UXI-13 (D-902) : un seul bouton « Ajouter », dans l'en-tête ; la liste propose d'abord le chemin qui aboutit (NOV-01) : un livrable
  // tant qu'aucun modèle n'est prêt, « Générer un document » ensuite. Le bouton reste visible pendant l'écriture d'un document : la sortie est gardée.
  const generateEntry = { key: 'generate', label: 'Générer un document', onSelect: () => afterLeaveGuards(() => setGenerating(true)) };
  const deliverableEntry = { key: 'deliverable', label: MOTS.creerLivrable, onSelect: () => afterLeaveGuards(() => setDeliverable({ step: 'choose' })) };
  const addEntries = !canAdd
    ? [generateEntry]
    : [
        ...(noTemplate ? [deliverableEntry, generateEntry] : [generateEntry, deliverableEntry]),
        { key: 'page', label: 'Écrire une page', onSelect: () => afterLeaveGuards(() => setWriting(true)) },
        { key: 'file', label: 'Ajouter un document…', onSelect: () => afterLeaveGuards(() => setAdding(true)) },
      ];
  return (
    <DropZone className="documents" target={dropTarget}>
      <div className="documents-bar">
        <div className="documents-bar-tools">
          <input type="search" aria-label="Rechercher (titre, statut, texte)" placeholder="Rechercher (titre, statut, texte)" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={200} />
          {(list.data?.length ?? 0) > 1 && (
            <FormField label="Trier par" htmlFor="documents-sort">
              <select id="documents-sort" value={sort} onChange={(e) => setSort(e.target.value as DocumentSort)}>
                {DOCUMENT_SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </FormField>
          )}
          {(states.length > 1 || state || awaiting.size > 0) && (
            <FormField label="Statut" htmlFor="documents-state">
              <select id="documents-state" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">Tous</option>
                {states.map((x) => <option key={x} value={x}>{x}</option>)}
                {(awaiting.size > 0 || state === AWAITING) && <option value={AWAITING}>Visas attendus</option>}
              </select>
            </FormField>
          )}
          <label className="checkbox small">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les documents archivés
          </label>
        </div>
        <div className="documents-bar-create">
          {writable && (
            <PageActions>
              <MenuButton primary={!current} floating shortcut="new" label="Ajouter" ariaLabel={canAdd ? 'Ajouter : un document, une page ou un livrable' : 'Ajouter : un document généré'} testId="documents-add" entries={addEntries} />
            </PageActions>
          )}
          {writable && (
            <MenuButton
              bare
              floating
              label={<Sign kind="more" />}
              ariaLabel="Autres gestes sur les documents"
              testId="documents-menu"
              entries={[
                { key: 'folder', label: 'Nouveau dossier…', onSelect: () => setFolderDialog({ kind: 'create', parentId: null }) },
                { key: 'merge', label: 'Générer depuis une liste…', onSelect: () => setMerging(true) },
                {
                  key: 'sync',
                  label: <span title="Relit chaque fichier et enregistre comme nouvelles versions ceux modifiés dans l’éditeur du poste">Vérifier les fichiers modifiés</span>,
                  separatorBefore: true,
                  onSelect: () => void sync('demande'),
                },
              ]}
            />
          )}
        </div>
      </div>
      {/* D-517 : tant qu'aucun document n'est ouvert, la liste prend toute la largeur. */}
      <div className={current ? 'documents-layout' : 'documents-layout documents-layout-single'}>
        <nav className="documents-list" aria-label="Documents du projet">
          <ErrorBanner error={list.error ?? shelves.error ?? pending.error} />
          {list.loading && !list.data && <Spinner />}
          {!list.data ? null : !flat && shelves.data && shelves.data.folders.length > 0 ? (
            <DocumentsTree
              shelves={shelves.data}
              hits={hits}
              current={current}
              writable={writable}
              removeNote={teamRightNote(ctx.project, 'documents', 'delete')}
              renderRow={row}
              onDialog={setFolderDialog}
              {...(canAdd ? { onWrite: (id: string) => { setWriteIn(id); setWriting(true); } } : {})}
            />
          ) : hits.length === 0 && !flat && !current ? null /* L'état vide de la page le dit déjà. */ : hits.length === 0 ? (
            <p className="muted small">{query.trim() ? 'Aucun document ne correspond à la recherche.' : state === AWAITING ? (pending.failed ? 'Les visas n’ont pas pu être lus.' : 'Aucun visa n’est attendu.') : state ? `Aucun document au statut « ${state} ».` : 'Aucun document pour l’instant.'}</p>
          ) : (
            <ul className="documents-rows" aria-label={query.trim() ? 'Résultats de la recherche' : 'Documents'}>
              {hits.map((h) => (
                <li key={h.document.item.id}>{row(h)}</li>
              ))}
            </ul>
          )}
          <CommonDocuments projectId={ctx.project.id} query={query} />
        </nav>
        <section className="documents-detail" aria-label="Document sélectionné">
          {current ? (
            <>
              {deliverable?.step === 'generated' && deliverable.documentId === current && (
                <p className="banner banner-info small" role="status" data-deliverable-generated>
                  « {deliverable.title} » est généré et ouvert ci-dessous dans Project OS. Les passages « À rédiger : … » et « À compléter : … » vous attendent. Cliquez « Modifier dans Project OS » juste au-dessus du texte, remplissez-les, puis enregistrez une nouvelle version.
                </p>
              )}
              {deliverable?.step === 'generated' && deliverable.documentId === current && attached?.documentId === current && (() => {
                const doc = list.data?.find((h) => h.document.item.id === current)?.document.item;
                const text = attachSentence(attached.result, doneLabel(doc?.typeKey ?? ''));
                return text ? (
                  <p className={`banner ${attached.result.kind === 'failed' ? 'banner-warning' : 'banner-info'} small`} role="status" data-deliverable-item={attached.result.kind}>
                    {text}
                  </p>
                ) : null;
              })()}
              {deliverable?.step === 'generated' && deliverable.documentId === current && isHandover(deliverable.key) && (
                <p className="banner banner-info small" data-handover-hint>
                  {HANDOVER_HINT}
                </p>
              )}
              <DocumentView key={current} documentId={current} ctx={ctx} onOpenDocument={(id) => afterLeaveGuards(() => open(id))} openNative={fresh === current || (deliverable?.step === 'generated' && deliverable.documentId === current)} startInEdit={fresh === current} initialVersionId={current === requested?.documentId ? requested.versionId || undefined : undefined} />
            </>
          ) : (
            <>
              {hits.length > 0 ? (
                <p className="muted">Sélectionnez un document pour le lire, le modifier ou voir ses versions.</p>
              ) : (
                <EmptyState title={list.failed ? 'Sélectionnez un document' : 'Aucun document pour l’instant'}>{EMPTY_TEXT}</EmptyState>
              )}
              {writable && (
                <ExampleModelCard
                  ctx={ctx}
                  discreet={flat || hits.length > 0}
                  onReady={(templateId) => {
                    setGenerateWith(templateId);
                    setGenerating(true);
                  }}
                />
              )}
            </>
          )}
        </section>
      </div>
      {writing && (
        <NewPageDialog
          ctx={ctx}
          folders={folders}
          folderId={writeIn}
          onClose={() => {
            setWriting(false);
            setWriteIn(null);
          }}
          onDone={(id) => {
            setWriting(false);
            setWriteIn(null);
            setFresh(id);
            open(id);
          }}
        />
      )}
      {folderDialog && shelves.data && <FolderDialog projectId={ctx.project.id} shelves={shelves.data} state={folderDialog} onClose={() => setFolderDialog(null)} />}
      {adding && (
        <AddDocumentDialog
          ctx={ctx}
          onClose={() => setAdding(false)}
          onDone={(id) => {
            setAdding(false);
            open(id);
          }}
        />
      )}
      {deliverable?.step === 'choose' && (
        <CreateDeliverableDialog
          ctx={ctx}
          start={deliverable.start}
          onClose={() => setDeliverable(null)}
          onReady={(templateId, title, key) => {
            setDeliverable({ step: 'generate', title, key });
            setGenerateWith(templateId);
            setGenerating(true);
          }}
          onGenerated={(id, title, key) => generated(id, { title, key })}
        />
      )}
      {merging && (
        <MergeDialog
          ctx={ctx}
          onClose={() => setMerging(false)}
          onDone={(id) => {
            setMerging(false);
            open(id);
          }}
        />
      )}
      {generating && (
        <GenerateDialog
          ctx={ctx}
          templateId={generateWith}
          initialTitle={deliverable?.step === 'generate' ? deliverable.title : undefined}
          onClose={() => {
            setGenerating(false);
            setGenerateWith(null);
            setDeliverable(null);
          }}
          onPrepare={
            canAdd && !generateWith
              ? (start) => {
                  setGenerating(false);
                  setDeliverable({ step: 'choose', ...(start ? { start } : {}) });
                }
              : undefined
          }
          onDone={(id) => {
            setGenerating(false);
            setGenerateWith(null);
            generated(id, deliverable?.step === 'generate' ? deliverable : null);
          }}
        />
      )}
    </DropZone>
  );
}
