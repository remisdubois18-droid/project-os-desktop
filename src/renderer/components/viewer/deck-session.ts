/**
 * Un document PDF ouvert pour être feuilleté (séance et visionneuse) : ouverture depuis des octets, nombre de pages, rendu
 * d'une page à une largeur donnée, libération. Chaque ouverture reçoit un **jeton** (`begin`) : un résultat tardif d'un
 * ancien jeton (autre fichier, fermeture) est ignoré et le document qu'il aurait ouvert est libéré aussitôt.
 */
import { openSlideDeck, type SlideDeck } from './SlidePage';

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
    const deck = await openSlideDeck(pdf);
    if (token !== this.token) {
      void deck.destroy();
      return false;
    }
    this.deck = deck;
    return true;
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

  private release(): void {
    this.token += 1;
    const d = this.deck;
    this.deck = null;
    void d?.destroy();
  }
}
