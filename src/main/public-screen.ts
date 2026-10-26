/**
 * Écran public de la séance (SCR-E4, UC-30, D-42) : logique pure, sans Electron, du relais tenu par le processus
 * principal. La console de séance envoie un **événement d'état** (titre du point, minuteur sous forme
 * `{enMarche, secondesDeBase, horodatage}`, écran noir) ; le principal en garde le dernier et le renvoie à la
 * fenêtre publique, qui calcule l'affichage elle-même. Rien d'autre ne franchit le relais (sinon l'image de la diapositive courante, SCR-E5c) : jamais de notes, de
 * point suivant ni de donnée du projet (décision D2 (a)). La fenêtre publique n'a aucun droit d'appel.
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
}

export interface PublicState {
  titre: string;
  minuteur: PublicTimer;
  noir: boolean;
  /** Image de la diapositive courante (JPEG en `data:`, SCR-E5c), plein écran ; absente = titre et chronomètre. */
  diapo?: string;
}

/** État valide (seuls les trois champs connus sont gardés), sinon `null`. */
export function parsePublicState(raw: unknown): PublicState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { titre, minuteur, noir, diapo } = raw as Record<string, unknown>;
  if (typeof titre !== 'string' || typeof noir !== 'boolean') return null;
  if (typeof minuteur !== 'object' || minuteur === null || Array.isArray(minuteur)) return null;
  const { enMarche, secondesDeBase, horodatage } = minuteur as Record<string, unknown>;
  if (typeof enMarche !== 'boolean') return null;
  if (typeof secondesDeBase !== 'number' || !Number.isFinite(secondesDeBase) || secondesDeBase < 0 || secondesDeBase > SECONDS_MAX) return null;
  if (typeof horodatage !== 'number' || !Number.isFinite(horodatage) || horodatage < 0) return null;
  if (diapo !== undefined && (typeof diapo !== 'string' || diapo.length > SLIDE_MAX || !diapo.startsWith(SLIDE_PREFIX) || !isCanonicalJpegBase64(diapo.slice(SLIDE_PREFIX.length)))) return null;
  return { titre: titre.slice(0, TITLE_MAX), minuteur: { enMarche, secondesDeBase, horodatage }, noir, ...(diapo ? { diapo } : {}) };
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
 * Écran de projection : un écran autre que celui de la fenêtre principale (le plus proche d'elle, à égalité le
 * premier), sinon `null` : l'appelant ouvre alors une fenêtre ordinaire.
 */
export function choosePublicDisplay<D extends DisplayLike>(displays: readonly D[], mainDisplayId: number): D | null {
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

/** Méthodes du canal d'appel servies par le principal lui-même (jamais transmises au backend). */
export const PUBLIC_SCREEN_METHODS = ['publicScreen.open', 'publicScreen.update', 'publicScreen.close'] as const;
