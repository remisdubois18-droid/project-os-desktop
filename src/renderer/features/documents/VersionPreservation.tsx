/**
 * D-288 (Doc-F) — sur la ligne d'une version : « Ce qui a changé depuis la version N-1 » (relevé de préservation partie par partie
 * d'un DOCX, XLSX ou PPTX, `documents.versionChanges`) et « Exporter l'original… » (fichier `.doc`, `.xls` ou `.ppt` gardé tel quel
 * à l'import, `documents.exportOriginal`). Lecture seule : aucun contenu du document n'est montré, seulement des noms de parties et
 * leur état. Libellés et synthèse : règle du noyau (`package-diff.ts`).
 */
import { useState } from 'react';
import type { VersionOriginal } from '../../../core/contracts/api/documents';
import { categorySummary, PACKAGE_CATEGORY_LABELS, PACKAGE_STATUS_LABELS } from '../../../core/documents/package-diff';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { plural } from '../../components/text';
import type { Runner } from '../../components/use-runner';
import { formatSize } from '../../../core/domain/text';

const TONE = { identical: 'success', modified: 'warning', added: 'info', removed: 'warning', absent: 'neutral' } as const;

function ChangesBody({ documentId, versionId }: { documentId: string; versionId: string }) {
  const q = useQuery(() => call('documents.versionChanges', { documentId, versionId }), [documentId, versionId]);
  if (q.error) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Spinner />;
  const r = q.data;
  return (
    <div data-testid="version-changes">
      {!r.available ? (
        <p className="banner banner-info" role="status" data-testid="version-changes-reason">
          {r.reason}
        </p>
      ) : (
        <>
          <p className="muted small">
            Comparaison des octets de chaque partie du fichier avec la version {r.previousVersion}. Aucun contenu n’est lu ni montré ici : seulement les parties et leur état.
          </p>
          <table aria-label="Parties du fichier" className="table" data-testid="version-changes-table">
            <thead>
              <tr>
                <th scope="col">Partie du fichier</th>
                <th scope="col">État</th>
              </tr>
            </thead>
            <tbody>
              {r.categories.map((c) => (
                <tr key={c.category} data-category={c.category} data-status={c.status}>
                  <th scope="row">{PACKAGE_CATEGORY_LABELS[c.category]}</th>
                  <td>
                    <Badge tone={TONE[c.status]}>{PACKAGE_STATUS_LABELS[c.status]}</Badge>
                    {c.status !== 'identical' && c.status !== 'absent' && <span className="muted small"> {categorySummary(c).replace(/^[^—]*— /, '')}</span>}
                    {c.parts.length > 0 && (
                      <ul className="small">
                        {c.parts.map((part, i) => (
                          <li key={i}>
                            <code>{part.name}</code> : {PACKAGE_STATUS_LABELS[part.status]}
                          </li>
                        ))}
                        {c.omitted > 0 && <li className="muted">et {plural(c.omitted, 'autre partie', 'autres parties')}</li>}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {r.original && (
        <p className="small" data-testid="version-changes-original">
          Fichier d’origine gardé : « {r.original.fileName} » ({formatSize(r.original.size)}).
        </p>
      )}
    </div>
  );
}

/** Bouton et fenêtre du relevé de préservation d'une version (version 2 et suivantes). */
export function VersionChangesAction({ documentId, versionId, version }: { documentId: string; versionId: string; version: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} aria-label={`Ce qui a changé dans la version ${version} depuis la version ${version - 1}`} data-testid="version-changes-open">
        Ce qui a changé depuis la version {version - 1}
      </Button>
      {open && (
        <Modal title={`Version ${version} : ce qui a changé depuis la version ${version - 1}`} onClose={() => setOpen(false)} footer={<Button onClick={() => setOpen(false)}>Fermer</Button>}>
          <ChangesBody documentId={documentId} versionId={versionId} />
        </Modal>
      )}
    </>
  );
}

/** Extension du fichier d'origine (« .doc »), ou chaîne vide. */
const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
};

/** « Exporter l'original (.doc)… » : copie à l'identique du fichier d'origine gardé, à l'emplacement choisi. */
export function ExportOriginalAction({ documentId, versionId, version, original, title, runner }: { documentId: string; versionId: string; version: number; original: VersionOriginal; title: string; runner: Runner }) {
  const { run, busy } = runner;
  const extension = extensionOf(original.fileName);
  const exportTo = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', {
        title: `Exporter le fichier d’origine de la version ${version}`,
        defaultPath: `${portableFileName(title, 'Document', 120)} v${version} original${extension}`,
        ...(extension ? { filters: [{ name: `Fichier d’origine (${extension})`, extensions: [extension.slice(1)] }] } : {}),
      }),
    );
    if (!target) return;
    await run(
      () => call('documents.exportOriginal', { documentId, versionId, targetPath: target.path, overwrite: target.replaceConfirmed }),
      (r) => `Fichier d’origine « ${r.fileName} » de la version ${r.version} exporté à l’identique${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}`,
    );
  };
  return (
    <Button size="sm" disabled={busy} onClick={() => void exportTo()} aria-label={`Exporter le fichier d’origine « ${original.fileName} » de la version ${version}`} data-testid="document-export-original">
      Exporter l’original ({extension || 'fichier'})…
    </Button>
  );
}
