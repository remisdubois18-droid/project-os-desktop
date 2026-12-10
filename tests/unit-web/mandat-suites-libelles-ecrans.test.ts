/**
 * Mandat D-288, tranche suites-libelles — écrans (rendu react-dom/server) :
 * - point 4 : section « Éléments reliés » de la fiche (`relatedOf`, `RelatedItemsView`) : sur la fiche d'une action, la réserve
 *   reliée (`relates`) et la décision « Validé avec réserves » dont vient cette réserve, chacune avec un lien ; un élément relié hors
 *   de la vue n'est jamais nommé ; panne de lecture : une phrase ; rien du tout sans élément relié ;
 * - point 1 : les mots des boutons cités par le refus d'un second circuit sont bien ceux de l'écran.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MilestoneDecision } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { decisionOrigin } from '../../src/core/quality/reserve-follow';
import { VISAS_CLOSE, VISAS_WITHDRAW } from '../../src/renderer/features/docreviews/visa-model';
import { RELATED_CLOSURE_HINT, RELATED_DECISION_HINT, RELATED_TITLE, RELATED_UNREAD, RelatedItemsView, relatedOf } from '../../src/renderer/features/projects/ItemEditor';
import { item, link } from '../fixtures/bao14/items';

const def = phasesMethod as MethodDefinition;
const decision: MilestoneDecision = {
  id: 'd1', projectId: 'p1', phaseKey: 'recette', kind: 'approved_with_reserves', comment: null, reserves: 'Délai de bascule trop court',
  checks: [], decidedBy: 'Claire Martin', decidedAt: '2026-12-08T13:32:05.000Z',
};
const autre: MilestoneDecision = { ...decision, id: 'd2', decidedAt: '2026-12-01T09:00:00.000Z', decidedBy: 'Marie Martin' };
const origin = decisionOrigin(decision, 'jalon « Recette »');
const rs1 = item('r1', 'reserve', 'bloquante', { description: `${origin}\nTexte de la décision : « Délai de bascule trop court ».` }, { ref: 'RS-1', title: 'Délai de bascule trop court' });
const a1 = item('a1', 'action', 'a_faire', {}, { ref: 'A-1', title: 'Lever la réserve : délai de bascule' });
const cache = item('x1', 'action', 'a_faire', {}, { ref: 'A-9', title: 'Élément hors de la vue' });
const links = [link('a1', 'r1', 'relates'), link('x1', 'a1', 'relates'), link('a1', 'r1', 'depends_on')];
const html = (p: Parameters<typeof RelatedItemsView>[0]) => renderToStaticMarkup(createElement(RelatedItemsView, p));

describe('suites-libelles, point 4 — « Éléments reliés » sur la fiche', () => {
  it('fiche de l’action : la réserve reliée (statut compris) et sa décision d’origine ; l’élément hors de la vue n’est pas nommé', () => {
    const r = relatedOf(a1, links, [a1, rs1], def, [autre, decision]);
    expect(r.entries.map((e) => [e.typeLabel, e.item.ref, e.stateLabel])).toEqual([['Réserve', 'RS-1', 'Bloquante']]);
    expect(r.decisions).toEqual([{ id: 'd1', closure: false, text: expect.stringMatching(/^« Validé avec réserves » du \d\d\/12\/2026 \(Claire Martin\), /) }]);
    const out = html({ ...r, failed: false, onOpen: () => {}, onShowDecisions: () => {} });
    expect(out).toContain(`<h3>${RELATED_TITLE}</h3>`);
    expect(out).toContain('Réserve : <button type="button" class="link-button">RS-1 « Délai de bascule trop court »</button> (Bloquante)');
    expect(out).toMatch(/Décision : <button type="button" class="link-button">« Validé avec réserves » du/);
    expect(out).not.toContain('A-9');
    expect(out).not.toContain('Marie Martin');
  });

  it('fiche de la réserve : l’action reliée et la décision ; sans le lien vers les décisions, la décision est nommée avec l’onglet', () => {
    const r = relatedOf(rs1, links, [a1, rs1], def, [decision]);
    expect(r.entries.map((e) => e.item.ref)).toEqual(['A-1']);
    expect(r.decisions.map((d) => d.id)).toEqual(['d1']);
    const out = html({ ...r, failed: false, onOpen: () => {} });
    expect(out).toContain('Action : <button type="button" class="link-button">A-1 « Lever la réserve : délai de bascule »</button>');
    expect(out).toContain(`(${RELATED_DECISION_HINT})`);
    expect(RELATED_DECISION_HINT).toContain('« Étapes et jalons »');
  });

  it('réserve née d’une clôture « avec réserves » : l’aide nomme la fiche du projet', () => {
    const cloture: MilestoneDecision = { ...decision, id: 'd3', phaseKey: null, pointKey: null };
    const rs = item('r3', 'reserve', 'ouverte', { description: decisionOrigin(cloture, 'clôture du projet') }, { ref: 'RS-3', title: 'Archiver' });
    const r = relatedOf(rs, [], [rs], def, [cloture]);
    expect(r.decisions.map((d) => d.closure)).toEqual([true]);
    expect(html({ ...r, failed: false })).toContain(`(${RELATED_CLOSURE_HINT})`);
  });

  it('aucun élément relié : aucune section ; panne de lecture des liens : la phrase, sans liste', () => {
    const seul = item('a2', 'action', 'a_faire', {}, { ref: 'A-2', title: 'Seule' });
    const r = relatedOf(seul, links, [seul, a1, rs1], def, [decision]);
    expect(r).toEqual({ entries: [], decisions: [] });
    expect(html({ ...r, failed: false })).toBe('');
    const panne = html({ entries: [], decisions: [], failed: true });
    expect(panne).toContain(RELATED_UNREAD);
    expect(panne).not.toContain('<li>');
  });
});

describe('suites-libelles, point 1 — mots des boutons du circuit de visa', () => {
  it('« Clore le circuit » et « Retirer le circuit » : ceux cités par le refus du service', () => {
    expect([VISAS_CLOSE, VISAS_WITHDRAW]).toEqual(['Clore le circuit', 'Retirer le circuit']);
  });
});
