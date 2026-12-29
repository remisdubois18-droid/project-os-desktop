/**
 * Un document PDF ouvert pour être feuilleté (séance et visionneuse) : ouverture depuis des octets, nombre de pages, rendu
 * d'une page à une largeur donnée, libération. Chaque ouverture reçoit un **jeton** (`begin`) : un résultat tardif d'un
 * ancien jeton (autre fichier, fermeture) est ignoré et le document qu'il aurait ouvert est libéré aussitôt.
 *
 * Mandat D-288, tranche B-1 (L2bis-D4) : une **image** (PNG, JPEG, GIF, WebP) s'ouvre aussi comme un document d'une seule
 * page, réencodée en JPEG à la largeur demandée (l'écran public n'accepte que du JPEG). L2bis-D1 : une seule table des
 * touches de la séance (clavier et télécommande), lue par la console et pour les touches relayées depuis l'écran public.
 */
import { openSlideDeck, type SlideDeck } from './SlidePage';

/** Hauteur maximale d'une image rendue, en pixels (même borne que les pages PDF de `SlidePage`). */
const IMAGE_MAX_HEIGHT = 6000;

/** Commande de séance déclenchée par une touche (clavier du poste ou télécommande de présentation). */
export type SlideCommand = 'suivante' | 'precedente' | 'premiere' | 'derniere' | 'noir';

/**
 * Touche → commande. Les télécommandes de présentation courantes émettent Page suivante / Page précédente ou les flèches
 * gauche et droite, et « B » ou « . » pour l'écran noir. Les flèches haut et bas restent au défilement de la console.
 */
export function slideKeyCommand(key: string): SlideCommand | null {
  switch (key) {
    case 'PageDown':
    case 'ArrowRight':
      return 'suivante';
    case 'PageUp':
    case 'ArrowLeft':
      return 'precedente';
    case 'Home':
      return 'premiere';
    case 'End':
      return 'derniere';
    case 'b':
    case 'B':
    case '.':
      return 'noir';
    default:
      return null;
  }
}

/** Page visée par une commande de navigation (bornée à 1…count) ; `null` pour une commande qui ne déplace pas. */
export function pageAfter(command: SlideCommand, page: number, count: number): number | null {
  if (count < 1) return null;
  if (command === 'suivante') return Math.min(count, page + 1);
  if (command === 'precedente') return Math.max(1, page - 1);
  if (command === 'premiere') return 1;
  if (command === 'derniere') return count;
  return null;
}

/** Élément de saisie (champ, liste, zone modifiable) : une touche tapée là appartient à la saisie, jamais à la séance. */
export function isTypingTarget(target: unknown): boolean {
  const el = target as { tagName?: unknown; isContentEditable?: unknown } | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

/** Fenêtre ouverte par-dessus la séance (la fiche d'une décision, D-886) : ses touches sont pour elle. */
const inWindow = (target: unknown): boolean => !!(target as { closest?: (s: string) => unknown } | null)?.closest?.('[role="dialog"][aria-modal="true"]');

/** Touche du clavier de la console à traiter comme commande de séance (ni modificateur, ni répétition, ni saisie, ni fenêtre ouverte). */
export function consoleKeyCommand(e: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; repeat: boolean; defaultPrevented: boolean; target: unknown }): SlideCommand | null {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || isTypingTarget(e.target) || inWindow(e.target)) return null;
  return slideKeyCommand(e.key);
}

/** Image chargée depuis une adresse `data:` (la politique de contenu de la fenêtre autorise `data:` pour les images). */
function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('l’image n’a pas pu être lue : elle est abîmée ou n’est pas du format annoncé.'));
    img.src = dataUrl;
  });
}

/** Une image vue comme un document d'une page : fond blanc (transparence), JPEG à la largeur demandée. */
function imageDeck(img: HTMLImageElement): SlideDeck {
  return {
    pageCount: 1,
    async render(_pageNumber, width = 1280) {
      const t0 = performance.now();
      const w0 = img.naturalWidth || 1;
      const h0 = img.naturalHeight || 1;
      const scale = Math.min(width / w0, IMAGE_MAX_HEIGHT / h0);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w0 * scale));
      canvas.height = Math.max(1, Math.round(h0 * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('le rendu de l’image est indisponible sur ce poste.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), width: canvas.width, height: canvas.height, ms: Math.round(performance.now() - t0), mode: 'fil-principal' };
    },
    async destroy() {
      img.removeAttribute('src');
    },
  };
}

export class DeckSession {
  private deck: SlideDeck | null = null;
  private token = 0;

  /** Libère le document en cours et rend le jeton de la prochaine ouverture. */
  begin(): number {
    this.release();
    return this.token;
  }

  /** Vrai tant que `token` est le jeton courant. */
  isCurrent(token: number): boolean {
    return token === this.token;
  }

  /** Ouvre le PDF ; `false` si le jeton n'est plus le courant (document libéré). Échec d'ouverture : l'erreur remonte. */
  async open(token: number, pdf: Uint8Array): Promise<boolean> {
    return this.adopt(token, await openSlideDeck(pdf));
  }

  /** Ouvre une image (`data:image/…;base64,…`) comme un document d'une page ; même règle de jeton que `open`. */
  async openImage(token: number, dataUrl: string): Promise<boolean> {
    return this.adopt(token, imageDeck(await loadImage(dataUrl)));
  }

  get pageCount(): number {
    return this.deck?.pageCount ?? 0;
  }

  /** Image de la page `pageNumber` à `width` pixels ; `null` si le jeton est périmé (fermeture, autre fichier) pendant le rendu. */
  async render(token: number, pageNumber: number, width: number): Promise<string | null> {
    const deck = this.deck;
    if (!deck || token !== this.token) return null;
    const r = await deck.render(pageNumber, width);
    return token === this.token && this.deck === deck ? r.dataUrl : null;
  }

  /** Ferme : invalide les jetons en cours et libère le document. */
  close(): void {
    this.release();
  }

  private adopt(token: number, deck: SlideDeck): boolean {
    if (token !== this.token) {
      void deck.destroy();
      return false;
    }
    this.deck = deck;
    return true;
  }

  private release(): void {
    this.token += 1;
    const d = this.deck;
    this.deck = null;
    void d?.destroy();
  }
}
