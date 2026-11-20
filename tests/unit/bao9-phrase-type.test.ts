/**
 * BAO-9, relance D-264/D-265, étape R-1 (UC-25, UC-32, UC-39) — phrase type du message qui accompagne un compte rendu
 * (`minutesMailBody`, `core/connectors/send-choice.ts`) : rendue par le moteur des communications aux valeurs réelles,
 * variante sans titre de réunion, variante sans pièce jointe (m13), jamais « à compléter », variables de la liste fermée
 * seulement (B5). Les textes attendus sont écrits à la main.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { TO_COMPLETE, usedVariables } from '../../src/core/communications';
import { MINUTES_MAIL_PHRASES, MINUTES_MAIL_VARIABLES, minutesMailBody, publicationDay, renderMinutesPhrase } from '../../src/core/connectors/send-choice';

const INITIAL_TZ = process.env.TZ;
afterAll(() => {
  if (INITIAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = INITIAL_TZ;
});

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

describe('relecture de R-1 : date locale, une seule source, valeurs non réinterprétées', () => {
  it('m1 : publiée le 19/11 à 00:30, heure de Paris : « publiée le 19/11/2026 » (jour local, comme la liste des versions)', () => {
    process.env.TZ = 'Europe/Paris';
    const stamp = '2026-11-18T23:30:00.000Z'; // 19/11/2026 00:30 à Paris
    expect(publicationDay(stamp)).toBe('2026-11-19');
    expect(minutesMailBody({ ...base, publishedAt: publicationDay(stamp) })).toContain('(version 2 publiée le 19/11/2026)');
    expect(publicationDay(null)).toBeNull();
    expect(publicationDay('pas une date')).toBeNull();
  });

  it('m2 : le texte rendu vient des gabarits `MINUTES_MAIL_PHRASES` (une seule source, un seul moteur)', () => {
    const byHand = (body: string, values: Record<string, string>) => body.replace(/\[|\]/g, '').replace(/\{\{(\w+)\}\}/g, (_, n: string) => values[n]!);
    const values = { reunion: 'Comité 3', version_compte_rendu: 'version 2 publiée le 18/11/2026', projet: 'P-12 — Refonte' };
    expect(minutesMailBody(base)).toBe(byHand(MINUTES_MAIL_PHRASES.piece.body, values));
    expect(minutesMailBody({ ...base, version: null, publishedAt: null })).toBe(byHand(MINUTES_MAIL_PHRASES.noPiece.body, values));
    // Le moteur est celui du produit : un gabarit changé change le texte rendu.
    const other = { title: 'Autre', subject: '', body: 'Ci-joint[ « {{reunion}} »][ pour {{projet}}].' };
    expect(renderMinutesPhrase(other, base)).toBe('Ci-joint « Comité 3 » pour P-12 — Refonte.');
    expect(renderMinutesPhrase(other, { ...base, meetingTitle: '' })).toBe('Ci-joint pour P-12 — Refonte.');
  });

  it('m2 : liste fermée sur ce que le produit rend — une variable hors liste n’est jamais remplacée par sa valeur', () => {
    // `retards` vaut « Aucun élément en retard. » et `date` est connue dans le contexte des communications.
    const tpl = { title: 'Essai', subject: '', body: 'Réunion {{reunion}} le {{date}}.[ Retards : {{retards}}.][ Action : {{prochaine_action}}.]\n\n{{retards}}' };
    const text = renderMinutesPhrase(tpl, base);
    // R-2, v1 : hors crochets, la variable sans valeur est retirée, jamais « à compléter » (elle l'était à R-1).
    expect(text).toBe('Réunion Comité 3 le 20/11/2026.');
    expect(text).not.toContain(TO_COMPLETE);
    expect(text).not.toContain('Aucun élément en retard.');
  });

  it('m4 : une valeur qui contient « {{…}} » n’est pas réinterprétée', () => {
    const text = minutesMailBody({ ...base, meetingTitle: '{{retards}}', projectName: '{{reunion}} [x]', projectCode: null });
    expect(text).toBe('Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion « {{retards}} » (version 2 publiée le 18/11/2026), projet {{reunion}} [x].\n\nBonne lecture.');
    expect(text).not.toContain('Aucun élément en retard.');
    expect(text).not.toContain(TO_COMPLETE);
  });
});
