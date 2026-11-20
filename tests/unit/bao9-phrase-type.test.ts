/**
 * BAO-9, relance D-264/D-265, étape R-1 (UC-25, UC-32, UC-39) — phrase type du message qui accompagne un compte rendu
 * (`minutesMailBody`, `core/connectors/send-choice.ts`) : rendue par le moteur des communications aux valeurs réelles,
 * variante sans titre de réunion, variante sans pièce jointe (m13), jamais « à compléter », variables de la liste fermée
 * seulement (B5). Les textes attendus sont écrits à la main.
 */
import { describe, expect, it } from 'vitest';
import { TO_COMPLETE, usedVariables } from '../../src/core/communications';
import { MINUTES_MAIL_PHRASES, MINUTES_MAIL_VARIABLES, minutesMailBody } from '../../src/core/connectors/send-choice';

const base = { projectName: 'Refonte', projectCode: 'P-12', meetingTitle: 'Comité 3', version: 2, publishedAt: '2026-11-18T09:30:00.000Z', today: '2026-11-20' };

describe('phrase type d’envoi du compte rendu', () => {
  it('avec une pièce jointe : titre, version et date de publication, projet avec son code', () => {
    expect(minutesMailBody(base)).toBe(
      'Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion « Comité 3 » (version 2 publiée le 18/11/2026), projet P-12 — Refonte.\n\nBonne lecture.',
    );
  });

  it('la version citée est celle jointe', () => {
    expect(minutesMailBody({ ...base, version: 1, publishedAt: '2026-11-10' })).toContain('(version 1 publiée le 10/11/2026)');
  });

  it('projet sans code : le nom seul', () => {
    expect(minutesMailBody({ ...base, projectCode: null })).toContain(', projet Refonte.');
  });

  it('réunion sans titre : variante sans le titre, aucun « à compléter »', () => {
    for (const meetingTitle of ['', '   ']) {
      const text = minutesMailBody({ ...base, meetingTitle });
      expect(text).toBe('Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion (version 2 publiée le 18/11/2026), projet P-12 — Refonte.\n\nBonne lecture.');
      expect(text).not.toContain(TO_COMPLETE);
    }
  });

  it('rien de joint (Outlook, « Ne rien joindre ») : variante sans mention de pièce jointe (m13)', () => {
    const text = minutesMailBody({ ...base, version: null, publishedAt: null });
    expect(text).toBe('Bonjour,\n\nLe compte rendu de la réunion « Comité 3 » est disponible dans le projet P-12 — Refonte.\n\nBonne lecture.');
    expect(text).not.toMatch(/ci-joint|pièce/);
    expect(minutesMailBody({ ...base, version: null, publishedAt: null, meetingTitle: '' })).toBe(
      'Bonjour,\n\nLe compte rendu de la réunion est disponible dans le projet P-12 — Refonte.\n\nBonne lecture.',
    );
  });

  it('valeur absente (projet sans nom, date de publication inconnue) : phrase sans cette valeur, jamais « à compléter »', () => {
    const noProject = minutesMailBody({ ...base, projectName: '', projectCode: null });
    expect(noProject).toBe('Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion « Comité 3 » (version 2 publiée le 18/11/2026).\n\nBonne lecture.');
    const noDate = minutesMailBody({ ...base, publishedAt: '' });
    expect(noDate).toBe('Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion « Comité 3 », projet P-12 — Refonte.\n\nBonne lecture.');
    const nothing = minutesMailBody({ ...base, projectName: '', projectCode: null, meetingTitle: '', publishedAt: null });
    expect(nothing).toBe('Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion.\n\nBonne lecture.');
    const nothingNoPiece = minutesMailBody({ ...base, projectName: '', projectCode: null, meetingTitle: '', version: null, publishedAt: null });
    expect(nothingNoPiece).toBe('Bonjour,\n\nLe compte rendu de la réunion est disponible dans le projet.\n\nBonne lecture.');
    for (const t of [noProject, noDate, nothing, nothingNoPiece]) expect(t).not.toContain(TO_COMPLETE);
  });

  it('les phrases du produit n’emploient que la liste fermée : projet, réunion, version du compte rendu, date (B5)', () => {
    expect([...MINUTES_MAIL_VARIABLES]).toEqual(['projet', 'reunion', 'version_compte_rendu', 'date']);
    const phrases = Object.values(MINUTES_MAIL_PHRASES);
    expect(phrases.length).toBe(2);
    for (const p of phrases) {
      expect(p.subject).toBe('');
      for (const v of usedVariables(p)) expect(MINUTES_MAIL_VARIABLES as readonly string[]).toContain(v);
    }
  });

  it('aucune formule propre à une organisation ; texte court, sous la borne de 1 000 caractères', () => {
    for (const p of Object.values(MINUTES_MAIL_PHRASES)) {
      expect(p.body).not.toMatch(/Exemplevil|Structure|DSI|Cordialement/i);
      expect(p.body.length).toBeLessThanOrEqual(1000);
    }
  });
});
