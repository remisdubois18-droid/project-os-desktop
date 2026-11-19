/**
 * Lien d'un texte riche en lecture (EDITEUR, étapes 4 et 5). Ce fichier n'importe pas Lexical : il sert à la lecture seule, hors du
 * morceau de l'éditeur. Étape 4 : le lien se voit et dit où il mène ; il n'ouvre rien encore.
 */
import { richLinkTitle } from './labels';
import './rich-link.css';

export function RichLinkButton({ text, address }: { text: string; address: string }) {
  return (
    <span className="rich-link" data-rich-link="" title={richLinkTitle(address)}>
      {text}
    </span>
  );
}
