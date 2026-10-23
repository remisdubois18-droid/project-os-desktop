/**
 * Ligne F2 de la matrice `acces-canaux-reunion` (fiche `uc08-visibilite` v17 §3.4 ; tranche FRR, UC-08 M1-d) : fonctions
 * pures de `access/citations.ts`, une par information (§2.3). Titre rendu, champs vides, indices neutres pour un élément
 * illisible ; égalité pour un élément lu ; titre consigné lu dans l'événement `created`, et seulement pour l'objet créé par
 * la proposition de création de la réunion (i1 restreint).
 */
import { describe, expect, it } from 'vitest';
import { citedItemOf, creationRecordOf, meetingCreations, producedFor, proposalFor, reducedCreations, type CreationEventRow } from '../../src/backend/modules/access/citations';
import type { MeetingProposal } from '../../src/core/contracts/api/meetings';
import type { Item, Proposal } from '../../src/core/contracts/entities';

const base: Proposal = {
  id: 'p-1',
  projectId: 'prj',
  sourceKind: 'meeting',
  sourceId: 'm-1',
  sourceExcerpt: 'Extrait de la note',
  targetTypeKey: 'action',
  payload: { title: 'Titre proposé', fields: { responsable: 'Champ secret' } },
  status: 'pending',
  createdAt: '2026-10-20T08:00:00Z',
  createdBy: 'Camille',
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
};
const accepted: Proposal = { ...base, status: 'accepted', decidedAt: '2026-10-20T09:00:00Z', decidedBy: 'Camille', resultItemId: 'itm-1' };
const update: Proposal = {
  ...base,
  id: 'p-2',
  kind: 'update',
  targetItemId: 'itm-2',
  baseRev: 3,
  expected: { title: 'Titre avant', fields: { responsable: 'Valeur avant' } },
  payload: { title: 'Nouveau titre', fields: { responsable: 'Valeur proposée' } },
  stale: true,
};
const transition: Proposal = { ...base, id: 'p-3', kind: 'transition', targetItemId: 'itm-3', baseRev: 2, expected: { state: 'a_faire' }, toState: 'en_cours', payload: { title: 'Titre de l’élément', fields: {} }, stale: true };

const origin = { kind: 'proposal', proposalId: 'p-1', sourceKind: 'meeting', sourceId: 'm-1', validatedBy: 'Camille', validatedAt: '2026-10-20T09:00:00Z', modified: true };
const createdRow = (over: Partial<CreationEventRow> = {}, data: Record<string, unknown> = {}): CreationEventRow => ({
  entity_id: 'itm-1',
  project_id: 'prj',
  data: JSON.stringify({ ref: 'A-7', typeKey: 'action', title: 'Titre consigné', state: 'a_faire', fields: { responsable: 'Champ secret' }, phase: null, origin, ...data }),
  ...over,
});

describe('proposalFor (i2, i3, i6)', () => {
  it('élément lu : proposition inchangée (même objet), quelle que soit sa nature', () => {
    for (const p of [base, accepted, update, transition]) expect(proposalFor(p, true)).toBe(p);
  });

  it('i3 : création en attente ou rejetée — rendue entière', () => {
    expect(proposalFor(base, false)).toBe(base);
    const rejected = { ...base, status: 'rejected' as const, decisionNote: 'Hors sujet' };
    expect(proposalFor(rejected, false)).toBe(rejected);
  });

  it('i2 : création acceptée d’un objet illisible — titre proposé et résultat rendus, champs vides', () => {
    expect(proposalFor(accepted, false)).toEqual({ ...accepted, payload: { title: 'Titre proposé', fields: {} } });
  });

  it('i6 : modification et transition d’un élément illisible — titre rendu, indices neutres, identifiants gardés', () => {
    for (const p of [update, { ...update, status: 'accepted' as const, resultItemId: 'itm-2' }, transition]) {
      const r = proposalFor(p, false);
      expect(r).toEqual({ ...p, payload: { title: p.payload.title, fields: {} }, expected: null, toState: null, baseRev: null, stale: false });
      expect([r.targetItemId, r.resultItemId]).toEqual([p.targetItemId, p.resultItemId]);
      expect(JSON.stringify(r)).not.toMatch(/Valeur avant|Valeur proposée|Titre avant|en_cours|a_faire/);
    }
  });

  it('citedItemOf : objet créé pour une création, objet visé sinon', () => {
    expect([citedItemOf(base), citedItemOf(accepted), citedItemOf(update), citedItemOf(transition)]).toEqual([null, 'itm-1', 'itm-2', 'itm-3']);
  });
});

describe('creationRecordOf : titre consigné de l’événement `created`', () => {
  it('rend référence, type, titre et provenance consignés — jamais l’état ni les champs', () => {
    const r = creationRecordOf(createdRow());
    expect(r).toEqual({ id: 'itm-1', projectId: 'prj', typeKey: 'action', ref: 'A-7', title: 'Titre consigné', proposalId: 'p-1', origin });
    expect(JSON.stringify(r)).not.toContain('Champ secret');
  });

  it('provenance manuelle : aucune proposition ; données illisibles ou incomplètes : rien (refus prudent)', () => {
    expect(creationRecordOf(createdRow({}, { origin: { kind: 'manual' } }))?.proposalId).toBeNull();
    for (const row of [
      createdRow({ data: null }),
      createdRow({ data: '{pas du json' }),
      createdRow({ project_id: null }),
      createdRow({}, { title: 42 }),
      createdRow({}, { ref: undefined }),
      createdRow({}, { origin: undefined }),
      createdRow({}, { origin: { ...origin, modified: 'oui' } }),
      createdRow({}, { origin: { kind: 'import' } }),
    ])
      expect(creationRecordOf(row)).toBeNull();
  });
});

describe('meetingCreations et producedFor (i1 restreint)', () => {
  const mp = (proposal: Proposal): MeetingProposal => ({ proposal, agendaId: null, alerts: [], resultItem: null });

  it('seules les créations acceptées de la réunion désignent un objet créé par elle', () => {
    const map = meetingCreations([mp(base), mp(accepted), mp({ ...update, status: 'accepted', resultItemId: 'itm-2' }), mp({ ...base, id: 'p-9', status: 'rejected' })]);
    expect([...map]).toEqual([['itm-1', 'p-1']]);
  });

  it('entrée réduite : référence, type, titre consigné, provenance ; état, champs, dates, auteurs et révision neutres', () => {
    const record = creationRecordOf(createdRow())!;
    expect(producedFor(record, { id: 'itm-1', projectId: 'prj', proposalId: 'p-1' })).toEqual({
      id: 'itm-1',
      projectId: 'prj',
      typeKey: 'action',
      ref: 'A-7',
      title: 'Titre consigné',
      state: null,
      fields: {},
      phase: null,
      origin,
      createdAt: '',
      createdBy: '',
      updatedAt: '',
      updatedBy: '',
      rev: 0,
      deletedAt: null,
    });
  });

  it('rien sans événement, ni pour un autre objet, un autre projet ou une création par une autre proposition', () => {
    const record = creationRecordOf(createdRow())!;
    expect(producedFor(undefined, { id: 'itm-1', projectId: 'prj', proposalId: 'p-1' })).toBeNull();
    expect(producedFor(record, { id: 'itm-x', projectId: 'prj', proposalId: 'p-1' })).toBeNull();
    expect(producedFor(record, { id: 'itm-1', projectId: 'autre', proposalId: 'p-1' })).toBeNull();
    expect(producedFor(record, { id: 'itm-1', projectId: 'prj', proposalId: 'p-2' })).toBeNull();
    expect(producedFor(creationRecordOf(createdRow({}, { origin: { kind: 'manual' } }))!, { id: 'itm-1', projectId: 'prj', proposalId: 'p-1' })).toBeNull();
  });
});

describe('reducedCreations : une seule règle pour produced[] et resultItem (i1)', () => {
  const mp = (proposal: Proposal): MeetingProposal => ({ proposal, agendaId: null, alerts: [], resultItem: null });
  const record = creationRecordOf(createdRow())!;
  const records = new Map([[record.id, record]]);
  const update2 = { ...update, status: 'accepted' as const, resultItemId: 'itm-2' };

  it('objet créé illisible : entrée réduite, la même que producedFor ; ordre des propositions', () => {
    const out = reducedCreations([mp(base), mp(update2), mp(accepted)], () => false, records);
    expect([...out.keys()]).toEqual(['itm-1']);
    expect(out.get('itm-1')).toEqual(producedFor(record, { id: 'itm-1', projectId: 'prj', proposalId: 'p-1' }));
  });

  it('objet lu, sans événement, ou créé par une autre proposition : aucune entrée réduite', () => {
    expect(reducedCreations([mp(accepted)], (id) => id === 'itm-1', records).size).toBe(0);
    expect(reducedCreations([mp(accepted)], () => false, new Map()).size).toBe(0);
    expect(reducedCreations([mp({ ...accepted, id: 'p-autre' })], () => false, records).size).toBe(0);
    expect(reducedCreations([mp({ ...accepted, projectId: 'autre' })], () => false, records).size).toBe(0);
  });

  it('indépendante de l’état de l’objet : objet issu supprimé, modifié ou absent — même entrée', () => {
    const live: Item = { id: 'itm-1', projectId: 'prj', typeKey: 'action', ref: 'A-7', title: 'Titre actuel', state: 'en_cours', fields: { responsable: 'Champ secret' }, phase: null, origin: { kind: 'manual' }, createdAt: 'x', createdBy: 'x', updatedAt: 'x', updatedBy: 'x', rev: 4, deletedAt: null };
    const expected = reducedCreations([mp(accepted)], () => false, records);
    for (const resultItem of [null, live, { ...live, deletedAt: '2026-10-20T10:00:00Z' }]) {
      expect(reducedCreations([{ ...mp(accepted), resultItem }], () => false, records)).toEqual(expected);
    }
  });
});
