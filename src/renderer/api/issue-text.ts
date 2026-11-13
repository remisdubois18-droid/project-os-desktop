/**
 * Messages de validation en français pour tout l'écran (AUD-8) : la bibliothèque de schémas (zod) écrit ses refus en anglais
 * (« Too small: expected string to have >=1 characters ») ; l'interface n'en montre jamais un tel texte. Un message déjà
 * français (celui du noyau ou d'un module) n'en a jamais la forme et reste tel quel. Le chemin n'est pas affiché ici : le
 * champ désigné par le chemin porte son message.
 */

/** Formes de zod, ancrées en début de message et sensibles à la casse. */
const ZOD_FORM = /^(Invalid |Too small|Too big|Unrecognized key)/;

const count = (n: string, one: string, many: string): string => (n === '1' ? one : many.replace('{n}', n));

/** Message de validation en français ; un message qui n'est pas de la forme de zod est rendu tel quel. */
export function translateValidationMessage(message: string): string {
  if (!ZOD_FORM.test(message)) return message;
  if (/received undefined/.test(message)) return 'Une information obligatoire est absente.';
  if (/^Invalid option/.test(message)) return 'Le choix indiqué n’est pas l’un de ceux qui sont proposés.';
  if (/^Unrecognized key/.test(message)) return 'Un champ inconnu a été envoyé.';
  const size = /^Too (small|big): expected (\w+) to (?:have|be) (exactly |>=|<=|>|<)?(-?[\d.]+)(?: (characters|items|entries|bytes|elements))?$/.exec(message);
  if (size) {
    const [, way, origin, bound, n = '', unit] = size;
    const few = way === 'small';
    if (origin === 'string') {
      if (bound === 'exactly ') return `Exactement ${n} caractères sont attendus.`;
      return few ? (n === '1' && bound === '>=' ? 'Ce champ ne peut pas rester vide.' : `Au moins ${n} caractères sont attendus.`) : `Au plus ${n} caractères sont permis.`;
    }
    if (unit === 'items' || unit === 'entries' || unit === 'elements') {
      if (bound === 'exactly ') return `Exactement ${n} éléments sont attendus.`;
      return few ? count(n, 'Au moins un élément est attendu.', 'Au moins {n} éléments sont attendus.') : `Au plus ${n} éléments sont permis.`;
    }
    if (bound === '>' || bound === '<') return `La valeur doit être ${few ? 'supérieure' : 'inférieure'} à ${n}.`;
    return `La valeur doit être d’au ${few ? 'moins' : 'plus'} ${n}.`;
  }
  if (/^Invalid input: expected \w+, received/.test(message)) return 'La valeur n’a pas la forme attendue.';
  if (/^Invalid (string|number)/.test(message) || /^Invalid [A-Za-z0-9 .-]+$/.test(message)) return 'Le format de cette valeur n’est pas valide.';
  return 'Cette valeur n’est pas valide.';
}
