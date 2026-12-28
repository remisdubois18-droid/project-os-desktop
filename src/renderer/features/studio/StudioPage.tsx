/**
 * Section « Méthodes » : galerie des méthodes en cartes (SM-12 : quatre chemins de création, rubriques, actions par version),
 * tableau de toutes les versions rangé sous « Plus d’options » (D-133), page d'une version avec sa liste « Versions » ;
 * consultation, création, édition, publication, fichiers de méthode.
 */
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ArchivedDraft, MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { compareSemver } from '../../../core/domain/semver';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, formatDateTime, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { useExtensionOrigins } from '../projects/extension-origins';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const NewProjectWizard = lazyScreen(() => import('../projects/NewProjectWizard'), 'NewProjectWizard');
import { CreateDialog, prepareForSigning, type CreateRequest } from './CreateDialogs';
import { useHasAssistant } from '../../components/ai-propose/use-proposal';
import { ProposeMethodDialog } from './ProposeMethodDialog';
import { CreateMethodWizard, type CreatedMethod } from './CreateMethodWizard';
import { DraftEditor } from './DraftEditor';
import { MethodMapReading } from './MethodMap';
import { MethodOverview, MethodViewer } from './MethodViewer';
import { ExportDialog, ImportDialog } from './PackDialogs';
import { LibraryDialog } from './LibraryDialog';
import { ElementPacksPage } from './ElementPacksPage';
import { isLibraryKey, libraryEntry } from '../../../core/studio/library';
import { buildGallery, GALLERY, versionRows, type CardAction, type GalleryCard, type PathId, type VersionRow } from '../../../core/studio/gallery';
import { cardToken, MethodGallery, useCardContents } from './MethodGallery';
import { ChangesAgainstPrevious } from './ChangesView';
import { MethodVersions } from './MethodVersions';
import { MethodProjects } from './MethodProjects';
import { PublishedDeliverables } from './DeliverableTemplate';
import { FromProjectDialog } from './FromProjectDialog';
import { ScreenExportDialog } from '../../components/print/ScreenExportDialog';
import { ArchivedDraftsSection, ArchiveVersionDialog } from './ArchiveDialogs';
import { ABANDON_CATALOG_LABEL, abandonCatalogName, abandonConfirm } from './mots-methodes';
import { ORIGIN_LABELS, STATUS_LABELS, STATUS_TONES } from './labels';
import './studio.css';
import './studio-etroit.css';
import './studio-editeur.css';
import './studio-champs.css';
import './studio-lecture.css';
import { askConfirm } from '../../components/confirm-dialog';
import { afterLeaveGuards } from '../../components/leave-guard';
import { lazyScreen } from '../../components/lazy-screen';

type Screen = { kind: 'catalog' } | { kind: 'packs' } | { kind: 'view'; key: string; version: string } | { kind: 'edit'; key: string; version: string; tryOnOpen?: boolean };

/** Version d'un repère de route (`methodAnchor`) : brouillon à écrire, ou version à lire. */
function draftOfAnchor(asked: string | null): Screen | null {
  const reading = asked?.startsWith('voir:');
  const anchor = reading ? asked!.slice('voir:'.length) : asked;
  const cut = anchor?.lastIndexOf('@') ?? -1;
  return anchor && cut > 0 ? { kind: reading ? 'view' : 'edit', key: anchor.slice(0, cut), version: anchor.slice(cut + 1) } : null;
}

const ORIGIN_ORDER = { builtin: 0, user: 1, imported: 2 } as const;

/**
 * Page de lecture d'une version (audit du 21/12/2026, DSA-20 et NOV-14) : le titre, le résumé de la version, puis ses actions,
 * puis les blocs repliés (« Versions (N) », parties de la méthode, « Détails techniques »).
 *
 * Un seul bouton principal : « Utiliser pour un projet », offert comme le « Utiliser » de la galerie, c'est-à-dire sur une
 * version publiée ; il ouvre la création d'un projet avec cette méthode et cette version déjà choisies (E13). Sinon (version
 * archivée ou brouillon), aucun bouton principal : les autres gestes restent secondaires.
 */
function VersionPage({ methodKey, version, methods, archivedDrafts, onBack, onOpen, onCreate, onExport, onUse }: {
  methodKey: string;
  version: string;
  methods: MethodVersionSummary[];
  archivedDrafts: ArchivedDraft[];
  onBack: () => void;
  /** Ouvre une autre version de la méthode, ou son brouillon, depuis la liste « Versions ». */
  onOpen: (screen: Screen) => void;
  onCreate: (r: CreateRequest) => void;
  onExport: (m: MethodVersionSummary) => void;
  /** « Utiliser pour un projet » : ouvre la création d'un projet avec cette version déjà choisie. */
  onUse: (m: { key: string; version: string }) => void;
}) {
  const toast = useToast();
  const record = useQuery(() => call('methods.get', { key: methodKey, version }), [methodKey, version], (n) => n.some((x) => x.entityKind === 'method' || x.entityKind === 'project'));
  const summary = methods.find((m) => m.key === methodKey && m.version === version);
  const [archiving, setArchiving] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  /** Restaure la version affichée (bouton d'en-tête) ou une autre version archivée de la méthode (liste « Versions »). */
  const restore = async (target = version) => {
    setError(null);
    try {
      await call('methods.reinstate', { key: methodKey, version: target });
      toast.success(`Version ${target} restaurée`);
    } catch (e) {
      setError(toApiError(e));
    }
  };
  const ofKey = methods.filter((m) => m.key === methodKey);
  const current = maxVersion(ofKey.filter((m) => m.status === 'published'));
  const draft = maxVersion(ofKey.filter((m) => m.status === 'draft'));
  // Une seule phrase d'ARB-R-08 par page : quand l'en-tête la porte, la liste « Versions » cite la sienne.
  const headerNote = summary?.status === 'deprecated';
  const rows = versionRows({ methods, key: methodKey, shown: version, formatDate: (iso) => `le ${formatDateTime(iso)}` });
  const onRow = (row: VersionRow, action: CardAction) => {
    if (action.kind === 'restore') void restore(row.version);
    else onOpen({ kind: action.kind === 'openDraft' ? 'edit' : 'view', key: methodKey, version: row.version });
  };
  // Bouton principal : la règle du « Utiliser » de la galerie (version publiée).
  const canUse = summary?.status === 'published';
  return (
    <div className="page studio-lecture">
      <header className="page-header">
        <div>
          <h1>
            {record.data?.name ?? methodKey} <span className="muted">v{version}</span>
          </h1>
          {(current || draft) && (
            <p className="muted" data-method-versions>
              {current ? `Version actuelle ${current}` : 'Aucune version publiée'}
              {draft ? ` · Brouillon ${draft}` : ''}
            </p>
          )}
        </div>
        <Button onClick={onBack}>Retour aux méthodes</Button>
      </header>
      {record.data && <MethodOverview record={record.data} />}
      {summary && (
        <div className="create-group studio-lecture-actions" data-version-actions>
          {canUse && (
            <Button variant="primary" onClick={() => onUse({ key: summary.key, version: summary.version })}>
              Utiliser pour un projet
            </Button>
          )}
          <Button onClick={() => onCreate({ kind: 'copy', from: summary })}>Copier</Button>
          {summary.origin !== 'builtin' && !isLibraryKey(summary.key) && <Button onClick={() => onCreate({ kind: 'version', from: summary })}>Nouvelle version</Button>}
          {summary.status !== 'draft' && <Button onClick={() => onExport(summary)}>Exporter…</Button>}
          <Button onClick={() => setSheet(true)}>Fiche à imprimer…</Button>
          {summary.status === 'published' && (
            <Button aria-label={`Archiver la version ${version} de « ${summary.name} »`} onClick={() => setArchiving(true)}>
              {`Archiver la version ${version}…`}
            </Button>
          )}
          {summary.status === 'deprecated' && (
            <Button aria-label={`Restaurer la version ${version} de « ${summary.name} »`} aria-describedby={`restore-version-note-${summary.key}-${version}`} onClick={() => void restore()}>
              Restaurer
            </Button>
          )}
        </div>
      )}
      {summary && (summary.origin === 'builtin' || isLibraryKey(summary.key)) && (
        <p className="muted small" data-method-provided>Cette méthode est fournie avec Project OS : elle ne se modifie pas. « Copier » en fait une méthode à vous, que vous pourrez changer.</p>
      )}
      {summary?.status === 'deprecated' && <p className="muted small" id={`restore-version-note-${summary.key}-${version}`}>La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.</p>}
      <ErrorBanner error={record.error ?? error} />
      <MethodVersions rows={rows} headerNoteId={headerNote && summary ? `restore-version-note-${summary.key}-${version}` : null} onAction={onRow} />
      {record.data && record.data.definition.phases.length > 0 && (
        <section aria-labelledby="sv-schema">
          <h2 id="sv-schema">Schéma de la méthode</h2>
          <MethodMapReading def={record.data.definition} />
        </section>
      )}
      {record.data && summary?.status === 'published' && (record.data.definition.deliverables ?? []).length > 0 && <PublishedDeliverables def={record.data.definition} />}
      {summary && <MethodProjects methodKey={methodKey} methodName={summary.name} methods={methods} />}
      {record.data && <ChangesAgainstPrevious methodKey={methodKey} version={version} definition={record.data.definition} versions={ofKey} level={2} />}
      {record.loading && !record.data && <Spinner />}
      {record.data && <MethodViewer record={record.data} />}
      <ArchivedDraftsSection drafts={archivedDrafts.filter((d) => d.key === methodKey)} methods={methods} />
      {archiving && summary && <ArchiveVersionDialog summary={summary} onClose={() => setArchiving(false)} />}
      {sheet && summary && (
        <ScreenExportDialog
          testId="method"
          title="Fiche de la méthode"
          intro="Étapes, documents et réunions attendus, règles, statuts, champs et vues : tout le contenu de cette version, à lire sans Project OS."
          fileStem={`Méthode ${summary.name} ${summary.version}`}
          onExport={(format, target) => call('documents.exportMethod', { key: summary.key, version: summary.version, format, targetPath: target.path, overwrite: target.replaceConfirmed })}
          onClose={() => setSheet(false)}
        />
      )}
    </div>
  );
}

const maxVersion = (list: MethodVersionSummary[]): string | null => (list.length ? list.map((m) => m.version).sort(compareSemver).pop()! : null);

export function StudioPage() {
  const toast = useToast();
  const methods = useQuery(() => call('methods.list', { includeDrafts: true }), [], (n) => n.some((x) => x.entityKind === 'method' || x.entityKind === 'project'));
  const origins = useExtensionOrigins();
  const navigation = useContext(NavigationContext);
  // V-13 : brouillon demandé par la route (« Ouvrir la page » d'une saisie retrouvée), à l'arrivée ou quand la rubrique est déjà ouverte.
  const route = navigation?.route;
  const asked = useMemo(() => (route ? draftOfAnchor(sectionAnchorOf(route, 'studio')) : null), [route]);
  const [screen, setScreen] = useState<Screen>(asked ?? { kind: 'catalog' });
  const seenRoute = useRef(route);
  useEffect(() => {
    if (route === seenRoute.current) return;
    seenRoute.current = route;
    if (asked) afterLeaveGuards(() => setScreen(asked));
  }, [route, asked]);
  const [create, setCreate] = useState<CreateRequest | null>(null);
  const [exporting, setExporting] = useState<MethodVersionSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [library, setLibrary] = useState(false);
  const [wizard, setWizard] = useState(false);
  /** Méthode décrite, proposée par l'IA (D-721) ; sans service branché, ce chemin ne paraît pas. */
  const [describing, setDescribing] = useState(false);
  const canDescribe = useHasAssistant();
  const [fromProject, setFromProject] = useState(false);
  const [archiving, setArchiving] = useState<MethodVersionSummary | null>(null);
  /** « Utiliser » d'une carte : la création d'un projet s'ouvre avec cette méthode et cette version déjà choisies (E13). */
  const [using, setUsing] = useState<{ key: string; version: string } | null>(null);
  const contents = useCardContents(methods.data);
  const [query, setQuery] = useState('');
  const archived = useQuery(() => call('methods.archivedDrafts', {}), [], (n) => n.some((x) => x.entityKind === 'method'));
  const archivedDrafts = archived.data ?? [];

  // Retour du focus (§31, §32) : au retour sur la galerie, le focus revient au bouton d'où l'on est parti s'il existe encore et
  // se voit, sinon au titre. `wait` : le bouton visé n'existe qu'après le rechargement de la liste (carte ajoutée, restaurée).
  const titleRef = useRef<HTMLHeadingElement>(null);
  const lastTrigger = useRef<string | null>(null);
  const pendingFocus = useRef<{ token: string | null; wait: boolean } | null>(null);
  const remember = () => {
    const el = document.activeElement;
    lastTrigger.current = el instanceof HTMLElement ? (el.dataset.galleryFocus ?? null) : null;
  };
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending || screen.kind !== 'catalog' || !methods.data) return;
    const target = pending.token ? document.querySelector<HTMLElement>(`[data-gallery-focus="${pending.token}"]`) : null;
    if (target && target.offsetParent !== null) {
      pendingFocus.current = null;
      target.focus();
    } else if (!pending.wait) {
      pendingFocus.current = null;
      titleRef.current?.focus();
    }
  });
  /** Depuis le tableau « Toutes les versions » : aucun bouton de la galerie à retrouver, le retour pose le focus sur le titre. */
  const openFromTable = (target: Screen) => {
    lastTrigger.current = null;
    setScreen(target);
  };
  const backToGallery = () => {
    pendingFocus.current = { token: lastTrigger.current, wait: false };
    setScreen({ kind: 'catalog' });
  };

  // R12, U-11 : nouveau clic sur « Méthodes » → retour au catalogue. Le cadre de l'espace a déjà consulté la garde de
  // sortie de l'éditeur (seul point de décision : la confirmation de `DraftEditor`) ; un refus ne change pas le compteur.
  // La valeur lue au montage est ignorée : le compteur est commun à l'espace et jamais remis à zéro (MC71-UA-3).
  const reselected = navigation?.reselected;
  const seenReselected = useRef(reselected);
  useEffect(() => {
    if (reselected === seenReselected.current) return;
    seenReselected.current = reselected;
    setScreen((s) => (s.kind === 'catalog' ? s : { kind: 'catalog' }));
  }, [reselected]);

  const groups = useMemo(() => {
    const byKey = new Map<string, MethodVersionSummary[]>();
    for (const m of methods.data ?? []) byKey.set(m.key, [...(byKey.get(m.key) ?? []), m]);
    return [...byKey.values()]
      .map((versions) => versions.sort((a, b) => compareSemver(b.version, a.version)))
      .sort((a, b) => ORIGIN_ORDER[a[0]!.origin] - ORIGIN_ORDER[b[0]!.origin] || a[0]!.name.localeCompare(b[0]!.name, 'fr'));
  }, [methods.data]);

  const openCreated = (r: MethodVersionRecord) => {
    setCreate(null);
    toast.success(`Brouillon créé : ${r.name} v${r.version}`);
    setScreen({ kind: 'edit', key: r.key, version: r.version });
  };

  const openWizardResult = (m: CreatedMethod) => {
    setWizard(false);
    setDescribing(false);
    toast.success(`Brouillon créé : rien n’est publié. Essayez votre méthode « ${m.name} », puis publiez-la quand elle vous convient.`);
    // « Créer et essayer ma méthode » : l'essai s'ouvre dès l'ouverture du brouillon (SM-29, Demande D1 de SM-25).
    setScreen({ kind: 'edit', key: m.key, version: m.version, ...(m.tryNow === true ? { tryOnOpen: true } : {}) });
  };

  /** Archive un brouillon depuis le catalogue : l'empreinte est relue juste avant, rien n'est effacé. */
  const archiveDraft = async (m: MethodVersionSummary) => {
    if (!(await askConfirm({ title: 'Archiver ce brouillon ?', message: abandonConfirm(m.name, m.version), confirmLabel: 'Archiver le brouillon', cancelLabel: 'Garder le brouillon' }))) return;
    try {
      const fresh = await call('methods.get', { key: m.key, version: m.version });
      await call('methods.archiveDraft', { key: m.key, version: m.version, checksum: fresh.checksum, ...(fresh.methodUid ? { methodUid: fresh.methodUid } : {}) });
      toast.success('Brouillon archivé');
    } catch (e) {
      toast.error('Archivage impossible', [(e as Error).message]);
    }
  };

  const onPath = (id: PathId) => {
    remember();
    if (id === 'adapt') setCreate({ kind: 'copy' });
    else if (id === 'project') setFromProject(true);
    else if (id === 'assistant') setWizard(true);
    else if (id === 'describe') setDescribing(true);
    else if (id === 'import') setImporting(true);
    else setCreate({ kind: 'blank' });
  };

  /** Écriture d'une carte ; `focus` : bouton de la carte à retrouver après le rechargement. */
  const busyCard = useRef(false);
  const writeFromCard = async (card: GalleryCard, failure: string, focus: string, write: () => Promise<string>) => {
    if (busyCard.current) return;
    busyCard.current = true;
    try {
      toast.success(await write());
      pendingFocus.current = { token: `${focus}:${cardToken(card.key)}`, wait: true };
    } catch (e) {
      toast.error(failure, [(e as Error).message]);
    } finally {
      busyCard.current = false;
    }
  };

  const onCardAction = (card: GalleryCard, action: CardAction) => {
    remember();
    const summary = (methods.data ?? []).find((m) => m.key === card.key && m.version === card.version);
    switch (action.kind) {
      case 'use':
        setUsing({ key: card.key, version: card.version });
        break;
      case 'open':
        setScreen({ kind: 'view', key: card.key, version: card.version });
        break;
      case 'openDraft':
        // STU-10 : « Reprendre le brouillon x.y.z » d'une méthode publiée vise la version du brouillon, pas celle de la carte.
        setScreen({ kind: 'edit', key: card.key, version: action.version ?? card.version });
        break;
      case 'copy':
        if (summary) setCreate({ kind: 'copy', from: summary });
        break;
      case 'newVersion':
        if (summary) setCreate({ kind: 'version', from: summary });
        break;
      case 'export':
        if (summary) setExporting(summary);
        break;
      case 'archive':
        if (summary) setArchiving(summary);
        break;
      case 'restore':
        void writeFromCard(card, 'Restauration impossible', 'open', async () => {
          await call('methods.reinstate', { key: card.key, version: card.version });
          return `Version ${card.version} restaurée`;
        });
        break;
      case 'add': {
        // Méthode de référence : même ajout que la fenêtre « Méthodes prêtes à l’emploi » (`methods.importDefinition`), même message.
        const entry = libraryEntry(card.key, card.version);
        if (!entry) break;
        void writeFromCard(card, 'Ajout impossible', 'open', async () => {
          const r = await call('methods.importDefinition', { definition: entry.definition });
          return r.created ? `Méthode ajoutée : ${r.record.name}` : 'Méthode déjà présente : rien n’a été modifié.';
        });
        break;
      }
    }
  };

  const dialogs = (
    <>
      {using && (
        <NewProjectWizard
          initialMethod={using}
          onClose={() => {
            setUsing(null);
            // La fenêtre pose elle-même le focus dans son premier champ : le retour au bouton « Utiliser » se fait ici.
            pendingFocus.current = { token: lastTrigger.current, wait: false };
          }}
          onCreated={(id) => {
            setUsing(null);
            navigation?.navigate({ kind: 'project', projectId: id });
          }}
        />
      )}
      {archiving && (
        <ArchiveVersionDialog
          summary={archiving}
          onClose={() => {
            setArchiving(null);
            // La carte archivée peut passer dans « Archivées », repliée : le focus revient à « Plus » s'il est encore là, sinon au titre.
            pendingFocus.current = { token: lastTrigger.current, wait: false };
          }}
        />
      )}
      {describing && <ProposeMethodDialog onClose={() => setDescribing(false)} onCreated={openWizardResult} />}
      {wizard && <CreateMethodWizard onClose={() => setWizard(false)} onCreated={openWizardResult} />}
      {fromProject && <FromProjectDialog methods={methods.data ?? []} archivedKeys={archivedDrafts.map((d) => d.key)} onClose={() => setFromProject(false)} onCreated={(r) => { setFromProject(false); openCreated(r); }} />}
      {create && <CreateDialog request={create} methods={methods.data ?? []} archivedKeys={archivedDrafts.map((d) => d.key)} onClose={() => setCreate(null)} onCreated={openCreated} />}
      {exporting && (
        <ExportDialog
          method={exporting}
          onClose={() => setExporting(null)}
          onPrepare={() => {
            setExporting(null);
            setCreate(prepareForSigning(exporting));
          }}
        />
      )}
      {library && (
        <LibraryDialog
          methods={methods.data ?? []}
          onClose={() => setLibrary(false)}
          onAdded={(r) => {
            setLibrary(false);
            setScreen({ kind: 'view', key: r.key, version: r.version });
          }}
        />
      )}
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onImported={(r) => {
            setImporting(false);
            setScreen({ kind: 'view', key: r.key, version: r.version });
          }}
        />
      )}
    </>
  );

  if (screen.kind === 'edit') {
    return (
      <>
        <DraftEditor
          key={`${screen.key}@${screen.version}`}
          methodKey={screen.key}
          version={screen.version}
          {...(screen.tryOnOpen ? { tryOnOpen: true } : {})}
          onBack={backToGallery}
          onPublished={(r) => setScreen({ kind: 'view', key: r.key, version: r.version })}
        />
        {dialogs}
      </>
    );
  }
  if (screen.kind === 'view') {
    return (
      <>
        <VersionPage
          methodKey={screen.key}
          version={screen.version}
          methods={methods.data ?? []}
          archivedDrafts={archivedDrafts}
          onBack={backToGallery}
          onOpen={setScreen}
          onCreate={setCreate}
          onExport={setExporting}
          onUse={setUsing}
        />
        {dialogs}
      </>
    );
  }

  if (screen.kind === 'packs') {
    return (
      <>
        <ElementPacksPage onBack={backToGallery} />
        {dialogs}
      </>
    );
  }

  const gallery = buildGallery({ methods: methods.data ?? [], contents, extensionOrigin: origins.method });

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 ref={titleRef} tabIndex={-1}>
            Méthodes
          </h1>
          <p className="muted">{GALLERY.lead}</p>
        </div>
      </header>
      <ErrorBanner error={methods.error ?? archived.error} />
      {methods.loading && !methods.data && <Spinner />}
      {methods.data && (
        <MethodGallery
          gallery={gallery}
          contents={contents}
          query={query}
          onQuery={setQuery}
          onPath={onPath}
          canDescribe={canDescribe}
          onAction={onCardAction}
          onLibrary={() => {
            remember();
            setLibrary(true);
          }}
          archivedDrafts={<ArchivedDraftsSection drafts={archivedDrafts} methods={methods.data ?? []} showName />}
          otherActions={
            // Audit US-020 : les packs d'éléments sont ici, plus dans le menu (un seul lieu pour les packs) ; S4 (D-448) : geste rare, replié.
            <Button
              data-gallery-focus="packs"
              onClick={() => {
                remember();
                setScreen({ kind: 'packs' });
              }}
            >
              Éléments réutilisables
            </Button>
          }
        >
          {methods.data.length === 0 && <EmptyState title="Aucune méthode" />}
      {groups.length > 0 && (
        <div className="table-wrap">
          <table className="table studio-catalog">
            <caption className="sr-only">Toutes les versions des méthodes</caption>
            <thead>
              <tr>
                <th scope="col">Méthode</th>
                <th scope="col">Version</th>
                <th scope="col">État</th>
                <th scope="col">Origine</th>
                <th scope="col">Projets</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {groups.flatMap((versions) =>
                versions.map((m, i) => {
                  const label = `« ${m.name} » v${m.version}`;
                  return (
                    <tr key={`${m.key}@${m.version}`} data-method={`${m.key}@${m.version}`}>
                      <td>
                        {i === 0 ? (
                          <strong title={`Nom court : ${m.key}`}>{m.name}</strong>
                        ) : (
                          <span className="sr-only">{m.name}</span>
                        )}
                      </td>
                      <td>{m.version}</td>
                      <td>
                        <Badge tone={STATUS_TONES[m.status]}>{STATUS_LABELS[m.status]}</Badge>
                      </td>
                      <td>
                        {isLibraryKey(m.key) && m.origin === 'imported' ? <span data-origin="pret">Prête à l’emploi</span> : ORIGIN_LABELS[m.origin]}
                        {origins.method(m.key, m.version) && <div className="muted small" data-origin="extension">{origins.method(m.key, m.version)}</div>}
                      </td>
                      <td>{m.projectCount}</td>
                      <td className="studio-actions">
                        {m.status === 'draft' ? (
                          <>
                            <Button size="sm" variant="primary" aria-label={`Modifier ${label}`} onClick={() => openFromTable({ kind: 'edit', key: m.key, version: m.version })}>
                              Modifier
                            </Button>
                            <Button size="sm" variant="danger" aria-label={abandonCatalogName(m.name, m.version)} onClick={() => void archiveDraft(m)}>
                              {ABANDON_CATALOG_LABEL}
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="sm" aria-label={`Consulter ${label}`} onClick={() => openFromTable({ kind: 'view', key: m.key, version: m.version })}>
                              Consulter
                            </Button>
                            <Button size="sm" aria-label={`Copier ${label}`} onClick={() => setCreate({ kind: 'copy', from: m })}>
                              Copier
                            </Button>
                            {m.origin !== 'builtin' && !isLibraryKey(m.key) && (
                              <Button size="sm" aria-label={`Nouvelle version de ${label}`} onClick={() => setCreate({ kind: 'version', from: m })}>
                                Nouvelle version
                              </Button>
                            )}
                            <Button size="sm" aria-label={`Exporter ${label}`} onClick={() => setExporting(m)}>
                              Exporter
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </div>
      )}
        </MethodGallery>
      )}
      {dialogs}
    </div>
  );
}
