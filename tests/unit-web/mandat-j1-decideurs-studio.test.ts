/**
 * Mandat D-288, tranche J1 (EXT-A-10) : bloc « Décideurs attendus » du panneau d'étape (`StepPanel.tsx`), rendu réel par
 * `react-dom/server`. Sans droit d'écrire : du texte seul (aucune liste, aucun choix), avec le libellé du rôle, « aucun » pour un
 * point sans décideur et « Rôle absent de la méthode » pour un rôle cité mais retiré. Avec le droit d'écrire : une liste par point
 * et pour la clôture, dont le choix vide « — Aucun — » (valeur vide, retirée par `withPointDeciderRole(…, null)` :
 * `tests/unit/mandat-j1-decideurs.test.ts`). Le geste complet dans l'application assemblée : `tests/e2e/phase-roles.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { StepPanel } from '../../src/renderer/features/studio/StepPanel';

function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.mandat_j1_ecran',
    version: '1.0.0',
    formatVersion: 2,
    projectRoles: [{ key: 'chef', label: 'Chef de projet' }, { key: 'sponsor', label: 'Sponsor' }],
    closure: { checks: [], deciderRole: 'sponsor' },
    phases: d.phases.map((p, i) =>
      i === 0
        ? {
            ...p,
            points: [
              { id: 'pt_revue', label: 'Revue du dossier', level: 'info', deciderRole: 'sponsor', checks: [] },
              { id: 'pt_libre', label: 'Point libre', level: 'info', checks: [] },
              { id: 'pt_retire', label: 'Point ancien', level: 'info', deciderRole: 'comite_retire', checks: [] },
            ],
          }
        : p,
    ),
  } as MethodDefinition;
}
const noop = () => undefined;
const panel = (stepKey: string, canEdit: boolean, onChangeDef?: (d: MethodDefinition) => void) =>
  renderToStaticMarkup(createElement(StepPanel, { def: methode(), stepKey, canEdit, onRename: noop, onOpenSettings: noop, ...(onChangeDef ? { onChangeDef } : {}) }));
/**
 * Le bloc seul : de son marqueur au titre qui le suit dans le panneau. STU-18 (audit du 21/12/2026) : l'ancien titre « Réunions »
 * placé après les décideurs a disparu (les réunions de départ sont dites dans le bloc des réunions, plus haut) ; « Activités » le suit.
 */
const block = (html: string) => {
  const start = html.indexOf('data-step-deciders');
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf('<h3>Activités', start);
  expect(end, 'titre « Activités » après le bloc des décideurs').toBeGreaterThan(start);
  return html.slice(start, end < 0 ? undefined : end);
};
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const first = phasesMethod.phases[0]!.key;
const last = phasesMethod.phases[phasesMethod.phases.length - 1]!.key;

describe('EXT-A-10 : décideurs attendus au panneau d’étape', () => {
  it('sans droit d’écrire : du texte seul, aucune liste ni choix ; libellé, « aucun » et « Rôle absent de la méthode »', () => {
    const html = block(panel(first, false));
    expect(html).not.toContain('<select');
    expect(html).not.toContain('— Aucun —');
    expect(html).toContain('<ul>');
    const t = text(html);
    expect(t).toContain('Rôle décideur du point « Revue du dossier » : Sponsor');
    expect(t).toContain('Rôle décideur du point « Point libre » : aucun');
    expect(t).toContain('Rôle décideur du point « Point ancien » : Rôle absent de la méthode');
    expect(t).not.toContain('comite_retire');
  });

  it('droit d’écrire mais aucun éditeur de méthode branché : lecture seule aussi', () => {
    expect(block(panel(first, true))).not.toContain('<select');
  });

  it('dernière étape, sans droit d’écrire : le décideur de la clôture en texte', () => {
    expect(text(block(panel(last, false)))).toContain('Rôle décideur du jalon de clôture : Sponsor');
  });

  it('avec le droit d’écrire : une liste par point, au chemin du contrat, avec le choix vide « — Aucun — »', () => {
    const html = block(panel(first, true, noop));
    expect(html).not.toContain('<ul>');
    expect(html.match(/<select/g)).toHaveLength(3);
    expect(html).toMatch(/<label for="studio-phases-0-points-0-deciderRole">Rôle décideur du point « Revue du dossier »<\/label>/);
    expect(html.match(/<option value=""( selected="")?>— Aucun —<\/option>/g)).toHaveLength(3);
    // Rôle choisi : sélectionné ; aucun rôle : le choix vide est retenu ; rôle retiré : gardé, nommé « Rôle absent de la méthode ».
    expect(html).toMatch(/<option value="sponsor" selected="">Sponsor<\/option>/);
    expect(html).toMatch(/<option value="" selected="">— Aucun —<\/option>/);
    expect(html).toMatch(/<option value="comite_retire" selected="">Rôle absent de la méthode<\/option>/);
  });
});
