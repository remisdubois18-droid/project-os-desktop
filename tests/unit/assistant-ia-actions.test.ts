/**
 * D-324 (chantier ASSISTANT-IA-ACTIONS) : consignes et lecture des changements proposés par l'assistant IA dans une
 * conversation (fonctions pures de `src/core/providers/ask-proposals.ts`).
 */
import { describe, expect, it } from 'vitest';
import { simpleMethod_1_7_0 as method } from '../../src/core/methods/builtin/simple-1.7.0';
import {
  ASK_PEOPLE_MAX,
  ASK_PROPOSALS_MAX,
  matchPerson,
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
const read = (changements: unknown) => readAskProposals(JSON.stringify({ answer: 'ok', sources: [], changements }), { method, today: '2026-12-29', entries });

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
    expect(readAskProposals(JSON.stringify({ answer: 'ok', sources: [] }), { method, today: '2026-12-29', entries })).toEqual({ drafts: [], warnings: [], dropped: 0 });
    expect(readAskProposals('texte libre', { method, today: '2026-12-29', entries }).drafts).toEqual([]);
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

describe('responsable proposé parmi les fiches de personnes (D-332)', () => {
  const people = [
    { name: 'Camille Martin', aliases: ['C. Martin'] },
    { name: 'Dominique Leroy', aliases: [] },
    { name: 'Dominique Léroy', aliases: [] },
  ];
  const readWith = (changements: unknown, withPeople = people) => readAskProposals(JSON.stringify({ answer: 'ok', sources: [], changements }), { method, today: '2026-12-29', entries, people: withPeople });

  it('sans liste de personnes : aucune consigne de responsable ; avec : types concernés et noms', () => {
    expect(proposalInstructions(method, ['action']).join('\n')).not.toContain('responsable');
    const lines = proposalInstructions(method, ['action'], people).join('\n');
    expect(lines).toContain('"nature": "responsable"');
    expect(lines).toContain('"responsable": "nom d’une personne de la liste (facultatif)"');
    expect(lines).toContain('Types qui ont un responsable : Action, Décision, Risque.');
    expect(lines).toContain(' : Camille Martin, Dominique Leroy, Dominique Léroy.');
    expect(lines).toContain('N’invente ni type, ni état, ni référence, ni personne.');
  });

  it('liste trop longue : coupée, et le modèle en est averti', () => {
    const many = Array.from({ length: ASK_PEOPLE_MAX + 5 }, (_, i) => ({ name: `Personne numéro ${i}`, aliases: [] }));
    const line = proposalInstructions(method, ['action'], many).find((l) => l.startsWith('Personnes que tu peux'))!;
    expect(line).toContain('Liste coupée : ne désigne personne d’autre.');
    expect(line.length).toBeLessThan(4000);
  });

  it('un nom de fiche, ou une autre écriture, est repris ; un nom voisin n’est repris que s’il désigne une seule fiche', () => {
    expect(matchPerson(people, ' Camille Martin ')).toBe('Camille Martin');
    expect(matchPerson(people, 'C. Martin')).toBe('Camille Martin');
    expect(matchPerson(people, 'camille martin')).toBe('Camille Martin');
    expect(matchPerson(people, 'Dominique Léroy')).toBe('Dominique Léroy');
    expect(matchPerson(people, 'dominique leroy')).toBeNull();
    expect(matchPerson(people, 'Camille')).toBeNull();
  });

  it('création avec responsable, désignation sur un élément envoyé ; nom hors liste ou type sans responsable écartés', () => {
    const r = readWith([
      { nature: 'creer', type: 'Action', titre: 'Préparer le comité', responsable: 'Camille Martin' },
      { nature: 'creer', type: 'Action', titre: 'Sans fiche', responsable: 'Inconnu' },
      { nature: 'responsable', reference: 'A-1', responsable: 'C. Martin', pourquoi: 'Suit le dossier' },
      { nature: 'responsable', reference: 'A-1', responsable: 'Inconnu' },
      { nature: 'responsable', reference: 'R-1', responsable: 'Camille Martin' },
    ]);
    expect(r.drafts).toEqual([
      { kind: 'create', typeKey: 'action', title: 'Préparer le comité', fields: { responsable: 'Camille Martin' }, reason: null },
      { kind: 'create', typeKey: 'action', title: 'Sans fiche', fields: {}, reason: null },
      { kind: 'update', ref: 'A-1', itemId: 'id-a1', typeKey: 'action', fields: { responsable: 'Camille Martin' }, reason: 'Suit le dossier' },
    ]);
    expect(r.dropped).toBe(2);
    expect(r.warnings).toEqual([
      '« Sans fiche » : responsable « Inconnu » absent de la liste des personnes, non repris.',
      'Changement n° 4 : responsable « Inconnu » absent de la liste des personnes pour [A-1], écarté.',
      'Changement n° 5 : [R-1] : aucun responsable ne peut être proposé, écarté.',
    ]);
    expect(readWith([{ nature: 'responsable', reference: 'A-404', responsable: 'Camille Martin' }]).warnings).toEqual(['Changement n° 1 : référence « A-404 » absente des données envoyées, écarté.']);
  });

  it('sans liste de personnes (classe « Personnes » non cochée) : aucun responsable repris', () => {
    const r = readWith(
      [
        { nature: 'creer', type: 'Action', titre: 'Préparer', responsable: 'Camille Martin' },
        { nature: 'responsable', reference: 'A-1', responsable: 'Camille Martin' },
      ],
      [],
    );
    expect(r.drafts).toEqual([{ kind: 'create', typeKey: 'action', title: 'Préparer', fields: {}, reason: null }]);
    expect(r.warnings).toEqual(['« Préparer » : responsable « Camille Martin » non repris.', 'Changement n° 2 : [A-1] : aucun responsable ne peut être proposé, écarté.']);
  });
});

describe('propositions incohérentes (D-848)', () => {
  it('deux valeurs pour la même chose : aucune n’est retenue ; la même demande deux fois compte une fois', () => {
    const r = read([
      { nature: 'etat', reference: 'A-1', etat: 'Terminée' },
      { nature: 'etat', reference: 'A-1', etat: 'Annulée' },
      { nature: 'echeance', reference: 'A-1', echeance: '2027-02-01' },
      { nature: 'etat', reference: 'D-1', etat: 'prise' },
      { nature: 'etat', reference: 'D-1', etat: 'prise' },
    ]);
    expect(r.drafts.map((d) => [d.kind, 'ref' in d && d.ref])).toEqual([['update', 'A-1'], ['transition', 'D-1']]);
    expect(r.warnings).toEqual(['[A-1] : deux états différents proposés, changement écarté.']);
    const dates = read([
      { nature: 'echeance', reference: 'A-1', echeance: '2027-02-01' },
      { nature: 'echeance', reference: 'A-1', echeance: '2027-03-01' },
    ]);
    expect(dates).toMatchObject({ drafts: [], warnings: ['[A-1] : deux échéances différentes proposées, changement écarté.'], dropped: 1 });
  });

  it('deux créations du même titre restent si elles diffèrent', () => {
    const creer = (echeance: string) => ({ nature: 'creer', type: 'Action', titre: 'Point mensuel', echeance });
    expect(read([creer('2027-01-15'), creer('2027-02-15'), creer('2027-01-15')]).drafts).toHaveLength(2);
  });

  it('une échéance trop éloignée n’est pas reprise', () => {
    expect(read([{ nature: 'echeance', reference: 'A-1', echeance: '0207-02-01' }])).toMatchObject({ drafts: [], warnings: [expect.stringContaining('trop éloignée')] });
    expect(read([{ nature: 'creer', type: 'Action', titre: 'Préparer', echeance: '2270-01-15' }])).toMatchObject({ drafts: [{ fields: {} }], warnings: ['« Préparer » : échéance « 2270-01-15 » trop éloignée, non reprise.'] });
  });
});
