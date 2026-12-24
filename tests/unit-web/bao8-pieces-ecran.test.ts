/**
 * BAO-8 étape 4, sous-étape 4c-3 (D-274, réponse 5 : « Écart sur la ligne seulement ») — onglet Budget rendu
 * (`react-dom/server`) à partir du vrai calcul (`projectBudget`, pièces d'achat branchées) et export (`budgetExportDocument`) :
 * sous une ligne qui a des pièces, l'explication du module des achats telle quelle ; s'il y a un écart, « Écart avec les
 * pièces : … » ; mêmes mots à l'export ; aucune alerte nouvelle. Valeurs écrites à la main.
 * Seul `useQuery` est remplacé (il rend le résumé calculé ici) : aucun appel au serveur.
 *
 *   B-1 : commandé 6 000 et payé 3 000 saisis ; commande 6 000 (2026-03-10), facture 2 000 payée le 2027-01-10, facture 1 000 non payée
 *         → écart du payé seulement (3 000 saisis, 2 000 payés selon les pièces)
 *   B-2 : commandé 6 000 saisi, payé vide ; commande 5 000 → écart du commandé seulement
 *   B-3 : commandé 400 saisi ; commande 400 → pièces, aucun écart
 *   B-4 : aucune pièce
 *   B-5 : ligne annulée, commandé 100 saisi ; commande 900 → explication, aucun écart dit
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

let current: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: current, error: null, loading: false, reload: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { budgetExportDocument } = await import('../../src/core/finance/budget-export');
const { projectBudget } = await import('../../src/core/finance/project-budget');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { withRecommendedProcurement } = await import('../../src/core/procurement');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');

const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.pieces.ecran', version: '1.0.0' }));
(def.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!.dateField = 'date_commande';

function item(ref: string, typeKey: string, fields: FieldValues, state = 'en_cours'): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey,
    ref,
    title: `Objet ${ref}`,
    state,
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}
const ligne = (ref: string, fields: FieldValues, state = 'commandee') => item(ref, 'ligne_budgetaire', { montant_prevu: 10000, date_commande: '2026-03-01', ...fields }, state);

const lines = [
  ligne('B-1', { montant_engage: 6000, montant_realise: 3000, fin_ligne: '2027-12-31' }),
  ligne('B-2', { montant_engage: 6000 }),
  ligne('B-3', { montant_engage: 400 }),
  ligne('B-4', { montant_engage: 50 }),
  ligne('B-5', { montant_engage: 100 }, 'annulee'),
];
const pieces = [
  item('BC-1', 'commande', { ligne_budgetaire: 'id-B-1', montant: 6000, date_piece: '2026-03-10' }),
  item('FA-1', 'facture', { ligne_budgetaire: 'id-B-1', montant: 2000, date_piece: '2026-11-05', date_paiement: '2027-01-10' }),
  item('FA-2', 'facture', { ligne_budgetaire: 'id-B-1', montant: 1000, date_piece: '2026-12-01' }),
  item('BC-2', 'commande', { ligne_budgetaire: 'id-B-2', montant: 5000, date_piece: '2026-04-01' }),
  item('BC-3', 'commande', { ligne_budgetaire: 'id-B-3', montant: 400, date_piece: '2026-04-02' }),
  item('BC-5', 'commande', { ligne_budgetaire: 'id-B-5', montant: 900, date_piece: '2026-04-03' }),
];
const summary = projectBudget(def, [...lines, ...pieces], {});
const bare = computeBudget(def, resolveFinanceConfig(def), lines, {});

function render(s: unknown): string {
  current = s;
  const ctx = { project: { id: 'p', status: 'active', methodKey: def.key }, method: { definition: def }, openItem: () => undefined } as never;
  return renderToStaticMarkup(createElement(BudgetTab, { ctx }));
}
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;| | /g, ' ').replace(/\s+/g, ' ').trim();
/** Rangée des pièces d'une ligne : placée juste sous elle, sur toute la largeur du tableau. */
const row = (html: string, ref: string) => html.match(new RegExp(`<tr data-item-ref="${ref}"[^>]*>[\\s\\S]*?</tr>(<tr data-pieces-of="${ref}"[^>]*>[\\s\\S]*?</tr>)?`))?.[1] ?? '';
const part = (html: string, name: string) => plain(html.match(new RegExp(`<p[^>]*data-finance="${name}"[^>]*>([\\s\\S]*?)</p>`))?.[1] ?? '');
const section = (html: string, name: string) => html.match(new RegExp(`<section[^>]*data-finance="${name}"[\\s\\S]*?</section>`))?.[0] ?? '';
const EXPLANATION_B1 =
  'Commandé selon les pièces : 1 commande non annulée liée ; facturé selon les pièces : 3 000,00 € (2 factures non annulées liées), dont payé : 2 000,00 € ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.';

describe('BAO-8 4c-3 — pièces d’achat sous la ligne, à l’écran', () => {
  const html = render(summary);

  it('sous une ligne qui a des pièces : l’explication du module des achats, telle quelle', () => {
    expect(part(row(html, 'B-1'), 'pieces')).toBe(EXPLANATION_B1);
    expect(plain(summary.lines.find((l) => l.ref === 'B-1')!.linked!.explanation!)).toBe(EXPLANATION_B1);
    expect(part(row(html, 'B-3'), 'pieces')).toContain('1 commande non annulée liée');
    expect(row(html, 'B-4')).not.toContain('data-finance="pieces"');
  });

  it('écart : « Écart avec les pièces : … », commandé et payé dans la même forme ; rien sans écart ; rien sur une ligne annulée', () => {
    // Audit US-036 (D-335) : les pièces comptent à la place de la saisie, qui est dite « non comptée ».
    expect(part(row(html, 'B-1'), 'ecart-pieces')).toBe('Écart avec les pièces : payé compté d’après les factures liées 2 000,00 € (saisi sur la ligne 3 000,00 €, non compté)');
    expect(part(row(html, 'B-2'), 'ecart-pieces')).toBe('Écart avec les pièces : commandé compté d’après les commandes liées 5 000,00 € (saisi sur la ligne 6 000,00 €, non compté)');
    expect(row(html, 'B-3')).not.toContain('data-finance="ecart-pieces"');
    expect(row(html, 'B-4')).not.toContain('data-finance="ecart-pieces"');
    expect(part(row(html, 'B-5'), 'pieces')).toContain('1 commande non annulée liée');
    expect(row(html, 'B-5')).not.toContain('data-finance="ecart-pieces"');
  });

  it('D-335 : seule alerte nouvelle, l’écart entre le réel des pièces et la saisie (B-1 et B-2) ; prévision inchangée', () => {
    expect(summary.alerts.filter((a) => a.kind !== 'pieces_gap')).toEqual(bare.alerts.filter((a) => a.kind !== 'pieces_gap'));
    expect(summary.alerts.filter((a) => a.kind === 'pieces_gap').map((a) => a.message.slice(0, 3))).toEqual(['B-1', 'B-2']);
    expect(summary.outlook!.alerts).toEqual(bare.outlook!.alerts);
    expect(plain(section(html, 'alertes'))).toMatch(/corrigez la saisie ou reprenez le montant des pièces/);
  });

  it('la phrase « Le réel par année des pièces d’achat viendra… » est retirée ; la règle des pièces datées est dite', () => {
    const t = plain(html);
    expect(t).not.toContain('viendra');
    expect(t).toContain('une commande à l’année de sa date, une facture au payé de l’année de sa date de paiement, une facture sans date de paiement dans aucune année');
  });

  it('sans aucune pièce : écran inchangé (ni explication, ni écart)', () => {
    const none = render(bare);
    expect(none).not.toContain('data-finance="pieces"');
    expect(none).not.toContain('data-finance="ecart-pieces"');
  });
});

describe('BAO-8 4c-3 — pièces d’achat à l’export : mêmes mots qu’à l’écran', () => {
  const input = { projectName: 'Refonte', projectCode: 'PRJ', today: '2026-11-27', footer: 'Produit par Project OS' };
  const tableOf = (s: typeof summary) => budgetExportDocument({ ...input, summary: s }).doc.tables.find((t) => /^Lignes/.test(t.heading ?? ''))!;

  it('colonnes « Pièces d’achat » et « Écart avec les pièces » du tableau « Lignes », mêmes phrases', () => {
    const html = render(summary);
    const t = tableOf(summary);
    const [iPieces, iGap, iRef] = [t.columns.indexOf('Pièces d’achat'), t.columns.indexOf('Écart avec les pièces'), t.columns.indexOf('Réf.')];
    expect(iPieces).toBeGreaterThan(-1);
    expect(iGap).toBe(iPieces + 1);
    const cell = (ref: string, i: number) => plain(String(t.rows.find((r) => r[iRef] === ref)![i]));
    for (const ref of ['B-1', 'B-2', 'B-3', 'B-5']) expect(cell(ref, iPieces)).toBe(part(row(html, ref), 'pieces'));
    expect(cell('B-1', iGap)).toBe(part(row(html, 'B-1'), 'ecart-pieces'));
    expect(cell('B-2', iGap)).toBe('Écart avec les pièces : commandé compté d’après les commandes liées 5 000,00 € (saisi sur la ligne 6 000,00 €, non compté)');
    for (const ref of ['B-3', 'B-4', 'B-5']) expect(cell(ref, iGap)).toBe('—');
    expect(cell('B-4', iPieces)).toBe('—');
  });

  it('sans aucune pièce : mêmes colonnes qu’avant (aucune colonne ajoutée), mêmes alertes', () => {
    const t = tableOf(bare);
    expect(t.columns).not.toContain('Pièces d’achat');
    expect(t.columns).not.toContain('Écart avec les pièces');
    expect(t.columns[t.columns.length - 1]).toBe('Alerte');
    const alerts = (s: typeof summary) => budgetExportDocument({ ...input, summary: s }).doc.tables.find((x) => /^Alertes/.test(x.heading ?? ''));
    // D-335 : les seules lignes d'alerte en plus sont les écarts avec les pièces.
    const rows = (s: typeof summary) => JSON.stringify(alerts(s)?.rows ?? []);
    expect(rows(summary)).toMatch(/d’après les pièces/);
    expect(rows(bare)).not.toMatch(/d’après les pièces/);
  });
});
