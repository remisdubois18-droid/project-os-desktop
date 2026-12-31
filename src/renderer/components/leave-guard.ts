/**
 * Gardes de saisie non enregistrée (UI-02) : registre des formulaires « salis » de l'écran courant. La navigation
 * (`setLeaveGuard`, asynchrone) reçoit une confirmation unique composée ; l'écran consulte aussi les gardes avant un
 * changement de contexte interne (onglet, autre fiche) pour proposer le dialogue de sortie (`ConfirmClose`).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { FieldValue } from '../../core/contracts/entities';
import type { FieldDef } from '../../core/contracts/method';
import { NavigationContext } from '../shell/navigation';
import { askConfirm } from './confirm-dialog';
import { nextRank } from './typing-ledger';
import { LEAVE_TITLE, windowTyping } from './window-typing';

export const LEAVE_FORM_MESSAGE = 'Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?';
export const LEAVE_OR_SAVE_MESSAGE = 'Des modifications ne sont pas enregistrées. Que souhaitez-vous faire ?';
export const SAVE_AND_LEAVE = 'Enregistrer et quitter';

/** Garde d'un formulaire : `dirty` dit s'il y a quelque chose à perdre ; `save` tente d'enregistrer (facultatif). */
export interface DirtyGuard {
  dirty(): boolean;
  /** « Enregistrer et fermer » proposé seulement quand la fonction est présente ; vrai si l'enregistrement a réussi. */
  save?(): Promise<boolean>;
  /** Ce que devient la saisie si l'espace se verrouille tout seul (FDP-04, D-465) ; `copy` par défaut. Voir `LockChoice`. */
  onLock?: LockChoice | undefined;
  /** Rang d'ouverture du formulaire (`nextRank`) : les frappes suivantes sont à lui. */
  since?: number | undefined;
  /** Saisie faite dans une fiche (`InSheet`) : la fiche en répond, pas la page. */
  inSheet?: boolean;
  /** Copie que l'éditeur tient pendant l'écriture. */
  kept?: KeptCopy | undefined;
}

/** Copie tenue par un éditeur (`useDraftCopy`). */
export interface KeptCopy {
  /** Elle vient d'être faite pour le verrouillage, et rien n'a changé depuis : les champs n'ont pas à être copiés. */
  isSheltered: () => boolean;
  /** La personne a accepté de quitter sans enregistrer : la copie part. Absent : elle attend dans l'écran. */
  drop?: () => void;
}

/** Vrai pour tout ce qu'une fiche affiche. Posée à côté de la page (D-1385), elle reste quand la page change, et ses saisies avec elle. */
export const InSheet = createContext(false);

/** Fiche ouverte : `leave` fait ce que fait « Fermer », puis `go` si plus rien n'est à perdre ou si la personne l'accepte, sinon `stay`. */
export interface OpenSheet {
  leave(go: () => void, stay: () => void): void;
}
const sheets: OpenSheet[] = [];
export function registerSheet(sheet: OpenSheet): () => void {
  sheets.push(sheet);
  return () => void sheets.splice(sheets.indexOf(sheet), 1);
}

/**
 * Au verrouillage de l'espace : `copy` = les champs touchés vont dans une copie de secours, proposée à la réouverture ; `save` =
 * enregistré par `save` (brouillon ou nouvelle version, jamais une création ni un envoi) ; `refuse` = saisie faite par des boutons,
 * qu'une copie des champs ne rendrait pas : l'espace reste ouvert et le dit.
 */
export type LockChoice = 'copy' | 'save' | 'refuse';

const guards = new Map<number, DirtyGuard>();
let seq = 0;

/** Gardes « sales » en ce moment, dans l'ordre d'enregistrement (la fiche au premier plan en dernier). */
export function dirtyGuards(): DirtyGuard[] {
  return [...guards.values()].filter((g) => g.dirty());
}

/** Saisies que rien ne protège à la sortie de l'écran, mais qu'un verrouillage automatique ne doit pas perdre (FDP-04). */
const lockOnly = new Set<DirtyGuard>();

/** Saisies à mettre à l'abri avant un verrouillage : les formulaires modifiés, et les saisies déclarées pour lui seul. */
export function guardsForLock(): DirtyGuard[] {
  return [...dirtyGuards().filter((g) => !g.kept?.isSheltered()), ...[...lockOnly].filter((g) => g.dirty())];
}

/** Déclare une saisie pour le verrouillage seulement : la sortie de l'écran ne change pas. */
export function useLockSave(dirty: boolean, save: () => Promise<boolean>): void {
  useLockGuard(dirty, 'save', save);
}

/** Même chose, avec le sort choisi : `copy` (champs), `refuse` (saisie faite aussi par des boutons, des lignes ajoutées ou retirées). */
export function useLockGuard(dirty: boolean, onLock: LockChoice, save?: () => Promise<boolean>): void {
  const ref = useRef({ dirty, save });
  ref.current = { dirty, save };
  const since = useRef(0);
  since.current ||= nextRank();
  useEffect(() => {
    const guard: DirtyGuard = { onLock, since: since.current, dirty: () => ref.current.dirty, get save() { return ref.current.save; } };
    lockOnly.add(guard);
    return () => void lockOnly.delete(guard);
  }, [onLock]);
}

let leaving: Promise<boolean> | null = null;

/**
 * La question elle-même, une seule fenêtre à la fois : une demande de plus pendant qu'elle est ouverte reçoit la même réponse. `save` :
 * « Enregistrer et quitter » est proposé aussi.
 */
export function askLeaveForm(save?: () => Promise<boolean>): Promise<boolean> {
  leaving ??= askConfirm({
    title: LEAVE_TITLE,
    message: save ? LEAVE_OR_SAVE_MESSAGE : LEAVE_FORM_MESSAGE,
    confirmLabel: 'Quitter sans enregistrer',
    cancelLabel: 'Continuer la saisie',
    ...(save ? { save: { label: SAVE_AND_LEAVE, run: save } } : {}),
  }).finally(() => {
    leaving = null;
  });
  return leaving;
}

/** Ajouts partis et pas encore confirmés : ils ne sont pas une saisie à perdre, la sortie les attend au lieu de poser la question. */
const sends = new Set<Promise<unknown>>();
/** Au-delà, la question est posée : l'espace ne répond pas. */
export const SENDS_WAIT_MS = 5_000;

export function trackSend(sent: Promise<unknown>): void {
  sends.add(sent);
  const done = () => void sends.delete(sent);
  sent.then(done, done);
}

/** Attend les ajouts en cours ; `null` s'il n'y en a aucun. */
export function sendsDone(): Promise<unknown> | null {
  if (sends.size === 0) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([Promise.allSettled([...sends]), new Promise((r) => (timer = setTimeout(r, SENDS_WAIT_MS)))]).finally(() => clearTimeout(timer));
}

async function save(list: readonly DirtyGuard[]): Promise<boolean> {
  let saved = true;
  for (const g of list) saved = ((await g.save?.().catch(() => false)) ?? false) && saved;
  return saved;
}
/** Enregistre toutes les saisies de l'écran ; vrai si toutes sont parties. */
export const saveDirtyGuards = (): Promise<boolean> => save(dirtyGuards());

/** Saisies de la page, sans celles de la fiche ouverte. */
const pageGuards = (): DirtyGuard[] => dirtyGuards().filter((g) => !g.inSheet);

/** « Enregistrer et quitter » n'est proposé que si chaque saisie sait s'enregistrer, comme à la fermeture de l'application. */
const askLeaveGuards = (canSave: boolean): Promise<boolean> => askLeaveForm(canSave && !windowTyping() && pageGuards().every((g) => g.save) ? () => save(pageGuards()) : undefined);

/**
 * Confirmation de sortie d'une partie de la page, dans la fenêtre de l'application (W5-1) : aucune fenêtre quand rien n'est à perdre. `true` =
 * quitter, `false` = continuer. Une fiche ouverte n'est pas quittée : ses saisies ne sont pas demandées (`confirmLeaveScreen`). `canSave` faux :
 * la suite part de ce qui était affiché avant l'enregistrement (reprendre une ancienne version, retirer) ; le service la refuserait,
 * « Enregistrer et quitter » n'est pas proposé.
 */
export const confirmLeaveGuards = (canSave = true): Promise<boolean> => askPage(canSave).then(dropPageCopies);

function askPage(canSave: boolean): Promise<boolean> {
  if (pageGuards().length === 0) return Promise.resolve(true);
  const sending = sendsDone();
  return sending ? sending.then(() => pageGuards().length === 0 || askLeaveGuards(canSave)) : askLeaveGuards(canSave);
}
/** Sortie acceptée : les copies gardées des saisies de la page partent avec elles. */
function dropPageCopies(leaves: boolean): boolean {
  if (leaves) for (const g of pageGuards()) g.kept?.drop?.();
  return leaves;
}

let leavingScreen: Promise<boolean> | null = null;
/**
 * Confirmation avant de quitter l'écran, ou de remplacer la fiche ouverte : les saisies de la page, puis celles de la fiche, qui pose elle-même la
 * question de « Fermer ». Une saisie n'est demandée qu'une fois ; une demande de plus pendant la question reçoit la même réponse. Les copies de la page
 * ne partent qu'une fois toute la sortie acceptée.
 */
export function confirmLeaveScreen(): Promise<boolean> {
  leavingScreen ??= askPage(true)
    .then(async (ok) => {
      for (const sheet of ok ? sheets.toReversed() : []) if (!(await leaveSheet(sheet))) return false;
      return dropPageCopies(ok);
    })
    .finally(() => {
      leavingScreen = null;
    });
  return leavingScreen;
}
const leaveSheet = (sheet: OpenSheet): Promise<boolean> => new Promise((answer) => sheet.leave(() => answer(true), () => answer(false)));

/** Fait `go`, qui remplace la fiche ouverte sans toucher à la page (fiche suivante, élément relié). */
export function afterLeaveSheet(go: () => void): void {
  const sheet = sheets.at(-1);
  if (!sheet) return go();
  void leaveSheet(sheet).then((ok) => {
    if (ok) go();
  });
}

/** Fait `go`, qui remplace la fiche ouverte ou quitte l'écran, seulement si la personne accepte de quitter ou si rien n'est à perdre. */
export function afterLeaveScreen(go: () => void): void {
  void confirmLeaveScreen().then((ok) => {
    if (ok) go();
  });
}

/** Fait `go` seulement si la personne accepte de quitter (ou si rien n'est à perdre) ; sinon l'écran et la saisie restent intacts. */
export function afterLeaveGuards(go: () => void, canSave = true): void {
  void confirmLeaveGuards(canSave).then((ok) => {
    if (ok) go();
  });
}

/**
 * Enregistre une garde ; rend sa fonction de retrait. Hors React : l'appelant repousse lui-même la composition
 * (`setLeaveGuard`) si l'écran doit la consulter — `useDirtyGuard` le fait pour un formulaire.
 */
export function registerDirtyGuard(guard: DirtyGuard): () => void {
  const id = ++seq;
  guards.set(id, guard);
  return () => {
    guards.delete(id);
  };
}

/**
 * Déclare la garde du formulaire (diff effectif calculé par l'appelant) : composée dans la garde de l'écran
 * (`setLeaveGuard` — chaque déclaration repousse la composition) et retirée au démontage. `dirty` paresseux : relu à
 * chaque consultation — une navigation juste après un enregistrement voit alors « propre » avant le re-rendu. `ofSheet` : la garde est celle de la
 * fiche elle-même.
 */
export function useDirtyGuard(dirty: boolean | (() => boolean), save?: (() => Promise<boolean>) | undefined, onLock: LockChoice = 'copy', kept?: KeptCopy, ofSheet = false): void {
  const setLeaveGuard = useContext(NavigationContext)?.setLeaveGuard;
  const inSheet = useContext(InSheet) === true || ofSheet;
  const ref = useRef({ dirty, save, kept });
  ref.current = { dirty, save, kept };
  // Rang gardé tant que le formulaire est affiché : la garde se redéclare à chaque rendu du cadre.
  const since = useRef(0);
  since.current ||= nextRank();
  useEffect(() => {
    const release = registerDirtyGuard({ onLock, inSheet, since: since.current, dirty: () => (typeof ref.current.dirty === 'function' ? ref.current.dirty() : ref.current.dirty), get save() { return ref.current.save; }, get kept() { return ref.current.kept; } });
    setLeaveGuard?.(() => confirmLeaveScreen());
    return () => {
      release();
      setLeaveGuard?.(guards.size > 0 ? () => confirmLeaveScreen() : null);
    };
  }, [setLeaveGuard, onLock, inSheet]);
}

/** Brouillon d'un formulaire gardé (RCI-05) : valeur, écriture, « modifié », remise à une base. */
export interface FormDraft<T> {
  value: T;
  set: (next: T | ((previous: T) => T)) => void;
  /** Vrai quand la valeur diffère de la base (dernier état enregistré ou de départ). */
  dirty: boolean;
  /** Après un enregistrement réussi : la valeur courante (ou `next`) devient la base ; plus rien n'est à perdre. */
  reset: (next?: T) => void;
}

/**
 * RCI-05 (audit du 21/12/2026) : brouillon d'un formulaire avec sa garde de sortie posée d'office (`useDirtyGuard`). Quitter la
 * rubrique, changer d'onglet ou fermer la fenêtre avec une saisie différente de la base demande confirmation. Comparaison
 * par valeur (JSON) : revenir à la valeur de départ n'est plus une modification. `save` (facultatif) : « Enregistrer et
 * fermer » proposé par le dialogue de fermeture de la fenêtre.
 */
export function useFormDraft<T>(initial: T, save?: () => Promise<boolean>): FormDraft<T> {
  const [base, setBase] = useState<T>(initial);
  const [value, setValue] = useState<T>(initial);
  const dirty = JSON.stringify(value) !== JSON.stringify(base);
  // Enregistré : propre tout de suite, sans attendre le rendu suivant (l'écran peut changer de page juste après).
  const clean = useRef(false);
  clean.current = false;
  useDirtyGuard(() => dirty && !clean.current, save);
  const valueRef = useRef(value);
  valueRef.current = value;
  const reset = useCallback((next?: T) => {
    const v = next === undefined ? valueRef.current : next;
    clean.current = true;
    setBase(v);
    setValue(v);
  }, []);
  return { value, set: setValue, dirty, reset };
}

/** Diff effectif d'un champ saisi : même comparaison que le correctif envoyé à l'enregistrement. */
export function fieldDiffers(before: FieldValue | undefined, after: FieldValue | undefined): boolean {
  return JSON.stringify(before ?? null) !== JSON.stringify(after ?? null);
}

/** Vrai si un champ saisissable diffère des valeurs initiales ; un champ calculé seul n'est jamais une modification. */
export function fieldsDiffer(defs: FieldDef[], before: Record<string, FieldValue>, after: Record<string, FieldValue>): boolean {
  return defs.some((f) => !f.formula && fieldDiffers(before[f.key], after[f.key]));
}

/**
 * Cible de focus pour un problème de validation : un champ racine connu du formulaire (`title`, `name`, `code`,
 * `description` selon les identifiants déclarés par l'appelant), puis `fields.<clé>` vers le préfixe du champ.
 */
export function issueTargetId(path: string | undefined, topLevelIds: Record<string, string>, fieldPrefix: string): string | null {
  if (!path) return null;
  if (topLevelIds[path]) return topLevelIds[path];
  if (path.startsWith('fields.')) return `${fieldPrefix}${path.slice('fields.'.length)}`;
  return null;
}

/** Focus sur le premier champ invalide : le contrôle lui-même, ou le premier contrôle du groupe (multi-valeurs). */
export function focusField(id: string | null): void {
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  const target = el.matches('input, textarea, select, button') ? (el as HTMLElement) : el.querySelector<HTMLElement>('input, textarea, select, button, [tabindex]');
  target?.focus();
}

/**
 * Fermeture de la fenêtre (SM-10, ARB-R-17) : le processus principal retient la fermeture et envoie une notification sans
 * donnée (`projectOsClose`, préchargement) ; l'écran répond `true` (fermer) ou `false` (pas maintenant). Rien n'est enregistré
 * seul. Sans écran qui se déclare « à protéger », ou sans rien de modifié, la réponse est `true` tout de suite.
 */
export interface CloseBridge {
  onRequest(listener: () => void): () => void;
  answer(close: boolean): void;
}

/** Écran qui protège une saisie à la fermeture de la fenêtre : `dirty` dit s'il y a quelque chose à perdre, `ask` ouvre le dialogue. */
export interface ClosePresenter {
  dirty(): boolean;
  ask(): void;
  /** Saisie aussi déclarée par `useDirtyGuard` : le verrouillage de l'espace la règle par là. Absent : il est refusé (urne ouverte). */
  guarded?: true;
}

const closeBridge = (): CloseBridge | undefined => (globalThis as { projectOsClose?: CloseBridge }).projectOsClose;
let presenter: ClosePresenter | null = null;
let general: (() => void) | null = null;

/** Déclare l'écran qui protège sa saisie ; rend sa fonction de retrait. Un seul à la fois : le dernier déclaré. */
export function registerClosePresenter(p: ClosePresenter): () => void {
  presenter = p;
  return () => {
    if (presenter === p) presenter = null;
  };
}

/** Un écran qui protège lui-même sa saisie interdit-il le verrouillage de l'espace (FDP-04) ? */
export function presenterRefusesLock(): boolean {
  return presenter !== null && presenter.guarded !== true && presenter.dirty();
}

/**
 * Dialogue général de fermeture (V2-6, D-9 d'AUD-8) : posé par le cadre de l'espace pour toutes les saisies gardées par
 * `dirtyGuards()` (fiche, assistant, formulaires) quand aucun écran propre (`registerClosePresenter`) n'a de saisie à perdre.
 */
export function registerGeneralClosePresenter(ask: () => void): () => void {
  general = ask;
  return () => {
    if (general === ask) general = null;
  };
}

/** La fermeture suit sa réponse de peu. Plus tard, la fenêtre s'était seulement cachée (arrière-plan) : un arrêt sans question n'a pas été accepté. */
const ACCEPTED_FOR_MS = 10_000;
let acceptedAt: number | null = null;
/** La personne a accepté la fermeture, ou rien n'était à perdre ; faux si l'application s'arrête d'elle-même (`typing-shelter.ts`). */
export const closeAccepted = (): boolean => acceptedAt !== null && Date.now() - acceptedAt < ACCEPTED_FOR_MS;

/** Réponse à la fermeture demandée : `true` ferme la fenêtre, `false` la garde. */
export function answerClose(close: boolean): void {
  acceptedAt = close ? Date.now() : null;
  closeBridge()?.answer(close);
}

/** Attente d'un enregistrement en cours à la fermeture : sous le délai de 3 s du processus principal. */
const CLOSE_WAIT_MS = 1_500;

/** Traitement d'une demande de fermeture (exporté pour l'essai). */
export function handleCloseRequest(): void {
  // Aucun écran à protéger, aucun formulaire déclaré (`guards`) ni fenêtre où l'on a tapé : réponse tout de suite. Le champ où est le curseur
  // est quitté ensuite, avec les écritures à finir avant l'arrêt (`registerBeforeClose`, `typing-shelter.ts`).
  if (!presenter && !(general && (guards.size > 0 || windowTyping()))) {
    answerClose(true);
    return;
  }
  // Une saisie en cours (liste de valeurs prise en compte à la sortie du champ) n'est « modifiée » qu'après avoir quitté le champ :
  // on le quitte, puis on lit l'état après le rendu (bien avant le délai de 3 s du processus principal).
  type Active = { blur?: () => void; focus?: () => void; isConnected?: boolean };
  const active = (globalThis as { document?: { activeElement?: Active | null } }).document?.activeElement ?? null;
  active?.blur?.();
  setTimeout(async () => {
    // Une fiche qui s'enregistre seule vient d'envoyer le champ quitté : on lui laisse le temps de finir au lieu de poser la question.
    const sending = dirtyGuards().length > 0 ? sendsDone() : null;
    if (sending) await Promise.race([sending, new Promise((r) => setTimeout(r, CLOSE_WAIT_MS))]);
    // L'écran propre d'abord (brouillon du Studio) ; sinon toute saisie gardée par `dirtyGuards()` (V2-6, D-9 d'AUD-8).
    const own = presenter && presenter.dirty() ? presenter : null;
    const ask = own ? () => own.ask() : general && (dirtyGuards().length > 0 || windowTyping()) ? general : null;
    if (ask) {
      answerClose(false);
      // Le `blur` a rendu le focus au corps de la page : on le rend au champ juste avant le dialogue, qui mémorise alors
      // ce champ et le lui rend seul à « Annuler » / Échap (relance 3, constat 1).
      if (active?.isConnected) active.focus?.();
      ask();
      return;
    }
    answerClose(true);
  }, 0);
}

let closeListening = false;
/** Installe l'écoute une seule fois, dès le chargement de l'interface. */
export function listenWindowClose(): void {
  if (closeListening) return;
  const bridge = closeBridge();
  if (!bridge) return;
  closeListening = true;
  bridge.onRequest(handleCloseRequest);
}
listenWindowClose();
