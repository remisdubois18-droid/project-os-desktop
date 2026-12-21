/**
 * Mandat D-288, tranche studio-suites (Demandes D1 à D3 de s05 ; UC-07, UC-11, UC-12) — écrans du Studio appelés comme des fonctions,
 * crochets React tenus par l'essai (harnais de `sm22-ecrans-regles`), aucun appel au noyau. Le geste complet : e2e
 * `mandat-s05-methode-adaptable`.
 *
 * D1 : `RuleSentence` propose les comparaisons par type (liste inchangée), un champ nombre (ou date), et dit sous la règle qu'une réponse
 * vide rend la comparaison fausse. D2 : `StepMeetings` montre, à côté de l'alerte (hors du `role="alert"`), « Ajouter le type
 * « Réunion » », qui ajoute le type puis la réunion. D3 : `TypesEditor` affiche le pluriel proposé d'un type neuf.
 */
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';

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
const { RuleSentence } = await import('../../src/renderer/features/studio/RuleSentence');
const { StepMeetings } = await import('../../src/renderer/features/studio/StepMeetings');
const { TypesEditor } = await import('../../src/renderer/features/studio/TypesEditor');
const { Button } = await import('../../src/renderer/components/ui');

type Souple = any;
type El = { type: unknown; props: Record<string, any> };
const findAll = (node: unknown, keep: (e: El) => boolean, out: El[] = []): El[] => {
  if (Array.isArray(node)) for (const n of node) findAll(n, keep, out);
  else if (isValidElement(node)) {
    const el = node as unknown as El;
    if (keep(el)) out.push(el);
    for (const v of Object.values(el.props)) findAll(v, keep, out);
  }
  return out;
};
const texte = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(texte).join('');
  if (isValidElement(node)) return texte((node as unknown as El).props.children);
  return '';
};
const rendre = <P,>(composant: (p: P) => unknown, props: P): El => {
  fake.i = 0;
  fake.on = true;
  try {
    return composant(props) as El;
  } finally {
    fake.on = false;
  }
};
const champ = (tree: El, type: string, label: string) => findAll(tree, (e) => e.type === type && String(e.props['aria-label']) === label)[0];
const bouton = (tree: El, label: string) => findAll(tree, (e) => e.type === Button && texte(e.props.children) === label)[0];
const change = (el: El | undefined, value: unknown) => (el!.props.onChange as (e: unknown) => void)({ target: { value } });
const lister = (el: El | undefined) => findAll(el, (e) => e.type === 'option').map((o) => texte(o.props.children));

/** Méthode fictive « Aménagement de quartier » : « Montant estimé » (nombre), « Date de lancement » (date), « Secteur » (liste), « Commentaire » (texte). */
function quartier(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: 'user.amenagement_quartier', version: '1.1.0', name: 'Aménagement de quartier', formatVersion: 2 });
  d.projectFields = [
    ...d.projectFields,
    { key: 'montant', label: 'Montant estimé', type: 'number' },
    { key: 'lancement', label: 'Date de lancement', type: 'date' },
    { key: 'secteur', label: 'Secteur', type: 'enum', options: [{ key: 'nord', label: 'Nord' }, { key: 'sud', label: 'Sud' }] },
    { key: 'commentaire', label: 'Commentaire', type: 'text' },
  ];
  d.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: d.phases[0].key, typeKey: 'document', obligation: 'required' }];
  d.conditionalRules = [{ id: 'regle_petit', label: 'Petit montant', when: { op: 'lt', field: 'montant', value: 40000 }, then: [{ do: 'exclude', target: { kind: 'deliverable', id: 'doc_delib' } }] }];
  return d as MethodDefinition;
}
const DEF = quartier();
const de = 'de la règle de la méthode « Petit montant »';
type RuleProps = Parameters<typeof RuleSentence>[0];
const phrase = (def: MethodDefinition = DEF, over: Partial<RuleProps> = {}) =>
  rendre(RuleSentence, { def, rule: def.conditionalRules![0]!, canEdit: true, onChange: () => undefined, onDuplicate: () => undefined, onRemove: () => undefined, ...over } as RuleProps);
const avecQuand = (when: Souple): MethodDefinition => ({ ...structuredClone(DEF), conditionalRules: [{ ...structuredClone(DEF.conditionalRules![0]!), when }] }) as MethodDefinition;

beforeEach(() => fake.unmount());

describe('D1 — « Montant estimé » est inférieur à « 40 000 », à l’écran', () => {
  it('la règle `lt` enregistrée se modifie (plus « avancée ») : question, comparaison, champ nombre ; la phrase et la note', () => {
    const arbre = phrase();
    const t = texte(arbre);
    expect(t).not.toContain('Cette condition est avancée');
    expect(champ(arbre, 'select', `Question de la condition 1 ${de}`)!.props.value).toBe('q:montant');
    const comparaison = champ(arbre, 'select', `Comparaison de la condition 1 ${de}`);
    expect(comparaison!.props.value).toBe('lt');
    expect(lister(comparaison)).toEqual(['est', 'est inférieur à', 'est inférieur ou égal à', 'est supérieur à', 'est supérieur ou égal à']);
    const valeur = champ(arbre, 'input', `Valeur de la condition 1 ${de}`);
    expect(valeur!.props).toMatchObject({ inputMode: 'decimal', value: '40000' });
    expect(t).toContain('En clair : Si « Montant estimé » est inférieur à « 40 000 », alors « Délibération budgétaire » est retiré.');
    expect(t).toContain('Sans réponse à « Montant estimé », la comparaison « est inférieur à » est fausse.');
  });
  it('choisir « est supérieur ou égal à », saisir « 40 000 » : la règle enregistre `gte` et le nombre 40000', () => {
    const recu: MethodDefinition[] = [];
    const arbre = phrase(DEF, { onChange: (d) => recu.push(d) });
    change(champ(arbre, 'select', `Comparaison de la condition 1 ${de}`), 'gte');
    const gte = recu.at(-1)!;
    expect(gte.conditionalRules![0]!.when).toEqual({ op: 'gte', field: 'montant', value: 40000 });
    // La règle relue (comparaison « est supérieur ou égal à ») : « 40 000 » saisi garde `gte` et écrit le nombre.
    fake.unmount();
    const relue = phrase(gte, { onChange: (d) => recu.push(d) });
    change(champ(relue, 'input', `Valeur de la condition 1 ${de}`), '40 000');
    expect(recu.at(-1)!.conditionalRules![0]!.when).toEqual({ op: 'gte', field: 'montant', value: 40000 });
    change(champ(relue, 'input', `Valeur de la condition 1 ${de}`), '12,5');
    expect(recu.at(-1)!.conditionalRules![0]!.when).toEqual({ op: 'gte', field: 'montant', value: 12.5 });
    // Une comparaison inconnue n'est jamais écrite.
    const avant = recu.length;
    change(champ(relue, 'select', `Comparaison de la condition 1 ${de}`), 'neq');
    expect(recu).toHaveLength(avant);
  });
  it('relance 1, C1 — « 4 0000 » : la phrase de refus du noyau est dite à côté du champ ; « 40 000 € » : rien', () => {
    const refus = (valeur: number | string) => findAll(phrase(avecQuand({ op: 'lt', field: 'montant', value: valeur })), (e) => e.props['data-number-refusal'] !== undefined);
    expect(texte(refus('4 0000')[0])).toContain('« 4 0000 » n’est pas un nombre reconnu.');
    expect(refus(40000)).toHaveLength(0);
    expect(refus('')).toHaveLength(0);
  });
  it('taper « 0,05 » touche par touche : le champ garde « 0,0 » pendant la frappe, la règle enregistre 0.05', () => {
    let def = DEF;
    const onChange = (d: MethodDefinition) => {
      def = d;
    };
    for (const frappe of ['0', '0,', '0,0', '0,05']) {
      const arbre = phrase(def, { onChange });
      change(champ(arbre, 'input', `Valeur de la condition 1 ${de}`), frappe);
      expect(champ(phrase(def, { onChange }), 'input', `Valeur de la condition 1 ${de}`)!.props.value, frappe).toBe(frappe);
    }
    expect(def.conditionalRules![0]!.when).toEqual({ op: 'lt', field: 'montant', value: 0.05 });
    // Hors du champ : la valeur enregistrée s'affiche (« 0,05 »).
    (champ(phrase(def, { onChange }), 'input', `Valeur de la condition 1 ${de}`)!.props.onBlur as () => void)();
    expect(champ(phrase(def, { onChange }), 'input', `Valeur de la condition 1 ${de}`)!.props.value).toBe('0,05');
  });
  it('une question à liste : « est » et « au moins », inchangé ; texte : « est » seul, champ texte', () => {
    const liste = phrase(avecQuand({ op: 'eq', field: 'secteur', value: 'nord' }));
    expect(lister(champ(liste, 'select', `Comparaison de la condition 1 ${de}`))).toEqual(['est', 'au moins']);
    expect(lister(champ(liste, 'select', `Valeur de la condition 1 ${de}`))).toEqual(['Nord', 'Sud']);
    const libre = phrase(avecQuand({ op: 'eq', field: 'commentaire', value: 'urgent' }));
    expect(lister(champ(libre, 'select', `Comparaison de la condition 1 ${de}`))).toEqual(['est']);
    expect(champ(libre, 'input', `Valeur de la condition 1 ${de}`)!.props.inputMode).toBeUndefined();
    expect(texte(libre)).not.toContain('Sans réponse');
  });
  it('une question date : champ date, « est avant le »…, date dite JJ/MM/AAAA', () => {
    const arbre = phrase(avecQuand({ op: 'lt', field: 'lancement', value: '2027-03-01' }));
    expect(lister(champ(arbre, 'select', `Comparaison de la condition 1 ${de}`))).toEqual(['est', 'est avant le', 'est au plus tard le', 'est après le', 'est au plus tôt le']);
    expect(champ(arbre, 'input', `Valeur de la condition 1 ${de}`)!.props).toMatchObject({ type: 'date', value: '2027-03-01' });
    expect(texte(arbre)).toContain('Si « Date de lancement » est avant le « 01/03/2027 »');
  });
  it('la question a changé de type (nombre → texte) : la comparaison reste affichée, une phrase non bloquante sous la règle', () => {
    const def: Souple = structuredClone(DEF);
    def.projectFields.find((f: Souple) => f.key === 'montant').type = 'text';
    const arbre = phrase(def);
    const comparaison = champ(arbre, 'select', `Comparaison de la condition 1 ${de}`);
    expect(comparaison!.props.value).toBe('lt');
    expect(lister(comparaison)).toEqual(['est', 'est inférieur à']);
    expect(texte(arbre)).toContain('« Montant estimé » n’est ni un nombre ni une date : « est inférieur à » ne s’applique pas.');
  });
  it('lecture seule : la phrase et la note, aucune liste', () => {
    const arbre = phrase(DEF, { canEdit: false });
    expect(findAll(arbre, (e) => e.type === 'select')).toHaveLength(0);
    expect(texte(arbre)).toContain('Sans réponse à « Montant estimé »');
  });
});

describe('D2 — « Ajouter le type « Réunion » » à côté de l’alerte', () => {
  const sansReunion = (): MethodDefinition => {
    const d: Souple = structuredClone(DEF);
    const parties = new Set(d.objectTypes.filter((t: Souple) => t.traits.includes('meeting')).map((t: Souple) => t.key));
    d.objectTypes = d.objectTypes.filter((t: Souple) => !parties.has(t.key));
    d.views = d.views.filter((v: Souple) => !(v.typeKeys ?? []).some((k: string) => parties.has(k)));
    return d as MethodDefinition;
  };
  const etape = (def: MethodDefinition) => def.phases[0]!.key;
  type MeetProps = Parameters<typeof StepMeetings>[0];
  const monte = (def: MethodDefinition, onChange: (d: MethodDefinition) => void = () => undefined, canEdit = true) =>
    rendre(StepMeetings, { def, stepKey: etape(def), canEdit, onChange, withAttendanceOption: false } as MeetProps);
  const ALERTE = 'Ajoutez d’abord une sorte d’élément « réunion » pour porter les réunions attendues.';
  const BOUTON = 'Ajouter le type « Réunion »';

  it('le refus reste dit ; le bouton est hors de l’alerte ; un clic ajoute le type puis la réunion, et le dit', () => {
    const recu: MethodDefinition[] = [];
    const def = sansReunion();
    let arbre = monte(def, (d) => recu.push(d));
    expect(bouton(arbre, BOUTON)).toBeUndefined();
    (bouton(arbre, 'Ajouter une réunion')!.props.onClick as () => void)();
    expect(recu).toHaveLength(0);
    arbre = monte(def, (d) => recu.push(d));
    const alerte = findAll(arbre, (e) => e.props.role === 'alert')[0]!;
    expect(texte(alerte)).toBe(ALERTE);
    expect(findAll(alerte, (e) => e.type === Button)).toHaveLength(0);
    (bouton(arbre, BOUTON)!.props.onClick as () => void)();
    expect(recu).toHaveLength(1);
    const apres = recu[0]!;
    const reunions = apres.objectTypes.filter((t) => t.traits.includes('meeting'));
    expect(reunions.map((t) => [t.label, t.pluralLabel])).toEqual([['Réunion', 'Réunions']]);
    expect(apres.expectedMeetings!.filter((m) => m.phase === etape(def))).toHaveLength(1);
    arbre = monte(apres, (d) => recu.push(d));
    expect(findAll(arbre, (e) => e.props.role === 'alert')).toHaveLength(0);
    expect(texte(findAll(arbre, (e) => e.props.role === 'status')[0])).toBe('Type « Réunion » ajouté au brouillon (usage « Réunion »).');
    expect(bouton(arbre, BOUTON)).toBeUndefined();
  });
  it('un type nommé « Réunion » sans l’usage : aucun bouton, la phrase dit de cocher l’usage', () => {
    const def: Souple = sansReunion();
    def.objectTypes.push({ key: 'reunion', label: 'Réunion', pluralLabel: 'Réunions', refPrefix: 'REU', traits: [], fields: [] });
    let arbre = monte(def);
    (bouton(arbre, 'Ajouter une réunion')!.props.onClick as () => void)();
    arbre = monte(def);
    expect(bouton(arbre, BOUTON)).toBeUndefined();
    expect(texte(arbre)).toContain('Le type d’élément « Réunion » existe déjà : cochez son usage « Réunion » dans « Types d’éléments ».');
  });
  it('un autre refus (limite des réunions atteinte) : aucun bouton, même sans sorte « réunion »', () => {
    const plein: Souple = sansReunion();
    plein.expectedMeetings = Array.from({ length: 200 }, (_, k) => ({ id: `reu_${k}`, label: `Réunion ${k}`, phase: etape(plein), obligation: 'optional' }));
    let arbre = monte(plein);
    (bouton(arbre, 'Ajouter une réunion')!.props.onClick as () => void)();
    arbre = monte(plein);
    expect(texte(findAll(arbre, (e) => e.props.role === 'alert')[0])).toContain('réunions attendues au plus');
    expect(bouton(arbre, BOUTON)).toBeUndefined();
  });
  it('lecture seule : aucun bouton', () => {
    const arbre = monte(sansReunion(), () => undefined, false);
    expect(findAll(arbre, (e) => e.type === Button)).toHaveLength(0);
  });
});

describe('D3 — le pluriel proposé, affiché et modifiable', () => {
  it('« Nouveau type d’élément » « Contribution » → « Ajouter le type » : le champ « Libellé au pluriel » affiche « Contributions »', () => {
    const recu: MethodDefinition[] = [];
    const props = { def: DEF, onChange: (d: MethodDefinition) => recu.push(d), selected: 0, onSelect: () => undefined };
    let arbre = rendre(TypesEditor, props);
    change(findAll(arbre, (e) => e.type === 'input' && e.props.id === 'studio-new-type')[0], 'Contribution');
    arbre = rendre(TypesEditor, props);
    (findAll(arbre, (e) => e.type === 'form')[0]!.props.onSubmit as (e: unknown) => void)({ preventDefault: () => undefined });
    const apres = recu.at(-1)!;
    const type = apres.objectTypes.at(-1)!;
    expect([type.label, type.pluralLabel]).toEqual(['Contribution', 'Contributions']);
    // Le panneau du type neuf : le champ affiche le pluriel proposé, et se corrige.
    fake.unmount();
    const liste = rendre(TypesEditor, { ...props, def: apres, selected: apres.objectTypes.length - 1 });
    const panneau = findAll(liste, (e) => typeof e.type === 'function' && e.props.ti === apres.objectTypes.length - 1)[0]!;
    fake.unmount();
    // ERG-01 (audit du 21/12/2026) : la fiche du type a quatre volets ; le pluriel est dans « Identité et usages ».
    const detail = rendre(panneau.type as (p: unknown) => unknown, { ...panneau.props, section: 'identity' });
    const pluriel = findAll(detail, (e) => e.type === 'input' && String(e.props.id).endsWith('pluralLabel'))[0]!;
    expect(pluriel.props.value).toBe('Contributions');
    change(pluriel, 'Contributions publiques');
    expect(recu.at(-1)!.objectTypes.at(-1)!.pluralLabel).toBe('Contributions publiques');
    // Les autres types ne changent pas.
    expect(recu.at(-1)!.objectTypes.slice(0, -1)).toEqual(DEF.objectTypes);
  });
});
