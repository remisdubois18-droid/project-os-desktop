/** Ce que le livre des lots (`book.ts`) demande autour de lui. */
export interface TeamBookHooks {
  /** L'identité ou l'équipe a changé : les échanges reprennent sous la nouvelle. */
  restart(): void;
  /** Tout ce qui était reçu est montré : ce qui en découle ici peut s'écrire, avant l'envoi. */
  settled?(): void;
  /** Cet ordinateur n'est plus dans l'équipe. */
  left?(): void;
  /** Vrai : l'identité de cet ordinateur-là est dans le coffre de celui-ci. */
  isMine(deviceId: string): boolean;
  /** Fichiers encore à échanger (D-538) : un passage de plus, tout de suite ou un peu plus tard. */
  filesLeft(when: { more: boolean; later: boolean }): void;
}
