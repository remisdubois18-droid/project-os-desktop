/**
 * Feuille du PDF d'un grand schéma (D-1423). N'apparaît que si le texte serait trop petit sur une page A4 : une page A3, plusieurs pages A4
 * après une vue d'ensemble, ou une page A4 quand même. La taille du texte est écrite pour chaque choix.
 */
import { useState } from 'react';
import type { AnyDiagramModel } from '../../../core/diagrams';
import { DIAGRAM_SHEETS, diagramTiles, printedTextSize, READABLE_PT, type DiagramSheet, type DrawingSize } from '../../../core/documents/diagram-sheets';
import { Button, Modal } from '../../components/ui';
import '../../components/print/print.css';

export interface LargeDrawing extends DrawingSize {
  model: AnyDiagramModel;
}

const points = (size: number) => {
  const n = Math.max(1, Math.round(size));
  return `texte d’environ ${n} point${n > 1 ? 's' : ''}${size < READABLE_PT ? ', difficile à lire' : ''}`;
};

/** Ce que chaque feuille donnerait. */
export function sheetChoices(drawing: LargeDrawing): { key: DiagramSheet; label: string; detail: string }[] {
  const { tiles, text } = diagramTiles(drawing.model, drawing);
  const choices: Record<DiagramSheet, { label: string; detail: string }> = {
    a4: { label: 'Une page A4', detail: points(printedTextSize(drawing, 'a4')) },
    a3: { label: 'Une page A3', detail: points(printedTextSize(drawing, 'a3')) },
    'a4-several': { label: `${tiles.length + 1} pages A4`, detail: `une vue d’ensemble et ${tiles.length} parties, ${points(text)}` },
  };
  // Un seul morceau serait la même page : le choix ne se propose pas.
  return DIAGRAM_SHEETS.filter((key) => key !== 'a4-several' || tiles.length > 1).map((key) => ({ key, ...choices[key] }));
}

/** Procédure à couloirs toute en longueur : une autre disposition la rend plus lisible que n'importe quelle feuille. */
const longRow = ({ model, width, height }: LargeDrawing) => model.kind === 'procedure' && (model.lanes ?? []).length > 0 && width > 3 * height;

export function SheetDialog({ drawing, onChoose, onClose }: { drawing: LargeDrawing; onChoose: (sheet: DiagramSheet) => void; onClose: () => void }) {
  const choices = sheetChoices(drawing);
  const [sheet, setSheet] = useState<DiagramSheet>(printedTextSize(drawing, 'a3') >= READABLE_PT ? 'a3' : choices.at(-1)!.key);
  return (
    <Modal
      title="Quelle feuille pour ce PDF ?"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" onClick={() => onChoose(sheet)} data-autofocus="" data-testid="diagram-sheet-export">
            Exporter
          </Button>
        </>
      }
    >
      <p className="muted">Ce schéma est grand : sur une page A4, son texte serait trop petit pour se lire facilement.</p>
      <fieldset className="screen-export-formats">
        <legend>Feuille</legend>
        {choices.map(({ key, label, detail }) => (
          <label key={key} className="checkbox">
            <input type="radio" name="diagram-sheet" value={key} checked={sheet === key} onChange={() => setSheet(key)} data-testid={`diagram-sheet-${key}`} />
            {label} <span className="muted small">({detail})</span>
          </label>
        ))}
      </fieldset>
      {longRow(drawing) && <p className="small muted">« Disposer sur plusieurs rangées », au-dessus du schéma, donne aussi un texte plus grand.</p>}
    </Modal>
  );
}
