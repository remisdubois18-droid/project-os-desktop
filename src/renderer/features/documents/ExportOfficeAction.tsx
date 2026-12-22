import { useState } from 'react';
import { identicalCopyExtension, OFFICE_EXPORTS, officeExportsFor, type OfficeExportFormat } from '../../../core/documents/office-exports';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { useRunner } from './common';

export function ExportOfficeAction({ documentId, versionId, version, fileName, title, runner }: { documentId: string; versionId: string; version: number; fileName: string; title: string; runner: ReturnType<typeof useRunner> }) {
  const formats = officeExportsFor(fileName);
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<OfficeExportFormat>(formats[0] ?? 'doc');
  const [acknowledgeLosses, setAcknowledgeLosses] = useState(false);
  const { run, busy, error, setError } = runner;
  if (!formats.length) return null;
  const exportTo = async () => {
    const target = await run(() => call('shell.chooseSaveTarget', { title: `Exporter la version ${version}`, defaultPath: `${portableFileName(title, 'Document', 120)} v${version}.${format}`, filters: [{ name: OFFICE_EXPORTS[format].label, extensions: [format] }] }));
    if (!target) return;
    const result = await run(() => call('documents.exportOfficeFile', { documentId, versionId, format, targetPath: target.path, overwrite: target.replaceConfirmed, ...(format === 'xlsb' ? { acknowledgeLosses } : {}) }), (r) => `Version ${r.version} exportée${r.converter ? ` par ${r.converter} ; relisez la mise en forme` : ' à l’identique'}${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}${r.warnings?.length ? ` — ${r.warnings.join(' ')}` : ''}`);
    if (result) setOpen(false);
  };
  return <>
    <Button size="sm" disabled={busy} onClick={() => { setError(null); setAcknowledgeLosses(false); setOpen(true); }} aria-label={`Exporter la version ${version} dans un autre format`}>Exporter dans un autre format…</Button>
    {open && <Modal title={`Exporter la version ${version}`} onClose={() => { if (!busy) setOpen(false); }}>
      <p>Une copie sera écrite à l’emplacement choisi. {format === 'xlsb' ? 'L’export XLSB fonctionne hors ligne.' : 'Word, Excel, PowerPoint ou LibreOffice est nécessaire pour changer de format.'} La conversion peut modifier la mise en page ou certaines fonctions : relisez le fichier exporté.</p>
      <FormField label="Format de destination" htmlFor={`office-format-${versionId}`}>
        <select id={`office-format-${versionId}`} value={format} onChange={(e) => { setFormat(e.target.value as OfficeExportFormat); setAcknowledgeLosses(false); }} disabled={busy}>
          {formats.map((key) => <option key={key} value={key}>{OFFICE_EXPORTS[key].label}</option>)}
        </select>
      </FormField>
      {format === 'xlsb' && <>
        <p>Petits classeurs XLSX ou XLTX : 5 Mio, huit feuilles et 10 000 cellules au plus. Les formules, plages nommées, protections et fonctions complexes sont refusées. Polices, couleurs, dimensions, mise en page, vues, liens et métadonnées ne sont pas conservés. L’original reste disponible ; l’ouverture dans Excel n’est pas qualifiée.</p>
        <label><input type="checkbox" checked={acknowledgeLosses} onChange={(e) => setAcknowledgeLosses(e.target.checked)} disabled={busy} />J’accepte ces limites pour cette copie XLSB.</label>
      </>}
      <ErrorBanner error={error} />
      <div className="documents-actions"><Button disabled={busy} onClick={() => setOpen(false)}>Annuler</Button><Button disabled={busy || (format === 'xlsb' && !acknowledgeLosses)} onClick={() => void exportTo()}>Choisir l’emplacement…</Button></div>
    </Modal>}
  </>;
}

/**
 * D-288 (Doc-C, ajout) — « Exporter une copie (.xlsx)… » sur la ligne d'une version : copie à l'identique de la version, de tout
 * format, à l'emplacement choisi (pour un destinataire), sans programme tiers (`documents.exportNative`, format `original`). Nom
 * proposé et filtre : extension de la version (`identicalCopyExtension`) ; jamais dans l'espace, remplacement confirmé (R-41).
 */
export function ExportCopyAction({ documentId, versionId, version, fileName, title, runner }: { documentId: string; versionId: string; version: number; fileName: string; title: string; runner: ReturnType<typeof useRunner> }) {
  const extension = identicalCopyExtension(fileName);
  const { run, busy } = runner;
  const label = extension ? `Exporter une copie (${extension})…` : 'Exporter une copie…';
  const exportTo = async () => {
    const target = await run(() => call('shell.chooseSaveTarget', {
      title: `Exporter une copie de la version ${version}`,
      defaultPath: `${portableFileName(title, 'Document', 120)} v${version}${extension}`,
      ...(extension ? { filters: [{ name: `Copie à l’identique (${extension})`, extensions: [extension.slice(1)] }] } : {}),
    }));
    if (!target) return;
    await run(
      () => call('documents.exportNative', { documentId, versionId, format: 'original', targetPath: target.path, overwrite: target.replaceConfirmed }),
      (r) => `Version ${r.version} ${r.markersRemoved ? 'copiée sans ses repères invisibles (contenu inchangé)' : 'copiée à l’identique'}, sans programme tiers${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}`,
    );
  };
  return (
    <Button size="sm" disabled={busy} onClick={() => void exportTo()} aria-label={`Exporter une copie de la version ${version}`} data-testid="document-export-copy">
      {label}
    </Button>
  );
}
