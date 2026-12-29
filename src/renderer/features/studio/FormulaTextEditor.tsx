/**
 * La formule s'écrit comme dans un tableur (D-1090). Tant qu'elle ne se lit pas, la dernière formule valable reste en place, et l'erreur dit
 * quoi corriger. Une liste propose les champs et les fonctions pendant la frappe : flèches et Entrée, ou un clic.
 */
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Expression } from '../../../core/contracts/method';
import type { ExpressionContext } from '../../../core/studio/expression-editing';
import { FORMULA_FUNCTIONS, FORMULA_TEXT_MAX, fieldName, formulaHints, formulaText, readFormula, type FormulaHint } from '../../../core/studio/formula-text';
import './studio-souris.css';

export function FormulaTextEditor({ formula, ctx, onChange, idBase }: { formula: Expression; ctx: ExpressionContext; onChange: (formula: Expression) => void; idBase: string }) {
  const own = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [typed, setTyped] = useState<{ text: string; /** Formule que ce texte a donnée, ou qu'il attend de remplacer. */ of: string } | null>(null);
  const [caret, setCaret] = useState<number | null>(null);
  const [at, setAt] = useState(0);
  const target = useRef<number | null>(null);
  const now = JSON.stringify(formula);
  // Changée ailleurs (listes, « Annuler ») : le texte suit la formule ; sinon il reste tel que la personne l'a écrit.
  const mine = typed && typed.of === now ? typed : null;
  const written = formulaText(formula, ctx);
  const text = mine?.text ?? written ?? '';
  const read = mine ? readFormula(text, ctx) : null;
  const { from, hints } = caret === null ? { from: 0, hints: [] as FormulaHint[] } : formulaHints(text, caret, ctx);
  const chosen = Math.min(at, hints.length - 1);

  useLayoutEffect(() => {
    if (target.current === null) return;
    box.current?.focus();
    box.current?.setSelectionRange(target.current, target.current);
    target.current = null;
  });

  const write = (next: string) => {
    const r = readFormula(next, ctx);
    setTyped({ text: next, of: r.formula ? JSON.stringify(r.formula) : now });
    if (r.formula && JSON.stringify(r.formula) !== now) onChange(r.formula);
  };
  const insert = (h: Pick<FormulaHint, 'insert' | 'back'>, start: number, end: number) => {
    // Une fonction choisie devant une parenthèse déjà écrite n'en ajoute pas une seconde.
    const twice = h.insert.endsWith('()') && text[end] === '(';
    const word = twice ? h.insert.slice(0, -2) : h.insert;
    const tail = h.insert.startsWith('[') && text[end] === ']' ? end + 1 : end;
    target.current = start + word.length + (twice ? 1 : -h.back);
    write(text.slice(0, start) + word + text.slice(tail));
    setCaret(null);
  };
  const key = (e: KeyboardEvent) => {
    if (hints.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setAt((chosen + (e.key === 'ArrowDown' ? 1 : -1) + hints.length) % hints.length);
    else if (e.key === 'Enter') insert(hints[chosen]!, from, caret!);
    else if (e.key === 'Escape') setCaret(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const put = (h: Pick<FormulaHint, 'insert' | 'back'>) => {
    const el = box.current;
    insert(h, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length);
  };

  if (written === null && !mine) return <p className="muted small">Cette formule contient une condition ou un nombre que le texte ne sait pas écrire : réglez-la avec les listes ci-dessous.</p>;
  return (
    <div className="formula-text">
      <div className="studio-label">
        <label htmlFor={`${idBase}-text`}>Formule</label>
        <div className="formula-text-box">
          <textarea
            id={`${idBase}-text`}
            ref={box}
            rows={2}
            spellCheck={false}
            autoComplete="off"
            maxLength={FORMULA_TEXT_MAX}
            value={text}
            aria-invalid={read?.error ? true : undefined}
            aria-describedby={`${own}-said`}
            aria-autocomplete="list"
            aria-controls={hints.length > 0 ? `${own}-hints` : undefined}
            aria-activedescendant={hints.length > 0 ? `${own}-hint-${chosen}` : undefined}
            onChange={(e) => {
              setCaret(e.target.selectionStart);
              setAt(0);
              write(e.target.value);
            }}
            onKeyDown={key}
            onBlur={() => setCaret(null)}
            onClick={() => setCaret(null)}
          />
          {hints.length > 0 && (
            <ul id={`${own}-hints`} className="formula-hints" role="listbox" aria-label="Champs et fonctions">
              {hints.map((h, i) => (
                <li
                  key={h.label}
                  id={`${own}-hint-${i}`}
                  role="option"
                  aria-selected={i === chosen}
                  // Le champ garde le curseur : un clic écrit, sans le quitter.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insert(h, from, caret!);
                  }}
                >
                  <span className="formula-hint-name">{h.label}</span>
                  <span className="muted small">{h.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p id={`${own}-said`} role="status" className={read?.error ? 'formula-error' : 'muted small'}>
        {read?.error ? (
          <>
            {read.error}{' '}
            {read.at < text.length && (
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  box.current?.focus();
                  box.current?.setSelectionRange(read.at, text.length);
                }}
              >
                Montrer l’endroit
              </button>
            )}{' '}
            La dernière formule valable reste en place.
          </>
        ) : (
          'Comme dans un tableur : les champs entre crochets, un point-virgule entre deux valeurs, les textes entre guillemets.'
        )}
      </p>
      <div className="composer-palette" role="group" aria-label="Champs à mettre dans la formule">
        {ctx.fields
          .filter((f) => f.key !== ctx.self.key && ['number', 'date', 'enum', 'boolean', 'text'].includes(f.type))
          .slice(0, 12)
          .map((f) => (
            <button key={f.key} type="button" className="composer-chip" title="Mettre ce champ dans la formule" onClick={() => put({ insert: fieldName(f.key, ctx.fields), back: 0 })}>
              {f.label || f.key}
            </button>
          ))}
      </div>
      <details className="studio-details">
        <summary>Fonctions</summary>
        <dl className="formula-functions">
          {FORMULA_FUNCTIONS.map((f) => (
            <div key={f.name}>
              <dt>
                <button type="button" className="link-button" onClick={() => put({ insert: `${f.name}()`, back: 1 })}>
                  {f.usage}
                </button>
              </dt>
              <dd className="muted small">{f.help}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
