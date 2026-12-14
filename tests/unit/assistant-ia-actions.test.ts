/**
 * D-324 (chantier ASSISTANT-IA-ACTIONS) : consignes et lecture des changements proposés par l'assistant IA dans une
 * conversation (fonctions pures de `src/core/providers/ask-proposals.ts`).
 */
import { describe, expect, it } from 'vitest';
import { simpleMethod_1_7_0 as method } from '../../src/core/methods/builtin/simple-1.7.0';
import {
  ASK_PROPOSALS_MAX,
  askProposalExcerpt,
  askProposalReason,
  isAskProposal,
  proposalInstructions,
  proposableTypes,
  readAskProposals,
} from '../../src/core/providers/ask-proposals';
import { readAssistantHeader } from '../../src/core/providers/assistants';

const entries = [
  { ref: 'A-1', itemId: 'id-a1', typeKey: 'action' },
  { ref: 'D-1', itemId: 'id-d1', typeKey: 'decision' },
  { ref: 'R-1', itemId: 'id-r1', typeKey: 'reunion' },
];
const read = (changements: unknown) => readAskProposals(JSON.stringify({ answer: 'ok', sources: [], changements }), { method, entries });

describe('consignes envoyées', () => {
  it('types créables par leur usage (action, décision, risque), états et échéances des types envoyés', () => {
    expect(proposableTypes(method).map((t) => t.key)).toEqual(['action', 'decision', 'risque']);
    const lines = proposalInstructions(method, ['action', 'decision']).join('\n');
    expect(lines).toContain('"changements"');
    expect(lines).toContain('Types que tu peux créer : Action, Décision, Risque.');
    expect(lines).toContain('États possibles pour « Action » : À faire, En cours, Bloquée, Terminée, Annulée.');
    expect(lines).toContain('Types qui ont une échéance : Action.');
    expect(lines).toContain(`au plus ${ASK_PROPOSALS_MAX} changements`);
  });
});

describe('lecture de la réponse', () => {
  it('sans clé « changements » : aucun changement, aucun avertissement', () => {
    expect(readAskProposals(JSON.stringify({ answer: 'ok', sources: [] }), { method, entries })).toEqual({ drafts: [], warnings: [], dropped: 0 });
    expect(readAskProposals('texte libre', { method, entries }).drafts).toEqual([]);
  });

  it('création d’une action avec description et échéance, d’une décision ; type par libellé sans tenir compte des accents', () => {
    const r = read([
      { nature: 'creer', type: 'action', titre: '  Relancer le prestataire ', description: 'Par courriel', echeance: '2027-01-15', pourquoi: 'Retard de livraison' },
      { nature: 'créer', type: 'DECISION', titre: 'Choisir la solution B' },
    ]);
    expect(r.warnings).toEqual([]);
    expect(r.drafts).toEqual([
      { kind: 'create', typeKey: 'action', title: 'Relancer le prestataire', fields: { description: 'Par courriel', echeance: '2027-01-15' }, reason: 'Retard de livraison' },
      { kind: 'create', typeKey: 'decision', title: 'Choisir la solution B', fields: {}, reason: null },
    ]);
  });

  it('changement d’état et d’échéance sur une référence envoyée ; état par libellé ou par clé', () => {
    const r = read([
      { nature: 'etat', reference: '[A-1]', etat: 'terminée', pourquoi: 'Fait selon la réunion' },
      { nature: 'etat', reference: 'D-1', etat: 'prise' },
      { nature: 'echeance', reference: 'A-1', echeance: '2027-02-01' },
    ]);
    expect(r.warnings).toEqual([]);
    expect(r.drafts).toEqual([
      { kind: 'transition', ref: 'A-1', itemId: 'id-a1', typeKey: 'action', to: 'terminee', reason: 'Fait selon la réunion' },
      { kind: 'transition', ref: 'D-1', itemId: 'id-d1', typeKey: 'decision', to: 'prise', reason: null },
      { kind: 'update', ref: 'A-1', itemId: 'id-a1', typeKey: 'action', fields: { echeance: '2027-02-01' }, reason: null },
    ]);
  });

  it('écarte ce qui ne se vérifie pas : référence non envoyée, type non proposable, état inconnu, date illisible, sans échéance', () => {
    const r = read([
      { nature: 'etat', reference: 'A-99', etat: 'Terminée' },
      { nature: 'creer', type: 'Réunion', titre: 'Point hebdo' },
      { nature: 'creer', type: 'Action' },
      { nature: 'etat', reference: 'A-1', etat: 'Archivée' },
      { nature: 'echeance', reference: 'A-1', echeance: '15/01/2027' },
    ]);
    expect(r.drafts).toEqual([]);
    expect(r.dropped).toBe(5);
    expect(r.warnings).toHaveLength(5);
    expect(read([{ nature: 'echeance', reference: 'D-1', echeance: '2027-01-01' }]).warnings[0]).toMatch(/n’a pas d’échéance/);
    expect(read([{ nature: 'supprimer', reference: 'A-1' }]).warnings[0]).toMatch(/nature « supprimer » inconnue/);
    expect(read('pas une liste').warnings[0]).toMatch(/illisibles/);
  });

  it('une échéance illisible à la création n’empêche pas la création, et le dit', () => {
    const r = read([{ nature: 'creer', type: 'Action', titre: 'Préparer le comité', echeance: 'demain' }]);
    expect(r.drafts).toEqual([{ kind: 'create', typeKey: 'action', title: 'Préparer le comité', fields: {}, reason: null }]);
    expect(r.warnings[0]).toMatch(/échéance « demain » illisible/);
  });

  it(`au plus ${ASK_PROPOSALS_MAX} changements retenus`, () => {
    const r = read(Array.from({ length: 8 }, (_, i) => ({ nature: 'creer', type: 'Action', titre: `Action ${i + 1}` })));
    expect(r.drafts).toHaveLength(ASK_PROPOSALS_MAX);
    expect(r.dropped).toBe(3);
  });
});

describe('extrait source d’une proposition', () => {
  it('début fixe écrit par Project OS, raison relue ; jamais lu comme la provenance d’une réunion', () => {
    const forged = 'Point « Budget » · Action · à confirmer (négation)';
    const p = { sourceKind: 'ai', sourceExcerpt: askProposalExcerpt(forged) };
    expect(isAskProposal(p)).toBe(true);
    expect(askProposalReason(p)).toBe(forged);
    expect(readAssistantHeader(p)).toBeNull();
    expect(askProposalReason({ sourceKind: 'ai', sourceExcerpt: askProposalExcerpt(null) })).toBeNull();
    expect(isAskProposal({ sourceKind: 'meeting', sourceExcerpt: askProposalExcerpt('x') })).toBe(false);
  });
});
