import { useState } from 'react';
import { OFFICE_EXPORTS, officeExportsFor, type OfficeExportFormat } from '../../../core/documents/office-exports';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { Button, FormField, Modal } from '../../components/ui';
import type { useRunner } from './common';

export function ExportOfficeAction({ documentId, versionId, version, fileName, title, runner }: { documentId: string; versionId: string; version: number; fileName: string; title: string; runner: ReturnType<typeof useRunner> }) {
  const formats = officeExportsFor(fileName);
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<OfficeExportFormat>(formats[0] ?? 'doc');
  const { run, busy } = runner;
  if (!formats.length) return null;
  const exportTo = async () => {
    const target = await run(() => call('shell.chooseSaveTarget', { title: `Exporter la version ${version}`, defaultPath: `${portableFileName(title, 'Document', 120)} v${version}.${format}`, filters: [{ name: OFFICE_EXPORTS[format].label, extensions: [format] }] }));
    if (!target) return;
    const result = await run(() => call('documents.exportOfficeFile', { documentId, versionId, format, targetPath: target.path, overwrite: target.replaceConfirmed }), (r) => `Version ${r.version} exportée${r.converter ? ` par ${r.converter} ; relisez la mise en forme` : ' à l’identique'}${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}`);
    if (result) setOpen(false);
  };
  return <>
    <Button size="sm" disabled={busy} onClick={() => setOpen(true)} aria-label={`Exporter la version ${version} dans un autre format`}>Exporter dans un autre format…</Button>
    {open && <Modal title={`Exporter la version ${version}`} onClose={() => { if (!busy) setOpen(false); }}>
      <p>Une copie sera écrite à l’emplacement choisi. LibreOffice est nécessaire pour changer de format. La conversion peut modifier la mise en page ou certaines fonctions : relisez le fichier exporté.</p>
      <FormField label="Format de destination" htmlFor={`office-format-${versionId}`}>
        <select id={`office-format-${versionId}`} value={format} onChange={(e) => setFormat(e.target.value as OfficeExportFormat)} disabled={busy}>
          {formats.map((key) => <option key={key} value={key}>{OFFICE_EXPORTS[key].label}</option>)}
        </select>
      </FormField>
      <div className="documents-actions"><Button disabled={busy} onClick={() => setOpen(false)}>Annuler</Button><Button disabled={busy} onClick={() => void exportTo()}>Choisir l’emplacement…</Button></div>
    </Modal>}
  </>;
}
