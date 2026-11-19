/**
 * Exports d'un schéma (chantier SCHEMAS). Le fichier est produit **par le service depuis la version enregistrée** (relue et
 * validée), jamais depuis ce que l'écran affiche : tant que des changements ne sont pas enregistrés, l'export attend.
 * T2 : SVG. Les autres formats arrivent avec leur tranche (`.vsdx` : T3 ; PNG et PDF : T4).
 */
import { useState } from 'react';
import type { DiagramExportFormat } from '../../../core/diagrams';
import { call, toApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { exportFileName } from './DiagramEditor';

interface ServiceFormat {
  format: DiagramExportFormat;
  button: string;
  filter: string;
  /** Ce que le format ne garde pas, dit avant l'export (vide : rien à dire). */
  note: string;
}

export const SERVICE_FORMATS: readonly ServiceFormat[] = [{ format: 'svg', button: 'Exporter en SVG…', filter: 'Image vectorielle (.svg)', note: '' }];

export const UNSAVED_EXPORT = 'Enregistrez d’abord : l’export part de la version enregistrée.';

export function ExportActions({ documentId, title, version, dirty, formats = SERVICE_FORMATS }: { documentId: string; title: string; version: number; dirty: boolean; formats?: readonly ServiceFormat[] }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const exportTo = async (f: ServiceFormat) => {
    setBusy(true);
    try {
      const target = await call('shell.chooseSaveTarget', { title: `Exporter le schéma (version ${version})`, defaultPath: exportFileName(title, version, f.format), filters: [{ name: f.filter, extensions: [f.format] }] });
      if (!target) return;
      const written = await call('documents.exportDiagram', { documentId, format: f.format, targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Version ${written.version} du schéma exportée${written.replaced ? ' (fichier existant remplacé)' : ''} : ${written.path}`);
    } catch (e) {
      toast.error(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {formats.map((f) => (
        <Button key={f.format} onClick={() => void exportTo(f)} disabled={busy || dirty} title={dirty ? UNSAVED_EXPORT : f.note || undefined} data-testid={`diagram-export-${f.format}`}>
          {f.button}
        </Button>
      ))}
    </>
  );
}
