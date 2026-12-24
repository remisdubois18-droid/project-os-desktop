/** Mots de contrôle, écrits en grand : ils se lisent à voix haute d'un ordinateur à l'autre. */
export function ControlWord({ word }: { word: string }) {
  return (
    <p className="team-control-word" data-testid="team-control-word">
      {word}
    </p>
  );
}
