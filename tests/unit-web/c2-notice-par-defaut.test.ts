/**
 * C2 (UC-31) — la notice proposée : des faits sur le produit, et trois passages « [à compléter : … ] » (finalité,
 * responsable, contact) que `recordings.setNotice` refuse tant qu'ils restent. Aucun texte juridique n'est écrit ici.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTICE, NOTICE_FIELD_LABELS, noticeHasPlaceholders, noticePlaceholders } from '../../src/core/recordings/notice-default';

describe('C2 — notice proposée', () => {
  it('trois passages « [à compléter : … ] » : finalité, responsable, contact', () => {
    expect(noticePlaceholders(DEFAULT_NOTICE)).toEqual(['purpose', 'controller', 'contact']);
    for (const k of ['purpose', 'controller', 'contact'] as const) expect(DEFAULT_NOTICE[k]).toMatch(/^\[à compléter : [^\]]+\]$/);
    expect(noticeHasPlaceholders(DEFAULT_NOTICE)).toBe(true);
  });
  it('les deux autres champs disent des faits sur le produit, sans passage à compléter', () => {
    expect(DEFAULT_NOTICE.recipients).toContain('Le son et le texte restent sur ce poste');
    expect(DEFAULT_NOTICE.recipients).toContain('Rien n’est envoyé ailleurs sans un choix visible');
    expect(DEFAULT_NOTICE.other).not.toContain('[à compléter');
  });
  it('notice complétée : plus de passage ; casse indifférente ; champ vide non compté', () => {
    const done = { ...DEFAULT_NOTICE, purpose: 'Rédiger le compte rendu', controller: 'Direction', contact: 'p@x.fr' };
    expect(noticeHasPlaceholders(done)).toBe(false);
    expect(noticeHasPlaceholders({ ...done, contact: '[À COMPLÉTER : mail]' })).toBe(true);
  });
  it('aucun mot de jargon dans le brouillon', () => {
    const t = Object.values(DEFAULT_NOTICE).join(' ');
    expect(t).not.toMatch(/sherpa|onnx|whisper|auto-?test|inférence|décod|\bWAV\b|\bVAD\b|jeton|processus|empreinte|\(s\)|moteur embarqué/i);
  });
  it('chaque champ a un libellé en français', () => {
    expect(NOTICE_FIELD_LABELS).toEqual({ purpose: 'Finalité', controller: 'Responsable', recipients: 'Destinataires', contact: 'À qui s’adresser', other: 'Autres informations' });
  });
});
