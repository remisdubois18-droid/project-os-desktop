/** Logique pure du module Réunions : configuration, similarité, préparation, compte rendu. */
import { describe, expect, it } from 'vitest';
import type { AgendaPoint, Participant } from '../../src/core/contracts/api/meetings';
import { guestMeetingDocumentSchema } from '../../src/core/contracts/api/meetings';
import type { Item, Link, Proposal } from '../../src/core/contracts/entities';
import {
  ALERT_LABELS,
  DEFAULT_MEETING_TYPE,
  EXAMPLE_MEETINGS_CONFIG,
  changedSections,
  exampleMeetingsConfig,
  EMPTY_SECTION,
  buildGuestDocument,
  buildMinutes,
  buildPreparation,
  guestAgendaTitle,
  meetingTypeOf,
  neutralAgendaTitle,
  previousMeeting,
  proposalAlerts,
  resolveMeetingsConfig,
  similarity,
  tokens,
  validateMeetingsConfig,
  type GuestDocumentInput,
} from '../../src/core/meetings';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

let seq = 0;
function item(typeKey: string, title: string, over: Partial<Item> = {}): Item {
  seq++;
  const prefix = typeKey === 'action' ? 'A' : typeKey === 'decision' ? 'D' : 'R';
  const state = typeKey === 'action' ? 'a_faire' : typeKey === 'decision' ? 'a_instruire' : 'planifiee';
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey,
    ref: `${prefix}-${seq}`,
    title,
    state,
    fields: {},
    origin: { kind: 'manual' },
    createdAt: '2026-09-01T08:00:00.000Z',
    createdBy: 'T',
    updatedAt: '2026-09-01T08:00:00.000Z',
    updatedBy: 'T',
    rev: 1,
    deletedAt: null,
    phase: null,
    ...over,
  };
}
function proposal(targetTypeKey: string, title: string, over: Partial<Proposal> = {}): Proposal {
  seq++;
  return {
    id: `p-${seq}`,
    projectId: 'p',
    sourceKind: 'meeting',
    sourceId: null,
    sourceExcerpt: null,
    targetTypeKey,
    payload: { title, fields: {} },
    status: 'pending',
    createdAt: '2026-09-02T08:00:00.000Z',
    createdBy: 'T',
    decidedAt: null,
    decidedBy: null,
    decisionNote: null,
    resultItemId: null,
    kind: 'create',
    targetItemId: null,
    baseRev: null,
    expected: null,
    toState: null,
    stale: false,
    decisionMode: 'human',
    decisionRef: null,
    decisionOperationId: null,
    sourceLabel: null,
    ...over,
  };
}
const point = (title: string, over: Partial<AgendaPoint> = {}): AgendaPoint => ({
  id: `ag-${++seq}`,
  meetingId: 'm',
  position: seq,
  title,
  itemId: null,
  notes: '',
  uncertain: false,
  updatedAt: '',
  updatedBy: '',
  ...over,
});
const person = (name: string, attendance: Participant['attendance']): Participant => ({ id: name, meetingId: 'm', name, role: null, attendance, position: 0, member: false, accountId: null });

describe('configuration des réunions (bloc modules.meetings)', () => {
  it('applique la configuration par défaut documentée en l’absence de bloc', () => {
    const state = resolveMeetingsConfig(simpleMethod);
    expect(state.source).toBe('default');
    expect(state.issues).toEqual([]);
    expect(state.config.meetingTypes).toEqual([DEFAULT_MEETING_TYPE]);
    expect(DEFAULT_MEETING_TYPE.sections.map((s) => s.kind)).toEqual(['participants', 'facts', 'validated', 'pending', 'uncertain']);
  });

  it('accepte un bloc valide et l’utilise', () => {
    const block = {
      meetingTypes: [
        { key: 'copil', label: 'Comité de pilotage', sections: [{ key: 'decisions', kind: 'validated', title: 'Relevé de décisions' }], agenda: ['Météo du projet'] },
        { key: 'point', label: 'Point d’équipe', sections: [{ key: 'notes', kind: 'facts', title: 'Notes' }] },
      ],
    };
    expect(validateMeetingsConfig(block).issues).toEqual([]);
    const state = resolveMeetingsConfig({ ...simpleMethod, modules: { meetings: block } });
    expect(state.source).toBe('method');
    expect(meetingTypeOf(state.config, 'point').label).toBe('Point d’équipe');
    expect(meetingTypeOf(state.config, 'inconnu').key).toBe('copil');
  });

  it('refuse un bloc invalide avec des messages localisés et retombe sur le défaut', () => {
    const bad = { meetingTypes: [{ key: 'A', label: '', sections: [] }] };
    const r = validateMeetingsConfig(bad);
    expect(r.config).toBeNull();
    expect(r.issues.length).toBeGreaterThanOrEqual(2);
    expect(r.issues.map((i) => i.path)).toContain('modules.meetings.meetingTypes.0.key');
    expect(r.issues.some((i) => i.message.includes('Au moins une section'))).toBe(true);
    const state = resolveMeetingsConfig({ ...simpleMethod, modules: { meetings: bad } });
    expect(state.source).toBe('default');
    expect(state.issues.length).toBeGreaterThan(0);
  });

  it('signale les clés en double', () => {
    const section = { key: 's', kind: 'facts', title: 'S' };
    const r = validateMeetingsConfig({
      meetingTypes: [
        { key: 'a', label: 'A', sections: [section, section] },
        { key: 'a', label: 'B', sections: [section] },
      ],
    });
    expect(r.issues.map((i) => i.message)).toEqual(['Section en double dans « A » : s.', 'Type de réunion en double : a.']);
  });

  it('refuse une nature de section inconnue et les champs non prévus', () => {
    expect(validateMeetingsConfig({ meetingTypes: [{ key: 'a', label: 'A', sections: [{ key: 's', kind: 'audio', title: 'S' }] }] }).issues).not.toEqual([]);
    expect(validateMeetingsConfig({ meetingTypes: [{ key: 'a', label: 'A', sections: [{ key: 's', kind: 'facts', title: 'S' }], ia: true }] }).issues).not.toEqual([]);
  });
});

describe('similarité et alertes (UC-34)', () => {
  it('normalise casse, accents, pluriels et mots vides', () => {
    expect([...tokens('Rédiger LES Cahiers des charges')]).toEqual(['rediger', 'cahier', 'charge']);
  });

  it('rapproche des libellés proches et distingue des libellés différents', () => {
    expect(similarity('Rédiger le cahier des charges', 'Rédaction du cahier des charges')).toBeGreaterThanOrEqual(0.6);
    expect(similarity('Choisir l’hébergement', 'Choisir un hébergement')).toBe(1);
    expect(similarity('Recenser les besoins des services', 'Recenser les besoins')).toBeGreaterThanOrEqual(0.6);
    expect(similarity('Commander les postes', 'Former les agents')).toBe(0);
    expect(similarity('', 'x')).toBe(0);
  });

  it('signale doublon d’objet ouvert, doublon de proposition et décision déjà prise', () => {
    const openAction = item('action', 'Recenser les besoins');
    const doneAction = item('action', 'Recenser les besoins', { state: 'terminee' });
    const taken = item('decision', 'Choisir l’hébergement', { state: 'prise' });
    const cancelled = item('decision', 'Choisir l’hébergement', { state: 'abandonnee' });
    const other = proposal('action', 'Recenser tous les besoins');
    // Une modification ou une transition en attente porte le titre de l'objet visé : jamais un doublon (P36-8).
    const transition = proposal('action', 'Recenser les besoins', { kind: 'transition', targetItemId: openAction.id, baseRev: 1, toState: 'terminee' });
    const actionAlerts = proposalAlerts({ method: simpleMethod, targetTypeKey: 'action', title: 'Recenser les besoins', items: [openAction, doneAction], pendingProposals: [other, transition] });
    expect(actionAlerts.map((a) => [a.kind, a.targetId])).toEqual([
      ['duplicate_item', openAction.id],
      ['duplicate_proposal', other.id],
    ]);
    const decisionAlerts = proposalAlerts({ method: simpleMethod, targetTypeKey: 'decision', title: 'Choisir un hébergement', items: [taken, cancelled], pendingProposals: [] });
    expect(decisionAlerts).toHaveLength(1);
    expect(decisionAlerts[0]).toMatchObject({ kind: 'already_decided', targetRef: taken.ref });
    expect(decisionAlerts[0]!.message).toMatch(/^Contradiction possible avec D-\d+ « Choisir l’hébergement », décision déjà prise/);
    expect(decisionAlerts[0]!.message).toContain('Rien n’est prouvé');
  });

  it('n’alerte pas sur la proposition elle-même ni sur un autre type', () => {
    const self = proposal('action', 'Former les agents');
    const decision = item('decision', 'Former les agents');
    expect(proposalAlerts({ method: simpleMethod, targetTypeKey: 'action', title: 'Former les agents', items: [decision], pendingProposals: [self], selfProposalId: self.id })).toEqual([]);
  });
});

describe('dossier de préparation (UC-29)', () => {
  const base = { method: simpleMethod, pendingProposals: [] as Proposal[], links: [] as Link[], agendaItemIds: [] as string[], today: '2026-10-01' };

  it('classe les actions ouvertes, les décisions à instruire et les propositions en attente', () => {
    const meeting = item('reunion', 'Copil', { fields: { date_reunion: '2026-10-10' } });
    const late = item('action', 'En retard', { fields: { echeance: '2026-10-01' } });
    const soon = item('action', 'Bientôt', { fields: { echeance: '2026-10-20' } });
    const later = item('action', 'Plus tard', { fields: { echeance: '2026-12-01' } });
    const noDue = item('action', 'Sans échéance');
    const done = item('action', 'Terminée', { state: 'terminee', fields: { echeance: '2026-09-01' } });
    const decision = item('decision', 'À instruire');
    const taken = item('decision', 'Prise', { state: 'prise' });
    const pending = proposal('action', 'Proposée ailleurs', { sourceId: 'autre' });
    const own = proposal('action', 'Proposée ici', { sourceId: meeting.id });
    const prep = buildPreparation({ ...base, meeting, items: [meeting, late, soon, later, noDue, done, decision, taken], pendingProposals: [pending, own], agendaItemIds: [soon.id] });
    const titles = Object.fromEntries(prep.sections.map((s) => [s.key, s.entries.map((e) => e.title)]));
    expect(prep.referenceDate).toBe('2026-10-10');
    expect(titles).toEqual({
      overdue: ['En retard'],
      due_soon: ['Bientôt'],
      open_actions: ['Plus tard', 'Sans échéance'],
      decisions_pending: ['À instruire'],
      proposals_pending: ['Proposée ailleurs'],
    });
    expect(prep.sections[1]!.entries[0]!.inAgenda).toBe(true);
    expect(prep.sections[0]!.entries[0]!.detail).toContain('Échéance : 01/10/2026');
    expect(prep.previousMeeting).toBeNull();
  });

  it('reprend les suites de la réunion précédente et les éléments créés depuis', () => {
    const r1 = item('reunion', 'R1', { fields: { date_reunion: '2026-09-15' } });
    const cancelled = item('reunion', 'Annulée', { state: 'annulee', fields: { date_reunion: '2026-09-20' } });
    const r2 = item('reunion', 'R2', { fields: { date_reunion: '2026-10-01' } });
    const produced = item('action', 'Issue de R1', { state: 'terminee', createdAt: '2026-09-15T10:00:00.000Z' });
    const newer = item('decision', 'Décision prise depuis', { state: 'prise', createdAt: '2026-09-20T10:00:00.000Z' });
    const older = item('decision', 'Ancienne décision', { state: 'prise', createdAt: '2026-09-01T10:00:00.000Z' });
    const links: Link[] = [{ id: 'l', projectId: 'p', fromId: produced.id, toId: r1.id, kind: 'produced_by', createdAt: '', createdBy: '' }];
    expect(previousMeeting(simpleMethod, r2, [r1, cancelled, r2])?.id).toBe(r1.id);
    const prep = buildPreparation({ ...base, meeting: r2, items: [r1, cancelled, r2, produced, newer, older], links });
    expect(prep.previousMeeting).toMatchObject({ ref: r1.ref, date: '2026-09-15' });
    const byKey = Object.fromEntries(prep.sections.map((s) => [s.key, s.entries.map((e) => e.title)]));
    expect(byKey.previous_outputs).toEqual(['Issue de R1']);
    expect(byKey.since_previous).toEqual(['Décision prise depuis']);
  });

  it('utilise la date du jour si la réunion n’a pas de date', () => {
    const meeting = item('reunion', 'Sans date');
    const late = item('action', 'Due hier', { fields: { echeance: '2026-09-30' } });
    const prep = buildPreparation({ ...base, meeting, items: [meeting, late] });
    expect(prep.referenceDate).toBe('2026-10-01');
    expect(prep.sections[0]!.entries.map((e) => e.ref)).toEqual([late.ref]);
  });
});

describe('génération du compte rendu (UC-32)', () => {
  it('produit les sections du type de réunion et distingue faits, validé, proposé et incertain', () => {
    const meeting = item('reunion', 'Copil');
    const accepted = item('action', 'Rédiger la note', { fields: { responsable: 'Alex', echeance: '2026-11-15' } });
    const proposals = [
      proposal('action', 'Rédiger une note', { status: 'accepted', resultItemId: accepted.id, decidedBy: 'Camille' }),
      proposal('decision', 'Retenir le prestataire', { sourceExcerpt: 'On part sur le prestataire B.' }),
      proposal('decision', 'Abandonner le lot 2', { status: 'rejected', decisionNote: 'Hors périmètre' }),
    ];
    const sections = buildMinutes({
      method: simpleMethod,
      meetingType: { ...DEFAULT_MEETING_TYPE, sections: [...DEFAULT_MEETING_TYPE.sections, { key: 'rej', kind: 'rejected', title: 'Rejets' }, { key: 'odj', kind: 'agenda', title: 'Ordre du jour' }, { key: 'libre', kind: 'free', title: 'Divers' }] },
      meeting,
      agenda: [point('Budget', { notes: 'Budget tenu.' }), point('Planning', { notes: 'Date de livraison à confirmer', uncertain: true })],
      participants: [person('Alex', 'present'), person('Dominique', 'excused'), person('Sam', 'absent'), person('Lou', 'unknown')],
      generalNotes: 'Séance cordiale.',
      proposals,
      resultItems: new Map([[accepted.id, accepted]]),
    });
    const body = Object.fromEntries(sections.map((s) => [s.key, s.body]));
    expect(sections.map((s) => s.title)).toEqual(['Participants', 'Faits et échanges', 'Décisions et actions validées', 'Propositions en attente', 'Points incertains', 'Rejets', 'Ordre du jour', 'Divers']);
    expect(body.participants).toBe('Présents : Alex\nExcusés : Dominique\nAbsents : Sam\nPrésence non renseignée : Lou');
    expect(body.faits).toContain('1. Budget\n   Budget tenu.');
    expect(body.faits).not.toContain('livraison');
    expect(body.faits).toContain('Notes générales\n   Séance cordiale.');
    expect(body.valide).toBe(`- ${accepted.ref} [Action] Rédiger la note (Responsable : Alex, Échéance : 15/11/2026) — validation : Camille`);
    expect(body.en_attente).toBe('- [Décision] Retenir le prestataire\n  Extrait : « On part sur le prestataire B. »');
    expect(body.incertain).toBe('- Planning\n   Date de livraison à confirmer');
    expect(body.rej).toBe('- [Décision] Abandonner le lot 2 — motif : Hors périmètre');
    expect(body.odj).toBe('1. Budget\n2. Planning');
    expect(body.libre).toBe('');
  });

  it('indique explicitement les sections vides', () => {
    const sections = buildMinutes({ method: simpleMethod, meetingType: DEFAULT_MEETING_TYPE, meeting: item('reunion', 'R'), agenda: [], participants: [], generalNotes: '', proposals: [], resultItems: new Map() });
    expect(sections.every((s) => s.body === EMPTY_SECTION)).toBe(true);
  });
});

describe('formulation prudente des alertes (UC-34)', () => {
  it('chaque alerte est présentée comme « possible », jamais comme un conflit établi', () => {
    expect(Object.values(ALERT_LABELS).sort()).toEqual(['Contradiction possible', 'Doublon possible', 'Doublon possible']);
    const a = item('action', 'Former les agents au nouvel outil');
    const d = item('decision', 'Retenir le prestataire B', { state: 'prise' });
    const p1 = proposal('decision', 'Retenir le prestataire B pour le lot 1');
    const all = [
      ...proposalAlerts({ method: simpleMethod, targetTypeKey: 'action', title: 'Former les agents à l’outil', items: [a], pendingProposals: [] }),
      ...proposalAlerts({ method: simpleMethod, targetTypeKey: 'decision', title: 'Retenir le prestataire B', items: [d], pendingProposals: [p1] }),
    ];
    expect(all.map((x) => x.kind).sort()).toEqual(['already_decided', 'duplicate_item', 'duplicate_proposal']);
    for (const x of all) {
      expect(x.message).toMatch(/^(Doublon possible|Contradiction possible) /);
      expect(x.message).toMatch(/similarité \d+ %/);
      expect(x.message).not.toMatch(/\b(est un doublon|contredit|conflit avéré|prouvé que)\b/);
    }
  });

  it('plusieurs propositions proches se signalent mutuellement', () => {
    const p1 = proposal('action', 'Rédiger le cahier des charges');
    const p2 = proposal('action', 'Rédiger un cahier des charges');
    const p3 = proposal('action', 'Rédaction du cahier des charges');
    const pending = [p1, p2, p3];
    for (const self of pending) {
      const alerts = proposalAlerts({ method: simpleMethod, targetTypeKey: 'action', title: self.payload.title, items: [], pendingProposals: pending, selfProposalId: self.id });
      expect(alerts.map((x) => x.targetId).sort()).toEqual(pending.filter((p) => p !== self).map((p) => p.id).sort());
    }
  });
});

describe('exemples de types de réunion', () => {
  it('pilotage, point d’équipe et atelier forment un bloc valide, copiable sans altérer l’exemple', () => {
    expect(EXAMPLE_MEETINGS_CONFIG.meetingTypes.map((t) => t.key)).toEqual(['pilotage', 'point_equipe', 'atelier']);
    expect(validateMeetingsConfig(EXAMPLE_MEETINGS_CONFIG).issues).toEqual([]);
    const copy = exampleMeetingsConfig();
    copy.meetingTypes[0]!.label = 'Comité modifié';
    expect(EXAMPLE_MEETINGS_CONFIG.meetingTypes[0]!.label).toBe('Réunion de pilotage');
  });

  it('n’est appliqué à aucune méthode fournie', () => {
    expect(simpleMethod.modules?.meetings).toBeUndefined();
    expect(resolveMeetingsConfig(simpleMethod).source).toBe('default');
  });
});

describe('sections modifiées depuis la dernière version publiée', () => {
  const s = (key: string, body: string, title = key) => ({ key, kind: 'facts' as const, title, body });
  it('liste les sections modifiées, ajoutées ou retirées', () => {
    expect(changedSections(undefined, [s('a', 'x')])).toEqual([]);
    expect(changedSections([s('a', 'x'), s('b', 'y')], [s('a', 'x'), s('b', 'y')])).toEqual([]);
    expect(changedSections([s('a', 'x'), s('b', 'y')], [s('a', 'x2'), s('c', 'z')])).toEqual([
      { key: 'a', title: 'a', change: 'modified' },
      { key: 'c', title: 'c', change: 'added' },
      { key: 'b', title: 'b', change: 'removed' },
    ]);
  });
});

describe('document invité (R-48, lot L4.3)', () => {
  it('intitulé neutre seulement pour un point repris d’un élément (Q-21 (b))', () => {
    expect(neutralAgendaTitle(3)).toBe('Point 3 — élément du projet');
    expect(guestAgendaTitle({ position: 2, title: 'A-4 — Titre interne', itemId: 'x' })).toBe('Point 2 — élément du projet');
    expect(guestAgendaTitle({ position: 2, title: 'Questions diverses', itemId: null })).toBe('Questions diverses');
  });

  it('construit un document déterministe, complet, validé par le schéma et sans fuite', () => {
    const meeting = item('reunion', 'Copil', { fields: { date_reunion: '2026-10-10' } });
    const producedItem = item('action', 'Rédiger la note', { fields: { responsable: 'Alex', echeance: '2026-11-15' } });
    const input: GuestDocumentInput = {
      method: simpleMethod,
      meeting,
      projectName: 'Alpha',
      meetingTypeLabel: 'Réunion',
      category: 'todo',
      date: '2026-10-10',
      generalNotes: 'Séance cordiale.',
      agenda: [point('A-1 — Recenser les besoins', { itemId: 'id-secret', position: 1 }), point('Questions diverses', { position: 2 })],
      participants: [{ ...person('Ève', 'present'), member: true, accountId: 'acc-1', position: 1 }, { ...person('Libre', 'absent'), position: 2 }],
      attachments: [
        {
          id: '01990000-0000-7000-8000-00000000000a',
          meetingId: 'm',
          fileName: 's.txt',
          relativePath: 'files/meetings/m/x-s.txt',
          absolutePath: 'C:/x',
          size: 3,
          sha256: 'a'.repeat(64),
          addedAt: 't',
          addedBy: 'u',
          file: { state: 'available', restorable: true, detail: null },
        },
      ],
      produced: [producedItem],
      minutesDraft: {
        meetingId: 'm',
        meetingType: 'generique',
        sections: [{ key: 'faits', kind: 'facts', title: 'Faits', body: '« A-9 » cité tel quel' }],
        generatedAt: 'g',
        updatedAt: 'u',
        updatedBy: 'Testeur',
        rev: 2,
      },
      minutesVersions: [
        { id: 'v1', meetingId: 'm', version: 1, meetingType: 'generique', sections: [{ key: 'f', kind: 'facts', title: 'F', body: '« D-3 » cité tel quel' }], publishedAt: 'p', publishedBy: 'T', reason: null, checksum: 'c' },
      ],
      computedAt: '2026-10-11T08:00:00.000Z',
    };
    const doc = buildGuestDocument(input);
    // Déterministe à données et `computedAt` donnés ; produits triés par référence.
    expect(doc).toEqual(buildGuestDocument(input));
    expect(doc.computedAt).toBe('2026-10-11T08:00:00.000Z');
    expect(doc.agenda[0]).toEqual({ position: 1, title: 'Point 1 — élément du projet', fromItem: true, notes: '', uncertain: false });
    expect(doc.agenda[1]!.title).toBe('Questions diverses');
    // Brouillon et versions remis tels quels : les références internes n'y sont pas neutralisées (Q-21 (b)).
    expect(doc.minutesDraft!.sections[0]!.body).toBe('« A-9 » cité tel quel');
    expect(doc.minutesVersions[0]!.sections[0]!.body).toBe('« D-3 » cité tel quel');
    // Participants : `member` sans `accountId` ; pièces jointes : métadonnées seules.
    expect(Object.keys(doc.participants[0]!).sort()).toEqual(['attendance', 'member', 'name', 'position', 'role']);
    expect(doc.participants[0]).toMatchObject({ name: 'Ève', member: true });
    expect(Object.keys(doc.attachments[0]!).sort()).toEqual(['fileName', 'id', 'sha256', 'size']);
    expect(doc.produced[0]).toMatchObject({ id: producedItem.id, ref: producedItem.ref, typeLabel: 'Action', title: 'Rédiger la note', keyFacts: 'Responsable : Alex, Échéance : 15/11/2026' });
    // Aucune fuite : identifiants hors objets produits, comptes, chemins, audio/transcription.
    const json = JSON.stringify(doc);
    for (const leak of ['itemId', 'accountId', 'relativePath', 'absolutePath', 'recordings', 'transcription', 'id-secret', 'acc-1', 'files/meetings']) {
      expect(json, leak).not.toContain(leak);
    }
    // La forme figée est la garantie : champ interdit ou en trop → rejet.
    expect(() => guestMeetingDocumentSchema.parse({ ...doc, recordings: [] })).toThrow();
    expect(() => guestMeetingDocumentSchema.parse({ ...doc, agenda: [{ ...doc.agenda[0]!, itemId: 'x' }] })).toThrow();
    expect(() => guestMeetingDocumentSchema.parse({ ...doc, attachments: [{ ...doc.attachments[0]!, path: 'x' }] })).toThrow();
  });
});
