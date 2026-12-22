/**
 * Écran de la sortie « Réinitialiser la comparaison » (UC-39 ; CF-FINALISATION, tranche T1 = CF-Tb, essai W-4 de la fiche
 * `connecteurs-familles` §3.5). Rendu statique des composants exportés (`renderToStaticMarkup`), comme
 * `connectors-valeurs-recues.test.ts`, et pas à pas pur de la confirmation (`resetTransition`) : le premier geste ne fait
 * que demander la confirmation, seul le second appelle `connectors.rekeyLinks`. Le câblage réel (clic, appel, nouvelle
 * analyse) est joué de bout en bout par `tests/e2e/connectors-reinitialiser-comparaison.spec.ts`.
 *
 * Défaut nommé : D-W4 « action sans confirmation » (W-4 b).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/renderer/api/client';
import { ComparisonResetOffer, linkKeyRefusal, resetTransition, type ResetStep } from '../../src/renderer/features/connectors/SyncPanel';

const plain = (html: string) =>
  html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const buttons = (html: string) => [...html.replace(/<!-- -->/g, '').matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]!.trim());
const noop = () => undefined;
const refusal = (details: Record<string, unknown>) => new ApiError('VALIDATION', 'Refus de l’analyse (texte du service).', details);
const offer = (step: ResetStep, details: Record<string, unknown> = { linkKeyMissing: true }) =>
  renderToStaticMarkup(createElement(ComparisonResetOffer, { refusal: linkKeyRefusal(refusal(details))!, step, onAsk: noop, onConfirm: noop, onCancel: noop }));

describe('CF-Tb : sortie proposée après un refus de la clé de comparaison', () => {
  it('W-4 a : refus linkKeyMissing (absente, illisible, autre identifiant) → reconnu ; autres refus (coffre verrouillé, aucun coffre, clé présente, autre erreur) → aucune sortie', () => {
    expect(linkKeyRefusal(refusal({ linkKeyMissing: true }))).toBe('missing');
    expect(linkKeyRefusal(refusal({ linkKeyMissing: true, linkKeyUnreadable: true }))).toBe('unreadable');
    expect(linkKeyRefusal(refusal({ linkKeyMissing: true, linkKeyMismatch: true }))).toBe('mismatch');
    for (const details of [{ vaultLocked: true }, { vaultUnavailable: true }, { linkKeyPresent: true }, {}, undefined]) expect(linkKeyRefusal(refusal(details as never))).toBeNull();
    expect(linkKeyRefusal(new ApiError('INTERNAL', 'x', { linkKeyMissing: true }))).toBeNull();
    expect(linkKeyRefusal(null)).toBeNull();
  });

  it('W-4 : à l’offre, explication et action « Réinitialiser la comparaison de cette connexion… », jamais de confirmation implicite', () => {
    const html = offer('offer');
    const text = plain(html);
    expect(text).toContain('Les liens de cette connexion ne peuvent plus être comparés sur ce poste');
    expect(buttons(html)).toEqual(['Réinitialiser la comparaison de cette connexion…']);
    for (const [details, why] of [
      [{ linkKeyMissing: true, linkKeyUnreadable: true }, 'ne peut pas être déchiffrée sur ce poste'],
      [{ linkKeyMissing: true, linkKeyMismatch: true }, 'n’est pas celle des liens'],
      [{ linkKeyMissing: true }, 'est absente de ce poste'],
    ] as const) {
      expect(plain(offer('offer', details))).toContain(why);
    }
  });

  it('W-4 : à la confirmation, ce que fait l’action (aucun lien supprimé, aucun objet touché, champs qui diffèrent à arbitrer) et deux choix', () => {
    const html = offer('confirm');
    const text = plain(html);
    expect(text).toContain('Aucun lien n’est supprimé et aucun objet n’est modifié');
    expect(text).toContain('les champs dont les deux valeurs diffèrent seront à arbitrer');
    expect(text).toContain('Cette action est inscrite au Journal.');
    expect(buttons(html)).toEqual(['Confirmer la réinitialisation', 'Annuler']);
    expect(html).toContain('role="alertdialog"');
    expect(buttons(offer('running'))).toEqual(['Réinitialisation en cours…']);
  });

  it('W-4 b : le premier geste demande la confirmation sans appel ; seule la confirmation appelle ; annuler revient à l’offre — D-W4', () => {
    expect(resetTransition('offer', 'ask')).toEqual({ step: 'confirm', call: false });
    expect(resetTransition('confirm', 'confirm')).toEqual({ step: 'running', call: true });
    expect(resetTransition('confirm', 'cancel')).toEqual({ step: 'offer', call: false });
    expect(resetTransition('running', 'failed')).toEqual({ step: 'offer', call: false });
    // Jamais d'appel hors de l'étape de confirmation (double clic, geste rejoué).
    for (const step of ['offer', 'running'] as const) expect(resetTransition(step, 'confirm').call).toBe(false);
    expect(resetTransition('running', 'ask')).toEqual({ step: 'running', call: false });
  });
});
