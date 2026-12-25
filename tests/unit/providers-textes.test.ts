/**
 * Textes d'écran des fournisseurs (guide du ton, règles 5 et 6 ; demande U-4, premier temps) : références de décision
 * retirées de la ligne visible et gardées pour « Détails techniques » ; badge court avec majuscule.
 */
import { describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG } from '../../src/core/connectors/catalog';
import { PROVIDER_CATALOG } from '../../src/core/providers/catalog';
import { PROVIDER_STATUS_LABELS } from '../../src/core/providers/status';
import { badgeText, splitTechnical } from '../../src/renderer/features/providers/technical';

describe('textes d’écran des fournisseurs', () => {
  it('retire « (R-31) » du texte visible et le garde comme référence', () => {
    expect(splitTechnical('Aucun envoi par défaut (R-31). Compatibilité à vérifier.')).toEqual({
      visible: 'Aucun envoi par défaut. Compatibilité à vérifier.',
      refs: ['R-31'],
    });
    expect(splitTechnical('Deux références (R-26, R-31) et (R-31).').refs).toEqual(['R-26', 'R-31']);
  });

  it('garde les parenthèses ordinaires', () => {
    const t = 'Évaluation en cours (licence, taille des modèles) ; recette (non faite) ; conflits (C3, C4).';
    expect(splitTechnical(t)).toEqual({ visible: t, refs: [] });
  });

  it('retire une référence placée en fin de parenthèse ordinaire (MC73-M-1)', () => {
    expect(splitTechnical('personnes, ressources (avec les comptes, R-21)')).toEqual({ visible: 'personnes, ressources (avec les comptes)', refs: ['R-21'] });
    expect(splitTechnical('personnes (avec les comptes, R-21, R-22)')).toEqual({ visible: 'personnes (avec les comptes)', refs: ['R-21', 'R-22'] });
    // Deux parenthèses (MC75-M-1) : l'ordre du texte est gardé.
    expect(splitTechnical('a (x, R-1) b (y, R-2)')).toEqual({ visible: 'a (x) b (y)', refs: ['R-1', 'R-2'] });
    expect(splitTechnical('a (x, R-1, R-2) b (y, R-3, R-4)')).toEqual({ visible: 'a (x) b (y)', refs: ['R-1', 'R-2', 'R-3', 'R-4'] });
  });

  it('aucun texte des catalogues ne montre une référence de décision à l’écran', () => {
    const texts = [
      ...PROVIDER_CATALOG.map((p) => p.compatibility),
      ...CONNECTOR_CATALOG.flatMap((c) => c.capabilities),
    ];
    for (const t of texts) expect(splitTechnical(t).visible).not.toMatch(/\b[A-Z]{1,3}\d?-\d+\b/);
    expect(PROVIDER_CATALOG.some((p) => splitTechnical(p.compatibility).refs.includes('R-31'))).toBe(true);
    expect(CONNECTOR_CATALOG.some((c) => c.capabilities.some((x) => splitTechnical(x).refs.includes('R-21')))).toBe(true);
  });

  it('badges : trois états distincts, jamais confondus', () => {
    expect(badgeText(PROVIDER_STATUS_LABELS.designed)).toBe('Conçu');
    expect(badgeText(PROVIDER_STATUS_LABELS.simulated)).toBe('À essayer avec votre compte');
    expect(new Set(Object.values(PROVIDER_STATUS_LABELS).map(badgeText)).size).toBe(3);
  });
});
