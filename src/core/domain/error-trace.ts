/**
 * Trace d'une erreur sans donnée personnelle (audit du 21/12/2026, RCD-05) : sa classe et les endroits du code livré où elle
 * est passée, jamais son message. Partagé par la partie locale (journal technique, `tech-log.ts`) et par l'interface
 * (barrière d'erreur, `error-boundary.tsx`), qui ne peut pas importer la partie locale.
 */

/** Classe d'une erreur : des lettres seulement, 40 au plus. */
export const ERROR_NAME_PATTERN = /^[A-Za-z]{1,40}$/;
/**
 * Nom d'un fichier de code seul (jamais un dossier, qui peut porter le nom du compte) suivi du numéro de ligne et, si connu, de
 * la colonne : le code de l'écran est livré compacté sur une ligne, la colonne seule y désigne l'endroit.
 */
export const FRAME_PATTERN = /^[A-Za-z0-9_.-]{1,80}\.[cm]?[jt]sx?:\d{1,7}(?::\d{1,7})?$/;
export const FRAMES_MAX = 5;

/** Vraie erreur (pas un objet de données lancé ou rejeté, dont le champ `name` pourrait être le nom d'une personne). */
function isRealError(error: unknown): error is Error {
  return error instanceof Error || Object.prototype.toString.call(error) === '[object Error]' || (typeof DOMException !== 'undefined' && error instanceof DOMException);
}

/**
 * Classe d'une erreur (RCD-05) : seulement pour une vraie erreur ; son `name` s'il finit par `Error` ou `Exception`, sinon le nom
 * de son constructeur ; des lettres seulement (40 au plus), sinon rien. Jamais le message.
 */
export function errorNameOf(error: unknown): string | undefined {
  if (!isRealError(error)) return undefined;
  const name = (error as { name?: unknown }).name;
  if (typeof name === 'string' && ERROR_NAME_PATTERN.test(name) && /(Error|Exception)$/.test(name)) return name;
  const ctor = (error as { constructor?: { name?: unknown } }).constructor?.name;
  return typeof ctor === 'string' && ERROR_NAME_PATTERN.test(ctor) && ctor !== 'Object' ? ctor : undefined;
}

/**
 * Endroits du code où une erreur est passée (RCD-05) : les lignes « at … » de sa pile, réduites au nom du fichier et au numéro
 * de ligne, avec la colonne (`main.js:1234:56`), cinq au plus. Le message de l'erreur (début de la pile), les noms de fonction et les dossiers
 * (qui peuvent porter le nom du compte) ne sont jamais gardés. Une ligne qui ne se réduit pas ainsi est sautée.
 * Lit aussi la forme des piles de Firefox (`fonction@adresse:ligne:colonne`), sans effet ici mais sans risque.
 */
export function stackFramesOf(error: unknown): string[] | undefined {
  const stack = error && typeof error === 'object' ? (error as { stack?: unknown }).stack : undefined;
  if (typeof stack !== 'string') return undefined;
  // Le message (début de la pile) peut tenir sur plusieurs lignes et imiter une ligne « at … » : l'en-tête est retiré par sa
  // forme exacte (`Classe: message`). S'il ne s'y trouve pas (message changé après la création de l'erreur, classe renommée),
  // la pile n'est pas lue du tout : mieux vaut aucun endroit qu'un morceau de message.
  if (!isRealError(error)) return undefined;
  const message = typeof error.message === 'string' ? error.message : '';
  const header = message === '' ? String(error.name) : `${String(error.name)}: ${message}`;
  if (!stack.startsWith(header)) return undefined;
  const body = stack.slice(header.length);
  const frames: string[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    const v8 = /^at (?:.*?\()?(.+?):(\d+)(?::(\d+))?\)?$/.exec(line);
    const gecko = v8 ? null : /^[^@\s]*@(.+?):(\d+)(?::(\d+))?$/.exec(line);
    const m = v8 ?? gecko;
    if (!m) continue;
    const file = m[1]!.split(/[\\/]/).pop()!.replace(/[?#].*$/, '');
    const frame = m[3] ? `${file}:${m[2]}:${m[3]}` : `${file}:${m[2]}`;
    if (FRAME_PATTERN.test(frame)) frames.push(frame);
    if (frames.length >= FRAMES_MAX) break;
  }
  return frames.length ? frames : undefined;
}
