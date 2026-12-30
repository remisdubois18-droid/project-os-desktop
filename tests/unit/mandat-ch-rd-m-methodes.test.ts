/**
 * Mandat D-288, tranche CH-RD-M (décision D-294, suite de D-293 Q27) — type « Réserve » dans les méthodes fournies.
 *
 * Onze versions neuves : dix de la bibliothèque (2.3.0 et 1.3.0) et `builtin.phases` 1.4.0. Chacune est la recopie exacte de la
 * version la plus récente de sa clé, à quatre changements près : `version` (et l'en-tête), un type `reserve`, un jeu de statuts
 * `reserve`, le bloc `modules.quality = { reserves: { typeKey: 'reserve' } }`. Rien d'autre : ni vue, ni point, ni contrôle, ni trait.
 *
 * Aussi : éligibilité au suivi (`followTypes`) vraie pour les onze, fausse pour toutes les anciennes ; validateurs et simulation sans
 * alerte ; empreintes épinglées ; fonction de l'étape 3 (version publiée éligible, phrase de l'avis).
 * Tranche atelier-exigence (2026-12-10) : Cycle en V 2.3.0 et AgilePM 1.3.0 déclarent aussi le rôle « Exigences » ; empreintes
 * réépinglées avec l'accord du propriétaire (aucune version encore en usage).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../../src/core/contracts/method';
import { computeCockpit, countsInProgress, PROGRESS_WORK_TRAITS } from '../../src/core/domain/cockpit';
import { canonicalJson } from '../../src/core/domain/canonical';
import { methodBoundIssues, validateMethodDefinition } from '../../src/core/domain/method-validation';
import { validateFinanceBlock } from '../../src/core/finance/config';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import * as builtin from '../../src/core/methods/builtin';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import * as lib from '../../src/core/methods/library';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { validateQualityConfig } from '../../src/core/quality/config';
import * as follow from '../../src/core/quality/reserve-follow';
import { followTypes, NO_RESERVE_TYPE } from '../../src/core/quality/reserve-follow';
import { validateRisksBlock } from '../../src/core/risks/config';
import { methodChecks } from '../../src/core/studio/milestone-editing';
import { simulateMethod } from '../../src/core/studio/simulation';
import { starterBlockIssues } from '../../src/core/studio/starter-items';

const RACINE = join(__dirname, '..', '..');

/** [clé, export source, export nouveau, version source, version nouvelle, fichier nouveau]. */
const ONZE = [
  ['pret.etapes', 'etapes_2_2_0', 'etapes_2_3_0', '2.2.0', '2.3.0', 'src/core/methods/library/etapes-2.3.0.ts'],
  ['pret.cinq_temps', 'cinqTemps_2_2_0', 'cinqTemps_2_3_0', '2.2.0', '2.3.0', 'src/core/methods/library/cinq-temps-2.3.0.ts'],
  ['pret.iterations_courtes', 'iterationsCourtes_2_2_0', 'iterationsCourtes_2_3_0', '2.2.0', '2.3.0', 'src/core/methods/library/iterations-courtes-2.3.0.ts'],
  ['pret.flux', 'flux_2_2_0', 'flux_2_3_0', '2.2.0', '2.3.0', 'src/core/methods/library/flux-2.3.0.ts'],
  ['pret.cycle_v', 'cycleV_2_2_0', 'cycleV_2_3_0', '2.2.0', '2.3.0', 'src/core/methods/library/cycle-v-2.3.0.ts'],
  ['pret.services', 'services_2_2_0', 'services_2_3_0', '2.2.0', '2.3.0', 'src/core/methods/library/services-2.3.0.ts'],
  ['pret.agile', 'agile_1_2_0', 'agile_1_3_0', '1.2.0', '1.3.0', 'src/core/methods/library/agile-1.3.0.ts'],
  ['pret.agilepm', 'agilepm_1_2_0', 'agilepm_1_3_0', '1.2.0', '1.3.0', 'src/core/methods/library/agilepm-1.3.0.ts'],
  ['pret.safe', 'safe_1_2_0', 'safe_1_3_0', '1.2.0', '1.3.0', 'src/core/methods/library/safe-1.3.0.ts'],
  ['pret.hybride', 'hybride_1_2_0', 'hybride_1_3_0', '1.2.0', '1.3.0', 'src/core/methods/library/hybride-1.3.0.ts'],
  ['builtin.phases', 'phasesMethod_1_3_0', 'phasesMethod_1_4_0', '1.3.0', '1.4.0', 'src/core/methods/builtin/phases-1.4.0.ts'],
] as const;

/** Empreintes des onze versions, gelées à la livraison (D-294). */
const EMPREINTES: Record<string, string> = {
  'pret.etapes@2.3.0': 'e6824e4e6e585262f6619362d2f271e10b0272d5157af8f2d0f0863aced6bfcc',
  'pret.cinq_temps@2.3.0': 'd4a8f4d7f143c0796b35bf08c27db3478fa9750f7d280bf6558832f90e414597',
  'pret.iterations_courtes@2.3.0': '6306b718b66f53fc934ccfefeb4109718fa3f802a43a1cd845ddacb55f3604e8',
  'pret.flux@2.3.0': '89f0af8cb5860d3ac278e2d1cccebfea3762ab1f8d06cfc1c82487c943c597bb',
  'pret.cycle_v@2.3.0': '5ffd30b2c894b6a28b09b20d794b2d430b3768d1d9cb4bbf8a3c7db7305645c5',
  'pret.services@2.3.0': '4a4b87403cdabdca532aded4504661aaf308d23021589e85115d733441899d5b',
  'pret.agile@1.3.0': 'ed28945bc83206489a5db7270b336761c9b10be3200628d49fd6793b922cc6fa',
  'pret.agilepm@1.3.0': '66f827dbdd2b5d6c9789510e0e6fef35f89579d85cc1c4d4f503dc45b986ff6f',
  'pret.safe@1.3.0': '6ef7aa9871e498a9aaf282b0e6fcc0605d2f54219ae96e8a890af9875ce273d9',
  'pret.hybride@1.3.0': '345421afbaaa0ee5cd14f6c292b41f4362cb338089fb544f2e6780ab05bff930',
  'builtin.phases@1.4.0': '5285ce3562d8c5f7664d2356472b93cb788bf3a91c39f69a106e15db382cc698',
};

/** Type « Réserve » attendu, mot pour mot (D-294 ; forme du type d'exemple du Studio, `quality/insert.ts`, sans « exemple »). */
const TYPE_RESERVE: ObjectTypeDef = {
  key: 'reserve',
  label: 'Réserve',
  pluralLabel: 'Réserves',
  refPrefix: 'RS',
  description: 'Réserve émise à une validation, suivie jusqu’à sa levée. La personne et l’échéance sont portées par l’action qui la lève.',
  traits: [],
  workflow: 'reserve',
  fields: [{ key: 'description', label: 'Description', type: 'longtext' }],
  roles: { description: 'description' },
};

/** Jeu de statuts attendu : statuts libres (aucune transition), comme l'exemple du Studio ; libellé sans « États » (SM-27). */
const STATUTS_RESERVE: WorkflowDef = {
  key: 'reserve',
  label: 'Suivi des réserves',
  initial: 'ouverte',
  states: [
    { key: 'ouverte', label: 'Ouverte', category: 'active' },
    { key: 'bloquante', label: 'Bloquante', category: 'active', color: '#b45309', blocked: true },
    { key: 'levee', label: 'Levée', category: 'done' },
  ],
};

const BLOC = { reserves: { typeKey: 'reserve' } };

/**
 * Mandat D-288, tranche atelier-exigence (accord du propriétaire du 2026-12-10, rien n'étant encore en usage) : les deux méthodes
 * qui ont un type « Exigence » déclarent aussi le rôle « Exigences » (une réunion peut alors proposer une exigence). Seul ajout.
 */
const AVEC_EXIGENCES = new Set(['pret.cycle_v', 'pret.agilepm']);

const tous = (): Record<string, MethodDefinition | undefined> => ({
  ...(lib as unknown as Record<string, MethodDefinition>),
  ...(builtin as unknown as Record<string, MethodDefinition>),
});
const exporte = (nom: string) => tous()[nom];
const id = (d: MethodDefinition) => `${d.key}@${d.version}`;
const empreinte = (d: unknown) => createHash('sha256').update(canonicalJson(d)).digest('hex');
const NOUVEAUX = new Set(ONZE.map(([k, , , , v]) => `${k}@${v}`));

/** Recopie attendue : la source, plus la version, le type, le jeu de statuts et le bloc ; rien d'autre. */
function attendue(source: MethodDefinition, version: string): MethodDefinition {
  const d = structuredClone(source);
  d.version = version;
  d.objectTypes = [...d.objectTypes, structuredClone(TYPE_RESERVE)];
  d.workflows = [...d.workflows, structuredClone(STATUTS_RESERVE)];
  d.modules = { ...(d.modules ?? {}), quality: AVEC_EXIGENCES.has(d.key) ? { requirements: { typeKey: 'exigence' }, ...structuredClone(BLOC) } : structuredClone(BLOC) };
  return d;
}

describe('CH-RD-M : onze versions neuves, type « Réserve » (D-294)', () => {
  for (const [key, src, nouv, vSrc, vNouv, fichier] of ONZE) {
    describe(`${key}@${vNouv}`, () => {
      it('différence exacte avec la source : version, en-tête, un type, un jeu de statuts, le bloc ; rien d’autre', () => {
        const source = exporte(src);
        const nouvelle = exporte(nouv);
        expect(source?.version, src).toBe(vSrc);
        expect(nouvelle, nouv).toBeDefined();
        expect(nouvelle!.key).toBe(key);
        expect(nouvelle!.formatVersion).toBe(source!.formatVersion);
        expect(canonicalJson(nouvelle)).toBe(canonicalJson(attendue(source!, vNouv)));
        const texte = readFileSync(join(RACINE, fichier), 'utf8');
        const entete = texte.slice(0, texte.indexOf('*/'));
        expect(entete).toContain(`version ${vNouv}`);
        expect(entete).toContain('D-294');
        expect(entete).toContain('D-293');
      });

      it('éligible au suivi des réserves ; validateurs, bloc qualité et simulation sans alerte', () => {
        const def = exporte(nouv)!;
        const t = followTypes(def);
        expect(t.ok, t.ok ? '' : t.reason).toBe(true);
        if (t.ok) {
          expect(t.reserveType.key).toBe('reserve');
          expect(t.reserveType.traits).toEqual([]);
        }
        expect(validateMethodDefinition(def).issues).toEqual([]);
        expect(methodBoundIssues(def)).toEqual([]);
        expect(validateQualityConfig(def.modules?.quality, def).issues).toEqual([]);
        // Blocs présents seulement (la méthode par phases n'a ni risques, ni budget, ni réunions typées).
        if (def.modules?.risks !== undefined) expect(validateRisksBlock(def.modules.risks, def)).toEqual([]);
        if (def.modules?.finance !== undefined) expect(validateFinanceBlock(def.modules.finance, def)).toEqual([]);
        if (def.modules?.meetings !== undefined) expect(validateMeetingsConfig(def.modules.meetings).issues).toEqual([]);
        expect(starterBlockIssues(def)).toEqual([]);
        expect(methodChecks(def)).toEqual([]);
        expect(simulateMethod(def).warnings).toBe(0);
      });

      it('empreinte épinglée', () => {
        const def = exporte(nouv)!;
        expect(empreinte(def)).toBe(EMPREINTES[id(def)]);
      });
    });
  }

  it('onze empreintes, onze versions présentes dans leur catalogue, une seule fois', () => {
    expect(Object.keys(EMPREINTES).sort()).toEqual([...NOUVEAUX].sort());
    const catalogue = [...METHOD_LIBRARY.map((e) => e.definition), ...BUILTIN_METHODS].map(id);
    for (const n of NOUVEAUX) expect(catalogue.filter((x) => x === n), n).toHaveLength(1);
  });

  it('les dix de la bibliothèque se suivent, dans l’ordre, juste avant les dix de la suite de STU-08, avec l’idée de leur source ; jamais installées d’office (Q-STU-6)', () => {
    const dix = ONZE.filter(([k]) => k.startsWith('pret.'));
    expect(METHOD_LIBRARY.slice(-54, -44).map((e) => id(e.definition))).toEqual(dix.map(([k, , , , v]) => `${k}@${v}`));
    for (const [k, , , vSrc, vNouv] of dix) {
      const s = METHOD_LIBRARY.find((e) => id(e.definition) === `${k}@${vSrc}`)!;
      const n = METHOD_LIBRARY.find((e) => id(e.definition) === `${k}@${vNouv}`)!;
      expect(n.idea).toBe(s.idea);
    }
    expect(BUILTIN_METHODS.some((m) => m.key.startsWith('pret.'))).toBe(false);
  });

  it('`builtin.phases` : la 1.4.0 reste fournie (la 1.17.0 est la version courante), la 1.3.0 reste fournie et intacte', () => {
    expect(builtin.phasesMethod.version).toBe('1.17.0');
    const phases = BUILTIN_METHODS.filter((m) => m.key === 'builtin.phases').map((m) => m.version).sort();
    expect(phases).toEqual(['1.0.0', '1.10.0', '1.11.0', '1.12.0', '1.13.0', '1.14.0', '1.15.0', '1.16.0', '1.17.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0', '1.8.0', '1.9.0']); // tri du texte : « 1.10.0 » après « 1.0.0 »
    expect(empreinte(builtin.phasesMethod_1_3_0)).toBe('dc820aa5d818b2bdbcb9298cc185b23f4347221a517ed643b0e8aa44e9c3c251');
  });

  it('Hybride : deux types d’action au tableau, « Tâche » d’abord (la fenêtre offre le choix) ; les autres : un seul', () => {
    for (const [, , nouv] of ONZE) {
      const t = followTypes(exporte(nouv)!);
      if (!t.ok) throw new Error(t.reason);
      expect(t.actionTypes.map((a) => a.label), nouv).toEqual(nouv === 'hybride_1_3_0' ? ['Tâche', 'Action'] : [t.actionTypes[0]!.label]);
    }
  });

  it('aucune version plus ancienne n’est éligible : le motif est l’absence de type réserve', () => {
    // builtin.phases 1.5.0, 1.6.0, 1.7.0, 1.8.0, 1.9.0, 1.10.0, 1.11.0, 1.12.0, 1.13.0, 1.14.0, 1.15.0, 1.16.0 et 1.17.0 (audit du 2026-12-11, D-362, D-386, D-393, D-443, STU-08, mots-finaux, D-870) reprennent le type « Réserve » de la 1.4.0 : ni anciennes, ni de ce lot. De même les quarante-trois dernières de la bibliothèque (suite de STU-08, D-709, D-803, D-809, D-811, D-870 à D-873 D-1110 à D-1116, D-1231 et D-1232), neuves ou recopiées de versions qui l’ont déjà.
    const suivantes = new Set(METHOD_LIBRARY.slice(-44).map((e) => id(e.definition)));
    const anciennes = [...METHOD_LIBRARY.map((e) => e.definition), ...BUILTIN_METHODS].filter((d) => !NOUVEAUX.has(id(d)) && !suivantes.has(id(d)) && id(d) !== 'builtin.phases@1.5.0' && id(d) !== 'builtin.phases@1.6.0' && id(d) !== 'builtin.phases@1.7.0' && id(d) !== 'builtin.phases@1.8.0' && id(d) !== 'builtin.phases@1.9.0' && id(d) !== 'builtin.phases@1.10.0' && id(d) !== 'builtin.phases@1.11.0' && id(d) !== 'builtin.phases@1.12.0' && id(d) !== 'builtin.phases@1.13.0' && id(d) !== 'builtin.phases@1.14.0' && id(d) !== 'builtin.phases@1.15.0' && id(d) !== 'builtin.phases@1.16.0' && id(d) !== 'builtin.phases@1.17.0');
    expect(anciennes.length).toBeGreaterThan(40);
    for (const d of anciennes) {
      const t = followTypes(d);
      expect(t.ok, id(d)).toBe(false);
      if (!t.ok) expect(t.reason, id(d)).toBe(NO_RESERVE_TYPE);
    }
  });

  it('aucune règle propre à une organisation : le type et le bloc ne citent personne ni aucun lieu', () => {
    for (const [, , nouv] of ONZE) {
      const def = exporte(nouv)!;
      const t = JSON.stringify([def.objectTypes.at(-1), def.workflows.at(-1), def.modules?.quality]);
      expect(t).not.toMatch(/DSI/i);
      expect(t).not.toContain('(s)');
    }
  });
});

/* ------------------------------------------------------------------------------------------------ Étape 3 */

type Upgrade = (def: MethodDefinition, candidates: readonly MethodDefinition[]) => MethodDefinition | null;
type Hint = (def: MethodDefinition, published: readonly MethodDefinition[], library: readonly MethodDefinition[]) => string | null;

describe('CH-RD-M étape 3 : version éligible d’un projet existant', () => {
  const newerFollowable = (follow as unknown as { newerFollowable?: Upgrade }).newerFollowable;
  const followUpgradeHint = (follow as unknown as { followUpgradeHint?: Hint }).followUpgradeHint;
  const p100 = () => builtin.phasesMethod_1_0_0;
  const p130 = () => builtin.phasesMethod_1_3_0;
  const p140 = () => exporte('phasesMethod_1_4_0')!;
  const e220 = () => exporte('etapes_2_2_0')!;
  const e230 = () => exporte('etapes_2_3_0')!;

  it('rend la plus récente des versions de la même clé, plus récente que celle du projet, qui rend `followTypes` vrai', () => {
    expect(newerFollowable).toBeTypeOf('function');
    expect(newerFollowable!(p130(), [p100(), p130(), p140()])?.version).toBe('1.4.0');
    // Ordre des candidates indifférent ; une version d'une autre clé n'est jamais retenue.
    expect(newerFollowable!(p130(), [p140(), e230(), p100()])?.version).toBe('1.4.0');
    expect(newerFollowable!(e220(), [p140()])).toBeNull();
    // Aucune candidate éligible : rien. Version du projet déjà la plus récente : rien.
    expect(newerFollowable!(p130(), [p100(), p130()])).toBeNull();
    expect(newerFollowable!(p140(), [p100(), p130(), p140()])).toBeNull();
    // Deux éligibles : la plus récente (une 1.10.0 fictive l'emporte sur la 1.4.0 : comparaison par numéros).
    const p1100 = { ...structuredClone(p140()), version: '1.10.0' };
    expect(newerFollowable!(p130(), [p140(), p1100])?.version).toBe('1.10.0');
    // Une version plus récente mais non éligible est sautée.
    const p150 = { ...structuredClone(p130()), version: '1.5.0' };
    expect(newerFollowable!(p130(), [p140(), p150])?.version).toBe('1.4.0');
  });

  it('phrase de l’avis : version publiée éligible (geste exact) ; sinon la bibliothèque ; sinon rien', () => {
    expect(followUpgradeHint).toBeTypeOf('function');
    const publiee = followUpgradeHint!(p130(), [p100(), p130(), p140()], []);
    expect(publiee).toBe(
      'La version 1.4.0 de cette méthode a un type « Réserve » : changez de version depuis la rubrique « Fiche projet », section « Version de la méthode », bouton « Examiner le passage à la version 1.4.0 », pour suivre vos réserves.',
    );
    // Publiée d'abord, même si la bibliothèque en a une.
    expect(followUpgradeHint!(e220(), [e220(), e230()], [e230()])).toContain('La version 2.3.0 de cette méthode');
    // Bibliothèque seulement.
    expect(followUpgradeHint!(e220(), [e220()], METHOD_LIBRARY.map((e) => e.definition))).toBe(
      'Une version plus récente de cette méthode est fournie avec Project OS : ajoutez-la depuis « Méthodes prêtes à l’emploi… ».',
    );
    // Aucune : rien (l'avis d'aujourd'hui reste seul).
    expect(followUpgradeHint!(e220(), [e220()], [])).toBeNull();
    // Une méthode d'espace (clé propre) : la bibliothèque n'a rien pour elle.
    const propre = { ...structuredClone(e220()), key: 'espace.ma_methode' };
    expect(followUpgradeHint!(propre, [propre], METHOD_LIBRARY.map((e) => e.definition))).toBeNull();
  });

  it('le libellé du type réserve de la version éligible est repris tel quel', () => {
    const autre = structuredClone(p140());
    autre.version = '1.9.0';
    autre.objectTypes = autre.objectTypes.map((t) => (t.key === 'reserve' ? { ...t, label: 'Point ouvert' } : t));
    expect(followUpgradeHint!(p130(), [autre], [])).toContain('a un type « Point ouvert »');
  });
});

/* ------------------------------------------------------------------------------------------------ Relance 1 : D-295 */

describe('D-295 : une réserve ne compte pas dans l’avancement (« l’action suffit »)', () => {
  const p140 = () => exporte('phasesMethod_1_4_0')!;
  const type = (d: MethodDefinition, key: string) => d.objectTypes.find((t) => t.key === key)!;

  it('prédicat unique : méthode fournie (type réserve exclu, action comptée, document compté)', () => {
    const d = p140();
    expect(countsInProgress(d, type(d, 'reserve'))).toBe(false);
    expect(countsInProgress(d, type(d, 'action'))).toBe(true);
    expect(countsInProgress(d, type(d, 'livrable'))).toBe(true);
    // Sans bloc qualité (1.3.0 n'a pas de type réserve) : types à statuts qui portent un trait de travail (D-422, FUN-N23).
    const old = builtin.phasesMethod_1_3_0;
    for (const t of old.objectTypes) expect(countsInProgress(old, t), t.key).toBe(!!t.workflow && t.traits.some((x) => PROGRESS_WORK_TRAITS.includes(x)));
  });

  it('prédicat unique : méthode faite au Studio (type réserve d’un autre nom), risques et budget toujours exclus', () => {
    const studio = structuredClone(p140());
    studio.key = 'espace.ma_methode';
    studio.objectTypes = studio.objectTypes.map((t) => (t.key === 'reserve' ? { ...t, key: 'point_ouvert', label: 'Point ouvert' } : t));
    studio.modules = { quality: { reserves: { typeKey: 'point_ouvert' } } };
    expect(countsInProgress(studio, type(studio, 'point_ouvert'))).toBe(false);
    expect(countsInProgress(studio, type(studio, 'action'))).toBe(true);
    const etapes = exporte('etapes_2_3_0')!;
    for (const t of etapes.objectTypes.filter((x) => x.traits.includes('risk') || x.traits.includes('cost'))) expect(countsInProgress(etapes, t), t.key).toBe(false);
  });

  it('tableau de bord : une réserve ouverte ne change pas l’avancement ; « Bloquante », elle reste dans les blocages', () => {
    const d = p140();
    const it = (id: string, typeKey: string, state: string) => ({ id, ref: id, typeKey, state, title: id, fields: {}, deletedAt: null }) as unknown as Item;
    const base = [it('A-1', 'action', 'terminee'), it('A-2', 'action', 'a_faire')];
    const avant = computeCockpit(d, base, '2026-12-08');
    const apres = computeCockpit(d, [...base, it('RS-1', 'reserve', 'bloquante')], '2026-12-08');
    expect(apres.progress).toEqual(avant.progress);
    expect(apres.progress.map((p) => p.typeKey)).not.toContain('reserve');
    expect(apres.blocked.map((e) => e.ref)).toEqual(['RS-1']);
  });
});
