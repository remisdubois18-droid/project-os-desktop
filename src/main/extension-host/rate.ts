/**
 * Débit des messages du processus isolé par **fenêtre glissante** (X4-4, revue indépendante de X4) : au plus `max`
 * messages sur toute période de `windowMs`, quelle que soit sa position (une fenêtre fixe laissait passer jusqu'à
 * 2 × `max` messages autour d'une frontière). Logique sans Electron, éprouvée par les tests unitaires.
 */
export class SlidingWindowRate {
  /** Instants des derniers messages admis (au plus `max`), du plus ancien au plus récent. */
  private readonly times: number[] = [];

  constructor(
    private readonly max: number,
    private readonly windowMs = 1000,
  ) {}

  /** Vrai si le message reçu à `now` est admis ; faux s'il ferait dépasser `max` messages sur la fenêtre. */
  hit(now: number): boolean {
    while (this.times.length > 0 && now - this.times[0]! >= this.windowMs) this.times.shift();
    if (this.times.length >= this.max) return false;
    this.times.push(now);
    return true;
  }
}
