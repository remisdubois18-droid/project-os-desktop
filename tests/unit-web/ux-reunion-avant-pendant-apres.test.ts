/**
 * Chantier U — UI-13 (CH-74) « réunion avant, pendant et après » — rendu statique (`react-dom/server`,
 * harnais `tests/unit-web/`) :
 * - trois zones nommées : « avant » (préparation), « pendant » (notes), « après » (compte rendu et suites),
 *   portées par les intitulés de groupe des onglets ; clés et libellés d'onglets inchangés ;
 * - état, date, participants et état de saisie (modifiable / lecture seule) visibles en en-tête ;
 * - aucune transition forcée : l'onglet actif est le choix de la personne (ici, « Préparation » seule
 *   ouverte au rendu — les autres zones ne sont pas montées) ;
 * - « Propositions » : validation humaine visible, éléments produits reliés aux vues « Travail » ;
 * - copie invitée : lecture seule annoncée, mêmes trois zones, compte rendu remis affiché tel quel.
 * `meetingPanels` est maqué à vide : le cas « réunion manuelle » (aucun panneau audio/IA) est le plus courant.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { GuestMeetingDocument, MeetingDetail, MeetingProposal } from '../../src/core/contracts/api/meetings';
import type { Item, Proposal } from '../../src/core/contracts/entities';
import type { ProjectContext } from '../../src/renderer/features/types';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

vi.mock('../../src/renderer/features/registry', () => ({
  meetingPanels: () => [],
  meetingPreparationPanels: () => [],
}));

// Harnais SSR : `window` sans pont ni stockage (hasBridge() → false ; copies de secours illisibles → absentes).
(globalThis as unknown as { window: object }).window = {};

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { MeetingContent } = await import('../../src/renderer/features/meetings/MeetingView');
const { SessionPanel } = await import('../../src/renderer/features/meetings/SessionPanel');
const { ReviewPanel } = await import('../../src/renderer/features/meetings/ReviewPanel');
const { GuestMeetingDoc } = await import('../../src/renderer/features/meetings/GuestCopyPanel');

const meeting: Item = {
  id: 'm1',
  projectId: 'p1',
  typeKey: 'reunion',
  ref: 'R-1',
  title: 'Copil mensuel',
  state: 'planifiee',
  fields: { date_reunion: '2026-10-12' },
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '2026-10-09T08:00:00Z',
  createdBy: 'Camille',
  updatedAt: '2026-10-09T08:00:00Z',
  updatedBy: 'Camille',
  rev: 1,
  deletedAt: null,
};

const producedItem: Item = {
  ...meeting,
  id: 'a2',
  typeKey: 'action',
  ref: 'A-2',
  title: 'Envoyer le compte rendu aux participants',
  state: 'a_faire',
  origin: { kind: 'proposal', proposalId: 'pr1', sourceKind: 'meeting', sourceId: 'm1', validatedBy: 'Camille', validatedAt: '2026-10-09T11:00:00Z', modified: false },
};

const pendingProposal: MeetingProposal = {
  proposal: {
    id: 'pr2',
    projectId: 'p1',
    sourceKind: 'meeting',
    sourceId: 'm1',
    sourceExcerpt: 'Il faudra préparer le budget.',
    targetTypeKey: 'action',
    payload: { title: 'Préparer le budget révisé', fields: {} },
    status: 'pending',
    createdAt: '2026-10-09T10:30:00Z',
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
  } satisfies Proposal,
  agendaId: 'ag1',
  alerts: [],
  resultItem: null,
};

const ctx = {
  project: { id: 'p1', status: 'active', name: 'Projet test' },
  method: { definition: simpleMethod },
  items: [producedItem],
  moduleData: {},
  openItem: () => undefined,
  createItem: () => undefined,
  showTab: () => undefined,
  showView: () => undefined,
} as unknown as ProjectContext;

function detail(over: Partial<MeetingDetail> = {}): MeetingDetail {
  return {
    meeting,
    meetingType: { key: 'copil', label: 'Comité de pilotage', sections: [] },
    date: '2026-10-12',
    category: 'todo',
    generalNotes: '',
    editable: { agenda: true, content: true },
    agenda: [
      { id: 'ag1', meetingId: 'm1', position: 1, title: 'Budget', itemId: null, notes: '', uncertain: false, updatedAt: '2026-10-09T09:00:00Z', updatedBy: 'Camille' },
      { id: 'ag2', meetingId: 'm1', position: 2, title: 'Calendrier', itemId: null, notes: '', uncertain: false, updatedAt: '2026-10-09T09:00:00Z', updatedBy: 'Camille' },
    ],
    participants: [
      { id: 'pa1', meetingId: 'm1', position: 1, name: 'Camille', role: 'Animatrice', attendance: 'present', accountId: null, member: false },
      { id: 'pa2', meetingId: 'm1', position: 2, name: 'Karim', role: null, attendance: 'present', accountId: 'acc-k', member: true },
    ],
    attachments: [],
    proposals: [pendingProposal],
    produced: [producedItem],
    minutesDraft: null,
    minutesVersions: [],
    ...over,
  };
}

function renderView(d: MeetingDetail): string {
  return renderToStaticMarkup(
    createElement(ToastProvider, null, createElement(MeetingContent, { detail: d, ctx, types: [d.meetingType], reload: () => undefined })),
  );
}

describe('UI-13 — zones avant / pendant / après de la réunion', () => {
  it('trois intitulés de zone nommés, dans l’ordre, avec les onglets existants', () => {
    const html = renderView(detail());
    expect(html).toContain('data-group="avant"');
    expect(html).toContain('data-group="pendant"');
    expect(html).toContain('data-group="apres"');
    // B2 (UX-N02, D-370) : intitulés courts, une seule ligne d'onglets.
    expect(html).toMatch(/data-group="avant"[^>]*>Avant</);
    expect(html).toMatch(/data-group="pendant"[^>]*>Pendant</);
    expect(html).toMatch(/data-group="apres"[^>]*>Après</);
    // Onglets rangés : Préparation, Pendant la réunion, puis À valider et Compte rendu (noms de l'audit du 18/12, MOT-16). D4 :
    // « Préparation » sans chiffre, « Tenue » réservé à l'état de la réunion.
    const order = ['Préparation', 'Pendant la réunion', 'À valider (1 en attente)', 'Compte rendu'];
    const at = order.map((t) => html.indexOf(`>${t}<`));
    for (const i of at) expect(i).toBeGreaterThanOrEqual(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html).toContain('Zones de la réunion');
  });

  it('aucune transition forcée : « Préparation » seule ouverte, une seule zone montée', () => {
    const html = renderView(detail());
    // L'onglet actif est « Préparation » ; les autres zones ne sont pas rendues.
    expect(html).toMatch(/data-tab="preparation"[^>]*aria-selected="true"/);
    expect(html).not.toMatch(/data-tab="session"[^>]*aria-selected="true"/);
    expect(html).toContain('Ordre du jour'); // zone « avant » montée
    expect(html).not.toContain('Notes par point'); // zone « pendant » non montée
    expect(html).not.toContain('Propositions en attente'); // zone « après » non montée
    expect(html.match(/role="tabpanel"/g)!.length).toBe(1);
  });

  it('état, date, participants et saisie visibles en en-tête', () => {
    const html = renderView(detail());
    expect(html).toContain('data-state="planifiee"');
    expect(html).toContain('Planifiée');
    expect(html).toContain('12/10/2026');
    expect(html).toContain('2 participants');
    expect(html).not.toContain('Lecture seule'); // modifiable : rien à signaler
    // Réunion manuelle : la prise de notes manuelle reste annoncée (aucun panneau audio/IA maqué).
    expect(html).toContain('Prise de notes manuelle');
  });

  it('réunion tenue : bannière d’état conservée ; annulée : lecture seule signalée en en-tête et en bannière', () => {
    const held = renderView(detail({ category: 'done', meeting: { ...meeting, state: 'tenue' }, editable: { agenda: false, content: true } }));
    expect(held).toContain('data-meeting-state="held"');
    expect(held).toContain('Réunion tenue.');
    const cancelled = renderView(detail({ category: 'cancelled', meeting: { ...meeting, state: 'annulee' }, editable: { agenda: false, content: false } }));
    expect(cancelled).toContain('data-meeting-state="cancelled"');
    expect(cancelled).toContain('Réunion annulée.');
    expect(cancelled).toContain('Lecture seule');
  });

  it('zone « pendant » (Tenue) : notes par point et générales, proposition depuis les notes', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(SessionPanel, { detail: detail(), ctx })));
    expect(html).toContain('Notes par point');
    expect(html).toContain('Notes générales');
    expect(html).toContain('Proposer…'); // les propositions naissent des notes (validation ensuite, zone « après »)
    expect(html).toContain('1. Budget');
  });

  it('zone « après » (Propositions) : validation humaine visible, élément produit relié à « Travail »', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(ReviewPanel, { detail: detail(), ctx })));
    expect(html).toContain('Propositions en attente (1)');
    expect(html).toContain('Préparer le budget révisé');
    expect(html).toContain('>Accepter<');
    expect(html).toContain('>Rejeter<');
    expect(html).toContain('id="meetings-produced-h"');
    expect(html).toContain('Éléments produits par cette réunion (1)');
    expect(html).toContain('A-2');
    expect(html).toContain('« Travail »'); // la suite se retrouve dans les vues Travail (même action)
  });
});

describe('UI-13 — copie invitée : lecture seule, trois zones, compte rendu remis', () => {
  const doc: GuestMeetingDocument = {
    meetingId: 'mc1',
    projectId: 'pc1',
    projectName: 'Projet ami',
    title: 'Copil invité',
    date: '2026-10-09',
    meetingTypeLabel: 'Comité de pilotage',
    category: 'done',
    generalNotes: 'Visio courte, ordre du jour suivi.',
    agenda: [{ position: 1, title: 'Budget', fromItem: false, notes: 'Reste à valider.', uncertain: true }],
    participants: [{ position: 1, name: 'Camille', role: 'Animatrice', attendance: 'present', member: false }],
    attachments: [],
    produced: [{ id: 'a2', ref: 'A-2', title: 'Envoyer le compte rendu', typeLabel: 'Action', state: 'À faire', keyFacts: 'Échéance : 15/01/2099' }],
    minutesDraft: { sections: [{ key: 's1', kind: 'facts', title: 'Faits', body: 'Échanges notés.' }], updatedAt: '2026-10-09T11:30:00Z', updatedBy: 'Camille', rev: 2 },
    minutesVersions: [
      { version: 1, sections: [{ key: 's1', kind: 'facts', title: 'Faits', body: 'Version publiée.' }], publishedAt: '2026-10-09T12:00:00Z', publishedBy: 'Camille', reason: null },
    ],
    computedAt: '2026-10-09T12:30:00Z',
  };

  function renderDoc(d: GuestMeetingDocument): string {
    return renderToStaticMarkup(createElement(ToastProvider, null, createElement(GuestMeetingDoc, { doc: d })));
  }

  it('lecture seule annoncée ; les trois zones nommées présentes dans l’ordre', () => {
    const html = renderDoc(doc);
    expect(html).toContain('Lecture seule');
    expect(html).toContain('elle ne remonte pas à la réunion vivante du projet');
    const zones = ['data-guest-zone="avant"', 'data-guest-zone="pendant"', 'data-guest-zone="apres"'];
    const at = zones.map((z) => html.indexOf(z));
    for (const i of at) expect(i).toBeGreaterThanOrEqual(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('compte rendu remis affiché tel quel : brouillon non publié distingué, version publiée figée', () => {
    const html = renderDoc(doc);
    expect(html).toContain('data-minutes="brouillon"');
    expect(html).toContain('Brouillon du compte rendu — remis non publié');
    expect(html).toContain('Échanges notés.');
    expect(html).toContain('data-version="1"');
    expect(html).toContain('Version 1 — publiée');
    expect(html).toContain('Version publiée.');
    expect(html).toContain('Figée');
  });

  it('éléments produits listés en lecture seule (pas d’ouverture vers le projet d’origine)', () => {
    const html = renderDoc(doc);
    expect(html).toContain('Éléments produits (1)');
    expect(html).toContain('A-2');
    expect(html).toContain('la copie ne permet pas de les ouvrir');
    expect(html).not.toContain('link-button');
  });

  it('copie sans notes ni suites : les trois zones restent identifiables avec leurs absences explicites', () => {
    const html = renderDoc({ ...doc, generalNotes: '', agenda: [], participants: [], attachments: [], produced: [], minutesDraft: null, minutesVersions: [] });
    expect(html).toContain('data-guest-zone="avant"');
    expect(html).toContain('data-guest-zone="pendant"');
    expect(html).toContain('data-guest-zone="apres"');
    expect(html).toContain('Aucune note ni pièce jointe dans cette copie.');
    expect(html).toContain('Aucun compte rendu ni élément produit dans cette copie.');
  });
});
