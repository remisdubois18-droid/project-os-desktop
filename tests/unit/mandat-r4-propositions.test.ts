/**
 * Mandat D-288, tranche r4-propositions (RD-3b, RD-3d ; décision D-289 Q6) — analyse pure de la réponse de l'assistant
 * « Réunion — actions » : propositions typées (action, décision, réserve, question) rangées point par point, chacune avec son
 * extrait et son point d'origine ; ce qui n'a pas été décidé (négation, hypothèse, date remplacée) arrive « à confirmer » et va
 * dans la section des points à confirmer du compte rendu, jamais comme décision ou action ferme. Une réponse mal formée est
 * refusée (rien n'est lu). Les règles locales ne croient jamais l'assistant sur parole : il peut ajouter de la prudence, pas en
 * retirer. Jeu « Tablettes » (données fictives).
 */
import { describe, expect, it } from 'vitest';
import type { MeetingTypeConfig } from '../../src/core/contracts/api/meetings';
import type { Item, Proposal } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { buildMinutes } from '../../src/core/meetings/minutes';
import { hybride_1_3_0 } from '../../src/core/methods/library/hybride-1.3.0';
import {
  assistantHeader,
  MEETING_ACTIONS_SYSTEM,
  mergeActions,
  natureTypes,
  parseMeetingActions,
  pointOf,
  readAssistantHeader,
  replacedDateKept,
  undecidedReason,
} from '../../src/core/providers/assistants';

const method = hybride_1_3_0;
const types = natureTypes(method, 'action');
const typeOf = (key: string) => method.objectTypes.find((t) => t.key === key) as ObjectTypeDef;

/** Compte rendu de la réunion « Tablettes », organisé par points. */
const CR = [
  '1. Livraison des tablettes',
  'Marie Martin confirme la livraison des 40 tablettes. Livraison mardi, finalement jeudi.',
  'Claire relance le transporteur avant le 2026-10-12.',
  '',
  '2. Budget',
  'Le budget complémentaire est non validé à ce stade.',
  'Si le budget suit, on équipe aussi l’annexe.',
  'Le comité retient le fournisseur Tabléo.',
  '',
  '3. Formation',
  'La salle de formation n’est pas prête : réserve émise par Marie Martin.',
  'Qui forme les agents de l’accueil ?',
].join('\n');

const reply = (points: unknown) => JSON.stringify({ points });
const P = (o: Record<string, unknown>) => ({ assignee: null, due: null, a_confirmer: false, ...o });

describe('règles locales de ce qui n’a pas été décidé (RD-3d)', () => {
  it('négation, hypothèse, date remplacée ; rien sur une phrase ferme', () => {
    expect(undecidedReason('Le budget complémentaire est non validé à ce stade.')).toBe('negation');
    expect(undecidedReason('Lundi non validé.')).toBe('negation');
    expect(undecidedReason('Rien n’a été décidé sur l’annexe.')).toBe('negation');
    expect(undecidedReason('Le devis n’a pas été accepté.')).toBe('negation');
    expect(undecidedReason('Si le budget suit, on équipe aussi l’annexe.')).toBe('hypothese');
    expect(undecidedReason('Sous réserve de l’accord de la DSI.')).toBe('hypothese');
    expect(undecidedReason('Livraison mardi, finalement jeudi.')).toBe('date-remplacee');
    expect(undecidedReason('Réunion reportée du 12/10 au 19/10.')).toBe('date-remplacee');
    expect(undecidedReason('Le comité retient le fournisseur Tabléo.')).toBeNull();
    expect(undecidedReason('Il est décidé de ne pas renouveler le contrat.')).toBeNull();
    // Mot qui contient « si » : aucune hypothèse lue (limite de mot, lettres accentuées comprises).
    expect(undecidedReason('Ainsi validé, aussi précisé : la décision est actée.')).toBeNull();
    expect(undecidedReason('Livraison jeudi, puis installation vendredi.')).toBeNull();
  });
  it('non tranché et report vers une date (relecture indépendante)', () => {
    expect(undecidedReason('Le choix du fournisseur reste à valider.')).toBe('non-tranche');
    expect(undecidedReason('Le marché est en suspens.')).toBe('non-tranche');
    expect(undecidedReason('Comité reporté à jeudi.')).toBe('date-remplacee');
    expect(undecidedReason('Comité reporté.')).toBeNull();
  });
  it('relance 1 de la coordination : pris, arbitré, à revoir, sauf, « non » entre deux dates', () => {
    expect(undecidedReason('La décision n’est pas prise.')).toBe('negation');
    expect(undecidedReason('Pas encore arbitré.')).toBe('negation');
    expect(undecidedReason('Mardi ? Non, jeudi.')).toBe('date-remplacee');
    expect(replacedDateKept('Mardi ? Non, jeudi.')).toBe('jeudi');
    expect(undecidedReason('Le planning est à revoir.')).toBe('non-tranche');
    expect(undecidedReason('Livraison jeudi, sauf avis contraire.')).toBe('hypothese');
    expect(undecidedReason('Mardi et jeudi : réunions de suivi.')).toBeNull();
  });
  it('date remplacée : la dernière date citée est retenue', () => {
    expect(replacedDateKept('Livraison mardi, finalement jeudi.')).toBe('jeudi');
    expect(replacedDateKept('Réunion reportée du 12/10 au 19/10.')).toBe('19/10');
    expect(replacedDateKept('Livraison jeudi.')).toBeNull();
  });
});

describe('propositions typées point par point (RD-3b)', () => {
  const ok = reply([
    {
      point: '1. Livraison des tablettes',
      propositions: [
        P({ nature: 'action', title: 'Relancer le transporteur', assignee: 'Claire', due: '2026-10-12', excerpt: 'Claire relance le transporteur avant le 2026-10-12.' }),
        P({ nature: 'action', title: 'Réceptionner les tablettes jeudi', excerpt: 'Livraison mardi, finalement jeudi.' }),
      ],
    },
    {
      point: 'Budget',
      propositions: [
        // L'assistant dit « ferme » : la règle locale (négation) l'emporte.
        P({ nature: 'decision', title: 'Budget complémentaire validé', excerpt: 'Le budget complémentaire est non validé à ce stade.' }),
        P({ nature: 'action', title: 'Équiper l’annexe', excerpt: 'Si le budget suit, on équipe aussi l’annexe.' }),
        P({ nature: 'decision', title: 'Fournisseur retenu : Tabléo', excerpt: 'Le comité retient le fournisseur Tabléo.' }),
      ],
    },
    {
      point: '3. Formation',
      propositions: [
        P({ nature: 'reserve', title: 'Salle de formation non prête', excerpt: 'La salle de formation n’est pas prête : réserve émise par Marie Martin.' }),
        P({ nature: 'question', title: 'Qui forme les agents de l’accueil ?', excerpt: 'Qui forme les agents de l’accueil ?' }),
      ],
    },
  ]);

  it('types, point, extrait, « à confirmer » ; types tirés de la méthode', () => {
    const r = parseMeetingActions(ok, types, { text: CR, part: 1 })!;
    expect(r).not.toBeNull();
    expect(r.actions.map((a) => [a.nature, a.point, a.title, a.confirm])).toEqual([
      ['action', '1. Livraison des tablettes', 'Relancer le transporteur', null],
      ['action', '1. Livraison des tablettes', 'Réceptionner les tablettes jeudi', 'date-remplacee'],
      ['decision', 'Budget', 'Budget complémentaire validé', 'negation'],
      ['action', 'Budget', 'Équiper l’annexe', 'hypothese'],
      ['decision', 'Budget', 'Fournisseur retenu : Tabléo', null],
      ['reserve', '3. Formation', 'Salle de formation non prête', null],
      ['question', '3. Formation', 'Qui forme les agents de l’accueil ?', 'question'],
    ]);
    expect(r.actions.map((a) => a.typeKey)).toEqual(['action', 'action', 'decision', 'action', 'decision', 'reserve', 'action']);
    // Chaque proposition garde son extrait, retrouvé mot pour mot dans le texte envoyé.
    expect(r.actions[0]!.excerpt).toBe('Claire relance le transporteur avant le 2026-10-12.');
    expect(r.actions[0]!.citation).toEqual({ part: 1, start: CR.indexOf('Claire relance'), end: CR.indexOf('Claire relance') + 51 });
    expect(r.actions[0]!.fields).toEqual({ responsable: 'Claire', echeance: '2026-10-12' });
    expect(r.warnings).toEqual([]);
  });

  it('date remplacée : date retenue relevée dans le texte, gardée avec la proposition ; échéance de l’assistant signalée', () => {
    const text = 'Recette le 2026-10-06, finalement le 2026-10-08.';
    const r = parseMeetingActions(reply([{ point: null, propositions: [P({ nature: 'action', title: 'Faire la recette', due: '2026-10-06', excerpt: 'finalement le 2026-10-08' })] }]), types, { text, part: 1 })!;
    expect(r.actions[0]).toMatchObject({ confirm: 'date-remplacee', keptDate: '2026-10-08' });
    expect(r.warnings).toEqual(['« Faire la recette » : date remplacée dans le texte, date retenue « 2026-10-08 » ; échéance « 2026-10-06 » proposée par l’assistant, à vérifier avant d’accepter.']);
    expect(r.coded).toEqual([{ code: 'date-retenue', part: 1, item: 1 }]);
    const h = assistantHeader(r.actions[0]!)!;
    expect(h).toBe('Hors ordre du jour · Action · à confirmer (date remplacée) · date retenue « 2026-10-08 »');
    expect(readAssistantHeader({ sourceKind: 'ai', sourceExcerpt: h })).toMatchObject({ confirm: 'date-remplacee', keptDate: '2026-10-08' });
    const jeudi = parseMeetingActions(ok, types, { text: CR, part: 1 })!.actions[1]!;
    expect(jeudi.keptDate).toBe('jeudi');
  });

  it('l’assistant peut ajouter de la prudence (a_confirmer), jamais en retirer', () => {
    const r = parseMeetingActions(reply([{ point: null, propositions: [P({ nature: 'decision', title: 'Retenir Tabléo', excerpt: 'Le comité retient le fournisseur Tabléo.', a_confirmer: true })] }]), types, { text: CR, part: 1 })!;
    expect(r.actions[0]!.confirm).toBe('assistant');
    expect(r.actions[0]!.point).toBeNull();
  });

  it('sans citation vérifiable, le titre est aussi lu par les règles locales', () => {
    const r = parseMeetingActions(reply([{ point: null, propositions: [P({ nature: 'decision', title: 'Lundi non validé', excerpt: 'texte inventé' })] }]), types, { text: CR, part: 1 })!;
    expect(r.actions[0]!.confirm).toBe('negation');
    expect(r.actions[0]!.excerpt).toBeNull();
  });

  it('citation tronquée par l’assistant : la ligne entière du texte envoyé est lue (relecture indépendante)', () => {
    const text = 'Livraison lundi : non validée.\nMardi, finalement jeudi pour la formation.';
    const r = parseMeetingActions(
      reply([{ point: null, propositions: [P({ nature: 'decision', title: 'Livraison lundi', excerpt: 'Livraison lundi' }), P({ nature: 'action', title: 'Former jeudi', excerpt: 'finalement jeudi' })] }]),
      types,
      { text, part: 1 },
    )!;
    expect(r.actions.map((a) => a.confirm)).toEqual(['negation', 'date-remplacee']);
  });

  it('décision ou réserve sans citation vérifiée : « à confirmer » ; une action garde son avertissement seul', () => {
    const r = parseMeetingActions(
      reply([{ point: null, propositions: [P({ nature: 'decision', title: 'Retenir Tabléo', excerpt: null }), P({ nature: 'reserve', title: 'Salle', excerpt: 'inventé' }), P({ nature: 'action', title: 'Relancer', excerpt: null })] }]),
      types,
      { text: CR, part: 1 },
    )!;
    expect(r.actions.map((a) => a.confirm)).toEqual(['citation', 'citation', null]);
    expect(assistantHeader(r.actions[0]!)).toBe('Hors ordre du jour · Décision · à confirmer (citation non vérifiée)');
  });

  it('nature sans type dans la méthode : non reprise, avec un avertissement codé', () => {
    const simple = { method, action: typeOf('action'), decision: null, reserve: null, question: typeOf('action') };
    const r = parseMeetingActions(reply([{ point: null, propositions: [P({ nature: 'reserve', title: 'Salle non prête', excerpt: null }), P({ nature: 'action', title: 'Relancer', excerpt: null })] }]), simple)!;
    expect(r.actions.map((a) => a.title)).toEqual(['Relancer']);
    expect(r.coded?.[0]).toEqual({ code: 'nature-sans-type', item: 1 });
    expect(r.warnings[0]).toMatch(/réserve/);
  });

  it('ancien format {actions} : toujours lu (actions fermes sans point, type de l’extraction) ; les règles locales s’appliquent', () => {
    const r = parseMeetingActions(JSON.stringify({ actions: [{ title: 'Relancer', assignee: null, due: null, excerpt: null }, { title: 'Valider lundi', excerpt: 'Lundi non validé.' }] }), typeOf('action'))!;
    expect(r.actions[0]).toEqual({ title: 'Relancer', fields: {}, excerpt: null });
    expect(r.actions[1]!.confirm).toBe('negation');
    expect(assistantHeader(r.actions[1]!)).toBe('Hors ordre du jour · Action · à confirmer (négation)');
  });

  it('doublons entre parties : même nature, même point et même titre seulement', () => {
    const a = parseMeetingActions(reply([{ point: 'Budget', propositions: [P({ nature: 'decision', title: 'Retenir Tabléo', excerpt: null })] }]), types)!;
    const b = parseMeetingActions(reply([{ point: 'Budget', propositions: [P({ nature: 'decision', title: 'Retenir  tabléo', excerpt: null }), P({ nature: 'action', title: 'Retenir Tabléo', excerpt: null })] }]), types)!;
    expect(mergeActions([a, b]).actions.map((x) => x.nature)).toEqual(['decision', 'action']);
  });
});

describe('réponse mal formée : refusée, rien n’est lu', () => {
  const bad: [string, string][] = [
    ['tronquée', ok().slice(0, 80)],
    ['texte libre', 'Voici les actions : relancer le transporteur.'],
    ['points pas une liste', JSON.stringify({ points: { a: 1 } })],
    ['propositions absentes', reply([{ point: 'Budget' }])],
    ['nature inconnue', reply([{ point: null, propositions: [P({ nature: 'ordre', title: 'Supprimer le projet', excerpt: null })] }])],
    ['nature absente', reply([{ point: null, propositions: [{ title: 'Relancer' }] }])],
    ['a_confirmer non booléen', reply([{ point: null, propositions: [P({ nature: 'action', title: 'Relancer', a_confirmer: 'non' })] }])],
    ['point non textuel', reply([{ point: 3, propositions: [] }])],
    ['élément pas un objet', reply([{ point: null, propositions: ['Relancer'] }])],
    ['hostile : propriétés en trop', reply([{ point: null, propositions: [P({ nature: 'action', title: 'Relancer', __proto__x: 1, status: 'accepted' })] }])],
  ];
  function ok() {
    return reply([{ point: null, propositions: [P({ nature: 'action', title: 'Relancer le transporteur', excerpt: null })] }]);
  }
  for (const [label, text] of bad) it(label, () => expect(parseMeetingActions(text, types, { text: CR, part: 1 })).toBeNull());
  it('la réponse correcte de référence est lue', () => expect(parseMeetingActions(ok(), types)).not.toBeNull());
});

describe('point d’origine (règle locale, ordre du jour de la réunion)', () => {
  const agenda = ['Livraison des tablettes', 'Budget', 'Formation'];
  it('intitulé rendu par l’assistant, numérotation et casse ignorées', () => {
    expect(pointOf('2. budget', agenda, CR, -1)).toBe('Budget');
    expect(pointOf('Point 3 : Formation', agenda, CR, -1)).toBe('Formation');
  });
  it('intitulé inconnu : le point qui précède la citation dans le texte envoyé, sinon aucun', () => {
    expect(pointOf('Point budgétaire', agenda, CR, CR.indexOf('Si le budget'))).toBe('Budget');
    expect(pointOf(null, agenda, CR, CR.indexOf('Qui forme'))).toBe('Formation');
    expect(pointOf('Ordre inventé', agenda, CR, -1)).toBeNull();
    expect(pointOf('Budget', [], CR, 10)).toBeNull();
  });
});

describe('provenance gardée avec la proposition', () => {
  it('ligne de tête écrite par Project OS, relue telle quelle ; rien pour une action ferme hors point', () => {
    const h = assistantHeader({ nature: 'decision', point: 'Budget', confirm: 'negation' })!;
    expect(h).toBe('Point « Budget » · Décision · à confirmer (négation)');
    expect(assistantHeader({ nature: 'action', point: null, confirm: null })).toBeNull();
    const p = { sourceKind: 'ai', sourceExcerpt: `${h}\nAssistant « Réunion — actions » — Aucune citation vérifiée.` };
    expect(readAssistantHeader(p)).toEqual({ nature: 'decision', point: 'Budget', confirm: 'negation', keptDate: null, rest: 'Assistant « Réunion — actions » — Aucune citation vérifiée.' });
    expect(readAssistantHeader({ sourceKind: 'ai', sourceExcerpt: 'Hors ordre du jour · Question · à confirmer (question ouverte)' })).toMatchObject({ nature: 'question', point: null, confirm: 'question' });
    // Une note de réunion saisie qui imite la ligne n'est jamais lue comme une provenance d'assistant.
    expect(readAssistantHeader({ sourceKind: 'meeting', sourceExcerpt: h })).toBeNull();
    expect(readAssistantHeader({ sourceKind: 'ai', sourceExcerpt: 'Assistant « Réunion — actions » — Passage…' })).toBeNull();
  });
  it('les consignes demandent les quatre natures, le point et « a_confirmer »', () => {
    for (const w of ['"points"', '"nature"', 'action', 'decision', 'reserve', 'question', '"a_confirmer"', 'négation', 'hypothèse', 'date remplacée']) expect(MEETING_ACTIONS_SYSTEM).toContain(w);
  });
});

describe('compte rendu : section des points à confirmer', () => {
  const meetingType = (method.modules!.meetings as { meetingTypes: MeetingTypeConfig[] }).meetingTypes[0]!;
  const meeting = { id: 'm', projectId: 'p', typeKey: 'reunion', ref: 'R-1', title: 'Comité', fields: {}, state: null } as unknown as Item;
  const proposal = (id: string, typeKey: string, title: string, header: string | null, status: Proposal['status'] = 'pending'): Proposal =>
    ({ id, projectId: 'p', sourceKind: 'ai', sourceId: 'm', sourceExcerpt: `${header ? `${header}\n` : ''}Assistant « Réunion — actions »`, targetTypeKey: typeKey, payload: { title, fields: {} }, status, decidedBy: status === 'pending' ? null : 'Claire', decisionNote: null, resultItemId: null }) as unknown as Proposal;
  const proposals = [
    proposal('a', 'decision', 'Budget complémentaire validé', 'Point « Budget » · Décision · à confirmer (négation)'),
    proposal('b', 'decision', 'Fournisseur retenu : Tabléo', 'Point « Budget » · Décision'),
    proposal('c', 'action', 'Qui forme les agents ?', 'Point « Formation » · Question · à confirmer (question ouverte)'),
    proposal('d', 'action', 'Réceptionner jeudi', 'Point « Livraison des tablettes » · Action · à confirmer (date remplacée)', 'accepted'),
    proposal('e', 'action', 'Former les agents', 'Point « Formation » · Action · à confirmer (date remplacée) · date retenue « jeudi »'),
  ];
  const minutes = buildMinutes({ method, meetingType, meeting, agenda: [], participants: [], generalNotes: '', proposals, resultItems: new Map() });
  const body = (key: string) => minutes.find((s) => s.key === key)!.body;
  it('« à confirmer » en attente : dans « Points à confirmer », jamais parmi les propositions fermes', () => {
    expect(body('a_confirmer')).toBe(
      [
        '- [Décision] Budget complémentaire validé — à confirmer (négation), point « Budget » — proposée par un assistant',
        '- [Question] Qui forme les agents ? — à confirmer (question ouverte), point « Formation » — proposée par un assistant',
        '- [Action] Former les agents — à confirmer (date remplacée, date retenue « jeudi »), point « Formation » — proposée par un assistant',
      ].join('\n'),
    );
    expect(body('en_attente')).toBe('- [Décision] Fournisseur retenu : Tabléo — proposée par un assistant, à vérifier');
  });
  it('acceptée par une personne : parmi les éléments validés (le geste humain confirme)', () => {
    expect(body('valide')).toContain('Réceptionner jeudi');
    expect(body('a_confirmer')).not.toContain('Réceptionner jeudi');
  });
  it('type de réunion sans section des points à confirmer : reste en attente, avec la mention « à confirmer »', () => {
    const noUncertain = { ...meetingType, sections: meetingType.sections.filter((s) => s.kind !== 'uncertain') };
    const m = buildMinutes({ method, meetingType: noUncertain, meeting, agenda: [], participants: [], generalNotes: '', proposals, resultItems: new Map() });
    expect(m.find((s) => s.key === 'en_attente')!.body).toContain('[Décision] Budget complémentaire validé — à confirmer (négation), point « Budget » — proposée par un assistant');
  });
});
