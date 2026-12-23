/** Initiales d'une personne dans un rond (Frise) : un repère pour l'œil ; le nom entier est toujours écrit ou lu à côté. */
import { Sign } from './icons';

/** « Camille Martin » donne « CM », « Élodie » donne « É » : première lettre du premier et du dernier mot. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/[\s-]+/u).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]![0] ?? '') : '';
  return (first + last).toLocaleUpperCase('fr');
}

/** `name: null` : personne n'est choisi. Les initiales sont dessinées par la feuille (`data-initials`) : elles ne comptent pas comme un texte. */
export function Avatar({ name }: { name: string | null }) {
  return (
    <span className={name ? 'avatar' : 'avatar avatar-none'} data-initials={name ? initialsOf(name) : undefined} aria-hidden="true">
      {!name && <Sign kind="person" />}
    </span>
  );
}
