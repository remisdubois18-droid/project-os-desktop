/**
 * Section « Méthodes » : catalogue des méthodes (fournies, de l'espace, importées), versions,
 * statut et nombre de projets ; consultation, création, édition, publication, packs.
 */
import { useMemo, useState } from 'react';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { compareSemver } from '../../../core/domain/semver';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { CreateDialog, type CreateRequest } from './CreateDialogs';
import { DraftEditor } from './DraftEditor';
import { MethodViewer } from './MethodViewer';
import { ExportDialog, ImportDialog } from './PackDialogs';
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
  const record = useQuery(() => call('methods.get', { key: methodKey, version }), [methodKey, version], (n) => n.some((x) => x.entityKind === 'method' || x.entityKind === 'project'));
  const summary = methods.find((m) => m.key === methodKey && m.version === version);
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
              {summary.origin !== 'builtin' && <Button onClick={() => onCreate({ kind: 'version', from: summary })}>Nouvelle version</Button>}
              {summary.status !== 'draft' && <Button onClick={() => onExport(summary)}>Exporter…</Button>}
            </>
          )}
        </div>
      </header>
      <ErrorBanner error={record.error} />
      {record.loading && !record.data && <Spinner />}
      {record.data && <MethodViewer record={record.data} />}
    </div>
  );
}

export function StudioPage() {
  const toast = useToast();
  const methods = useQuery(() => call('methods.list', { includeDrafts: true }), [], (n) => n.some((x) => x.entityKind === 'method' || x.entityKind === 'project'));
  const [screen, setScreen] = useState<Screen>({ kind: 'catalog' });
  const [create, setCreate] = useState<CreateRequest | null>(null);
  const [exporting, setExporting] = useState<MethodVersionSummary | null>(null);
  const [importing, setImporting] = useState(false);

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

  const deleteDraft = async (m: MethodVersionSummary) => {
    if (!window.confirm(`Supprimer le brouillon « ${m.name} » v${m.version} ? Cette action est définitive.`)) return;
    try {
      await call('methods.deleteDraft', { key: m.key, version: m.version });
      toast.success('Brouillon supprimé');
    } catch (e) {
      toast.error('Suppression impossible', [(e as Error).message]);
    }
  };

  const dialogs = (
    <>
      {create && <CreateDialog request={create} methods={methods.data ?? []} onClose={() => setCreate(null)} onCreated={openCreated} />}
      {exporting && <ExportDialog method={exporting} onClose={() => setExporting(null)} />}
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
        </div>
        <div className="create-group">
          <Button onClick={() => setImporting(true)}>Importer un pack…</Button>
          <Button variant="primary" onClick={() => setCreate({ kind: 'blank' })}>
            Nouvelle méthode
          </Button>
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
                      <td>{ORIGIN_LABELS[m.origin]}</td>
                      <td>{m.projectCount}</td>
                      <td className="studio-actions">
                        {m.status === 'draft' ? (
                          <>
                            <Button size="sm" variant="primary" aria-label={`Modifier ${label}`} onClick={() => setScreen({ kind: 'edit', key: m.key, version: m.version })}>
                              Modifier
                            </Button>
                            <Button size="sm" variant="danger" aria-label={`Supprimer le brouillon ${label}`} onClick={() => void deleteDraft(m)}>
                              Supprimer
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="sm" aria-label={`Consulter ${label}`} onClick={() => setScreen({ kind: 'view', key: m.key, version: m.version })}>
                              Consulter
                            </Button>
                            <Button size="sm" aria-label={`Copier ${label}`} onClick={() => setCreate({ kind: 'copy', from: m })}>
                              Copier
                            </Button>
                            {m.origin !== 'builtin' && i === 0 && (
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
