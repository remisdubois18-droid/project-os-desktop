/**
 * SM-29 (Demande D1 de SM-25) — « Créer et essayer ma méthode » ouvre l’essai dès l’ouverture du brouillon. Le geste complet est prouvé à
 * l’e2e (`sm25-assistant`) ; ici, la garde de structure : l’effet est posé avant les retours anticipés de l’éditeur (crochets en nombre fixe).
 */
import { describe, expect, it } from 'vitest';
import editeur from '../../src/renderer/features/studio/DraftEditor.tsx?raw';
import page from '../../src/renderer/features/studio/StudioPage.tsx?raw';

describe('SM-29 / SM-25 D1 — l’essai s’ouvre à la création', () => {
  it('la page transmet l’indicateur de l’assistant à l’éditeur du brouillon', () => {
    expect(page).toMatch(/m\.tryNow === true \? \{ tryOnOpen: true \}/);
    expect(page).toMatch(/screen\.tryOnOpen \? \{ tryOnOpen: true \}/);
  });
  it('l’éditeur ouvre l’essai une seule fois, avant son premier retour anticipé', () => {
    const effet = editeur.indexOf('const autoTried = useRef(false)');
    const retour = editeur.indexOf('if (!record.data || !def) return <Spinner />');
    expect(effet).toBeGreaterThan(0);
    expect(retour).toBeGreaterThan(effet);
    expect(editeur).toMatch(/if \(!tryOnOpen \|\| autoTried\.current \|\| def === null\) return;/);
  });
});
