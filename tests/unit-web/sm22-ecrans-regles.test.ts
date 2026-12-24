/**
 * SM-22 — écrans des règles de la méthode (critères (1), (3), (6) du plan ; ARB-I-07, ARB-I-23, §3.6 : « règle de la méthode », jamais
 * « règle » seul). Seul essai du lot qui monte un écran : `RulesEditor` et `RuleSentence` sont appelés comme des fonctions, crochets
 * React tenus par l'essai (harnais de `sm20-ecrans-reunions`), aucun appel au noyau. Clavier et petit écran : e2e `sm22-regles`.
 */
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import source from '../../src/renderer/features/studio/RulesEditor.tsx?raw';
import editeurSource from '../../src/renderer/features/studio/DraftEditor.tsx?raw';
import sourcePhrase from '../../src/renderer/features/studio/RuleSentence.tsx?raw';
import { atelier } from '../helpers/sm22-atelier';

/** Comparaisons proposées pour toute question (G-studio-7). */
const RENSEIGNE = ['est renseigné', 'n’est pas renseigné'];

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
const { RulesEditor, ProjectFieldsRules } = await import('../../src/renderer/features/studio/RulesEditor');
const { FieldsEditor } = await import('../../src/renderer/features/studio/FieldsEditor');
const { SETTINGS_GROUPS } = await import('../../src/renderer/features/studio/settings-groups');
const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { RuleSentence } = await import('../../src/renderer/features/studio/RuleSentence');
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
const rendre = <P>(composant: (p: P) => unknown, props: P): El => {
  fake.i = 0;
  fake.on = true;
  try {
    return composant(props) as El;
  } finally {
    fake.on = false;
  }
};
const champ = (tree: El, type: string, label: string) => findAll(tree, (e) => e.type === type && String(e.props['aria-label']) === label)[0];
const boutons = (tree: El, label: string) => findAll(tree, (e) => e.type === Button && texte(e.props.children) === label);
const change = (el: El | undefined, value: unknown) => (el!.props.onChange as (e: unknown) => void)({ target: { value } });

type Props = Parameters<typeof RuleSentence>[0];
const DEF = atelier();
const regle = (def: MethodDefinition, id: string) => def.conditionalRules!.find((r) => r.id === id)!;
const phrase = (over: Partial<Props> = {}, id = 'regle_dp', def: MethodDefinition = DEF) =>
  rendre(RuleSentence, { def, rule: regle(def, id), onChange: () => undefined, onDuplicate: () => undefined, onRemove: () => undefined, ...over } as Props);
const editeur = (def: MethodDefinition = DEF, onChange: (d: MethodDefinition) => void = () => undefined) => rendre(RulesEditor, { def, onChange });
const nom = 'de la règle de la méthode « Données personnelles »';
const lister = (el: El | undefined) => findAll(el, (e) => e.type === 'option').map((o) => texte(o.props.children));
const regleSeule = (t: string) => /(?<![A-Za-zé])[rR]ègles?(?! de la méthode)(?![a-zé])/.test(t);

beforeEach(() => fake.unmount());

describe('SM-22 (1) — la liste : les 3 règles de l’Atelier, une phrase chacune', () => {
  it('un titre, trois règles, les boutons pour en ajouter ; aucune clé technique', () => {
    const arbre = editeur();
    const t = texte(arbre);
    expect(t).toContain('Règles de la méthode');
    expect(findAll(arbre, (e) => e.type === RuleSentence)).toHaveLength(3);
    expect(findAll(arbre, (e) => e.type === Button && texte(e.props.children) === 'Ajouter une règle de la méthode')).toHaveLength(1);
    expect(findAll(arbre, (e) => e.type === 'select' && String(e.props['aria-label']) === 'Choisir un modèle de règle de la méthode')).toHaveLength(1);
    for (const clef of ['regle_', 'donnees_perso', 'doc_', 'at_least', 'conditionalRules', '(s)']) expect(t, clef).not.toContain(clef);
  });
  it('sans règle : une phrase', () => {
    expect(texte(editeur({ ...DEF, conditionalRules: [] }))).toMatch(/Aucune règle de la méthode/);
  });
  it('ajouter une règle de la méthode : elle est vide et enregistrable, à compléter', () => {
    const recu: MethodDefinition[] = [];
    const arbre = editeur(DEF, (d) => recu.push(d));
    (findAll(arbre, (e) => e.type === Button && texte(e.props.children) === 'Ajouter une règle de la méthode')[0]!.props.onClick as () => void)();
    expect(recu.at(-1)!.conditionalRules).toHaveLength(4);
    expect(recu.at(-1)!.conditionalRules!.at(-1)!.then).toEqual([]);
  });
  it('choisir un modèle : la règle est remplie avec les questions de la méthode', () => {
    const recu: MethodDefinition[] = [];
    const arbre = editeur(DEF, (d) => recu.push(d));
    const choix = findAll(arbre, (e) => e.type === 'select' && String(e.props['aria-label']) === 'Choisir un modèle de règle de la méthode')[0]!;
    expect(lister(choix)).toEqual(['Choisir un modèle…', 'Criticité', 'Type de projet', 'Budget', 'Fournisseur', 'Données personnelles', 'Décision d’un point']);
    (choix.props.onChange as (e: unknown) => void)({ target: { value: 'criticite' } });
    expect((recu.at(-1)!.conditionalRules!.at(-1)!.when as Souple).op).toBe('at_least');
  });
  it('dupliquer et retirer passent par la phrase', () => {
    const recu: MethodDefinition[] = [];
    const arbre = editeur(DEF, (d) => recu.push(d));
    const [premiere] = findAll(arbre, (e) => e.type === RuleSentence);
    (premiere!.props.onDuplicate as () => void)();
    expect(recu.at(-1)!.conditionalRules).toHaveLength(4);
    (premiere!.props.onRemove as () => void)();
    expect(recu.at(-1)!.conditionalRules!.map((r) => r.id)).toEqual(['regle_crit', 'regle_fourn']);
  });
  it('« obligatoire » l’emporte entre deux règles contraires, et l’écran le dit', () => {
    const def: Souple = structuredClone(DEF);
    def.conditionalRules.push({ id: 'regle_x', label: 'Allègement', when: { op: 'eq', field: 'fournisseur', value: 'oui' }, then: [{ do: 'make_optional', target: { kind: 'deliverable', id: 'doc_dp' } }] });
    const t = texte(editeur(def));
    expect(t).toContain('Les règles de la méthode « Données personnelles » et « Allègement » se contredisent pour « Analyse des données personnelles » : « obligatoire » l’emporte.');
    expect(texte(editeur())).not.toContain('se contredisent');
  });
  it('aucun « règle » seul à l’écran', () => {
    expect(regleSeule(texte(editeur()))).toBe(false);
    expect(regleSeule(texte(editeur({ ...DEF, conditionalRules: [] })))).toBe(false);
    expect(regleSeule(source.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => /['`>]/.test(l) && !/^\s*(import|\/\/)/.test(l)).join('\n').replace(/règles? de la méthode/gi, ''))).toBe(false);
  });
});

describe('SM-22 (1) — une règle de la méthode en phrase : SI … ALORS …, sans syntaxe', () => {
  it('la phrase de l’Atelier, puis « En clair »', () => {
    const t = texte(phrase());
    expect(t).toContain('Si');
    expect(t).toContain('alors');
    expect(t).toContain('En clair : Si « Le projet contient des données personnelles » est « Oui », alors « Analyse des données personnelles » devient obligatoire.');
    for (const clef of ['donnees_perso', 'doc_dp', 'regle_dp', 'require', '(s)', 'eq']) expect(t, clef).not.toContain(clef);
  });
  it('les listes : la question parmi les questions et les points, la comparaison, la valeur ; « au moins » sur une liste', () => {
    const arbre = phrase({}, 'regle_crit');
    const question = champ(arbre, 'select', `Question de la condition 1 de la règle de la méthode « Criticité élevée »`);
    expect(lister(question)).toEqual(expect.arrayContaining(['Criticité du projet', 'Fournisseur externe', 'Décision : Validation de l’étude']));
    expect(lister(champ(arbre, 'select', `Comparaison de la condition 1 de la règle de la méthode « Criticité élevée »`))).toEqual(['est', 'au moins', ...RENSEIGNE]);
    expect(lister(champ(arbre, 'select', `Valeur de la condition 1 de la règle de la méthode « Criticité élevée »`))).toEqual(['Standard', 'Élevée', 'Critique']);
  });
  it('changer la valeur, l’effet, l’élément visé : un seul changement à la fois, la règle reste valide', () => {
    const recu: MethodDefinition[] = [];
    const arbre = phrase({ onChange: (d) => recu.push(d) });
    change(champ(arbre, 'select', `Valeur de la condition 1 ${nom}`), 'non');
    expect((regle(recu.at(-1)!, 'regle_dp').when as Souple).value).toBe('non');
    change(champ(arbre, 'select', `Effet 1 ${nom}`), 'make_optional');
    expect(regle(recu.at(-1)!, 'regle_dp').then[0]!.do).toBe('make_optional');
    expect(lister(champ(arbre, 'select', `Effet 1 ${nom}`))).toEqual(['devient obligatoire', 'devient facultatif', 'est ajouté', 'est retiré']);
    change(champ(arbre, 'select', `Élément visé par l’effet 1 ${nom}`), 'deliverable:doc_planning');
    expect(regle(recu.at(-1)!, 'regle_dp').then[0]!.target).toEqual({ kind: 'deliverable', id: 'doc_planning' });
  });
  it('« Ajouter une condition » : ET apparaît ; on peut le changer en OU', () => {
    const recu: MethodDefinition[] = [];
    const arbre = phrase({ onChange: (d) => recu.push(d) });
    expect(champ(arbre, 'select', `Lier les conditions ${nom}`)).toBeUndefined(); // ET et OU apparaissent progressivement
    (boutons(arbre, 'Ajouter une condition')[0]!.props.onClick as () => void)();
    expect((regle(recu.at(-1)!, 'regle_dp').when as Souple).op).toBe('all');
    expect((regle(recu.at(-1)!, 'regle_dp').when as Souple).conditions).toHaveLength(2);
    const deux = phrase({ onChange: (d) => recu.push(d) }, 'regle_dp', recu.at(-1)!);
    expect(lister(champ(deux, 'select', `Lier les conditions ${nom}`))).toEqual(['et', 'ou']);
    change(champ(deux, 'select', `Lier les conditions ${nom}`), 'any');
    expect((regle(recu.at(-1)!, 'regle_dp').when as Souple).op).toBe('any');
  });
  it('une case à cocher se compare à Oui ou Non, et « est renseigné » ne demande aucune valeur (G-studio-6 et 7)', () => {
    const def: Souple = structuredClone(DEF);
    def.projectFields.push({ key: 'urgent', label: 'Urgent', type: 'boolean' });
    def.conditionalRules[0].when = { op: 'eq', field: 'urgent', value: true };
    const recu: MethodDefinition[] = [];
    const arbre = phrase({ onChange: (d) => recu.push(d) }, 'regle_dp', def);
    const valeur = champ(arbre, 'select', `Valeur de la condition 1 ${nom}`);
    expect(valeur!.props.value).toBe('true');
    expect(lister(valeur)).toEqual(['Oui', 'Non']);
    change(valeur, 'false');
    expect(regle(recu.at(-1)!, 'regle_dp').when).toEqual({ op: 'eq', field: 'urgent', value: false });
    change(champ(arbre, 'select', `Comparaison de la condition 1 ${nom}`), 'not_filled');
    expect(regle(recu.at(-1)!, 'regle_dp').when).toEqual({ op: 'not', condition: { op: 'filled', field: 'urgent' } });
    fake.unmount();
    const apres = phrase({}, 'regle_dp', recu.at(-1)!);
    expect(champ(apres, 'select', `Valeur de la condition 1 ${nom}`)).toBeUndefined();
    expect(champ(apres, 'input', `Valeur de la condition 1 ${nom}`)).toBeUndefined();
    expect(texte(apres)).toContain('« Urgent » n’est pas renseigné');
  });
  it('une condition sur le titre se lit « Titre » dans la liste, jamais la première question', () => {
    const def: Souple = structuredClone(DEF);
    def.conditionalRules[0].when = { op: 'filled', field: 'title' };
    const question = champ(phrase({}, 'regle_dp', def), 'select', `Question de la condition 1 ${nom}`);
    expect(question!.props.value).toBe('q:title');
    expect(lister(question)[0]).toBe('Titre');
  });
  it('une décision de point : les quatre états en toutes lettres', () => {
    const def: Souple = structuredClone(DEF);
    def.conditionalRules[0].when = { op: 'point', point: 'sortie_etude', is: 'refused' };
    const arbre = phrase({}, 'regle_dp', def);
    expect(lister(champ(arbre, 'select', `Décision de la condition 1 ${nom}`))).toEqual(['est accordé', 'est refusé', 'est passé par exception', 'n’est pas encore décidé']);
    expect(texte(arbre)).toContain('« Validation de l’étude » est refusé');
  });
});

describe('SM-22 (3) — un point lu par une condition n’est jamais visé', () => {
  const lu: Souple = (() => {
    const d: Souple = structuredClone(DEF);
    d.conditionalRules[0].when = { op: 'point', point: 'pt_revue', is: 'refused' };
    return d;
  })();
  it('la liste des éléments visés ne propose pas un point lu, ni une sortie d’étape ; elle propose un point libre', () => {
    const arbre = phrase({}, 'regle_crit', lu);
    const options = lister(champ(arbre, 'select', `Élément visé par l’effet 1 de la règle de la méthode « Criticité élevée »`));
    expect(options).not.toContain('Revue intermédiaire');
    expect(options).toContain('Point de suivi');
    expect(options).not.toContain('Validation de l’étude');
    expect(options).toEqual(expect.arrayContaining(['Analyse des données personnelles', 'Réunion de bilan']));
  });
  it('un fichier qui porte déjà ce défaut : le refus est dit à l’écran, avec sa phrase, et rien n’est enregistré', () => {
    const recu: MethodDefinition[] = [];
    const arbre = phrase({ onChange: (d) => recu.push(d) }, 'regle_crit', lu);
    change(champ(arbre, 'select', `Élément visé par l’effet 1 de la règle de la méthode « Criticité élevée »`), 'point:pt_revue');
    expect(recu).toHaveLength(0);
    const apres = phrase({ onChange: (d) => recu.push(d) }, 'regle_crit', lu); // la phrase d’erreur reste dans l’état de l’écran
    expect(texte(apres)).toContain('Ce point est déjà lu par une règle de la méthode : il ne peut pas être ajouté ou retiré par une autre.');
  });
  it('une règle impossible à évaluer : le problème est écrit sous la phrase', () => {
    const casse: Souple = structuredClone(DEF);
    casse.conditionalRules[0].when = { op: 'eq', field: 'disparue', value: 1 };
    expect(texte(phrase({}, 'regle_dp', casse))).toContain('La question « disparue » n’existe plus dans la méthode.');
  });
  it('aucun « règle » seul à l’écran de la phrase', () => {
    expect(regleSeule(texte(phrase()))).toBe(false);
    expect(regleSeule(sourcePhrase.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => /['`>]/.test(l) && !/^\s*(import|\/\/)/.test(l)).join('\n').replace(/règles? de la méthode/gi, ''))).toBe(false);
  });
});

describe('SM-22 (8) — retirer une question lue par une règle de la méthode : refusé à l’écran (§40)', () => {
  // STU-03 (audit du 21/12/2026) : `ProjectFieldsRules` ne rend plus le refus lui-même ; il le passe à ses enfants
  // (`children(onRemoveField, refusal)`) et `FieldsEditor` l'affiche sous la ligne du champ (`role="alert"`, `data-field-refusal`).
  type Refus = { key: string; text: string; onGo?: () => void } | null;
  const monte = (def: MethodDefinition, onChange: (d: MethodDefinition) => void, onGoToRule?: (path: string) => void) => {
    let retirer: (key: string) => void = () => undefined;
    let refus: Refus = null;
    const arbre = rendre(ProjectFieldsRules, {
      def,
      onChange,
      ...(onGoToRule ? { onGoToRule } : {}),
      children: (onRemove: (key: string) => void, r: Refus) => {
        retirer = onRemove;
        refus = r;
        return null;
      },
    } as never);
    return { arbre, refus: refus as Refus, retirer: (key: string) => retirer(key) };
  };
  /** Ce que la personne lit : la liste des champs du projet rendue avec le refus reçu (rendu réel, sans les crochets de l'essai). */
  const listeAvec = (def: MethodDefinition, refusal: Refus) =>
    renderToStaticMarkup(createElement(FieldsEditor, { fields: def.projectFields, idBase: ['projectFields'], types: [], scopeLabel: 'fiche projet', onChange: () => undefined, refusal }));
  it('une question lue : le refus nomme la règle de la méthode, rien n’est retiré, la phrase reste affichée', () => {
    const recu: MethodDefinition[] = [];
    const { retirer } = monte(DEF, (d) => recu.push(d));
    retirer('donnees_perso');
    expect(recu).toHaveLength(0);
    const { refus } = monte(DEF, (d) => recu.push(d));
    expect(refus).not.toBeNull();
    expect(refus!.key).toBe('donnees_perso');
    expect(refus!.text).toBe('Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord.');
    const html = listeAvec(DEF, refus);
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    // Sous la ligne du bon champ : dans sa carte, et dans aucune autre.
    const cartes = html.split('<fieldset').slice(1);
    const index = DEF.projectFields.findIndex((f) => f.key === 'donnees_perso');
    cartes.forEach((carte, i) => expect(carte.includes('data-field-refusal'), `carte ${i}`).toBe(i === index));
    const lu = html.replace(/<[^>]+>/g, ' ');
    expect(lu).toContain('Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord.');
    expect(regleSeule(lu.replace(/\s+/g, ' '))).toBe(false);
  });
  it('le refus mène à la règle en cause quand l’éditeur le permet', () => {
    const chemins: string[] = [];
    const { retirer } = monte(DEF, () => undefined, (p) => chemins.push(p));
    retirer('donnees_perso');
    const { refus } = monte(DEF, () => undefined, (p) => chemins.push(p));
    refus!.onGo!();
    expect(chemins).toHaveLength(1);
    expect(chemins[0]).toMatch(/^conditionalRules\[\d+\]$/);
    const lu = listeAvec(DEF, refus).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(lu).toContain('Aller à la règle de la méthode');
    expect(regleSeule(lu)).toBe(false);
  });
  it('une question que rien ne lit : retirée, la définition suit', () => {
    const recu: MethodDefinition[] = [];
    const { retirer } = monte(DEF, (d) => recu.push(d));
    retirer('objectifs');
    expect(recu.at(-1)!.projectFields.some((f) => f.key === 'objectifs')).toBe(false);
    expect(recu.at(-1)!.projectFields).toHaveLength(DEF.projectFields.length - 1);
  });
  it('les règles de la méthode ont leur onglet (SM-29, Demande D2) : plus montées sous les champs du projet', () => {
    const { arbre } = monte(DEF, () => undefined);
    expect(findAll(arbre, (e) => e.type === RulesEditor)).toHaveLength(0);
    // ERG-01 : les parties sont rangées en familles dans `settings-groups.ts` (même nom qu'avant).
    expect(SETTINGS_GROUPS.flatMap((g) => g.tabs)).toContainEqual({ key: 'rules', label: 'Règles de la méthode' });
    expect(editeurSource).toMatch(/tab === 'rules' &&[\s\S]*<RulesEditor def=\{def\} onChange=/);
  });
});
