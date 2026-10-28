/**
 * Section « Méthodes » : catalogue des méthodes (fournies, de l'espace, importées), versions,
 * statut et nombre de projets ; consultation, création, édition, publication, packs.
 */
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { compareSemver } from '../../../core/domain/semver';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { NavigationContext } from '../../shell/navigation';
import { useExtensionOrigins } from '../projects/extension-origins';
import { CreateDialog, type CreateRequest } from './CreateDialogs';
import { CreateMethodWizard, type CreatedMethod } from './CreateMethodWizard';
import { DraftEditor } from './DraftEditor';
import { MethodViewer } from './MethodViewer';
import { ExportDialog, ImportDialog } from './PackDialogs';
import { LibraryDialog } from './LibraryDialog';
import { isLibraryKey } from '../../../core/studio/library';
import { isAllowed } from '../../components/permissions';
import { ABANDON_CATALOG_LABEL, abandonCatalogName, abandonConfirm } from './mots-methodes';
import { ORIGIN_LABELS, STATUS_LABELS, STATUS_TONES } from './labels';
import './studio.css';

type Screen = { kind: 'catalog' } | { kind: 'view'; key: string; version: string } | { kind: 'edit'; key: string; version: string };

const ORIGIN_ORDER = { builtin: 0, user: 1, imported: 2 } as const;

function VersionPage({ methodKey, version, methods, onBack, onCreate, onExport }: {
  methodKey: string;
  version: string;
  methods: MethodVersionSummary[];
  onBack: () => void;
  onCreate: (r: CreateRequest) => void;
  onExport: (m: MethodVersionSummary) => void;
}) {
  const toast = useToast();
  const record = useQuery(() => call('methods.get', { key: methodKey, version }), [methodKey, version], (n) => n.some((x) => x.entityKind === 'method' || x.entityKind === 'project'));
  const summary = methods.find((m) => m.key === methodKey && m.version === version);
  const [deprecating, setDeprecating] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const reinstate = async () => {
    setError(null);
    try {
      await call('methods.reinstate', { key: methodKey, version });
      toast.success(`Version ${version} remise en service`);
    } catch (e) {
      setError(toApiError(e));
    }
  };
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>
            {record.data?.name ?? methodKey} <span className="muted">v{version}</span>
          </h1>
        </div>
        <div className="create-group">
          <Button onClick={onBack}>Retour au catalogue</Button>
          {summary && (
            <>
              <Button onClick={() => onCreate({ kind: 'copy', from: summary })}>Copier</Button>
              {summary.origin !== 'builtin' && !isLibraryKey(summary.key) && <Button onClick={() => onCreate({ kind: 'version', from: summary })}>Nouvelle version</Button>}
              {summary.status !== 'draft' && <Button onClick={() => onExport(summary)}>Exporter…</Button>}
              {summary.status === 'published' && <Button onClick={() => setDeprecating(true)}>Déprécier…</Button>}
              {summary.status === 'deprecated' && <Button onClick={() => void reinstate()}>Remettre en service</Button>}
            </>
          )}
        </div>
      </header>
      <ErrorBanner error={record.error ?? error} />
      {record.loading && !record.data && <Spinner />}
      {record.data && <MethodViewer record={record.data} />}
      {deprecating && summary && <DeprecateDialog summary={summary} onClose={() => setDeprecating(false)} />}
    </div>
  );
}

function DeprecateDialog({ summary, onClose }: { summary: MethodVersionSummary; onClose: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('methods.deprecate', { key: summary.key, version: summary.version, reason: reason.trim() });
      toast.success(`Version ${summary.version} dépréciée`);
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Déprécier « ${summary.name} » v${summary.version}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !reason.trim()} onClick={() => void submit()}>
            Déprécier la version
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>
        La version ne sera plus proposée pour les nouveaux projets ni comme cible de migration. Sa définition reste
        inchangée ; {summary.projectCount === 0 ? 'aucun projet ne l’utilise' : `les ${summary.projectCount} projet(s) qui l’utilisent continuent de fonctionner`}.
        Vous pourrez la remettre en service.
      </p>
      <FormField label="Motif de la dépréciation" htmlFor="deprecation-reason" required hint="Enregistré avec votre nom et la date dans le journal.">
        <textarea id="deprecation-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Modal>
  );
}

export function StudioPage() {
  const toast = useToast();
  const methods = useQuery(() => call('methods.list', { includeDrafts: true }), [], (n) => n.some((x) => x.entityKind === 'method' || x.entityKind === 'project'));
  const origins = useExtensionOrigins();
  const [screen, setScreen] = useState<Screen>({ kind: 'catalog' });
  const [create, setCreate] = useState<CreateRequest | null>(null);
  const [exporting, setExporting] = useState<MethodVersionSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [library, setLibrary] = useState(false);
  const [wizard, setWizard] = useState(false);
  // « Créer ma méthode » écrit un brouillon : le bouton n'est offert qu'à qui en a le droit (lecture sans trace, aucun refus
  // inscrit), relue à chaque changement de compte ou de rôle.
  const canCreate = useQuery(() => isAllowed('methods.createDraft'), [], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
  const canAbandon = useQuery(() => isAllowed('methods.deleteDraft'), [], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
  // Ajouter une méthode prête à l'emploi = importer une méthode (administration) ; lecture du droit sans trace.
  const [canAddLibrary, setCanAddLibrary] = useState(false);
  useEffect(() => {
    let live = true;
    isAllowed('methods.importDefinition').then(
      (ok) => live && setCanAddLibrary(ok),
      () => live && setCanAddLibrary(false),
    );
    return () => {
      live = false;
    };
  }, [methods.data]);

  // R12, U-11 : nouveau clic sur « Méthodes » → retour au catalogue. Le cadre de l'espace a déjà consulté la garde de
  // sortie de l'éditeur (seul point de décision : la confirmation de `DraftEditor`) ; un refus ne change pas le compteur.
  // La valeur lue au montage est ignorée : le compteur est commun à l'espace et jamais remis à zéro (MC71-UA-3).
  const reselected = useContext(NavigationContext)?.reselected;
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
    toast.success(`Votre méthode « ${m.name} » est prête, en brouillon : essayez-la, puis publiez-la quand elle vous convient.`);
    setScreen({ kind: 'edit', key: m.key, version: m.version });
  };

  const deleteDraft = async (m: MethodVersionSummary) => {
    if (!window.confirm(abandonConfirm(m.name, m.version))) return;
    try {
      await call('methods.deleteDraft', { key: m.key, version: m.version });
      toast.success('Brouillon abandonné');
    } catch (e) {
      toast.error('Abandon impossible', [(e as Error).message]);
    }
  };

  const dialogs = (
    <>
      {wizard && <CreateMethodWizard onClose={() => setWizard(false)} onCreated={openWizardResult} />}
      {create && <CreateDialog request={create} methods={methods.data ?? []} onClose={() => setCreate(null)} onCreated={openCreated} />}
      {exporting && <ExportDialog method={exporting} onClose={() => setExporting(null)} />}
      {library && (
        <LibraryDialog
          methods={methods.data ?? []}
          canAdd={canAddLibrary}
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
          onBack={() => setScreen({ kind: 'catalog' })}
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
          onBack={() => setScreen({ kind: 'catalog' })}
          onCreate={setCreate}
          onExport={setExporting}
        />
        {dialogs}
      </>
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Méthodes</h1>
          <p className="muted">
            Les méthodes définissent types d’éléments, champs, workflows, vues et phases. Une version publiée ne change plus : chaque projet garde la sienne.
          </p>
          <p className="muted">
            Trois façons de commencer : « Créer ma méthode » (quelques questions, pour obtenir un brouillon), « Copier » une méthode existante, ou « Nouvelle méthode » (une
            méthode vide, à remplir dans les réglages détaillés).
          </p>
        </div>
        <div className="create-group">
          <Button onClick={() => setLibrary(true)}>Méthodes prêtes à l’emploi…</Button>
          <Button onClick={() => setImporting(true)}>Importer un pack…</Button>
          {canCreate && (
            <Button variant="primary" onClick={() => setWizard(true)}>
              Créer ma méthode
            </Button>
          )}
          <Button onClick={() => setCreate({ kind: 'blank' })}>Nouvelle méthode</Button>
        </div>
      </header>
      <ErrorBanner error={methods.error} />
      {methods.loading && !methods.data && <Spinner />}
      {methods.data && methods.data.length === 0 && <EmptyState title="Aucune méthode" />}
      {groups.length > 0 && (
        <div className="table-wrap">
          <table className="table studio-catalog">
            <caption className="sr-only">Catalogue des méthodes et de leurs versions</caption>
            <thead>
              <tr>
                <th scope="col">Méthode</th>
                <th scope="col">Version</th>
                <th scope="col">Statut</th>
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
                    <tr key={`${m.key}@${m.version}`} data-method={`${m.key}@${m.version}`} className={i > 0 ? 'studio-older' : ''}>
                      <td>
                        {i === 0 ? (
                          <>
                            <strong>{m.name}</strong>
                            <div className="muted small">
                              <code className="studio-key">{m.key}</code>
                            </div>
                          </>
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
                            <Button size="sm" variant="primary" aria-label={`Modifier ${label}`} onClick={() => setScreen({ kind: 'edit', key: m.key, version: m.version })}>
                              Modifier
                            </Button>
                            {canAbandon && (
                              <Button size="sm" variant="danger" aria-label={abandonCatalogName(m.name, m.version)} onClick={() => void deleteDraft(m)}>
                                {ABANDON_CATALOG_LABEL}
                              </Button>
                            )}
                          </>
                        ) : (
                          <>
                            <Button size="sm" aria-label={`Consulter ${label}`} onClick={() => setScreen({ kind: 'view', key: m.key, version: m.version })}>
                              Consulter
                            </Button>
                            <Button size="sm" aria-label={`Copier ${label}`} onClick={() => setCreate({ kind: 'copy', from: m })}>
                              Copier
                            </Button>
                            {m.origin !== 'builtin' && !isLibraryKey(m.key) && i === 0 && (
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
      {dialogs}
    </div>
  );
}
