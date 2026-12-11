/**
 * D-288, tranche b3-editeur (vague 11), choix provisoire de la coordination (question 1 de b3-notes) — choix « Notes et images du
 * diaporama… » gardés avec le point : brouillon de l'écran relu depuis les choix gardés, même forme envoyée qu'avant ; source de
 * l'écran : relus à l'ouverture, gardés à la fermeture, avant l'export et avant la diffusion ; lecture seule après une diffusion en
 * diaporama.
 */
import { describe, expect, it } from 'vitest';
import reportsTabSource from '../../src/renderer/features/reports/ReportsTab.tsx?raw';
import { deckDraftOf, deckKey, deckParams } from '../../src/renderer/features/reports/ReportsTab';

describe('choix du diaporama gardés avec le point', () => {
  it('brouillon relu depuis les choix gardés : même forme envoyée ; aucun choix : brouillon vide', () => {
    const kept = { notes: [{ slide: 'meteo' as const, text: 'Insister' }], milestones: true, images: [{ after: 'meteo' as const, title: 'Photo', alt: 'Salle', data: 'AAAA' }] };
    expect(deckParams(deckDraftOf(kept))).toEqual(kept);
    expect(deckKey(deckDraftOf(kept))).toBe(JSON.stringify(kept));
    expect(deckKey(deckDraftOf(undefined))).toBeNull();
  });

  it('source : relus par report.get, gardés par report.update (deck) avant l’export et la diffusion ; figés après une diffusion', () => {
    expect(reportsTabSource).toContain("call('report.get', { id: r.id })");
    expect(reportsTabSource).toContain('deck: deckParams(draft) ?? null');
    expect(reportsTabSource).toContain("if (kind === 'deck' && !(await persistDeck(r))) return;");
    expect(reportsTabSource).toContain('void persistDeck(r).then((ok) => ok && setDiffusing(r))');
    expect(reportsTabSource).toContain('<FrozenDeckChoices');
    // Relance 1 (C2) : compte qui ne lit pas tout : rien n'est gardé, le panneau le dit.
    expect(reportsTabSource).toContain('if (draft === undefined || frozenDecks[r.id] || hiddenDecks[r.id]) return true;');
    expect(reportsTabSource).toContain('data-deck-not-kept=""');
  });
});
