/** Écran public d'une séance (SCR-E4) : la fenêtre de `public.html`, et aucune autre. */
import { expect, type ElectronApplication, type Page } from '@playwright/test';

/**
 * Fait `geste`, puis rend la fenêtre de l'écran public. Jamais `waitForEvent('window')` (EFC-02) : l'application ouvre aussi des fenêtres
 * cachées et passagères (texte d'un PDF lu pour la recherche, impression). La première venue pouvait être l'une d'elles, qui se ferme
 * aussitôt : « Target page … has been closed », une fois sur dix à quinze dans `mandat-seance-points`.
 */
export async function ouvrirEcranPublic(app: ElectronApplication, geste: () => Promise<unknown>): Promise<Page> {
  const ouvert = () => app.windows().find((w) => !w.isClosed() && w.url().includes('public.html'));
  await geste();
  await expect.poll(() => ouvert() !== undefined, { message: 'écran public ouvert', timeout: 15_000 }).toBe(true);
  const fenetre = ouvert()!;
  await fenetre.waitForLoadState('domcontentloaded');
  return fenetre;
}
