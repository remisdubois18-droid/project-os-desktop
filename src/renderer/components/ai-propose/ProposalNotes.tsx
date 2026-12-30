/** Ce qu'une proposition de l'IA n'a pas repris, rappelé dans la fenêtre où la personne la règle. */
export function ProposalNotes({ notes }: { notes: readonly string[] | undefined }) {
  if (!notes || notes.length === 0) return null;
  return (
    <ul className="rule rule-warning ai-propose-notes" data-testid="proposal-notes">
      {notes.map((n) => <li key={n}>{n}</li>)}
    </ul>
  );
}
