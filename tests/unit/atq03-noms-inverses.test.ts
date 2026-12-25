/**
 * ATQ-03 (audit du 21/12/2026) — noms de pièces jointes qui inversent leur affichage. Noms relevés par la sonde de l'audit.
 */
import { describe, expect, it } from 'vitest';
import { CARD_FILE_TYPE_REFUSAL, hasDirectionControl, isAttachable, isRefusedCardFileType } from '../../src/core/domain/card-notes';
import { canOpenDirectly } from '../../src/core/documents/program-files';

describe('ATQ-03 — caractères de direction dans un nom', () => {
  it.each(['Compte-rendu\u202efdp.chm', 'Budget-2027\u202excod.docm', 'Note\u202efdp.iso', 'a\u202abc.txt', 'a\u2066b\u2069.pdf', 'Note\u200f.pdf', 'a\u061cb.txt'])('%s : repéré', (name) => {
    expect(hasDirectionControl(name)).toBe(true);
  });
  it.each(['Compte-rendu.pdf', 'نص عربي.docx', 'שלום.txt', 'Réunion du 12 décembre.docx'])('%s : nom ordinaire (texte arabe ou hébreu compris)', (name) => {
    expect(hasDirectionControl(name)).toBe(false);
  });
  it('les types de la sonde ne sont jamais ouverts directement (montrés dans leur dossier)', () => {
    for (const name of ['aide.chm', 'image.iso', 'disque.vhd', 'complement.xll', 'serveur.rdp', 'paquet.msix', 'script.py', 'Compte-rendu\u202efdp.chm']) {
      expect(canOpenDirectly(name), name).toBe(false);
    }
    // La liste d'interdits commune (programmes, import des documents) n'est pas étendue (D-377) : une pièce déjà jointe reste lisible.
    expect(isAttachable('aide.chm')).toBe(true);
  });
});

describe('ATQ-03 — types refusés à l’ajout sur une carte (décision du propriétaire du 21/12/2026)', () => {
  it.each(['aide.chm', 'IMAGE.ISO', 'disque.img', 'disque.vhd', 'disque.vhdx', 'complement.xll', 'serveur.rdp', 'paquet.msix', 'paquet.appx', 'aide.chm.', 'aide.chm ', 'C:\\recu\\aide.chm', '/recu/serveur.rdp', 'a:b.iso', 'facture.pdf.chm'])('%s : refusé', (name) => {
    expect(isRefusedCardFileType(name)).toBe(true);
  });
  it.each(['plan.pdf', 'note.docx', 'outil.py', 'archive.7z', 'aide.chm.pdf', 'image.png', 'serveur.rdp.txt'])('%s : accepté', (name) => {
    expect(isRefusedCardFileType(name)).toBe(false);
  });
  it('le message dit pourquoi en mots simples, sans nom technique seul', () => {
    expect(CARD_FILE_TYPE_REFUSAL).toMatch(/ne peut pas être joint à un élément/);
    expect(CARD_FILE_TYPE_REFUSAL).toMatch(/lancer un programme ou se connecter à un autre ordinateur/);
    expect(CARD_FILE_TYPE_REFUSAL).toMatch(/Rien n’a été ajouté\.$/);
    expect(CARD_FILE_TYPE_REFUSAL).not.toMatch(/\.(chm|iso|xll|rdp)\b/);
  });
});
