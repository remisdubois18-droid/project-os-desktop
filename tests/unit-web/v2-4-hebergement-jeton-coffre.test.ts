/** V2-4 (D-12 d'AUD-5, `tokenState`) : « illisible » regroupe coffre verrouillé et coffre illisible ; l'écran ne demande pas de renouveler à tort (lecture du source). */
import { describe, expect, it } from 'vitest';
import page from '../../src/renderer/features/hosting/HostingPage.tsx?raw';

describe('V2-4 : écran Hébergement, état du jeton avec un coffre non lisible', () => {
  it('propose de déverrouiller avant de renouveler', () => {
    expect(page).toContain("unreadable: 'coffre verrouillé ou illisible : déverrouillez-le, sinon renouvelez le jeton',");
    expect(page).not.toContain("unreadable: 'coffre illisible : renouvelez-le'");
  });
});
