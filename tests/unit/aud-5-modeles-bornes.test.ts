/** AUD-5 : les modèles lus chez un fournisseur respectent les bornes du contrat (500 entrées, id et libellé de 200 signes), sinon tout enregistrement suivant de la connexion échoue. */
import { describe, expect, it } from 'vitest';
import { mergeModels } from '../../src/backend/modules/providers/service-support';

describe('AUD-5 : mergeModels bornée', () => {
  it('600 modèles lus, un id de 300 signes, un libellé de 300 signes : le résultat reste accepté par le contrat des options', () => {
    const listed = [
      ...Array.from({ length: 600 }, (_, i) => ({ id: `modele-${String(i).padStart(4, '0')}`, label: null, capabilities: {} })),
      { id: 'x'.repeat(300), label: null, capabilities: {} },
      { id: 'avec-libelle-long', label: 'L'.repeat(300), capabilities: {} },
    ];
    const merged = mergeModels([{ id: 'saisi-a-la-main', label: null, source: 'manual', capabilities: {} }], listed, null);
    expect(merged.length).toBeLessThanOrEqual(500);
    expect(merged.some((m) => m.id === 'saisi-a-la-main')).toBe(true);
    for (const m of merged) {
      expect(m.id.length).toBeLessThanOrEqual(200);
      expect((m.label ?? '').length).toBeLessThanOrEqual(200);
    }
  });
  it('V2-5 : le modèle mesuré survit à la borne de 500, qu’il soit lu en fin de liste ou inédit (absent de la liste lue)', () => {
    const listed = Array.from({ length: 600 }, (_, i) => ({ id: `modele-${String(i).padStart(4, '0')}`, label: null, capabilities: {} }));
    const lastListed = mergeModels([], listed, 'modele-0599');
    expect(lastListed.length).toBeLessThanOrEqual(500);
    expect(lastListed.find((m) => m.id === 'modele-0599')?.capabilities?.text?.source).toBe('measured');
    const unseen = mergeModels([], listed, 'modele-inedit');
    expect(unseen.length).toBeLessThanOrEqual(500);
    expect(unseen.find((m) => m.id === 'modele-inedit')?.capabilities?.text?.source).toBe('measured');
  });
});
