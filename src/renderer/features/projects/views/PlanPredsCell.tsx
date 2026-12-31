/**
 * Case « Prédécesseurs » du tableau du planning (D-1392) : elle se lit, et se tape comme dans Microsoft Project. Entrée ou la sortie du champ enregistre,
 * Échap abandonne, une case vidée retire les liens montrés. Une saisie refusée, ici ou par le service, reste dans le champ avec la raison : rien n'a été
 * écrit. Entrée la relance : la raison a pu disparaître entre-temps.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { PREDS_EXAMPLE, PREDS_MAX } from './plan-preds';
import type { PredsCellText } from './plan-preds-write';

interface PlanPredsCellProps {
  label: string;
  cell: PredsCellText;
  busy: boolean;
  /** Le champ vient de se fermer : le bouton est revenu à sa place. */
  onClosed: () => void;
  /** Liens changés ailleurs pendant la saisie. */
  onStale: () => void;
  /** Rend pourquoi la saisie est refusée, ou `null` ; une promesse : la saisie s'écrit, et le service peut encore la refuser. */
  onCommit: (text: string) => PredsAnswer;
}
export type PredsAnswer = string | null | Promise<string | null>;

interface Draft {
  from: string;
  text: string;
  refused: string | null;
  /** Écriture en cours : le champ se lit seulement. */
  sending?: true;
}

export function PlanPredsCell({ label, cell: { text, rest, editable }, busy, onClosed, onStale, onCommit }: PlanPredsCellProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const open = draft !== null;
  const closed = useRef(onClosed);
  closed.current = onClosed;
  useLayoutEffect(() => {
    if (!open) closed.current();
  }, [open]);
  const all = [text, rest].filter(Boolean).join(' ; ');
  const shown = (
    <>
      {text}
      {rest && <span className="muted">{text ? ` ; ${rest}` : rest}</span>}
    </>
  );
  if (!editable) return <span title={all || undefined}>{shown}</span>;
  if (!draft)
    return (
      <button
        type="button"
        className="plan-table-value"
        title={all || undefined}
        aria-label={`${label} : ${all || 'aucun'}. Changer`}
        aria-disabled={busy || undefined}
        onClick={() => !busy && setDraft({ from: text, text, refused: null })}
        onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
      >
        {shown}
      </button>
    );
  const commit = (again: boolean) => {
    if (draft.sending) return;
    const typed = draft.text.trim();
    if (typed === draft.from || typed === text) return setDraft(null);
    if (text !== draft.from) {
      setDraft(null);
      return onStale();
    }
    // Une saisie déjà refusée ne redit pas sa faute à la sortie du champ ; Entrée la relance.
    if (draft.refused !== null && !again) return;
    const answer = onCommit(typed);
    const after = (refused: string | null): Draft | null => (refused === null ? null : { ...draft, refused });
    if (!(answer instanceof Promise)) return setDraft(after(answer));
    const sent: Draft = { ...draft, refused: null, sending: true };
    setDraft(sent);
    // Échap pendant l'écriture a fermé le champ : la réponse ne le rouvre pas.
    void answer.then((refused) => setDraft((now) => (now === sent ? after(refused) : now)));
  };
  return (
    <input
      type="text"
      className="plan-table-input"
      maxLength={PREDS_MAX}
      placeholder={PREDS_EXAMPLE}
      aria-label={label}
      aria-invalid={draft.refused !== null || undefined}
      aria-busy={draft.sending}
      readOnly={draft.sending}
      title={draft.refused ?? (rest ? `Reste tel quel : ${rest}` : undefined)}
      value={draft.text}
      autoFocus
      autoComplete="off"
      spellCheck={false}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft({ ...draft, text: e.target.value, refused: null })}
      onBlur={() => commit(false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          // Sans quoi la même touche presserait aussi le bouton revenu à la place du champ.
          e.preventDefault();
          if (!e.repeat) commit(true);
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          setDraft(null);
        }
      }}
    />
  );
}
