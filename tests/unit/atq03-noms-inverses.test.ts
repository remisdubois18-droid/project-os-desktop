/**
 * ATQ-03 (audit du 21/12/2026) — noms de pièces jointes qui inversent leur affichage. Noms relevés par la sonde de l'audit.
 */
import { describe, expect, it } from 'vitest';
import { hasDirectionControl, isAttachable } from '../../src/core/domain/card-notes';
import { canOpenDirectly } from '../../src/core/documents/program-files';

describe('ATQ-03 — caractères de direction dans un nom', () => {
  it.each(['Compte-rendu\u202efdp.chm', 'Budget-2027\u202excod.docm', 'Note\u202efdp.iso', 'a\u202abc.txt', 'a\u2066b\u2069.pdf'])('%s : repéré', (name) => {
    expect(hasDirectionControl(name)).toBe(true);
  });
  it.each(['Compte-rendu.pdf', 'نص عربي.docx', 'שלום.txt', 'Note\u200f.pdf', 'Réunion du 12 décembre.docx'])('%s : nom ordinaire (texte arabe ou hébreu, marque simple de direction)', (name) => {
    expect(hasDirectionControl(name)).toBe(false);
  });
  it('les types de la sonde ne sont jamais ouverts directement (montrés dans leur dossier)', () => {
    for (const name of ['aide.chm', 'image.iso', 'disque.vhd', 'complement.xll', 'serveur.rdp', 'paquet.msix', 'script.py', 'Compte-rendu\u202efdp.chm']) {
      expect(canOpenDirectly(name), name).toBe(false);
    }
    // Rappel : ces types restent joignables (liste d'interdits inchangée, question posée au propriétaire).
    expect(isAttachable('aide.chm')).toBe(true);
  });
});
