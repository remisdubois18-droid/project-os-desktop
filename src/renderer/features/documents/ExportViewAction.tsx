/**
 * Action « Exporter » d'une vue de la méthode (mission 3 de L, point 4 ; UC-16) : déclarée dans le point d'extension
 * des actions d'une vue (`viewActions`, pré-câblage P3-4). Exporte la table de la vue telle qu'affichée (options
 * courantes : recherche, éléments terminés masqués, tri) en `.xlsx`, `.ods`, `.csv` ou `.pdf` (impression intégrée,
 * décision Q-23), à l'emplacement choisi ; toutes
 * les valeurs en texte, aucune formule. Le calcul de la table est celui du noyau, fait par `documents.exportView`.
 */
import { useState } from 'react';
import { VIEW_EXPORT_FORMATS, type ViewExportFormat } from '../../../core/contracts/api/documents';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ViewActionContext } from '../types';
import { useRunner } from './common';

const FORMAT_LABELS: Record<ViewExportFormat, string> = {
  xlsx: 'Classeur Excel (.xlsx)',
  ods: 'Classeur ODF (.ods)',
  csv: 'Valeurs séparées par « ; » (.csv)',
  pdf: 'Document PDF à imprimer (.pdf)',
};

/** Nom de fichier proposé : libellé de la vue rendu portable par la règle unique du produit (M3-L-6). */
const fileNameOf = (label: string, format: ViewExportFormat) => `${portableFileName(label, 'Vue', 120)}.${format}`;

export function ExportViewAction({ ctx }: { ctx: ViewActionContext }) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ViewExportFormat>('xlsx');
  const { run, error, setError, busy } = useRunner();
  const filtered = ctx.options.query.trim() !== '' || ctx.options.hideClosed;

  const exportTo = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter la vue « ${ctx.view.label} »`, defaultPath: fileNameOf(ctx.view.label, format), filters: [{ name: FORMAT_LABELS[format], extensions: [format] }] }),
    );
    if (!target) return;
    const done = await run(
      () => call('documents.exportView', { projectId: ctx.project.project.id, viewKey: ctx.view.key, format, targetPath: target.path, overwrite: target.replaceConfirmed, options: ctx.options }),
      (r) => `Vue exportée : ${r.rows} ligne(s), ${r.columns} colonne(s)${r.truncated ? ` ; ${r.truncated} cellule(s) raccourcie(s) à 32 767 caractères (${format === 'pdf' ? 'limite d’une cellule imprimée' : 'limite d’une cellule de classeur'})` : ''}${r.replaced ? ' ; fichier existant remplacé' : ''} — ${r.path}`,
    );
    if (done) setOpen(false);
  };

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => { setError(null); setOpen(true); }} data-view-export={ctx.view.key}>
        Exporter…
      </Button>
      {open && (
        <Modal
          title={`Exporter la vue « ${ctx.view.label} »`}
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void exportTo()}>
                Choisir l’emplacement et exporter
              </Button>
            </>
          }
        >
          <p className="muted small">
            Colonnes, ordre et valeurs de la vue telle qu’affichée{filtered ? ', avec la recherche et le filtre en cours' : ''}. {format === 'pdf'
              ? 'Toutes les valeurs sont imprimées comme du texte (A4 paysage, en-tête répété à chaque page).'
              : 'Toutes les valeurs sont écrites comme du texte : aucune formule n’est créée dans le fichier.'}
          </p>
          <FormField label="Format" htmlFor="view-export-format">
            <select id="view-export-format" value={format} onChange={(e) => setFormat(e.target.value as ViewExportFormat)}>
              {VIEW_EXPORT_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABELS[f]}
                </option>
              ))}
            </select>
          </FormField>
          <ErrorBanner error={error} />
        </Modal>
      )}
    </>
  );
}
