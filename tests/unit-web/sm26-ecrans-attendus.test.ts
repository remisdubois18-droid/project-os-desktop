/**
 * SM-26 — écrans : « Documents à fournir » et « Réunions à tenir » montrent l’obligation EFFECTIVE du noyau (D4 de SM-22 : l’écran et le passage disent la
 * même chose), et la boîte de changement de version liste les éléments restés derrière le projet avec leurs deux choix (D-145). Montés comme des fonctions,
 * crochets React tenus par l’essai (harnais de `sm20-ecrans-reunions`) ; la lecture du noyau est donnée par l’essai. Accessibilité : e2e `sm26-*`.
 */
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpectedObligationView, Item, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { phasesMethod } from '../../src/core/methods/builtin';
import documentsSource from '../../src/renderer/features/projects/ExpectedDocuments.tsx?raw';
import meetingsSource from '../../src/renderer/features/projects/ExpectedMeetings.tsx?raw';
import panelSource from '../../src/renderer/features/projects/MigrationPanel.tsx?raw';
import compareSource from '../../src/renderer/features/projects/ProjectsCompare.tsx?raw';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined, confirm: () => false };

const fake = vi.hoisted(() => {
  type Slot = { has: boolean; value: unknown; deps?: readonly unknown[] | undefined; cleanup?: unknown };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    on: false,
    slots: [] as Slot[],
    i: 0,
    effects: [] as (() => void)[],
    slot(): Slot {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      return s;
    },
    useState(init: unknown): [unknown, (v: unknown) => void] {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        const setter = (v: unknown) => {
          (s.value as [unknown, unknown])[0] = typeof v === 'function' ? (v as (p: unknown) => unknown)((s.value as [unknown])[0]) : v;
        };
        s.value = [typeof init === 'function' ? (init as () => unknown)() : init, setter];
      }
      const [value, setter] = s.value as [unknown, (v: unknown) => void];
      return [value, setter];
    },
    useRef(init: unknown) {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        s.value = { current: init };
      }
      return s.value;
    },
    useMemo(make: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.value = make();
        s.deps = deps;
      }
      return s.value;
    },
    useCallback(fn: unknown, deps?: readonly unknown[]) {
      return f.useMemo(() => fn, deps);
    },
    useEffect(run: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (s.has && !changed(s.deps, deps)) return;
      s.has = true;
      s.deps = deps;
      f.effects.push(() => void run());
    },
    useContext: () => null,
    unmount() {
      f.slots = [];
      f.effects = [];
    },
  };
  return f;
});

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = (name: 'useState' | 'useRef' | 'useMemo' | 'useCallback' | 'useEffect' | 'useContext') => {
    const theirs = real[name] as unknown as (...a: unknown[]) => unknown;
    const mine = fake[name] as unknown as (...a: unknown[]) => unknown;
    return (...a: unknown[]) => (fake.on ? mine(...a) : theirs(...a));
  };
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useCallback: either('useCallback'), useEffect: either('useEffect'), useContext: either('useContext') };
});

const overviewState = vi.hoisted(() => ({ expected: undefined as unknown, loading: false }));
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: overviewState.loading ? undefined : { expected: overviewState.expected }, loading: overviewState.loading, error: null }) }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));
vi.mock('../../src/renderer/api/client', () => ({ call: async () => ({}), toApiError: (e: unknown) => e }));
const { ExpectedDocuments, expectedDocumentRows, obligationWord } = await import('../../src/renderer/features/projects/ExpectedDocuments');
const { ExpectedMeetings, expectedMeetingRows, meetingObligationWord } = await import('../../src/renderer/features/projects/ExpectedMeetings');
const { LEFT_BEHIND_WORDS, recordWords, resolutionsOf } = await import('../../src/renderer/features/projects/MigrationPanel');

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type El = { type: unknown; props: Record<string, any> };
const texte = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(texte).join('');
  if (isValidElement(node)) return texte((node as unknown as El).props.children);
  return '';
};
const rendre = <P>(composant: (p: P) => unknown, props: P): unknown => {
  fake.i = 0;
  fake.on = true;
  try {
    return composant(props);
  } finally {
    fake.on = false;
  }
};

/** v2 : « cadrage » : un document obligatoire PAR LA MÉTHODE et un facultatif par la méthode ; une réunion facultative par la méthode. */
const def = (): MethodDefinition => {
  const d: Souple = { ...structuredClone(phasesMethod), key: 'user.sm26_ecran', formatVersion: 2 };
  d.deliverables = [
    { id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_risques', label: 'Fiche de risques', phase: 'cadrage', typeKey: 'livrable', obligation: 'optional' },
  ];
  d.expectedMeetings = [{ id: 'reu_bilan', label: 'Réunion de bilan', phase: 'cadrage', obligation: 'optional' }];
  return d as MethodDefinition;
};
const vue = (id: string, label: string, required: boolean, extra: Partial<ExpectedObligationView> = {}): ExpectedObligationView => ({
  id,
  label,
  phase: 'cadrage',
  required,
  checkpoint: { kind: 'exit', phaseKey: 'cadrage', pointId: null },
  becameRequiredOn: null,
  late: false,
  ...extra,
});
const ctx = (d: MethodDefinition) => ({ project: { id: 'p1', rev: 1, status: 'active' } as unknown as Project, method: { definition: d } as unknown as MethodVersionRecord, items: [] as Item[], openItem: () => undefined });

beforeEach(() => {
  fake.unmount();
  overviewState.loading = false;
  overviewState.expected = undefined;
});

describe('SM-26 D4 — « Documents à fournir » dit ce que dit le passage', () => {
  it('une règle de la méthode rend « Fiche de risques » obligatoire : « Obligatoire » à l’écran ; la valeur brute de la méthode (« Facultatif ») ne l’emporte plus', () => {
    const d = def();
    const model = interpretMethod(d);
    const views = [vue('doc_note', 'Note de cadrage', true), vue('doc_risques', 'Fiche de risques', true, { becameRequiredOn: '2026-11-03T09:00:00.000Z' })];
    const rows = expectedDocumentRows(model, [], views, 'cadrage');
    const risques = rows.find((r) => r.obligation.deliverable.id === 'doc_risques')!;
    expect(obligationWord(risques.obligation.required)).toBe('Obligatoire');
    expect(risques.obligation.deliverable.obligation).toBe('optional'); // la méthode seule disait « facultatif »
    expect(risques.obligation.rule?.since).toBe('2026-11-03T09:00:00.000Z');
  });
  it('une règle rend « Note de cadrage » facultative : « Facultatif » ; un document que la vue ne cite pas (retiré par une règle) n’est pas montré', () => {
    const model = interpretMethod(def());
    const rows = expectedDocumentRows(model, [], [vue('doc_note', 'Note de cadrage', false)], 'cadrage');
    expect(rows.map((r) => r.obligation.deliverable.id)).toEqual(['doc_note']);
    expect(obligationWord(rows[0]!.obligation.required)).toBe('Facultatif');
  });
  it('sans la vue du noyau (réponse plus ancienne) : la méthode seule, comme avant', () => {
    const rows = expectedDocumentRows(interpretMethod(def()), [], undefined, 'cadrage');
    expect(rows.map((r) => [r.obligation.deliverable.id, r.obligation.required])).toEqual([['doc_note', true], ['doc_risques', false]]);
  });
  it('le composant monté : « Obligatoire » et « devenu obligatoire le ‹date› » pour ce que le noyau déclare obligatoire (la méthode seule disait « Facultatif »), rien pour ce que le noyau ne cite pas', () => {
    overviewState.expected = { documents: [vue('doc_risques', 'Fiche de risques', true, { becameRequiredOn: '2026-11-03T12:00:00.000Z' })], meetings: [] };
    const t = texte(rendre(ExpectedDocuments as (p: unknown) => unknown, { ctx: ctx(def()), phaseKey: 'cadrage' }));
    expect(t).toContain('Fiche de risques');
    expect(t).toContain('Obligatoire');
    expect(t).not.toContain('Facultatif');
    expect(t).not.toContain('Note de cadrage'); // retirée par une règle : le passage ne la demande pas
    expect(t).toContain('devenu obligatoire le 03/11/2026');
  });
  it('le composant monté : « Facultatif » quand le noyau rend obligatoire de la méthode un document facultatif', () => {
    overviewState.expected = { documents: [vue('doc_note', 'Note de cadrage', false)], meetings: [] };
    const t = texte(rendre(ExpectedDocuments as (p: unknown) => unknown, { ctx: ctx(def()), phaseKey: 'cadrage' }));
    expect(t).toContain('Facultatif');
    expect(t).not.toContain('Obligatoire');
  });
});

describe('SM-26 D4 — « Réunions à tenir » dit ce que dit le passage', () => {
  it('une réunion facultative par la méthode, obligatoire par une règle : « Obligatoire » ; au féminin « Facultative » quand elle ne l’est pas', () => {
    const model = interpretMethod(def());
    const rows = expectedMeetingRows(model, [], [vue('reu_bilan', 'Réunion de bilan', true)], 'cadrage');
    expect(meetingObligationWord(rows[0]!.obligation.required)).toBe('Obligatoire');
    expect(meetingObligationWord(false)).toBe('Facultative');
  });
  it('le composant monté : « Obligatoire » et « devenue obligatoire le ‹date› » pour une réunion que la méthode seule disait facultative', () => {
    overviewState.expected = { documents: [], meetings: [vue('reu_bilan', 'Réunion de bilan', true, { becameRequiredOn: '2026-11-03T12:00:00.000Z' })] };
    const t = texte(rendre(ExpectedMeetings as (p: unknown) => unknown, { ctx: ctx(def()), phaseKey: 'cadrage' }));
    expect(t).toContain('Obligatoire');
    expect(t).not.toContain('Facultative');
    expect(t).toContain('devenue obligatoire le 03/11/2026');
  });
});

describe('SM-26 — mots de la boîte de changement de version (D-145)', () => {
  it('les deux choix : « À compléter » et « Non applicable : projet géré sous la version ‹x.y.z› » ; jamais « sans objet »', () => {
    expect(LEFT_BEHIND_WORDS.complete).toBe('À compléter');
    expect(LEFT_BEHIND_WORDS.notApplicable('1.0.0')).toBe('Non applicable : projet géré sous la version 1.0.0');
    for (const [nom, src] of [['panneau', panelSource], ['comparaison', compareSource], ['documents', documentsSource], ['réunions', meetingsSource]] as const) {
      expect(src, nom).not.toMatch(/sans objet/i);
      expect(src, nom).not.toMatch(/\b(élément|document|réunion|étape|valeur|projet|version|décision)\(s\)/i); // jamais « (s) » dans un texte neuf
      expect(src, nom).not.toMatch(/dérogation/i);
      expect(src, nom).not.toContain('Expression_Besoin');
    }
  });
  it('la décision enregistrée est écrite en mots : nom, date, version', () => {
    expect(recordWords({ decision: 'not_applicable', version: '1.0.0', decidedBy: 'Marie', decidedAt: '2026-11-11T08:00:00.000Z' })).toBe('Non applicable : projet géré sous la version 1.0.0 — validé par Marie le 11/11/2026');
    expect(recordWords({ decision: 'complete', version: '1.0.0', decidedBy: 'Marie', decidedAt: '2026-11-11T08:00:00.000Z' })).toBe('À compléter — décidé par Marie le 11/11/2026');
  });
  it('`resolutionsOf` ne garde que les éléments de la liste du plan', () => {
    const items = [{ key: 'phase:etude', kind: 'phase', label: 'Étude', phaseLabel: null, text: '', decision: null }] as never;
    expect(resolutionsOf({ 'phase:etude': 'complete', 'document:fantome': 'not_applicable' } as never, items)).toEqual({ 'phase:etude': 'complete' });
  });
  it('la boîte garde son bouton bloqué tant que le plan porte une ligne bloquante, et envoie les choix', () => {
    expect(panelSource).toMatch(/disabled=\{busy \|\| !p \|\| p\.blocking\.length > 0/);
    expect(panelSource).toMatch(/resolutions: resolutionsOf\(choices, p\.leftBehind\)/);
    expect(panelSource).toContain('Repasser en « À compléter »');
    expect(panelSource).toContain('Comparer avec un autre projet…');
  });
  it('les deux écrans ne recalculent plus les attendus sans la vue du noyau', () => {
    expect(documentsSource).not.toMatch(/deliverableStatuses\(model, ctx\.items\)\.filter/);
    expect(meetingsSource).not.toMatch(/meetingStatuses\(model, ctx\.items\)\.filter/);
    expect(documentsSource).toContain("call('phases.overview'");
    expect(meetingsSource).toContain("call('phases.overview'");
  });
});
