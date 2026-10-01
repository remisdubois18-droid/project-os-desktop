/**
 * Action « Exporter en PDF » d'une version de document (mission 4 de L, FMT-4) : fichier dérivé écrit à l'emplacement
 * choisi par le convertisseur facultatif du poste (LibreOffice déjà installé), jamais une nouvelle version. Sans
 * convertisseur, le refus du module est affiché tel quel (« à faire sur ce poste … »).
 */
import { useState } from 'react';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import type { useRunner } from './common';

export function ExportPdfAction({ documentId, versionId, version, title, runner }: { documentId: string; versionId: string; version: number; title: string; runner: ReturnType<typeof useRunner> }) {
  const { run, busy } = runner;
  const exportTo = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter en PDF la version ${version}`, defaultPath: `${portableFileName(title, 'Document', 120)} v${version}.pdf`, filters: [{ name: 'PDF (.pdf)', extensions: ['pdf'] }] }),
    );
    if (!target) return;
    await run(() => call('documents.exportPdf', { documentId, versionId, targetPath: target.path, overwrite: target.replaceConfirmed }), (r) => `Version ${r.version} exportée en PDF par ${r.converter}${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}`);
  };
  const preview = async () => {
    const r = await run(() => call('documents.previewPdf', { documentId, versionId }));
    // L'ouverture directe n'est permise que pour les fichiers de l'espace (EC-32) : le PDF d'aperçu, hors de l'espace, est
    // montré dans son dossier (choix réversible ; demande L-11).
    if (r) await run(() => call('shell.showItemInFolder', { path: r.path }), `Aperçu fidèle de la version ${r.version} prêt (PDF produit par ${r.converter}), montré dans son dossier : ${r.path}`);
  };
  return (
    <>
      <Button size="sm" disabled={busy} onClick={() => void preview()} data-preview-pdf={version} title="PDF produit par le convertisseur facultatif du poste (LibreOffice), montré dans son dossier pour être ouvert dans la visionneuse du poste">
        Aperçu fidèle (PDF)
      </Button>
      <Button size="sm" disabled={busy} onClick={() => void exportTo()} data-export-pdf={version} title="Fichier PDF dérivé, écrit par le convertisseur facultatif du poste (LibreOffice) ; ce n’est pas une nouvelle version">
        Exporter en PDF…
      </Button>
    </>
  );
}

/** État du convertisseur facultatif, affiché dans « Formats pris en charge » ; « Détecter de nouveau » refait l'essai. */
export function ConverterStatusBlock() {
  const [refresh, setRefresh] = useState(0);
  const status = useQuery(() => call('documents.converterStatus', refresh ? { refresh: true } : {}), [refresh]);
  const s = status.data;
  return (
    <div className="documents-block" data-converter-state={s?.state ?? 'pending'}>
      <h3>Convertisseur facultatif (export PDF, formats binaires anciens)</h3>
      {status.error && <ErrorBanner error={status.error} />}
      {!s && !status.error && <Spinner />}
      {s && (
        <p className="small">
          <Badge tone={s.state === 'available' ? 'success' : s.state === 'incomplete' ? 'warning' : 'neutral'}>{STATE_LABELS[s.state]}</Badge> {s.detail}
        </p>
      )}
      <p className="muted small">
        LibreOffice, s’il est déjà installé sur ce poste, sert à ces conversions ; il n’est jamais obligatoire ni fourni par Project OS. Les autres
        fonctions ne dépendent pas de lui.
      </p>
      <Button size="sm" disabled={status.loading} onClick={() => setRefresh((n) => n + 1)}>
        Détecter de nouveau
      </Button>
    </div>
  );
}

const STATE_LABELS = { available: 'disponible', incomplete: 'incomplet', absent: 'aucun' } as const;
