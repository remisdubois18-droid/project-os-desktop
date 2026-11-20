/**
 * SM-31 et SM-32 — méthodes de référence en version 2.0.0 (PRINCE2 7, PMBOK 8e édition, Scrum, Kanban, cycle en V, services) :
 * les six 1.0.0 restent intactes (mêmes empreintes) ; chaque 2.0.0 est valide, sans bloquant, sans « à vérifier », au format 2
 * seulement par ce qui sert la méthode ; noms et phrases de marque selon Q-STU-1 ; texte neuf conforme aux règles de rédaction.
 * Le contenu n'est jamais comparé à un manuel (aucun manuel n'est dans le dépôt) : c'est la relecture indépendante qui le juge
 * (`docs/chantiers/SM-31-32-RELECTURE.md`).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { methodBoundIssues, validateMethodDefinition } from '../../src/core/domain/method-validation';
import { validateFinanceBlock } from '../../src/core/finance/config';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { validateRisksBlock } from '../../src/core/risks/config';
import { REFERENCE_METHOD_KEYS } from '../../src/core/studio/gallery';
import { methodChecks } from '../../src/core/studio/milestone-editing';
import { simulateMethod } from '../../src/core/studio/simulation';
import { starterBlockIssues } from '../../src/core/studio/starter-items';

/** Les six clés mises à niveau, avec ce que dit leur nom et leur phrase de marque (relus : critère 3). */
const SIX = [
  { key: 'pret.etapes', name: 'Étapes contrôlées (inspirée de PRINCE2® 7)', head: /^PRINCE2® est une marque déposée de PeopleCert ; cette méthode n’est ni affiliée ni approuvée ni certifiée par PeopleCert/ },
  { key: 'pret.cinq_temps', name: 'Management de projet (inspirée du PMBOK® Guide, 8e édition)', head: /^PMBOK® est une marque déposée du Project Management Institute, Inc\. ; cette méthode n’est ni affiliée ni approuvée par le Project Management Institute/ },
  { key: 'pret.iterations_courtes', name: 'Scrum : itérations courtes', head: /^Méthode inspirée de Scrum ; source citée : Guide Scrum 2020 \(Ken Schwaber et Jeff Sutherland\), licence CC BY-SA 4\.0 ; aucun texte du guide n’est repris/ },
  { key: 'pret.flux', name: 'Kanban : flux continu', head: /^Méthode inspirée des pratiques Kanban ; aucune édition de référence n’a été consultée ; aucun texte n’est repris/ },
  { key: 'pret.cycle_v', name: 'Cycle en V', head: /^Méthode inspirée du cycle en V, modèle générique ; aucune norme n’a été consultée ; aucun texte n’est repris/ },
  { key: 'pret.services', name: 'Services et changements (inspirée d’ITIL®)', head: /^ITIL® est une marque déposée de PeopleCert ; cette méthode n’est ni affiliée ni approuvée ni certifiée par PeopleCert/ },
] as const;

/** Empreintes des six 1.0.0, recopiées de `stu-bibliotheque.test.ts` : elles ne bougent jamais. */
const FROZEN_1_0_0: Record<string, string> = {
  'pret.etapes': '4bdbcbc4f3bd579457aa0d63c66702ecfb12036b39d2617d3dcef8fd629aca09',
  'pret.cinq_temps': 'bdcb78efe48a5192ef187d46c546854f68ee4bd2175430fae53cf79a7dc6d9c6',
  'pret.iterations_courtes': '321decec3f194bb6c2e25a9303adb97acbc293d7f34bbaa47f8efad4aa98006c',
  'pret.flux': 'c1df5288fa8adc4dd06c84c3c7cd75699721fb51101e335258e11363d85bcff1',
  'pret.cycle_v': '7f25da1e4ad82cc2e950e619ba4297aeca0a0a4f78aed555741c3e1aa56a4d6e',
  'pret.services': '90054e0433dee7308030d880e08d7e5495a17c0078d3c1425f262fad68a51b85',
};
/** « Agile itératif » et « Hybride » restent intactes (D-145). */
const INTACTS = {
  'pret.agile': '1c6221c87aa3904bf0012a7bafc31233496bc34deb1384765016226cad1a5949',
  'pret.hybride': 'a3ef9a1517d9bf2e1fab3dd0de464f34e055a115ec4da7d8a30a313a861b10eb',
};

const sha = (d: MethodDefinition) => createHash('sha256').update(canonicalJson(d)).digest('hex');
const at = (key: string, version: string): MethodDefinition | undefined => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version)?.definition;
const strings = (value: unknown, out: string[] = []): string[] => {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) strings(v, out);
  return out;
};

describe('SM-31 (1) : les 1.0.0 restent intactes', () => {
  for (const { key } of SIX) {
    it(`${key}@1.0.0 garde son empreinte et reste la première entrée de sa clé (la galerie lit celle-là)`, () => {
      const v1 = at(key, '1.0.0');
      expect(v1, key).toBeDefined();
      expect(sha(v1!)).toBe(FROZEN_1_0_0[key]);
      expect(METHOD_LIBRARY.find((e) => e.definition.key === key)!.definition.version).toBe('1.0.0');
      expect(REFERENCE_METHOD_KEYS).toContain(key);
    });
  }
  it('« Agile itératif » et « Hybride : jalons et itérations » restent intactes (D-145)', () => {
    for (const [key, sum] of Object.entries(INTACTS)) expect(sha(at(key, '1.0.0')!), key).toBe(sum);
    // Les 1.1.0 de D-265 sont d'autres entrées de ces clés : l'essai ne compte que les 1.0.0.
    expect(METHOD_LIBRARY.filter((e) => e.definition.key in INTACTS && e.definition.version === '1.0.0')).toHaveLength(2);
  });
  it('une 2.0.0 est un objet à part : modifier l’une ne touche pas l’autre', () => {
    for (const { key } of SIX) {
      const v1 = at(key, '1.0.0');
      const v2 = at(key, '2.0.0');
      expect(v2, `${key}@2.0.0`).toBeDefined();
      expect(v2).not.toBe(v1);
      expect(v2!.phases).not.toBe(v1!.phases);
      expect(v2!.version).toBe('2.0.0');
      expect(v1!.version).toBe('1.0.0');
    }
  });
});

describe.each(SIX)('SM-31 / SM-32 : $key en 2.0.0', ({ key, name, head }) => {
  const v1 = at(key, '1.0.0');
  const v2 = at(key, '2.0.0');
  const def = v2 as MethodDefinition;

  it('est dans la bibliothèque, au format 2, avec le nom et la phrase de marque relus (critère 3)', () => {
    expect(v2, `${key}@2.0.0`).toBeDefined();
    expect(def.formatVersion).toBe(2);
    expect(def.key).toBe(key);
    expect(def.name).toBe(name);
    expect(def.description).toMatch(head);
    expect(def.name.length).toBeLessThanOrEqual(105);
  });

  it('critère 2 : valide, bornes d’écriture tenues, blocs de modules sans problème, aucun « à vérifier », zéro alerte de simulation', () => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    expect(methodBoundIssues(def)).toEqual([]);
    expect(validateRisksBlock(def.modules?.risks, def)).toEqual([]);
    expect(validateFinanceBlock(def.modules?.finance, def)).toEqual([]);
    expect(validateMeetingsConfig(def.modules?.meetings).issues).toEqual([]);
    expect(starterBlockIssues(def)).toEqual([]);
    expect(methodChecks(def)).toEqual([]);
    expect(simulateMethod(def).warnings).toBe(0);
  });

  it('le format 2 sert la méthode : documents attendus, réunions attendues, points « pour information » ; ni règle, ni criticité, ni unité de durée', () => {
    expect((def.deliverables ?? []).length).toBeGreaterThanOrEqual(2);
    expect((def.deliverables ?? []).some((d) => d.obligation === 'required')).toBe(true);
    expect((def.expectedMeetings ?? []).length).toBeGreaterThanOrEqual(1);
    expect(def.phases.some((p) => (p.points ?? []).some((pt) => pt.level === 'info'))).toBe(true);
    // Les sorties d'étape portent un identifiant : un document ou une réunion obligatoires s'y rattachent.
    expect(def.phases.some((p) => p.exit?.id !== undefined)).toBe(true);
    // Décision (proposition réversible) : aucune règle métier inventée.
    expect(def.conditionalRules).toBeUndefined();
    expect(def.projectCriticality).toBeUndefined();
    expect(def.durationUnit).toBeUndefined();
  });

  it('un document ou une réunion obligatoires ne dépendent jamais d’un point « pour information »', () => {
    const level = new Map(def.phases.flatMap((p) => (p.points ?? []).map((pt) => [pt.id, pt.level] as const)));
    for (const e of [...(def.deliverables ?? []), ...(def.expectedMeetings ?? [])]) {
      if (e.obligation === 'required' && e.point !== undefined) expect(level.get(e.point), e.label).not.toBe('info');
    }
  });

  it('continuité avec la 1.0.0 (SM-26) : mêmes étapes, mêmes sortes d’éléments, mêmes questions du projet', () => {
    expect(def.phases.map((p) => p.key)).toEqual(v1!.phases.map((p) => p.key));
    for (const t of v1!.objectTypes) expect(def.objectTypes.map((x) => x.key), t.key).toContain(t.key);
    for (const f of v1!.projectFields) expect(def.projectFields.map((x) => x.key), f.key).toContain(f.key);
    expect(def.workflows.map((w) => w.key)).toEqual(expect.arrayContaining(v1!.workflows.map((w) => w.key)));
  });

  it('rédaction : apostrophe ’, aucun « (s) », « exception justifiée » (jamais « dérogation »), aucun Expression_Besoin ni nom d’organisation', () => {
    const all = strings(def);
    expect(all.filter((s) => s.includes("'"))).toEqual([]);
    expect(all.filter((s) => /\(s\)|dérogation|Expression[ _]de[ _]besoin|Expression_Besoin|Exempleville|structure|DSI/i.test(s))).toEqual([]);
  });

  it('aucun logo, badge, certification ni lien : texte seulement', () => {
    const text = strings(def).join('\n');
    expect(text).not.toMatch(/https?:\/\/|\.png|\.svg|\blogo\b|\bbadge\b|partenaire officiel|label officiel/i);
    // Dans la description (là où la marque est citée), une approbation ou une certification n'existe que niée (« ni approuvée », « ni certifiée »).
    expect(def.description.match(/(?<!ni )(?:approuvée|certifiée)/g)).toBeNull();
  });
});

describe('SM-31 : sources et limites dites telles', () => {
  const text = (key: string) => (at(key, '2.0.0')?.description ?? '').normalize('NFC');
  it('PRINCE2 7 : structure de haut niveau seulement, aucun manuel lu', () => {
    expect(text('pret.etapes')).toMatch(/7e édition/);
    expect(text('pret.etapes')).toMatch(/aucun manuel n’a été lu/);
  });
  it('PMBOK 8 : aucun nom de domaine cité, non vérifié dit tel', () => {
    expect(text('pret.cinq_temps')).toMatch(/8e édition/);
    expect(text('pret.cinq_temps')).toMatch(/non vérifié/);
    expect(text('pret.cinq_temps')).toMatch(/aucun manuel n’a été lu/);
  });
  it('ITIL : édition de référence non vérifiée ; aucune rumeur d’édition reprise', () => {
    expect(text('pret.services')).toMatch(/édition de référence non vérifiée/);
    expect(text('pret.services')).not.toMatch(/ITIL 5|ITIL 4/);
  });
});
