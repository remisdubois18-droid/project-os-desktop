/**
 * Action « Exporter » d'une vue de la méthode (mission 3 de L, point 4 ; UC-16) : déclarée dans le point d'extension
 * des actions d'une vue (`viewActions`, pré-câblage P3-4). Exporte la table de la vue telle qu'affichée (options
 * courantes : recherche, éléments terminés masqués, tri) en `.xlsx`, `.ods`, `.csv` ou `.pdf` (impression intégrée,
 * décision Q-23), à l'emplacement choisi ;
 * de vrais nombres et de vraies dates dans un classeur (D-1402), aucune formule. Le calcul de la table est celui du noyau, fait par `documents.exportView`.
 */
import { useEffect, useState } from 'react';
import { VIEW_EXPORT_FORMATS, type ViewExportFormat } from '../../../core/contracts/api/documents';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ViewActionContext, ViewExportScope } from '../types';
import { EXPORT_CHOICE_LEGEND, EXPORT_NO_CHOICE, effectiveChoice, exportChoiceOffered, exportFileText, exportSentences, itemIdsFor, restrictionPhrase, type ExportChoice } from './export-scope';
import { exportColors } from '../../components/print/export-looks';
import { useRunner } from '../../components/use-runner';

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
  // Cliché des lignes affichées pris à l'ouverture (TL3B) : la phrase et l'envoi gardent les nombres et les identifiants de l'ouverture,
  // quoi que devienne l'écran fenêtre ouverte. Le choix revient à « tout » à chaque ouverture et quand la vue ou le projet change.
  const [snapshot, setSnapshot] = useState<ViewExportScope | undefined>(undefined);
  const [choice, setChoice] = useState<ExportChoice>('all');
  const { run, error, setError, busy } = useRunner();
  const restriction = { query: ctx.options.query.trim() !== '', hideClosed: ctx.options.hideClosed };
  const restrictionText = restrictionPhrase(restriction);
  const projectId = ctx.project.project.id;
  useEffect(() => {
    setOpen(false);
    setSnapshot(undefined);
    setChoice('all');
  }, [projectId, ctx.view.key]);
  // Le regroupement de la frise se charge encore : son bouton devient disponible sans rouvrir la fenêtre (le cliché des lignes ne bouge pas).
  const { readScope } = ctx;
  const waiting = open && !!snapshot?.drawing?.wait;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      const drawing = readScope?.()?.drawing;
      if (drawing?.wait === null) setSnapshot((s) => (s ? { ...s, drawing } : s));
    }, 300);
    return () => clearInterval(timer);
  }, [waiting, readScope]);
  const offered = exportChoiceOffered(snapshot);
  const sentences = snapshot ? exportSentences(snapshot, restriction, ctx.view.kind) : null;
  const applied = effectiveChoice(choice, snapshot);

  const itemIds = itemIdsFor(choice, snapshot);
  const colors = open ? exportColors(snapshot?.colors, itemIds) : undefined;
  const totals = snapshot?.totals && Object.keys(snapshot.totals).length > 0 ? snapshot.totals : undefined;
  const looks = [colors ? 'couleurs' : '', totals ? 'totaux' : ''].filter(Boolean).join(' et vos ');

  const exportTo = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter la vue « ${ctx.view.label} »`, defaultPath: fileNameOf(ctx.view.label, format), filters: [{ name: FORMAT_LABELS[format], extensions: [format] }] }),
    );
    if (!target) return;
    const done = await run(
      () => call('documents.exportView', { projectId: ctx.project.project.id, viewKey: ctx.view.key, format, targetPath: target.path, overwrite: target.replaceConfirmed, options: ctx.options, ...(itemIds ? { itemIds } : {}), ...(format !== 'csv' && colors ? { colors } : {}), ...(format !== 'csv' && totals ? { totals } : {}) }),
      (r) => `Vue exportée : ${plural(r.rows, 'ligne', 'lignes')}, ${plural(r.columns, 'colonne', 'colonnes')}${r.truncated ? ` ; ${plural(r.truncated, 'cellule raccourcie', 'cellules raccourcies')} à 32 767 caractères (${format === 'pdf' ? 'limite d’une cellule imprimée' : 'limite d’une cellule de classeur'})` : ''}${r.replaced ? ' ; fichier existant remplacé' : ''} — ${r.path}`,
    );
    if (done) setOpen(false);
  };

  return (
    <>
      <Button onClick={() => { setError(null); setSnapshot(ctx.readScope?.()); setChoice('all'); setOpen(true); }} data-view-export={ctx.view.key}>
        Exporter…
      </Button>
      {open && (
        <Modal
          title={`Exporter la vue « ${ctx.view.label} »`}
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void exportTo()}>
                Choisir l’emplacement et exporter
              </Button>
            </>
          }
        >
          <p className="muted small">
            {ctx.view.kind === 'list' || ctx.view.kind === 'gallery' ? `Colonnes, ordre et valeurs de la vue telle qu’affichée${restrictionText ? `, avec ${restrictionText} en cours` : ''}.` : exportFileText(ctx.project.method.definition, ctx.view)} {format === 'pdf'
              ? 'Toutes les valeurs sont imprimées comme du texte (A4 paysage, en-tête répété à chaque page).'
              : format === 'csv'
                ? 'Toutes les valeurs sont écrites comme du texte : aucune formule n’est créée dans le fichier.'
                : 'Les nombres et les dates se trient et se calculent dans le classeur ; aucune formule n’y est créée.'}
          </p>
          {snapshot ? (
            <>
              <p className="muted small" role="status" data-testid="export-scope-headline">
                {sentences!.headline}
              </p>
              {offered && (
                <fieldset className="form-section export-scope" data-testid="export-scope">
                  <legend>{EXPORT_CHOICE_LEGEND}</legend>
                  <div>
                  <label className="checkbox">
                    <input type="radio" name="view-export-scope" value="all" checked={applied === 'all'} onChange={() => setChoice('all')} data-autofocus={applied === 'all' ? '' : undefined} />
                    {sentences!.all}
                  </label>
                  </div>
                  <div>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="view-export-scope"
                      value="shown"
                      checked={applied === 'shown'}
                      disabled={sentences!.shownDisabled !== null}
                      aria-describedby={sentences!.shownDisabled ? 'view-export-shown-why' : undefined}
                      onChange={() => setChoice('shown')}
                      data-autofocus={applied === 'shown' ? '' : undefined}
                    />
                    {sentences!.shown}
                  </label>
                  </div>
                  {sentences!.shownDisabled && (
                    <p id="view-export-shown-why" className="muted small">
                      {sentences!.shownDisabled}
                    </p>
                  )}
                </fieldset>
              )}
            </>
          ) : (
            <p className="muted small" data-testid="export-scope-headline">
              {EXPORT_NO_CHOICE}
            </p>
          )}
          <FormField label="Format" htmlFor="view-export-format">
            <select id="view-export-format" value={format} onChange={(e) => setFormat(e.target.value as ViewExportFormat)}>
              {VIEW_EXPORT_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABELS[f]}
                </option>
              ))}
            </select>
          </FormField>
          {looks && (
            <p className="muted small" data-testid="view-export-looks">
              {format === 'csv' ? `Ce format ne garde pas vos ${looks}.` : `Le fichier garde vos ${looks}${colors ? ', avec ce que chaque couleur veut dire' : ''}.`}
            </p>
          )}
          {snapshot?.drawing && (
            <div className="export-drawing">
              <p id="view-export-drawing-hint" className="muted small">
                {snapshot.drawing.wait ?? snapshot.drawing.hint}
              </p>
              <Button
                disabled={snapshot.drawing.wait !== null}
                aria-describedby="view-export-drawing-hint"
                data-testid="timeline-print-open"
                onClick={() => {
                  setOpen(false);
                  snapshot.drawing!.open();
                }}
              >
                {snapshot.drawing.label}
              </Button>
            </div>
          )}
          <ErrorBanner error={error} />
        </Modal>
      )}
    </>
  );
}
