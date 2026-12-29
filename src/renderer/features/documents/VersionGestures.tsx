/**
 * Gestes d'une ligne de la table « Versions » : « Voir » reste visible, tous les autres sont réunis dans le menu « … » de la ligne
 * (lire, comparer, exporter). Les fenêtres ouvertes par le menu sont rendues ici : elles survivent à sa fermeture, et le bouton
 * « … » retrouve le focus quand elles se ferment.
 */
import { useState } from 'react';
import type { DocumentVersion } from '../../../core/contracts/api/documents';
import { officeExportsFor, type OfficeExportFormat } from '../../../core/documents/office-exports';
import { isDiagramFileName } from '../../../core/diagrams';
import { packageFormatOf } from '../../../core/documents/package-diff';
import { Sign } from '../../components/icons';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { Button } from '../../components/ui';
import { whileBusy, type VersionTarget } from './common';
import { exportCopyEntry, ExportOfficeDialog } from './ExportOfficeAction';
import { pdfEntries } from './ExportPdfAction';
import { isPlanningFile, planningPdfEntry, projectXmlEntry } from './ExportProjectXmlAction';
import { PreviewDialog } from './PreviewFileAction';
import { exportOriginalEntry, VersionChangesDialog } from './VersionPreservation';

const ALTERED = 'Le fichier de cette version a été altéré.';

export interface VersionGesturesProps {
  target: VersionTarget;
  v: DocumentVersion;
  /** Version dont les écarts avec les données sont déjà montrés plus bas. */
  shown: boolean;
  /** Fichier lisible en blocs dans Project OS. */
  native: boolean;
  /** Pour l'essai de rendu statique : le menu est ouvert d'emblée. */
  defaultOpen?: boolean;
  onView(): void;
  onConsult(): void;
  onReadNative(): void;
  onShowGaps(): void;
  /** Reprend cette version comme version en cours ; absent : elle l'est déjà, ou le document ne se modifie pas. */
  onResume?: (() => void) | undefined;
}

export function VersionGestures({ target, v, shown, native, defaultOpen, onView, onConsult, onReadNative, onShowGaps, onResume }: VersionGesturesProps) {
  const [dialog, setDialog] = useState<'text' | 'changes' | 'office' | null>(null);
  const { documentId, versionId, version, fileName, runner } = target;
  // Le format d'export choisi reste proposé d'une ouverture à l'autre de la fenêtre.
  const [format, setFormat] = useState<OfficeExportFormat>(officeExportsFor(fileName)[0] ?? 'doc');
  const close = () => setDialog(null);
  // Un schéma se lit et s'exporte en PDF dans « Schémas » : ni visionneuse, ni texte, ni PDF ici.
  const diagram = isDiagramFileName(fileName);
  const altered = v.intact ? {} : { disabled: ALTERED };

  const read: MenuEntry[] = diagram ? [] : [{ key: 'consult', label: `Ouvrir la version ${version} dans l’éditeur du poste`, onSelect: onConsult, ...whileBusy(runner.busy), ...altered }];
  if (v.intact && native) read.push({ key: 'native', label: `Lire la version ${version} dans Project OS`, onSelect: onReadNative });
  if (v.intact && !diagram) read.push({ key: 'text', label: 'Aperçu du texte', testId: 'document-preview-text', onSelect: () => setDialog('text') });

  const compare: MenuEntry[] = [];
  if (v.intact && version > 1 && packageFormatOf(fileName)) {
    compare.push({ key: 'changes', label: `Ce qui a changé depuis la version ${version - 1}`, testId: 'version-changes-open', onSelect: () => setDialog('changes') });
  }
  compare.push({ key: 'gaps', label: 'Voir les écarts avec les données', onSelect: onShowGaps, ...(shown ? { disabled: 'Ils sont déjà affichés plus bas.' } : {}) });

  const resume: MenuEntry[] = onResume ? [{ key: 'resume', label: 'Reprendre cette version', testId: 'version-resume', onSelect: onResume, ...whileBusy(runner.busy), ...altered }] : [];

  const exports: MenuEntry[] = [];
  if (v.intact) exports.push(exportCopyEntry(target));
  if (v.original) exports.push(exportOriginalEntry(target, v.original));
  if (v.intact && officeExportsFor(fileName).length > 0) {
    exports.push({
      key: 'office',
      label: 'Exporter dans un autre format…',
      testId: 'document-export-office',
      onSelect: () => {
        runner.setError(null);
        setDialog('office');
      },
      ...whileBusy(runner.busy),
    });
  }
  if (v.intact && !diagram) exports.push(...pdfEntries(target));
  if (v.intact && isPlanningFile(fileName)) exports.push(projectXmlEntry(target), planningPdfEntry(target));

  return (
    <div className="documents-version-gestures">
      {!diagram && (
        <Button size="sm" disabled={!v.intact} onClick={onView} aria-label={`Voir ici la version ${version}`}>
          Voir ici
        </Button>
      )}
      <MenuButton
        bare
        floating
        size="sm"
        label={<Sign kind="more" />}
        ariaLabel={`Autres gestes de la version ${version}`}
        testId="document-version-menu"
        entries={[read, compare, resume, exports].filter((group) => group.length > 0).flatMap((group, i) => group.map((entry, k) => (i > 0 && k === 0 ? { ...entry, separatorBefore: true } : entry)))}
        {...(defaultOpen ? { defaultOpen } : {})}
      />
      {dialog === 'text' && <PreviewDialog documentId={documentId} versionId={versionId} version={version} onClose={close} />}
      {dialog === 'changes' && <VersionChangesDialog documentId={documentId} versionId={versionId} version={version} onClose={close} />}
      {dialog === 'office' && <ExportOfficeDialog {...target} format={format} onFormat={setFormat} onClose={close} />}
    </div>
  );
}
