/**
 * Saisie des mots de la feuille de secours (D-485) : un champ numéroté par mot, comme sur la feuille. Espace passe au mot suivant ; une
 * liste collée se répartit toute seule. Un mot qui n'est pas de la feuille est signalé à sa place.
 *
 * Les mots ne sont tenus que par l'écran appelant, en mémoire : `data-typing-ignored` les tient hors des copies d'une saisie en cours.
 */
import { useEffect, useId, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { foldRecoveryWord, RECOVERY_WORD_COUNT, splitRecoveryWords } from '../../../core/domain/recovery-key';
import { FormField } from '../ui';
import './recovery.css';

export const emptyRecoveryWords = (): string[] => Array.from({ length: RECOVERY_WORD_COUNT }, () => '');
export const recoveryWordsComplete = (words: readonly string[]): boolean => words.every((w) => foldRecoveryWord(w) !== '');

/** Numéros des mots refusés par l'ouverture (`details.unknownWords`, à partir de 1). */
export function unknownWordsOf(e: { details?: unknown } | null | undefined): number[] {
  const unknown = (e?.details as { unknownWords?: unknown } | undefined)?.unknownWords;
  return Array.isArray(unknown) ? unknown.filter((n): n is number => typeof n === 'number') : [];
}

export function RecoveryWordsInput({ words, onChange, unknown, disabled }: { words: readonly string[]; onChange: (words: string[]) => void; unknown: readonly number[]; disabled: boolean }) {
  const id = useId();
  const box = useRef<HTMLFieldSetElement>(null);
  const focusAt = (i: number) => box.current?.querySelectorAll('input')[Math.min(i, words.length - 1)]?.focus();

  // Mots refusés : le curseur va au premier, une fois les champs de nouveau actifs.
  const firstUnknown = unknown[0];
  useEffect(() => {
    if (firstUnknown !== undefined && !disabled) box.current?.querySelectorAll('input')[firstUnknown - 1]?.focus();
  }, [firstUnknown, disabled]);

  /** Répartit plusieurs mots à partir du champ `from`. */
  const spread = (from: number, list: readonly string[]) => {
    const next = [...words];
    list.slice(0, words.length - from).forEach((w, k) => (next[from + k] = w));
    onChange(next);
    focusAt(from + list.length);
  };
  const typed = (i: number, value: string) => {
    const list = splitRecoveryWords(value);
    if (list.length > 1) return spread(i, list);
    onChange(words.with(i, value.trim()));
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== ' ') return;
    e.preventDefault();
    if (words[i]) focusAt(i + 1);
  };
  const onPaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    const list = splitRecoveryWords(e.clipboardData.getData('text'));
    if (list.length < 2) return;
    e.preventDefault();
    spread(list.length === words.length ? 0 : i, list);
  };

  return (
    <fieldset className="recovery-inputs" ref={box} disabled={disabled} data-typing-ignored data-recovery-words>
      <legend>Les {words.length} mots de la feuille, dans l’ordre</legend>
      <p className="muted small">Majuscules et accents ne comptent pas. La touche Espace passe au mot suivant.</p>
      <div className="recovery-inputs-grid">
        {words.map((w, i) => (
          // Liste fixe : la place du mot est son identité.
          <FormField key={i} label={`Mot ${i + 1}`} htmlFor={`${id}-${i}`} error={unknown.includes(i + 1) ? 'Ce mot n’est pas sur la feuille : relisez-le.' : undefined}>
            <input
              id={`${id}-${i}`}
              value={w}
              autoFocus={i === 0}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={200}
              onChange={(e) => typed(i, e.target.value)}
              onKeyDown={(e) => onKey(i, e)}
              onPaste={(e) => onPaste(i, e)}
            />
          </FormField>
        ))}
      </div>
    </fieldset>
  );
}
