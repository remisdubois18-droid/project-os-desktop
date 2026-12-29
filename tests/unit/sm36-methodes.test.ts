/**
 * SM-36 — Méthodes de référence 3 : « Agile à échéance fixe (inspirée d’AgilePM®) » et « Équipes d’équipes agiles
 * (inspirée de SAFe®) », neuves en 1.0.0. Contenu, marques, limite de SAFe, mots interdits, barre de vérification
 * (0 bloquant), format 2 lu sans perte. Fonctions pures, aucun écran.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { validateFinanceBlock } from '../../src/core/finance/config';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { validateRisksBlock } from '../../src/core/risks/config';
import { methodChecks, milestoneProblems } from '../../src/core/studio/milestone-editing';
import { simulateMethod } from '../../src/core/studio/simulation';
import { starterBlockIssues } from '../../src/core/studio/starter-items';

const KEYS = ['pret.agilepm', 'pret.safe'] as const;
const entryOf = (key: string) => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === '1.0.0');
const defOf = (key: string): MethodDefinition => {
  const e = entryOf(key);
  expect(e, `la méthode ${key}@1.0.0 est fournie par la bibliothèque`).toBeDefined();
  return e!.definition;
};
/** Toutes les chaînes d'une définition (valeurs seulement), pour les contrôles de mots. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) strings(v, out);
  return out;
}

const MARQUES: Record<(typeof KEYS)[number], { nom: RegExp; phrase: RegExp }> = {
  'pret.agilepm': {
    nom: /^Agile à échéance fixe \(inspirée d’AgilePM®\)$/,
    phrase: /^AgilePM® est une marque de l’Agile Business Consortium Ltd ; cette méthode n’est ni affiliée ni approuvée par lui ; aucun texte officiel n’est repris\. /,
  },
  'pret.safe': {
    nom: /^Équipes d’équipes agiles \(inspirée de SAFe®\)$/,
    phrase: /^SAFe® est une marque déposée de Scaled Agile, Inc\. ; cette méthode n’est ni affiliée ni approuvée par Scaled Agile, Inc\. ; aucun texte officiel n’est repris\. /,
  },
};

/** Empreintes des versions livrées (version figée : une retouche du contenu est une nouvelle version). */
const FROZEN36: Record<string, string> = {
  'pret.agilepm': 'f4ecca29127bf1328f19ff41ac62e7a1833e161da6789ded4f07df64bc4bce6b',
  'pret.safe': '9b214e1863a819eb8bf8bc64cd8e9fccd23d5cd1ff4cc61277db1098e6f889d3',
};

describe('SM-36 — empreintes épinglées', () => {
  for (const key of KEYS) {
    it(`${key}@1.0.0 garde son empreinte`, () => {
      expect(createHash('sha256').update(canonicalJson(defOf(key))).digest('hex')).toBe(FROZEN36[key]);
    });
  }
});

describe('SM-36 — présence, version et rang dans la bibliothèque', () => {
  it('les deux méthodes sont fournies en 1.0.0, 1.1.0 (D-265), 1.2.0 (D-271), 1.3.0 (D-294) 1.4.0 (suite de STU-08) puis 1.5.0 (D-811) et 1.6.0 (D-871), clés `pret.`, la 1.0.0 en premier, avec une phrase d’idée', () => {
    for (const key of KEYS) {
      const found = METHOD_LIBRARY.filter((e) => e.definition.key === key);
      expect(found.map((e) => e.definition.version), key).toEqual(['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0']); // la 1.1.0 est la vue « Registre des documents » (D-265), la 1.2.0 les mots du budget (D-271), la 1.3.0 le type « Réserve » (D-294)
      expect(found[0]!.idea.length, key).toBeGreaterThan(30);
    }
  });
});

describe('SM-36 critère (1) — 0 bloquant à la vérification', () => {
  for (const key of KEYS) {
    it(`${key} : validation, blocs de modules, « à vérifier », points de validation, simulation : aucun problème`, () => {
      const def = defOf(key);
      expect(validateMethodDefinition(def).issues).toEqual([]);
      expect(validateRisksBlock(def.modules?.risks, def)).toEqual([]);
      expect(validateFinanceBlock(def.modules?.finance, def)).toEqual([]);
      expect(validateMeetingsConfig(def.modules?.meetings).issues).toEqual([]);
      expect(starterBlockIssues(def)).toEqual([]);
      expect(methodChecks(def)).toEqual([]);
      expect(milestoneProblems(def)).toEqual([]);
      expect(simulateMethod(def).warnings).toBe(0);
    });
  }
});

describe('SM-36 — format 2 : il sert, donc il est employé, et il se lit sans perte', () => {
  for (const key of KEYS) {
    it(`${key} : points de validation, documents attendus, réunions attendues, criticité, une règle de la méthode`, () => {
      const def = defOf(key) as MethodDefinition & Record<string, unknown>;
      expect(def.formatVersion).toBe(2);
      const phases = def.phases as { points?: { level: string }[] }[];
      expect(phases.some((p) => (p.points ?? []).some((pt) => pt.level === 'required')), 'un point obligatoire').toBe(true);
      expect(phases.some((p) => (p.points ?? []).some((pt) => pt.level === 'info')), 'un point pour information').toBe(true);
      expect((def.deliverables as unknown[]).length).toBeGreaterThanOrEqual(5);
      expect((def.expectedMeetings as unknown[]).length).toBeGreaterThanOrEqual(2);
      expect(def.projectCriticality).toBeDefined();
      expect((def.conditionalRules as unknown[]).length).toBe(1);
    });
    it(`${key} : le lecteur de méthode rend le modèle sans erreur`, () => {
      const model = interpretMethod(defOf(key));
      expect(model.formatVersion).toBe(2);
      expect(model.deliverables.length).toBeGreaterThanOrEqual(5);
    });
  }
});

describe('SM-36 critère (3) — nom et phrase de marque', () => {
  for (const key of KEYS) {
    it(`${key} : nom « (inspirée d… ®) », phrase de marque en tête de description, marque ni ailleurs ni suggérant un lien`, () => {
      const def = defOf(key);
      const m = MARQUES[key];
      expect(def.name).toMatch(m.nom);
      expect(def.name.length).toBeLessThanOrEqual(105);
      expect(def.description).toMatch(m.phrase);
      expect(def.description).toContain('Valeurs d’exemple, modifiables dans Méthodes');
      const { name, description, ...rest } = def;
      expect(name.length + description.length).toBeGreaterThan(0);
      expect(JSON.stringify(rest), 'le nom de marque reste dans le nom et la description').not.toMatch(/AgilePM|SAFe|Scaled Agile|Agile Business Consortium/);
      expect(strings(def).join(' '), 'aucune formule de certification, de partenariat, de logo').not.toMatch(/certifi|partenaire|accrédit|\blogo\b|\bbadge\b|officiellement/i);
    });
  }
  it('aucune des deux ne cite le nom ni la marque de l’autre', () => {
    expect(defOf('pret.agilepm').description).not.toMatch(/SAFe|Scaled/);
    expect(defOf('pret.safe').description).not.toMatch(/AgilePM|Agile Business/);
  });
});

describe('SM-36 critère (5) — la limite de SAFe est écrite dans la description, donc visible', () => {
  it('niveau projet et équipes d’équipes seulement ; programme et portefeuille non fournis ; aucun numéro de lot ni clé technique', () => {
    const d = defOf('pret.safe').description;
    expect(d).toContain('Limite : cette méthode couvre le niveau projet et l’équipe d’équipes seulement.');
    expect(d).toMatch(/niveau programme/);
    expect(d).toMatch(/portefeuille/);
    expect(d).toMatch(/ne sont pas fournis/);
    expect(d).not.toMatch(/SM-\d|pret\.|lot /i);
  });
  it('AgilePM n’a pas de limite de niveau à écrire : elle ne parle ni de programme ni de portefeuille', () => {
    expect(defOf('pret.agilepm').description).not.toMatch(/programme|portefeuille/i);
  });
});

describe('SM-36 — éditions et licences non vérifiées : jamais écrites comme des faits à l’écran', () => {
  for (const key of KEYS) {
    it(`${key} : aucune année, édition ni version de référentiel dans les textes`, () => {
      const text = strings(defOf(key)).join(' | ');
      expect(text).not.toMatch(/2014|SAFe 6|6\.0|v2\b|\bédition\b|licence|CC BY|dernière version/i);
    });
  }
});

describe('SM-36 — règles d’écriture et de métier', () => {
  for (const key of KEYS) {
    it(`${key} : apostrophe ’, aucun « (s) », aucun « dérogation », aucun « Expression de besoin », aucune règle d’organisation, aucun « terminé »`, () => {
      const all = strings(defOf(key));
      const text = all.join(' | ');
      expect(all.filter((s) => s.includes("'")), 'apostrophe droite').toEqual([]);
      expect(text).not.toMatch(/\(s\)/);
      expect(text).not.toMatch(/dérogation|dérogatoire|déroger/i);
      expect(text).not.toMatch(/Expression[ _]de[ _]besoin|Expression_Besoin/i);
      expect(text).not.toMatch(/DSI/i);
      expect(text).not.toMatch(/\btermin(é|ée|és|ées)\b/i);
      expect(text).not.toMatch(/Méthode simple|Méthode par phases|Méthode vierge/);
    });
    it(`${key} : « Étape » et non « phase » ; aucune clé technique dans un libellé ; chaque libellé d’étape et de point existe`, () => {
      const def = defOf(key) as MethodDefinition & { phases: { key: string; label: string; description?: string; points?: { label: string }[] }[] };
      const visible = [
        ...def.phases.flatMap((p) => [p.label, p.description ?? '', ...(p.points ?? []).map((x) => x.label)]),
        ...def.objectTypes.flatMap((t) => [t.label, t.pluralLabel, ...t.fields.map((f) => f.label)]),
      ].join(' | ');
      expect(visible).not.toMatch(/\bphases?\b/i);
      expect(visible).not.toMatch(/[a-z]+_[a-z]+|pret\./);
      expect(def.phases.length).toBeGreaterThanOrEqual(3);
      for (const p of def.phases) expect(p.label.trim().length, p.key).toBeGreaterThan(2);
    });
  }
});

describe('SM-36 — socle commun à toutes les méthodes fournies (§3.2)', () => {
  for (const key of KEYS) {
    it(`${key} : actions, décisions, réunions, documents, risques, budget, charge, vues, rôles, éléments de départ`, () => {
      const def = defOf(key);
      const withTrait = (t: string) => def.objectTypes.find((x) => x.traits.includes(t as never));
      for (const t of ['action', 'decision', 'meeting', 'document', 'risk', 'cost']) expect(withTrait(t), t).toBeDefined();
      expect(def.projectFields.some((f) => f.key === 'enveloppe_budgetaire')).toBe(true);
      expect(def.views.some((v) => v.kind === 'kanban')).toBe(true);
      expect(def.views.some((v) => v.kind === 'timeline')).toBe(true);
      expect(def.views.some((v) => v.kind === 'calendar')).toBe(true);
      expect((def.projectRoles ?? []).length).toBeGreaterThan(0);
      for (const t of ['risk', 'cost', 'document']) expect(withTrait(t)!.description, t).toContain('Valeurs d’exemple, modifiables dans Méthodes');
    });
  }
});
