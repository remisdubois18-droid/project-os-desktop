/**
 * Exports d'un schéma (chantier SCHEMAS). Le fichier est produit **par le service depuis la version enregistrée** (relue et
 * validée), jamais depuis ce que l'écran affiche : tant que des changements ne sont pas enregistrés, l'export attend.
 * Une version arrivée d'un collègue depuis l'ouverture ne prend pas la place de celle que l'écran nomme : elle est demandée par son identifiant.
 * T2 : SVG. T3 : `.vsdx`, dont les pertes sont dites **avant** l'export. T4 : PDF (port d'impression, figure puis plan) et PNG.
 * Le PNG est la seule exception : il est dessiné dans la fenêtre, depuis le SVG du noyau pour la version **relue au service**, puis
 * contrôlé par le service avant d'être écrit.
 */
import { useState } from 'react';
import type { DiagramExportFormat } from '../../../core/diagrams';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call, toApiError } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { useToast } from '../../components/toast';
import { MenuButton } from '../../components/Menu';
import { drawDiagramPng, PNG_REDUCED, pngRefusalSentence } from '../../components/diagram/png-export';

interface ServiceFormat {
  format: DiagramExportFormat;
  button: string;
  filter: string;
  /** Ce que le format ne garde pas, dit avant l'export (vide : rien à dire). */
  note: string;
}

/** Ce que l'export `.vsdx` ne garde pas : l'écrivain existant recalcule la disposition et ne dessine que des rectangles. */
export const VSDX_LOSSES =
  'L’export Visio garde les nœuds, les liens et leurs libellés. Il ne garde pas la disposition (les formes sont rangées en colonnes), ni les losanges de décision, ni les couleurs, ni les couloirs dessinés : la forme et le couloir d’une étape sont écrits dans son libellé.';

export const SERVICE_FORMATS: readonly ServiceFormat[] = [
  { format: 'svg', button: 'Exporter en SVG…', filter: 'Image vectorielle (.svg)', note: '' },
  { format: 'vsdx', button: 'Exporter pour Visio (.vsdx)…', filter: 'Dessin Visio (.vsdx)', note: VSDX_LOSSES },
  { format: 'pdf', button: 'Exporter en PDF…', filter: 'PDF (.pdf)', note: '' },
];

/** Nom de fichier proposé pour un export. */
export function exportFileName(title: string, version: number, extension: string): string {
  return `${portableFileName(title, 'Schéma', 120)} v${version}.${extension}`;
}

export const UNSAVED_EXPORT = 'Enregistrez d’abord : l’export part de la version enregistrée.';

export function ExportActions({ documentId, title, version, versionId, dirty, formats = SERVICE_FORMATS, defaultOpen }: { documentId: string; title: string; version: number; versionId: string; dirty: boolean; formats?: readonly ServiceFormat[]; /** Pour l'essai de rendu statique : le menu est ouvert d'emblée. */ defaultOpen?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const exportTo = async (f: ServiceFormat) => {
    if (f.note && !(await askConfirm({ title: 'Exporter pour Visio ?', message: f.note, confirmLabel: 'Exporter quand même', cancelLabel: 'Annuler', danger: false }))) return;
    setBusy(true);
    try {
      const target = await call('shell.chooseSaveTarget', { title: `Exporter le schéma (version ${version})`, defaultPath: exportFileName(title, version, f.format), filters: [{ name: f.filter, extensions: [f.format] }] });
      if (!target) return;
      const written = await call('documents.exportDiagram', { documentId, versionId, format: f.format, targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Version ${written.version} du schéma exportée${written.replaced ? ' (fichier existant remplacé)' : ''} : ${written.path}`);
    } catch (e) {
      toast.error(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  // PNG : la version enregistrée est relue au service (validée), dessinée ici, puis envoyée au service qui la contrôle et l'écrit.
  const exportPng = async () => {
    setBusy(true);
    try {
      const target = await call('shell.chooseSaveTarget', { title: `Exporter le schéma en image (version ${version})`, defaultPath: exportFileName(title, version, 'png'), filters: [{ name: 'Image PNG (.png)', extensions: ['png'] }] });
      if (!target) return;
      const read = await call('documents.readDiagram', { documentId, versionId });
      const drawn = await drawDiagramPng(read.content, read.title);
      const written = await call('documents.exportDiagramPng', { documentId, versionId: read.versionId, png: drawn.base64, targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Version ${written.version} du schéma exportée en image (${written.width} × ${written.height})${written.replaced ? ' (fichier existant remplacé)' : ''} : ${written.path}${drawn.scale < 1 ? `. ${PNG_REDUCED}` : ''}`);
    } catch (e) {
      // Image refusée par le service pour sa taille ou ses dimensions : le SVG et le PDF restent possibles (et seulement alors).
      toast.error(pngRefusalSentence(toApiError(e)));
    } finally {
      setBusy(false);
    }
  };
  // Un seul bouton « Exporter » : la raison qui bloque tous les formats est écrite une fois dans son menu.
  const off = dirty ? { disabled: UNSAVED_EXPORT } : busy ? { disabled: 'Un export est en cours.' } : {};
  return (
    <MenuButton
      floating
      label="Exporter"
      testId="diagram-export"
      {...(defaultOpen ? { defaultOpen } : {})}
      entries={[
        ...formats.map((f) => ({
          key: f.format,
          label: f.note ? <span title={f.note}>{f.button}</span> : f.button,
          testId: `diagram-export-${f.format}`,
          onSelect: () => void exportTo(f),
          ...off,
        })),
        { key: 'png', label: 'Exporter en PNG…', testId: 'diagram-export-png', onSelect: () => void exportPng(), ...off },
      ]}
    />
  );
}
