/** Point de départ d'une procédure (D-963) : un tableau d'étapes collé d'un tableur. */
import { useRef, useState } from 'react';
import { DIAGRAM_LIMITS, procedureFromTable, type DiagramModel } from '../../../core/diagrams';
import { plural } from '../../../core/domain/text';
import { toApiError } from '../../api/client';
import { Button, FormField } from '../../components/ui';

const some = (list: readonly string[]) => `${list.slice(0, 5).map((t) => `« ${t} »`).join(', ')}${list.length > 5 ? ` et ${list.length - 5} de plus` : ''}`;

export function ProcedureStart({ taken, onChange }: { taken: DiagramModel | null; onChange: (model: DiagramModel | null) => void }) {
  const [pasted, setPasted] = useState('');
  const [said, setSaid] = useState('');
  /** Le bouton cliqué disparaît avec sa partie : la saisie reste ici, pas en tête de fenêtre. */
  const root = useRef<HTMLDivElement>(null);
  const take = () => {
    try {
      const table = procedureFromTable(pasted);
      onChange(table.model);
      setPasted('');
      root.current?.focus();
      const lanes = table.model.lanes?.length ?? 0;
      setSaid(
        [
          `${plural(table.model.nodes.length, 'étape reprise', 'étapes reprises')}, ${plural(table.model.edges.length, 'flèche', 'flèches')}${lanes > 0 ? `, ${plural(lanes, 'couloir', 'couloirs')}` : ''}.`,
          table.unknown.length > 0 ? `Suites introuvables, à relier sur le dessin : ${some(table.unknown)}.` : '',
          table.doubled.length > 0 ? `Numéros écrits deux fois, la première ligne compte : ${some(table.doubled)}.` : '',
          table.shapes.length > 0 ? `Formes inconnues, choisies d’après l’étape : ${some(table.shapes)}.` : '',
          table.ignored.length > 0 ? `Colonnes non reprises : ${some(table.ignored)}.` : '',
          table.nameless > 0 ? `${plural(table.nameless, 'ligne sans texte d’étape, laissée', 'lignes sans texte d’étape, laissées')} de côté.` : '',
          table.cut.length > 0 ? `Textes trop longs, coupés à ${DIAGRAM_LIMITS.labelChars} signes : ${some(table.cut)}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    } catch (e) {
      setSaid(toApiError(e).message);
    }
  };
  return (
    <div className="form-field" ref={root} tabIndex={-1} data-testid="diagram-procedure-start">
      {!taken && (
        <details>
          <summary>Partir d’un tableau d’étapes</summary>
          <FormField label="Tableau copié d’Excel" htmlFor="diagrams-steps-paste" hint="Une ligne par étape. Colonnes : N°, Étape, Acteur, Suite. Dans Suite, écrivez « 5 », ou « Oui : 5 ; Non : 3 ». Laissée vide, elle mène à la ligne d’en dessous.">
            <textarea id="diagrams-steps-paste" rows={6} value={pasted} onChange={(e) => setPasted(e.target.value)} />
          </FormField>
          <div className="diagrams-row-inline">
            <Button size="sm" onClick={take} disabled={pasted.trim() === ''} data-testid="diagram-steps-take">
              Reprendre ce tableau
            </Button>
          </div>
        </details>
      )}
      <p className="small" role="status" aria-live="polite">
        {said}
      </p>
      {taken && (
        <Button
          size="sm"
          onClick={() => {
            onChange(null);
            setSaid('Tableau retiré.');
            root.current?.focus();
          }}
        >
          Ne plus partir du tableau
        </Button>
      )}
    </div>
  );
}
