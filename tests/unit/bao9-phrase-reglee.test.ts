/**
 * BAO-9, relance D-264/D-265, étape R-2 (UC-25, UC-32) — phrase d'envoi du compte rendu **réglée** par l'espace et par le
 * projet (`core/connectors/send-choice.ts`) : ordre projet, sinon espace, sinon produit (D-265) ; variante du produit sans
 * pièce jointe quand rien n'est joint, même avec une phrase réglée (m-c) ; liste fermée des variables refusée à
 * l'enregistrement avec une phrase (B5) ; borne de 1 000 caractères ; une variable sans valeur hors crochets n'est jamais
 * envoyée « à compléter » (v1) ; les variables d'un morceau facultatif sont lues par `usedVariables` (v3).
 * Textes attendus écrits à la main.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TO_COMPLETE } from '../../src/core/communications';
import {
  MINUTES_MAIL_PHRASES,
  MINUTES_PHRASE_MAX,
  chosenMinutesPhrase,
  minutesMailBody,
  minutesPhraseProblem,
  renderMinutesPhrase,
} from '../../src/core/connectors/send-choice';

const base = { projectName: 'Refonte', projectCode: 'P-12', meetingTitle: 'Comité 3', version: 2, publishedAt: '2026-11-18', today: '2026-11-20' };
const PROJET = 'Bonjour à l’équipe {{projet}} : compte rendu[ « {{reunion}} »][ ({{version_compte_rendu}})] envoyé le {{date}}.';
const ESPACE = 'Madame, Monsieur,\n\nLe compte rendu[ de « {{reunion}} »] est joint.';

describe('R-2 : choix de la phrase (D-265)', () => {
  it('projet, sinon espace, sinon produit', () => {
    expect(chosenMinutesPhrase({ project: PROJET, workspace: ESPACE }, true)).toEqual({ source: 'project', body: PROJET });
    expect(chosenMinutesPhrase({ project: null, workspace: ESPACE }, true)).toEqual({ source: 'workspace', body: ESPACE });
    expect(chosenMinutesPhrase({ project: null, workspace: null }, true)).toEqual({ source: 'product', body: MINUTES_MAIL_PHRASES.piece.body });
    expect(chosenMinutesPhrase(undefined, true)).toEqual({ source: 'product', body: MINUTES_MAIL_PHRASES.piece.body });
  });

  it('rien de joint : la variante du produit sans pièce jointe, même avec une phrase de l’espace et du projet (m-c)', () => {
    expect(chosenMinutesPhrase({ project: PROJET, workspace: ESPACE }, false)).toEqual({ source: 'product', body: MINUTES_MAIL_PHRASES.noPiece.body });
    expect(minutesMailBody({ ...base, version: null, publishedAt: null }, { project: PROJET, workspace: ESPACE })).toBe(
      'Bonjour,\n\nLe compte rendu de la réunion « Comité 3 » est disponible dans le projet P-12 — Refonte.\n\nBonne lecture.',
    );
  });

  it('la phrase réglée est rendue aux valeurs réelles (texte écrit à la main)', () => {
    expect(minutesMailBody(base, { project: PROJET, workspace: ESPACE })).toBe(
      'Bonjour à l’équipe P-12 — Refonte : compte rendu « Comité 3 » (version 2 publiée le 18/11/2026) envoyé le 20/11/2026.',
    );
    expect(minutesMailBody(base, { project: null, workspace: ESPACE })).toBe('Madame, Monsieur,\n\nLe compte rendu de « Comité 3 » est joint.');
  });

  it('une phrase réglée illisible (variable hors liste, trop longue) n’est pas employée : le niveau suivant sert', () => {
    expect(chosenMinutesPhrase({ project: 'Voir {{retards}}', workspace: ESPACE }, true)).toEqual({ source: 'workspace', body: ESPACE });
    expect(chosenMinutesPhrase({ project: null, workspace: 'x'.repeat(MINUTES_PHRASE_MAX + 1) }, true).source).toBe('product');
  });
});

describe('R-2 : validation à l’enregistrement (B5)', () => {
  it('les quatre variables de la liste fermée sont acceptées', () => {
    expect(minutesPhraseProblem('{{projet}} {{reunion}} {{ version_compte_rendu }} {{date}}')).toBeNull();
    expect(minutesPhraseProblem(PROJET)).toBeNull();
    expect(minutesPhraseProblem(MINUTES_MAIL_PHRASES.piece.body)).toBeNull();
  });

  it('toute autre variable est refusée avec une phrase, même connue des communications', () => {
    expect(minutesPhraseProblem('Retards : {{retards}}')).toBe(
      'Variable non permise dans la phrase d’envoi : {{retards}}. Variables permises : projet, réunion, version du compte rendu, date.',
    );
    expect(minutesPhraseProblem('{{inconnue}} et [ {{retards}}] et {{projet}}')).toBe(
      'Variables non permises dans la phrase d’envoi : {{inconnue}}, {{retards}}. Variables permises : projet, réunion, version du compte rendu, date.',
    );
  });

  it('1 000 caractères au plus ; vide refusé', () => {
    expect(minutesPhraseProblem('a'.repeat(1000))).toBeNull();
    expect(minutesPhraseProblem('a'.repeat(1001))).toBe('La phrase d’envoi dépasse 1 000 caractères (1001 saisis).');
    expect(minutesPhraseProblem('   \n ')).toBe('La phrase d’envoi est vide : écrivez un texte, ou revenez à la phrase précédente.');
  });
});

describe('R-2 : jamais « à compléter » (v1)', () => {
  it('une variable sans valeur écrite hors crochets est retirée du texte, jamais rendue « à compléter »', () => {
    const tpl = { title: 'Essai', subject: '', body: 'Compte rendu de {{reunion}} ({{version_compte_rendu}}).\n\n{{reunion}}\n\nFin.' };
    const text = renderMinutesPhrase(tpl, { ...base, meetingTitle: '', version: null, publishedAt: null });
    expect(text).not.toContain(TO_COMPLETE);
    expect(text).toBe('Compte rendu de  ().\n\nFin.');
    // Avec les valeurs, la variable est rendue.
    expect(renderMinutesPhrase(tpl, base)).toBe('Compte rendu de Comité 3 (version 2 publiée le 18/11/2026).\n\nComité 3\n\nFin.');
  });

  it('une phrase réglée dont la réunion n’a pas de titre ne part jamais « à compléter »', () => {
    const body = minutesMailBody({ ...base, meetingTitle: '' }, { project: 'Réunion {{reunion}} du projet {{projet}}.', workspace: null });
    expect(body).toBe('Réunion  du projet P-12 — Refonte.');
    expect(body).not.toContain(TO_COMPLETE);
  });

  it('les crochets qui entourent une variable sont consommés (v2) ; un crochet sans variable reste du texte', () => {
    expect(minutesMailBody(base, { project: 'CR [{{reunion}}] [note]', workspace: null })).toBe('CR Comité 3 [note]');
  });
});

describe('R-2 : un seul moteur des variables (v3)', () => {
  it('send-choice.ts ne recopie pas l’expression des variables de render.ts : il emploie `usedVariables`', () => {
    const src = readFileSync('src/core/connectors/send-choice.ts', 'utf8');
    expect(src).not.toMatch(/\\\{\\\{/);
    expect(src).toMatch(/usedVariables\(/);
  });
});
