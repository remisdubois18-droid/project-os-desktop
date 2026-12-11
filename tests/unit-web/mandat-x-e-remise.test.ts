/**
 * Mandat D-288, tranche x-e, étape x-e-run (EXT-E3) — phrase de remise au support montrée après « Créer ce livrable » du dossier
 * d'exploitation : seulement pour ce livrable ; mots exacts des boutons de l'encart « Visas » (aucun nouveau type de visa).
 */
import { describe, expect, it } from 'vitest';
import { PROJECT_DELIVERABLES } from '../../src/core/documents/library-deliverables';
import { HANDOVER_HINT, isHandover } from '../../src/renderer/features/documents/DocumentsTab';
import { VISAS_OPEN, VISAS_TITLE, visaFormTitle } from '../../src/renderer/features/docreviews/visa-model';

describe('x-e-run — remise au support', () => {
  it('phrase seulement pour le dossier d’exploitation', () => {
    // Relance 1 (P-2) : reconnu par la clé du livrable, jamais par son libellé.
    expect(PROJECT_DELIVERABLES.filter((d) => isHandover(d.key)).map((d) => d.key)).toEqual(['generique.dossier_exploitation']);
    expect(isHandover('Dossier d’exploitation')).toBe(false);
    expect(isHandover(undefined)).toBe(false);
  });
  it('mots des boutons de l’encart « Visas » ; visa reçu daté ; ni « (s) » ni signature', () => {
    expect(HANDOVER_HINT).toContain(`« ${VISAS_OPEN} »`);
    expect(HANDOVER_HINT).toContain(`encart « ${VISAS_TITLE} »`);
    expect(HANDOVER_HINT).toContain(`« ${visaFormTitle('inscribe', '…')} »`);
    expect(HANDOVER_HINT).toContain('« Fiche et statut »');
    expect(HANDOVER_HINT).toContain('date du visa reçu');
    expect(HANDOVER_HINT).not.toContain('(s)');
    expect(HANDOVER_HINT).not.toMatch(/signature/i);
  });
});
