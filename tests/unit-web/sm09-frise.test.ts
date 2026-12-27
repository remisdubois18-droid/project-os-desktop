/**
 * SM-09 — Frise des étapes et panneau d'étape (§16, §17), rendu réel par `react-dom/server` : la vue simple n'affiche ni
 * clé ni JSON (critère 4) ; annonce « Étape déplacée en position 3 sur 4 » ; boutons d'édition nommés.
 * Le parcours au clavier dans
 * l'application assemblée : `tests/e2e/sm09-frise-etapes.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { stepCitations } from '../../src/core/studio/editing';
import { PhaseTimeline } from '../../src/renderer/features/studio/PhaseTimeline';
import { StepPanel } from '../../src/renderer/features/studio/StepPanel';
import { citationsSentence, removeStepTitle, REMOVE_REASSURANCE, stepMovedMessage } from '../../src/renderer/features/studio/step-messages';

const def = (): MethodDefinition => {
  const d = structuredClone(phasesMethod_1_0_0);
  d.modules = { ...(d.modules ?? {}), [STARTER_MODULE_ID]: { items: [{ key: 'lancement_cadrage', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'cadrage', meetingType: 'generique' }] } };
  return d;
};
const noop = () => undefined;
const timeline = (selected: string | null = 'cadrage') =>
  renderToStaticMarkup(
    createElement(PhaseTimeline, { phases: def().phases, selectedKey: selected, announcement: '', onSelect: noop, onAdd: noop, onMove: noop, onMoveTo: noop, onDuplicate: noop, onRemove: noop }),
  );
const panel = () => renderToStaticMarkup(createElement(StepPanel, { def: def(), stepKey: 'cadrage', onRename: noop, onOpenSettings: noop, onSave: async () => true, onChangeDef: noop }));
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

describe('vue simple : ni clé ni JSON (critère 4)', () => {
  const html = timeline() + panel();
  it.each(['realisation', 'cloture', 'livrable', 'lancement_cadrage', 'generique', 'project-os/method'])('aucune clé « %s » dans le rendu', (k) => {
    expect(html).not.toContain(k);
  });
  it('« cadrage », clé de la première étape, n’est dans aucun attribut ; seul le libellé « Validation du cadrage » le contient', () => {
    expect(html).not.toMatch(/(id|name|value|data-[a-z-]+|aria-[a-z]+)="[^"]*cadrage/);
    expect(html.match(/cadrage/g)).toHaveLength(1);
  });
  it('aucun JSON ni code', () => {
    expect(html).not.toMatch(/\{"|":|<code|<pre/);
  });
  it('les libellés sont montrés, numérotés', () => {
    const t = text(timeline());
    expect(t).toContain('1. Cadrage');
    expect(t).toContain('2. Réalisation');
    expect(t).toContain('3. Clôture');
  });
});

describe('annonce et textes', () => {
  it('« Étape déplacée en position 3 sur 4 »', () => {
    expect(stepMovedMessage(3, 4)).toBe('Étape déplacée en position 3 sur 4');
  });
  it('la confirmation du retrait liste ce qui cite l’étape (E07)', () => {
    const d = def();
    expect(removeStepTitle('Cadrage')).toBe('Retirer l’étape « Cadrage » ?');
    const s = citationsSentence(stepCitations(d, 'cadrage'));
    expect(s).toBe('Elle est citée par 1 point de validation, 2 types d’éléments attendus et 1 élément de départ.');
    expect(REMOVE_REASSURANCE).toBe('Les projets qui suivent une version publiée ne changent pas.');
  });
  it('une étape que rien ne cite le dit', () => {
    expect(citationsSentence({ exitPoints: [], expectedTypes: [], starterItems: [], moduleRefs: 0 })).toBe('Aucun point de validation, élément ni autre réglage de la méthode ne la cite.');
  });
});

describe('boutons d’édition', () => {
  it('les boutons y sont, nommés ; le nom de l’étape est un champ', () => {
    const t = timeline();
    for (const label of ['Ajouter une étape', 'Dupliquer l’étape', 'Retirer l’étape…', 'Déplacer l’étape plus tôt', 'Déplacer l’étape plus tard']) expect(t).toContain(label);
    expect(panel()).toContain('<input');
  });
});

describe('panneau : ce qui existe aujourd’hui', () => {
  const t = text(panel());
  it('documents, points de validation, réunions de départ en lecture, activités', () => {
    for (const title of ['Documents à fournir', 'Points de validation', 'Réunions', 'Activités']) expect(t).toContain(title);
    expect(t).toContain('Validation du cadrage');
    expect(t).toContain('Réunion de lancement');
  });
});
