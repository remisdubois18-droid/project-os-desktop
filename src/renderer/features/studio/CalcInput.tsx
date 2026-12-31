/**
 * Un calcul comparé par une condition (D-1421), écrit comme une formule. Tant que le texte ne se lit pas, le dernier calcul valable reste en
 * place et la phrase dit quoi corriger.
 */
import { useState } from 'react';
import type { Expression, FieldDef } from '../../../core/contracts/method';
import { FORMULA_TEXT_MAX, formulaText, readFormula } from '../../../core/studio/formula-text';
import './studio-souris.css';

export function CalcInput({ id, label, value, fields, onChange }: { id: string; label: string; value: Expression; fields: FieldDef[]; onChange: (value: Expression) => void }) {
  const [typed, setTyped] = useState<{ text: string; of: string } | null>(null);
  // Le calcul d'une condition n'appartient à aucun champ.
  const ctx = { self: { key: '', label: '', type: 'number' } as FieldDef, fields };
  const now = JSON.stringify(value);
  const mine = typed && typed.of === now ? typed : null;
  const written = formulaText(value, ctx);
  const text = mine?.text ?? written?.slice(1) ?? '';
  const read = mine ? readFormula(text, ctx) : null;
  const said = read?.error ?? (written === null && !mine ? 'Ce calcul ne s’écrit pas en texte : en écrire un autre le remplace.' : null);
  return (
    <span className="studio-calc">
      <input
        id={id}
        aria-label={label}
        value={text}
        maxLength={FORMULA_TEXT_MAX}
        spellCheck={false}
        autoComplete="off"
        placeholder="[Quantité]*[Prix]"
        aria-invalid={read?.error ? true : undefined}
        aria-describedby={said ? `${id}-said` : undefined}
        onChange={(e) => {
          const next = readFormula(e.target.value, ctx);
          setTyped({ text: e.target.value, of: next.formula ? JSON.stringify(next.formula) : now });
          if (next.formula && JSON.stringify(next.formula) !== now) onChange(next.formula);
        }}
      />
      {said && (
        <span id={`${id}-said`} role="status" className={read?.error ? 'formula-error' : 'muted small'}>
          {said}
        </span>
      )}
    </span>
  );
}
