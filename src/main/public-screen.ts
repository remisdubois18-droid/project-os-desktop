/**
 * Écran public de la séance (SCR-E4, UC-30, D-42) : logique pure, sans Electron, du relais tenu par le processus
 * principal. La console de séance envoie un **événement d'état** (titre du point, minuteur sous forme
 * `{enMarche, secondesDeBase, horodatage}`, écran noir) ; le principal en garde le dernier et le renvoie à la
 * fenêtre publique, qui calcule l'affichage elle-même. Rien d'autre ne franchit le relais (sinon l'image de la diapositive courante, SCR-E5c,
 * et l'état de la collecte, D-296) : jamais de notes, de point suivant ni de donnée du projet (décision D2 (a)). La fenêtre
 * publique n'a aucun droit d'appel.
 */

/** Canal sur lequel le principal pousse l'état à la fenêtre publique (le préload public n'écoute que celui-là). */
export const PUBLIC_STATE_CHANNEL = 'pos:public-state';

/** Plafonds : un titre de point est court ; le minuteur est borné à un an de secondes. */
const TITLE_MAX = 300;
const SECONDS_MAX = 366 * 24 * 3600;
/** Image d'une diapositive : JPEG en `data:` seulement, bornée (une page à 1280 px pèse quelques dizaines de Kio). */
const SLIDE_PREFIX = 'data:image/jpeg;base64,';
const SLIDE_MAX = 8 * 1024 * 1024;
// Base64 canonique (longueur multiple de 4, bourrage « = » seulement en fin, 0 à 2) qui commence par `/9j/`,
// soit la signature JPEG FF D8 FF ; aucun décodage du contenu (coût borné). Une regex à groupe répété
// déborderait la pile sur 8 Mio : on contrôle la forme, puis l'alphabet par une classe simple (linéaire).
const SLIDE_SIGNATURE = '/9j/';
const SLIDE_ALPHABET = /^[A-Za-z0-9+/]*$/;

function isCanonicalJpegBase64(data: string): boolean {
  if (data.length % 4 !== 0 || !data.startsWith(SLIDE_SIGNATURE)) return false;
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return SLIDE_ALPHABET.test(data.slice(0, data.length - padding));
}

export interface PublicTimer {
  enMarche: boolean;
  /** Secondes écoulées à l'instant `horodatage`. */
  secondesDeBase: number;
  /** Heure (ms depuis 1970) à laquelle `secondesDeBase` était vraie. */
  horodatage: number;
  /** Temps prévu du point, en secondes (D-565) : la salle voit le temps restant ; absent : le temps écoulé. */
  prevu?: number;
}

export interface PublicState {
  titre: string;
  minuteur: PublicTimer;
  noir: boolean;
  /** Image de la diapositive courante (JPEG en `data:`, SCR-E5c), plein écran ; absente = titre et chronomètre. */
  diapo?: string;
  /**
   * État de la collecte vu par la salle (mandat D-288 point 4, D-296) : enregistrement en cours, suspendu ou interrompu ;
   * absent = aucun bandeau. Aucune autre donnée (ni nom, ni heure, ni titre de réunion).
   */
  collecte?: PublicCollection;
}

export const PUBLIC_COLLECTIONS = ['active', 'suspendue', 'interrompue'] as const;
export type PublicCollection = (typeof PUBLIC_COLLECTIONS)[number];

/** État valide (seuls les champs connus sont gardés), sinon `null`. */
export function parsePublicState(raw: unknown): PublicState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { titre, minuteur, noir, diapo, collecte } = raw as Record<string, unknown>;
  if (typeof titre !== 'string' || typeof noir !== 'boolean') return null;
  if (typeof minuteur !== 'object' || minuteur === null || Array.isArray(minuteur)) return null;
  const { enMarche, secondesDeBase, horodatage, prevu } = minuteur as Record<string, unknown>;
  if (typeof enMarche !== 'boolean') return null;
  if (typeof secondesDeBase !== 'number' || !Number.isFinite(secondesDeBase) || secondesDeBase < 0 || secondesDeBase > SECONDS_MAX) return null;
  if (typeof horodatage !== 'number' || !Number.isFinite(horodatage) || horodatage < 0) return null;
  if (prevu !== undefined && (typeof prevu !== 'number' || !Number.isInteger(prevu) || prevu < 1 || prevu > SECONDS_MAX)) return null;
  if (diapo !== undefined && (typeof diapo !== 'string' || diapo.length > SLIDE_MAX || !diapo.startsWith(SLIDE_PREFIX) || !isCanonicalJpegBase64(diapo.slice(SLIDE_PREFIX.length)))) return null;
  if (collecte !== undefined && !(PUBLIC_COLLECTIONS as readonly unknown[]).includes(collecte)) return null;
  return { titre: titre.slice(0, TITLE_MAX), minuteur: { enMarche, secondesDeBase, horodatage, ...(prevu !== undefined ? { prevu } : {}) }, noir, ...(diapo ? { diapo } : {}), ...(collecte !== undefined ? { collecte: collecte as PublicCollection } : {}) };
}

/** Relais : dernier état connu et abonnés. Aucune persistance (l'état meurt avec la projection). */
export class PublicScreenRelay {
  private current: PublicState | null = null;
  private readonly listeners = new Set<(state: PublicState) => void>();

  last(): PublicState | null {
    return this.current;
  }

  onChange(listener: (state: PublicState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Enregistre un état reçu de la console ; `true` s'il est valide et diffère du précédent. */
  update(raw: unknown): boolean {
    const next = parsePublicState(raw);
    if (!next) return false;
    if (this.current && JSON.stringify(this.current) === JSON.stringify(next)) return false;
    this.current = next;
    this.listeners.forEach((l) => l(next));
    return true;
  }

  /** Bascule l'écran noir (touches de la fenêtre publique) ; `null` quand aucun état n'a encore été reçu. */
  toggleBlack(): PublicState | null {
    if (!this.current) return null;
    this.update({ ...this.current, noir: !this.current.noir });
    return this.current;
  }

  /** Fin de projection : l'état, noir compris, est oublié. */
  close(): void {
    this.current = null;
  }
}

export interface DisplayLike {
  id: number;
  bounds: { x: number; y: number; width: number; height: number };
}

/**
 * Écran de projection : l'écran **choisi** par la personne (mandat D-288, B-4, L2bis-D2) s'il est branché et n'est pas celui
 * de la fenêtre principale ; sinon un écran autre que celui de la fenêtre principale (le plus proche d'elle, à égalité le
 * premier), sinon `null` : l'appelant ouvre alors une fenêtre ordinaire.
 */
export function choosePublicDisplay<D extends DisplayLike>(displays: readonly D[], mainDisplayId: number, preferredId: number | null = null): D | null {
  const preferred = preferredId !== null && preferredId !== mainDisplayId ? displays.find((d) => d.id === preferredId) : undefined;
  if (preferred) return preferred;
  const main = displays.find((d) => d.id === mainDisplayId);
  const others = displays.filter((d) => d.id !== mainDisplayId);
  if (others.length === 0) return null;
  const dist = (d: D) => (main ? Math.abs(d.bounds.x - main.bounds.x) + Math.abs(d.bounds.y - main.bounds.y) : 0);
  return [...others].sort((a, b) => dist(a) - dist(b))[0]!;
}

/** Garde du canal d'appel (défense en profondeur) : seul le contenu web de la fenêtre principale peut appeler. */
export function isMainWindowSender(senderId: number, mainId: number | null): boolean {
  return mainId !== null && senderId === mainId;
}

/**
 * Placement de la fenêtre publique (mandat D-288, tranche B-1, L2bis-D8) : `ecran` est l'identifiant de l'écran sur
 * lequel elle est en plein écran, `null` quand elle est une fenêtre ordinaire ; `replie` : elle a été repliée parce que
 * son écran a été débranché pendant la séance.
 */
export interface PublicPlacement {
  ecran: number | null;
  replie: boolean;
}

/** Ce que le principal fait de la fenêtre publique après un changement d'écrans. */
export type DisplayPlan<D extends DisplayLike> = { action: 'aucune' } | { action: 'replier' } | { action: 'placer'; display: D };

/**
 * Écran débranché ou rebranché pendant la projection : l'écran de la fenêtre a disparu → la replier en fenêtre ordinaire
 * sur l'écran de la console (elle ne reste jamais en plein écran sur un écran absent, ni ne recouvre la console en plein
 * écran) ; fenêtre ordinaire (repliée, ou ouverte sans second écran) et un écran de projection disponible → l'y placer en
 * plein écran ; sinon rien. Même choix d'écran qu'à l'ouverture (`choosePublicDisplay`).
 */
export function planDisplayChange<D extends DisplayLike>(displays: readonly D[], mainDisplayId: number, placement: PublicPlacement, preferredId: number | null = null): DisplayPlan<D> {
  if (placement.ecran !== null) return displays.some((d) => d.id === placement.ecran) ? { action: 'aucune' } : { action: 'replier' };
  const target = choosePublicDisplay(displays, mainDisplayId, preferredId);
  return target ? { action: 'placer', display: target } : { action: 'aucune' };
}

/** État de l'écran public dit à la console : projection en plein écran, fenêtre ordinaire, ou repliée (écran débranché). */
export type PublicScreenMode = 'plein-ecran' | 'fenetre' | 'replie';

export function publicScreenMode(placement: PublicPlacement): PublicScreenMode {
  return placement.ecran !== null ? 'plein-ecran' : placement.replie ? 'replie' : 'fenetre';
}

/** Touche reçue par la fenêtre publique (crochet `before-input-event` d'Electron : saisie réelle seulement). */
export interface PublicKeyInput {
  type: string;
  key: string;
  isAutoRepeat: boolean;
  control?: boolean;
  alt?: boolean;
  meta?: boolean;
}

/** Longueur maximale d'un nom de touche relayé (« PageDown », « ArrowRight »… ; jamais un texte). */
const RELAYED_KEY_MAX = 16;

/**
 * Touche de la fenêtre publique : Espace et Échap basculent l'écran noir (SCR-E4) ; une autre touche simple est
 * **relayée** à la console, qui seule sait ce qu'elle commande (diapositive suivante ou précédente, noir : table unique
 * de la console, L2bis-D1). Relâchement, répétition et combinaisons (Ctrl, Alt, Méta) sont ignorés.
 */
export function publicWindowKey(input: PublicKeyInput): { action: 'noir' } | { action: 'relayer'; touche: string } | null {
  if (input.type !== 'keyDown' || input.isAutoRepeat || input.control || input.alt || input.meta) return null;
  if (input.key === ' ' || input.key === 'Escape') return { action: 'noir' };
  if (input.key.length === 0 || input.key.length > RELAYED_KEY_MAX) return null;
  return { action: 'relayer', touche: input.key };
}

/** Événement du principal vers la console : touche reçue par la fenêtre publique (`{ touche }`). */
export const PUBLIC_KEY_EVENT = 'publicScreen.key';

/* ------------------------------------------------------------------ Choix de l'écran (mandat D-288, B-4, L2bis-D2) */

/** Écran du poste tel que la console le montre pour le choix de l'écran de projection (aucune autre donnée du système). */
export interface DisplayChoice {
  id: number;
  /** Nom donné par le système (borné), sinon « Écran n ». */
  libelle: string;
  largeur: number;
  hauteur: number;
  /** Écran de la fenêtre principale (console) : jamais proposé pour la projection. */
  console: boolean;
  /** Écran qui recevra la projection (choisi, sinon choix automatique), `false` partout s'il n'y en a pas. */
  projection: boolean;
}

const DISPLAY_LABEL_MAX = 60;

/** Liste des écrans pour la console : ordre du système, écran de la console marqué, écran de projection désigné. */
export function describeDisplays(displays: ReadonlyArray<DisplayLike & { label?: string }>, mainDisplayId: number, preferredId: number | null): DisplayChoice[] {
  const target = choosePublicDisplay(displays, mainDisplayId, preferredId);
  return displays.map((d, i) => ({
    id: d.id,
    libelle: (typeof d.label === 'string' && d.label.trim() !== '' ? d.label.trim() : `Écran ${i + 1}`).slice(0, DISPLAY_LABEL_MAX),
    largeur: d.bounds.width,
    hauteur: d.bounds.height,
    console: d.id === mainDisplayId,
    projection: target !== null && target.id === d.id,
  }));
}

/**
 * Écran demandé à l'ouverture (`ecran` des paramètres de `publicScreen.open`) : identifiant entier d'écran, `null` (revenir au
 * choix automatique) ou absent (`undefined` : garder le choix en cours). Toute autre forme est refusée (`'invalide'`).
 */
export function parseDisplayRequest(raw: unknown): number | null | undefined | 'invalide' {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  if (!('ecran' in raw)) return undefined;
  const v = (raw as { ecran: unknown }).ecran;
  if (v === null) return null;
  return typeof v === 'number' && Number.isSafeInteger(v) ? v : 'invalide';
}

/** Méthodes du canal d'appel servies par le principal lui-même (jamais transmises au backend). */
export const PUBLIC_SCREEN_METHODS = ['publicScreen.open', 'publicScreen.update', 'publicScreen.close', 'publicScreen.displays'] as const;
