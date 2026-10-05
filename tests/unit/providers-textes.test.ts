/**
 * Textes d'écran des fournisseurs (guide du ton, règles 5 et 6 ; demande U-4, premier temps) : références de décision
 * retirées de la ligne visible et gardées pour « Détails techniques » ; badge court avec majuscule.
 */
import { describe, expect, it } from 'vitest';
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

  it('aucun texte du catalogue ne montre une référence de décision à l’écran', () => {
    for (const p of PROVIDER_CATALOG) {
      expect(splitTechnical(p.compatibility).visible).not.toMatch(/\bR-\d+/);
    }
    expect(PROVIDER_CATALOG.some((p) => splitTechnical(p.compatibility).refs.includes('R-31'))).toBe(true);
  });

  it('badges : trois états distincts, jamais confondus', () => {
    expect(badgeText(PROVIDER_STATUS_LABELS.designed)).toBe('Conçu');
    expect(badgeText(PROVIDER_STATUS_LABELS.simulated)).toBe('Testé sur serveur simulé');
    expect(new Set(Object.values(PROVIDER_STATUS_LABELS).map(badgeText)).size).toBe(3);
  });
});
