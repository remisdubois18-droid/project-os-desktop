/** Champs de la page suivis pour le verrouillage de l'espace (FDP-04) : lesquels, comment les nommer et les lire. */
import type { FieldKind, FieldSaving, TrackedField } from './typing-ledger';
import { typingRecordAt } from './typing-record';

/** Rien à garder : boutons, recherche et filtres (relancés d'un geste, jamais enregistrés). */
const IGNORED_TYPES = new Set(['search', 'button', 'submit', 'reset', 'hidden', 'image']);
const IGNORED_LABEL = /^(rechercher|chercher|filtrer|filtre)\b/i;
/** Jamais recopié, même affiché en clair à la demande : mots de passe, clés d'accès, jetons. */
const SECRET_AUTOCOMPLETE = /password|one-time-code/;
const SECRET_LABEL = /mot de passe|phrase secrète|code secret|clé (d.)?(api|accès|secrète)|jeton|secret/i;

const clean = (s: string): string => s.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
const text = (el: Element | null | undefined): string => clean(el?.textContent ?? '');

/** Champ ou bouton posé dans une étiquette : son contenu (les choix d'une liste, par exemple) n'est pas le nom du champ. */
const CONTROLS = new Set(['SELECT', 'INPUT', 'TEXTAREA', 'BUTTON']);
type NameNode = Pick<Node, 'nodeName' | 'textContent'> & { childNodes: ArrayLike<NameNode> };

/** Nom écrit dans une étiquette, sans les champs et les boutons qu'elle contient (exporté pour l'essai). */
export function labelText(label: NameNode | null | undefined): string {
  const words = (n: NameNode): string =>
    Array.from(n.childNodes, (c) => (CONTROLS.has(c.nodeName) ? ' ' : c.childNodes.length > 0 ? words(c) : (c.textContent ?? ''))).join('');
  return label ? clean(words(label)) : '';
}

function byIds(ids: string | null): string {
  return (ids ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => labelText(document.getElementById(id)))
    .filter(Boolean)
    .join(' ');
}

function legendOf(el: Element): string {
  const group = el.closest('fieldset, [role="radiogroup"], [role="group"]');
  return group ? text(group.querySelector('legend')) || group.getAttribute('aria-label') || byIds(group.getAttribute('aria-labelledby')) : '';
}

/** Nom du champ tel que la personne le lit. */
function labelOf(el: HTMLElement): string {
  const own = byIds(el.getAttribute('aria-labelledby')) || el.getAttribute('aria-label') || labelText((el as HTMLInputElement).labels?.[0]);
  return (own || el.getAttribute('placeholder') || legendOf(el) || 'Saisie sans nom').slice(0, 300);
}

function kindOf(el: HTMLElement, label: string): FieldKind {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'password' || SECRET_AUTOCOMPLETE.test(el.autocomplete) || SECRET_LABEL.test(label)) return 'secret';
    return ['checkbox', 'radio', 'range', 'color', 'file'].includes(el.type) ? 'choice' : 'text';
  }
  if (el instanceof HTMLSelectElement) return 'choice';
  return el instanceof HTMLTextAreaElement ? 'text' : 'rich';
}

function readOf(el: HTMLElement): string | null {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox') return el.checked ? 'Coché' : 'Décoché';
    if (el.type === 'radio') return el.checked ? labelOf(el) : null;
    if (el.type === 'file') return [...(el.files ?? [])].map((f) => f.name).join('\n');
    return el.value;
  }
  if (el instanceof HTMLSelectElement) return [...el.selectedOptions].map((o) => text(o)).join('\n');
  if (el instanceof HTMLTextAreaElement) return el.value;
  return el.innerText.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trimEnd();
}

const FIELDS = 'input, textarea, select, [contenteditable="true"]';
const DIALOG = '[role="dialog"], [role="alertdialog"], dialog';
/** Bouton qui enregistre ou envoie ce que l'écran porte. */
const SUBMIT_LABEL = /^(enregistrer|créer|ajouter|envoyer|valider|appliquer|importer|générer|analyser|confirmer|suivant|continuer)\b/i;

/** Champs du même formulaire (fenêtre, formulaire ou page) que l'endroit donné. */
export function fieldsAround(target: EventTarget | null): HTMLElement[] {
  if (!(target instanceof Element)) return [];
  const zone = target.closest(DIALOG) ?? target.closest('form') ?? target.closest('main');
  return zone ? [...zone.querySelectorAll<HTMLElement>(FIELDS)].filter((el) => fieldAt(el) === el) : [];
}

/** Bloc où un geste a lieu, du plus proche au plus large. */
const BLOCK = `li, fieldset, section, article, ${DIALOG}, main`;

/**
 * Champs du même formulaire que le geste, parmi ceux dont la valeur est partie : la même date peut avoir été tapée à deux endroits. Dans un
 * formulaire, ses champs seuls ; sinon ceux du plus petit bloc qui en contient. Un champ qui n'est plus à l'écran ne peut être écarté.
 */
export function nearGesture(gesture: Element | null): (fields: readonly object[]) => readonly object[] {
  const form = (gesture as HTMLButtonElement | null)?.form ?? gesture?.closest('form') ?? null;
  const dialog = gesture?.closest(DIALOG) ?? null;
  const blocks: Element[] = [];
  for (let b = gesture?.closest(BLOCK); b; b = b.parentElement?.closest(BLOCK)) blocks.push(b);
  return (fields) => {
    const all = fields as readonly HTMLElement[];
    const shown = all.filter((f) => f.isConnected);
    const own = form ? shown.filter((f) => form.contains(f) || (f as HTMLInputElement).form === form) : [];
    // Geste d'une fenêtre de confirmation : il envoie la saisie de l'écran d'en dessous.
    const others = form ? shown.filter((f) => f.closest(DIALOG) !== dialog) : shown;
    const block = form ? undefined : blocks.find((b) => shown.some((f) => b.contains(f)));
    const near = own.length > 0 ? own : others.filter((f) => !block || block.contains(f));
    return all.filter((f) => !f.isConnected || near.includes(f));
  };
}

function awaitsButton(el: HTMLElement): boolean {
  const zone = el.closest('form, article, section, .card');
  return zone !== null && [...zone.querySelectorAll('button')].some((b) => !b.disabled && SUBMIT_LABEL.test(text(b)));
}

/** Champ suivi où se passe l'événement ; `null` : rien à suivre. */
export function fieldAt(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  const el = target.closest<HTMLElement>(FIELDS);
  if (!el || el.closest('[role="search"], [data-typing-ignored]')) return null;
  if (el instanceof HTMLInputElement && IGNORED_TYPES.has(el.type)) return null;
  if (el.getAttribute('role') === 'searchbox' || IGNORED_LABEL.test(labelOf(el))) return null;
  return el;
}

/**
 * Écran qui enregistre chaque champ seul (fiche d'un élément) : cadre du champ, qui dit où en est sa valeur (`data-typing-saving`). Il ne
 * vaut que pour le contrôle nommé par `data-typing-control`, pas pour une saisie à part posée dans le même cadre (nom d'une nouvelle
 * personne, fenêtre d'un lien).
 */
function savingFrame(el: HTMLElement): HTMLElement | null {
  const frame = el.closest<HTMLElement>('[data-typing-control]');
  const control = frame?.dataset.typingControl;
  if (!frame || !control || !el.closest(`[id="${CSS.escape(control)}"]`)) return null;
  return el.closest(DIALOG) === frame.closest(DIALOG) ? frame : null;
}

/**
 * Éditeur qui garde lui-même sa saisie pendant l'écriture (`ownCopy`, `draft-copy.tsx`). Une fenêtre ouverte par-dessus n'est pas dans sa
 * copie tant qu'elle n'est pas validée.
 */
const ownCopyOf = (el: Element): string | null => el.closest(`${DIALOG}, [data-own-copy]`)?.getAttribute('data-own-copy') ?? null;
/** Champ que le filet commun laisse de côté ; `data-typing-private` : rien n'est gardé avant l'envoi (un bulletin anonyme porterait son heure). */
const isApart = (el: Element): boolean => ownCopyOf(el) !== null || el.closest('[data-typing-private]') !== null;

/** Un mot de passe montré en clair (« Afficher le mot de passe ») reste un mot de passe. */
const secrets = new WeakSet<HTMLElement>();

export function trackedField(el: HTMLElement): TrackedField {
  const label = labelOf(el);
  const choice = el instanceof HTMLInputElement && el.type === 'radio';
  const dialog = el.closest(DIALOG);
  const kind = secrets.has(el) ? 'secret' : kindOf(el, label);
  if (kind === 'secret') secrets.add(el);
  // Noté dès maintenant : un éditeur remplacé (texte mis en forme, puis texte avec ses marques) quitte la page, son cadre reste.
  const frame = savingFrame(el);
  const record = typingRecordAt(el);
  let apart = isApart(el);
  return {
    // Une case ou un bouton radio garde son identité par l'élément : plusieurs partagent parfois le même groupe.
    id: frame?.dataset.typingControl ?? el.id,
    kind,
    inDialog: dialog !== null,
    label: () => (el.isConnected ? (choice ? legendOf(el) || 'Choix' : labelOf(el)) : label),
    about: () => (el.isConnected ? typingRecordAt(el) : record),
    connected: () => el.isConnected,
    present: () => el.isConnected || dialog?.isConnected === true,
    awaitsButton: () => awaitsButton(el),
    apart: () => (el.isConnected ? (apart = isApart(el)) : apart),
    sheltered: () => el.isConnected && ownCopyOf(el) === 'sheltered',
    brief: el instanceof HTMLInputElement,
    saving: () => (frame?.dataset.typingSaving as FieldSaving | undefined) ?? null,
    // Un secret n'est jamais lu : seulement « rempli » ou non.
    read: () => (kind === 'secret' ? ((el as HTMLInputElement).value ? '•' : '') : readOf(el)),
  };
}
