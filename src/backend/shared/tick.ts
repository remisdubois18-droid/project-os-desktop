/** Ce qu'un geste sur un dossier partagé dit et apprend pendant qu'il travaille. */
export interface Tick {
  /** L'emplacement vient de répondre. Lève `Abandoned` si plus personne n'attend ce geste : rien n'est écrit ensuite. `moved` : octets lus ou copiés depuis la dernière fois. */
  alive(moved?: number): void;
  /** Plus personne n'attend ce geste. */
  late(): boolean;
}

/** Geste abandonné : sa réponse n'est lue par personne. */
export class Abandoned extends Error {
  constructor() {
    super('Geste abandonné.');
  }
}

/** Travail sur le disque du poste, que personne ne surveille. */
export const NO_TICK: Tick = { alive: () => undefined, late: () => false };
