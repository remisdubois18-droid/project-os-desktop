/**
 * SM-09 — Frise des étapes et panneau d'étape (§16, §17), rendu réel par `react-dom/server` : la vue simple n'affiche ni
 * clé ni JSON (critère 4) ; annonce « Étape déplacée en position 3 sur 4 » ; lecture seule : aucun bouton d'édition ;
 * l'écriture du brouillon lit le droit puis appelle par `decisionFor`/`callFor` (D-121). Le parcours au clavier dans
 * l'application assemblée : `tests/e2e/sm09-frise-etapes.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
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
const timeline = (canEdit: boolean, selected: string | null = 'cadrage') =>
  renderToStaticMarkup(
    createElement(PhaseTimeline, { phases: def().phases, selectedKey: selected, canEdit, announcement: '', onSelect: noop, onAdd: noop, onMove: noop, onMoveTo: noop, onDuplicate: noop, onRemove: noop }),
  );
const panel = (canEdit: boolean) => renderToStaticMarkup(createElement(StepPanel, { def: def(), stepKey: 'cadrage', canEdit, onRename: noop, onOpenSettings: noop }));
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

describe('vue simple : ni clé ni JSON (critère 4)', () => {
  const html = timeline(true) + panel(true);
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
    const t = text(timeline(false));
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

describe('lecture seule : aucun bouton d’édition', () => {
  const html = timeline(false) + panel(false);
  it.each(['Ajouter une étape', 'Dupliquer', 'Retirer', 'Déplacer', 'Annuler le retrait'])('pas de « %s »', (label) => {
    expect(html).not.toContain(label);
  });
  it('le nom de l’étape est du texte, pas un champ', () => {
    expect(panel(false)).not.toContain('<input');
    expect(panel(true)).toContain('<input');
  });
  it('avec le droit, les boutons y sont, nommés', () => {
    const t = timeline(true);
    for (const label of ['Ajouter une étape', 'Dupliquer l’étape', 'Retirer l’étape…', 'Déplacer l’étape plus tôt', 'Déplacer l’étape plus tard']) expect(t).toContain(label);
  });
});

describe('panneau : ce qui existe aujourd’hui', () => {
  const t = text(panel(true));
  it('documents, points de validation, réunions de départ en lecture, activités', () => {
    for (const title of ['Documents à fournir', 'Points de validation', 'Réunions', 'Activités']) expect(t).toContain(title);
    expect(t).toContain('Validation du cadrage');
    expect(t).toContain('Réunion de lancement');
  });
});

describe('écriture du brouillon : droit lu puis appel (D-121)', () => {
  const mockClient = (calls: string[], status: unknown, permissions?: unknown) => {
    vi.resetModules();
    vi.doMock('../../src/renderer/api/client', () => ({
      call: vi.fn(async (m: string) => {
        calls.push(`call:${m}`);
        if (m === 'access.status') return status;
        if (m === 'access.myPermissions') return permissions;
        return null;
      }),
      callFor: vi.fn(async (account: unknown, m: string) => {
        calls.push(`callFor:${String(account)}:${m}`);
        return { definition: {}, checksum: 'c' };
      }),
      accountOfStatus: (st: { team?: unknown; currentAccount?: { id?: unknown } | null }) => (st.team === true ? (typeof st.currentAccount?.id === 'string' ? st.currentAccount.id : null) : undefined),
      onAppEvent: () => () => undefined,
      toApiError: (e: unknown) => e,
    }));
  };
  it('lit le droit avec decisionFor puis appelle par callFor, jamais par call directement', async () => {
    const calls: string[] = [];
    mockClient(calls, { team: true, currentAccount: { id: 'a1' } }, { account: { id: 'a1', name: 'Compte', active: true }, capabilities: [{ method: 'methods.updateDraft', decision: 'granted' }] });
    const { writeDraft } = await import('../../src/renderer/features/studio/DraftEditor');
    expect(await writeDraft({ key: 'user.m', version: '1.0.0', definition: def() })).not.toBeNull();
    expect(calls).toEqual(['call:access.status', 'call:access.myPermissions', 'callFor:a1:methods.updateDraft']);
  });
  it('mode individuel : droit acquis sans lecture des permissions, appel épinglé par callFor', async () => {
    const calls: string[] = [];
    mockClient(calls, { team: false });
    const { writeDraft } = await import('../../src/renderer/features/studio/DraftEditor');
    await writeDraft({ key: 'user.m', version: '1.0.0', definition: def() });
    expect(calls).toEqual(['call:access.status', 'callFor:undefined:methods.updateDraft']);
  });
  it('sans droit, rien n’est écrit', async () => {
    const calls: string[] = [];
    mockClient(calls, { team: true, currentAccount: { id: 'a1' } }, { account: { id: 'a1', name: 'Compte', active: true }, capabilities: [{ method: 'methods.updateDraft', decision: 'denied' }] });
    const { writeDraft } = await import('../../src/renderer/features/studio/DraftEditor');
    expect(await writeDraft({ key: 'user.m', version: '1.0.0', definition: def() })).toBeNull();
    expect(calls.some((c) => c.includes('methods.updateDraft'))).toBe(false);
  });
});
