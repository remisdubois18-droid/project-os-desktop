/** F1B étape 1 — phrases des raisons nouvelles : fixes, françaises, sans valeur du fichier, sans jargon. */
import { describe, expect, it } from 'vitest';
import { PROJECT_FILE_PHRASES, PROJECT_FILE_REASONS } from '../../src/core/contracts/project-file';
import { SIGNATURE_PHRASES, SIGNATURE_REASONS } from '../../src/core/contracts/project-signature';

const JARGON = /signature num[ée]rique|\bcl[ée]s?\b|empreinte|certificat|jeton|\bhash\b|ed25519|\bsha\b|fingerprint/i;

describe('F1B — phrases de la signature', () => {
  it('une phrase par raison nouvelle, et toutes les raisons nouvelles sont dans la liste fermée', () => {
    for (const r of SIGNATURE_REASONS) {
      expect(PROJECT_FILE_REASONS).toContain(r);
      expect(PROJECT_FILE_PHRASES[r]).toBe(SIGNATURE_PHRASES[r]);
      expect(SIGNATURE_PHRASES[r].length).toBeGreaterThan(30);
    }
  });
  it('fixes (aucune interpolation), sans jargon interdit, finissent par la garantie « Rien n’a été … »', () => {
    for (const r of SIGNATURE_REASONS) {
      const p = SIGNATURE_PHRASES[r];
      expect(p).not.toMatch(JARGON);
      expect(p).not.toMatch(/\$\{|\{\{|undefined|\[object/);
      expect(p).toMatch(/Rien n’a été (modifié|écrit)\.$/);
    }
  });
  it('signer_unknown dit comment reconnaître, jamais « pour toujours »', () => {
    expect(SIGNATURE_PHRASES.signer_unknown).toMatch(/C’est bien cette personne/);
    expect(SIGNATURE_PHRASES.signer_unknown).not.toMatch(/toujours|définitiv/i);
  });
  it('aucun doublon dans la liste fermée', () => {
    expect(new Set(PROJECT_FILE_REASONS).size).toBe(PROJECT_FILE_REASONS.length);
  });
});
