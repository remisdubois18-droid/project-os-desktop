/**
 * Action « Exporter » d'une vue de la méthode (mission 3 de L, point 4 ; UC-16) : déclarée dans le point d'extension
 * des actions d'une vue (`viewActions`, pré-câblage P3-4). Exporte la table de la vue telle qu'affichée (options
 * courantes : recherche, éléments terminés masqués, tri) en `.xlsx`, `.ods`, `.csv` ou `.pdf` (impression intégrée,
 * décision Q-23), à l'emplacement choisi ; toutes
 * les valeurs en texte, aucune formule. Le calcul de la table est celui du noyau, fait par `documents.exportView`.
 * C1 (audit du 18/12/2026, PIL-07) : une vue qui publie un dessin (`drawing`, la frise) l'offre en premier format ; le choisir ferme cette
 * fenêtre et ouvre celle du dessin, qui garde ses propres contrôles.
 */
import { useEffect, useState } from 'react';
import { VIEW_EXPORT_FORMATS, type ViewExportFormat } from '../../../core/contracts/api/documents';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ViewActionContext, ViewExportScope } from '../types';
import { useRunner } from './common';
import { EXPORT_CHOICE_LEGEND, EXPORT_FILE_ORDER, EXPORT_NO_CHOICE, effectiveChoice, exportChoiceOffered, exportSentences, itemIdsFor, restrictionPhrase, type ExportChoice } from './export-scope';

const FORMAT_LABELS: Record<ViewExportFormat, string> = {
  xlsx: 'Classeur Excel (.xlsx)',
  ods: 'Classeur ODF (.ods)',
  csv: 'Valeurs séparées par « ; » (.csv)',
  pdf: 'Document PDF à imprimer (.pdf)',
};

/** Nom de fichier proposé : libellé de la vue rendu portable par la règle unique du produit (M3-L-6). */
const fileNameOf = (label: string, format: ViewExportFormat) => `${portableFileName(label, 'Vue', 120)}.${format}`;
/** Valeur de la liste « Format » pour le dessin de la vue (jamais envoyée au serveur). */
const DRAWING = 'drawing';
type FormatChoice = ViewExportFormat | typeof DRAWING;
const DRAWING_NOTE = 'La fenêtre suivante dit ce qui sera imprimé, puis demande l’emplacement du fichier.';

export function ExportViewAction({ ctx }: { ctx: ViewActionContext }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<FormatChoice>('xlsx');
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
  const offered = exportChoiceOffered(snapshot);
  const sentences = snapshot ? exportSentences(snapshot, restriction, ctx.view.kind) : null;
  const applied = effectiveChoice(choice, snapshot);
  const drawing = snapshot?.drawing ?? null;
  // Sans dessin publié, le choix « dessin » n'existe pas : retour au classeur.
  const format: ViewExportFormat = picked === DRAWING ? 'pdf' : picked;
  const drawingPicked = picked === DRAWING && drawing !== null;

  const exportTo = async () => {
    if (drawingPicked) {
      setOpen(false);
      drawing.open();
      return;
    }
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter la vue « ${ctx.view.label} »`, defaultPath: fileNameOf(ctx.view.label, format), filters: [{ name: FORMAT_LABELS[format], extensions: [format] }] }),
    );
    if (!target) return;
    const done = await run(
      () => call('documents.exportView', { projectId: ctx.project.project.id, viewKey: ctx.view.key, format, targetPath: target.path, overwrite: target.replaceConfirmed, options: ctx.options, ...(itemIdsFor(choice, snapshot) ? { itemIds: itemIdsFor(choice, snapshot)! } : {}) }),
      (r) => `Vue exportée : ${plural(r.rows, 'ligne', 'lignes')}, ${plural(r.columns, 'colonne', 'colonnes')}${r.truncated ? ` ; ${plural(r.truncated, 'cellule raccourcie', 'cellules raccourcies')} à 32 767 caractères (${format === 'pdf' ? 'limite d’une cellule imprimée' : 'limite d’une cellule de classeur'})` : ''}${r.replaced ? ' ; fichier existant remplacé' : ''} — ${r.path}`,
    );
    if (done) setOpen(false);
  };

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => {
          const scope = ctx.readScope?.();
          setError(null);
          setSnapshot(scope);
          setChoice('all');
          setPicked(scope?.drawing ? DRAWING : 'xlsx');
          setOpen(true);
        }} data-view-export={ctx.view.key}>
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
                {drawingPicked ? 'Continuer' : 'Choisir l’emplacement et exporter'}
              </Button>
            </>
          }
        >
          {drawingPicked ? (
            <p className="muted small" data-testid="export-drawing-note">
              {DRAWING_NOTE}
            </p>
          ) : (
          <>
          <p className="muted small">
            {ctx.view.kind === 'list' ? `Colonnes, ordre et valeurs de la vue telle qu’affichée${restrictionText ? `, avec ${restrictionText} en cours` : ''}.` : EXPORT_FILE_ORDER} {format === 'pdf'
              ? 'Toutes les valeurs sont imprimées comme du texte (A4 paysage, en-tête répété à chaque page).'
              : 'Toutes les valeurs sont écrites comme du texte : aucune formule n’est créée dans le fichier.'}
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
          </>
          )}
          <FormField label="Format" htmlFor="view-export-format">
            <select id="view-export-format" value={drawingPicked ? DRAWING : format} onChange={(e) => setPicked(e.target.value as FormatChoice)}>
              {drawing && <option value={DRAWING}>{drawing.label}</option>}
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
