/**
 * Mandat D-288, passage des tranches atelier et atelier-exigence (attribué à atelier-exigence par la coordination) — l'écran de
 * la réunion offre « Proposer » aux panneaux (`MeetingPanelContext.propose`) seulement avec le droit `meetings.createProposal`,
 * sur une réunion modifiable et si la méthode a un type proposable. Garde pure (`meetingProposeOffered`) essayée ici ; sa liaison
 * dans `MeetingContent` est lue dans le source (le rendu statique ne lit pas les droits) ; le parcours réel est l'e2e
 * `mandat-atelier*.spec.ts`.
 */
import { describe, expect, it, vi } from 'vitest';
import { cycleV_2_2_0 } from '../../src/core/methods/library';
import viewSource from '../../src/renderer/features/meetings/MeetingView.tsx?raw';
import { methodeRecette } from '../fixtures/bao14/methode';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const { meetingProposeOffered } = await import('../../src/renderer/features/meetings/common');
const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('passage — garde du geste « Proposer » offert aux panneaux de la réunion', () => {
  const ok = { permission: 'yes', editable: true, def: cycleV_2_2_0 } as const;

  it('droit, réunion modifiable, type proposable : offert', () => {
    expect(meetingProposeOffered(ok)).toBe(true);
    expect(meetingProposeOffered({ ...ok, def: methodeRecette() })).toBe(true);
  });

  it('droit refusé, partiel ou pas encore lu : rien', () => {
    for (const permission of ['no', 'partial', undefined]) expect(meetingProposeOffered({ ...ok, permission }), String(permission)).toBe(false);
  });

  it('réunion non modifiable (annulée) : rien', () => {
    expect(meetingProposeOffered({ ...ok, editable: false })).toBe(false);
  });

  it('méthode sans aucun type proposable : rien', () => {
    const def = structuredClone(cycleV_2_2_0);
    def.objectTypes = def.objectTypes.map((t) => ({ ...t, traits: t.traits.filter((x) => x !== 'action' && x !== 'decision') }));
    expect(meetingProposeOffered({ ...ok, def })).toBe(false);
  });

  it('MeetingContent : `propose` remis aux panneaux par cette garde seulement ; fenêtre des réunions avec les natures de la source', () => {
    const code = stripComments(viewSource);
    expect(code).toContain("permissionFor('meetings.createProposal', ctx.project.id)");
    expect(code).toMatch(/const propose = meetingProposeOffered\(\{ permission, editable: d\.editable\.content, def: ctx\.method\.definition \}\) \? setProposing : undefined;/);
    expect(code).toContain('...(propose ? { propose } : {})');
    expect(code).toContain('origin={{ excerptLabel: proposing.excerptLabel, natures: proposing.natures }}');
  });
});
