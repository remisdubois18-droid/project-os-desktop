/**
 * T11a — phrases des boutons : mots simples (jamais « règle », « déclencheur », « événement », « script », « identifiant », « réplication »,
 * « quota »), pluriels, promesses vraies (L8). Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import * as M from '../../src/renderer/features/projects/views/automation-messages';

const texts = (): string[] => Object.values(M).flatMap((v): string[] => (typeof v === 'string' ? [v] : typeof v === 'object' && v !== null ? (Object.values(v) as unknown[]).filter((x): x is string => typeof x === 'string') : []));

describe('mots interdits', () => {
  it('aucune phrase fixe ne dit règle, déclencheur, événement, script, identifiant, réplication, quota', () => {
    for (const t of texts()) expect(t, t).not.toMatch(/\b(règles?|déclencheurs?|évènements?|événements?|scripts?|identifiants?|réplication|quotas?)\b/i);
  });
  it('les phrases composées non plus', () => {
    const run = { started: true, run: null, status: 'partial' as const, effects: { cards: [] }, failures: [{ ref: 'C-4', message: 'Échec simulé.', reason: null }], refusal: null, touched: 2, created: 0 };
    const composed = [M.runDone('B', run), M.runDone('B', { ...run, failures: [], touched: 1 }), M.runRefused('B', 'rien à faire'), M.undoSentence('B', { restored: 2, kept: [{ ref: 'C-4', why: 'déplacée à la main depuis' }], commentsLeft: 1, status: 'partly_undone', run: null, failure: null })];
    for (const t of composed) expect(t, t).not.toMatch(/\b(règles?|déclencheurs?|événements?|scripts?|identifiants?|réplication|quotas?)\b/i);
  });
});

describe('phrases exactes et accords', () => {
  it('pluriels', () => {
    expect(M.previewWill(1)).toBe('1 carte sera modifiée');
    expect(M.previewWill(7)).toBe('7 cartes seront modifiées');
    expect(M.previewNot(1)).toBe('1 carte ne sera pas touchée');
    expect(M.previewCreates(1)).toBe('1 carte sera créée');
    const run = { started: true, run: null, status: 'done' as const, effects: { cards: [] }, failures: [], refusal: null, touched: 1, created: 0 };
    expect(M.runDone('B', run)).toBe('B : 1 carte modifiée.');
    expect(M.runDone('B', { ...run, touched: 3 })).toBe('B : 3 cartes modifiées.');
    expect(M.runDone('B', { ...run, touched: 0, created: 1 })).toBe('B : 1 carte créée.');
  });
  it('un échec est dit, l’exécution est notée « en partie »', () => {
    const run = { started: true, run: null, status: 'partial' as const, effects: { cards: [] }, failures: [{ ref: 'C-4', message: 'Échec simulé', reason: null }], refusal: null, touched: 2, created: 0 };
    expect(M.runDone('B', run)).toBe('B : 2 cartes modifiées, mais C-4 : Échec simulé. L’exécution est notée « en partie ».');
  });
  it('promesses vraies : rien application fermée, actions à votre nom, jamais l’étape, un commentaire ne s’annule pas seul', () => {
    expect(M.AUTOMATIONS_HELP).toContain('Rien ne se fait application fermée.');
    expect(M.AUTOMATIONS_HELP).toContain('Ces actions portent votre nom.');
    expect(M.AUTOMATIONS_HELP).toContain('ne change jamais le statut d’une carte');
    expect(M.PREVIEW_COMMENT_NOTE).toBe('Un commentaire ajouté ne s’annule pas tout seul.');
    expect(M.undoSentence('B', { restored: 1, kept: [], commentsLeft: 2, status: 'undone', run: null, failure: null })).toContain('2 commentaires restent : un commentaire ne s’annule pas tout seul.');
  });
  it('l’annulation dit ce qui n’a pas pu revenir et pourquoi', () => {
    expect(M.undoSentence('B', { restored: 1, kept: [{ ref: 'C-4', why: 'déplacée à la main depuis : elle reste où elle est' }], commentsLeft: 0, status: 'partly_undone', run: null, failure: null })).toBe('B : 1 carte remise comme avant. Non annulé : C-4 (déplacée à la main depuis : elle reste où elle est).');
  });
  it('lignes d’exécution : interrompue, annulée en partie', () => {
    expect(M.runLine('B', 'started', 'Camille', '10/03/2026')).toBe('B · interrompue · Camille · 10/03/2026');
    expect(M.runLine('B', 'partly_undone', 'Camille', 'x')).toContain('annulée en partie');
  });
});
