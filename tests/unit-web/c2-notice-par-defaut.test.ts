/**
 * C2 (UC-31) — la notice proposée : des faits sur le produit, et trois passages « [à compléter : … ] » (finalité,
 * responsable, contact) que `recordings.setNotice` refuse tant qu'ils restent. D-1247 : base légale, droits et durée de conservation.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTICE, LEGAL_BASES, NOTICE_FIELD_LABELS, noticeHasPlaceholders, noticeMissing, noticePlaceholders, noticeToReview } from '../../src/core/recordings/notice-default';
import { noticeDurationSentence } from '../../src/core/recordings/retention';
import { NoticeSummary } from '../../src/renderer/features/recordings/NoticeStep';

describe('C2 — notice proposée', () => {
  it('quatre passages « [à compléter : … ] » : finalité, base légale, responsable, contact', () => {
    expect(noticePlaceholders(DEFAULT_NOTICE)).toEqual(['purpose', 'legalBasis', 'controller', 'contact']);
    for (const k of ['purpose', 'legalBasis', 'controller', 'contact'] as const) expect(DEFAULT_NOTICE[k]).toMatch(/^\[à compléter : [^\]]+\]$/);
    expect(noticeHasPlaceholders(DEFAULT_NOTICE)).toBe(true);
  });
  it('les deux autres champs disent des faits sur le produit, sans passage à compléter', () => {
    expect(DEFAULT_NOTICE.recipients).toContain('Le son et le texte restent sur ce poste');
    expect(DEFAULT_NOTICE.recipients).toContain('Rien n’est envoyé ailleurs sans un choix visible');
    expect(DEFAULT_NOTICE.other).not.toContain('[à compléter');
  });
  it('notice complétée : plus de passage ; casse indifférente ; champ vide non compté', () => {
    const done = { ...DEFAULT_NOTICE, purpose: 'Rédiger le compte rendu', legalBasis: LEGAL_BASES[0]!.text, controller: 'Direction', contact: 'p@x.fr' };
    expect(noticeHasPlaceholders(done)).toBe(false);
    expect(noticeHasPlaceholders({ ...done, contact: '[À COMPLÉTER : mail]' })).toBe(true);
  });
  it('aucun mot de jargon dans le brouillon', () => {
    const t = Object.values(DEFAULT_NOTICE).join(' ');
    expect(t).not.toMatch(/sherpa|onnx|whisper|auto-?test|inférence|décod|\bWAV\b|\bVAD\b|jeton|processus|empreinte|\(s\)|moteur embarqué/i);
  });
  it('chaque champ a un libellé en français', () => {
    expect(NOTICE_FIELD_LABELS).toEqual({ purpose: 'Finalité', controller: 'Responsable', recipients: 'Destinataires', contact: 'À qui s’adresser', other: 'Autres informations', legalBasis: 'Base légale', rights: 'Droits des participants' });
  });
});

describe('ce que la notice doit aussi dire (D-1247)', () => {
  const old = { purpose: 'Compte rendu', controller: 'Direction', recipients: '', contact: 'p@x.fr', other: '' };
  const rule = (days: number | null, auto = false, from: 'created' | 'minutes' = 'created') => ({ days, auto, from });

  it('texte proposé : base légale, droits, réclamation à la CNIL, ce que devient le son après un retrait', () => {
    // D-1523 : aucune base légale d'office ; chacune dit ce que la personne peut faire.
    expect(LEGAL_BASES.map((b) => b.label)).toEqual(['Mission d’intérêt public', 'Intérêt légitime', 'Accord des participants']);
    for (const b of LEGAL_BASES) expect(b.text).toMatch(/Vous pouvez vous opposer|vous pouvez retirer/);
    expect(DEFAULT_NOTICE.rights).toMatch(/consulter.*copie.*corriger.*effacer.*limiter.*opposer.*CNIL/);
    expect(DEFAULT_NOTICE.other).toMatch(/l’enregistrement s’arrête et rien n’en est gardé.*déjà terminé reste/);
  });

  it('notice d’avant : ce qui manque est nommé et proposé, le reste n’est pas touché', () => {
    expect(noticeMissing(old)).toEqual(['legalBasis', 'rights']);
    expect(noticeToReview(old)).toEqual({ ...old, legalBasis: DEFAULT_NOTICE.legalBasis, rights: DEFAULT_NOTICE.rights });
    expect(noticeToReview({ ...old, legalBasis: 'Mission d’intérêt public', rights: 'Les vôtres' })).toMatchObject({ legalBasis: 'Mission d’intérêt public', rights: 'Les vôtres' });
    expect(renderToStaticMarkup(createElement(NoticeSummary, { notice: old }))).toContain('Cette notice ne dit pas encore : base légale, droits des participants.');
  });

  it('la durée vient des règles : mêmes règles, règles différentes, aucune règle', () => {
    expect(noticeDurationSentence({ audio: rule(365), transcript: rule(365) })).toBe('Le son et le texte sont gardés 12 mois, puis effacés par le responsable.');
    expect(noticeDurationSentence({ audio: rule(30, true), transcript: rule(730) })).toBe('Le son est gardé 30 jours, puis effacé. Le texte est gardé 2 ans, puis effacé par le responsable.');
    expect(noticeDurationSentence({ audio: rule(90, true), transcript: rule(null) })).toBe('Le son est gardé 90 jours, puis effacé. Aucune durée n’est fixée pour le texte : il est gardé jusqu’à ce que le responsable le supprime.');
    expect(noticeDurationSentence({ audio: rule(null), transcript: rule(null) })).toMatch(/^Aucune durée n’est fixée/);
  });

  it('une durée qui part du compte rendu le dit, et dit ce qui se passe sans lui (D-1251)', () => {
    const without = 'Sans compte rendu publié, ou si l’enregistrement arrive après lui, la durée part du jour où l’enregistrement est ajouté dans Project OS.';
    expect(noticeDurationSentence({ audio: rule(180, true, 'minutes'), transcript: rule(180, true, 'minutes') })).toBe(`Le son et le texte sont gardés 6 mois après le compte rendu, puis effacés. ${without}`);
    expect(noticeDurationSentence({ audio: rule(180, true, 'minutes'), transcript: rule(180, true) })).toBe(`Le son est gardé 6 mois après le compte rendu, puis effacé. Le texte est gardé 6 mois, puis effacé. ${without}`);
    // Sans durée, le départ ne compte pas.
    expect(noticeDurationSentence({ audio: rule(null, false, 'minutes'), transcript: rule(null, false, 'minutes') })).not.toContain(without);
  });

  it('notice affichée : la durée suit les destinataires, les droits suivent le contact', () => {
    const html = renderToStaticMarkup(createElement(NoticeSummary, { notice: { ...DEFAULT_NOTICE, purpose: 'a', controller: 'b', contact: 'c' }, duration: 'Le son est gardé 30 jours.' }));
    expect([...html.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1])).toEqual(['Finalité', 'Base légale', 'Responsable', 'Destinataires', 'Durée de conservation', 'À qui s’adresser', 'Droits des participants', 'Autres informations']);
    expect(html).not.toContain('data-notice-missing');
  });
});
