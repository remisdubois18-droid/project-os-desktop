/** D-882 : ce qui s'écrit dans le document quand la donnée reliée est vide. */
import type { EmptyChoice } from '../../../core/contracts/api/documents';
import { LIST_EMPTY } from '../../../core/documents/missing-marker';

const WORDS: Record<EmptyChoice, string> = { mark: '« À compléter »', blank: 'Rien', dash: 'Un tiret' };
const CHOICES = Object.keys(WORDS) as EmptyChoice[];
/** Une valeur seule n'a pas le même choix d'office partout : son en-tête reste vide. */
const USUAL = '';

/** `column` : case d'une liste, vide d'office. `onChange(undefined)` : le choix d'office. */
export function EmptyChoiceSelect({ id, name, value, column = false, disabled, onChange }: { id: string; name: string; value: EmptyChoice | undefined; column?: boolean; disabled: boolean; onChange: (choice: EmptyChoice | undefined) => void }) {
  return (
    <select id={id} aria-label={`Si « ${name} » est vide`} value={value ?? (column ? LIST_EMPTY : USUAL)} disabled={disabled} onChange={(e) => onChange(e.target.value === (column ? LIST_EMPTY : USUAL) ? undefined : (e.target.value as EmptyChoice))}>
      {!column && <option value={USUAL}>« À compléter », et rien en en-tête ou en pied de page</option>}
      {CHOICES.map((c) => (
        <option key={c} value={c}>
          {WORDS[c]}
          {column || c === 'dash' ? '' : ' partout'}
        </option>
      ))}
    </select>
  );
}
