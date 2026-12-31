/**
 * stu-T3a — Bibliothèque des méthodes prêtes à l'emploi (REV-PI-4, Q-STU-1 à Q-STU-7) : complétude de chaque méthode
 * (socle de la fiche STU §3.2), validité avec les validateurs réels, zéro alerte de simulation, éléments de départ
 * corrects, mentions de marque, absence de toute règle d'organisation ; versions figées (empreintes épinglées).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, Trait } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { validateFinanceBlock } from '../../src/core/finance/config';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY, METHOD_LIBRARY_PREFIX } from '../../src/core/methods/library';
import { validateRisksBlock } from '../../src/core/risks/config';
import { isLibraryKey, libraryEntryState, matchesLibrary } from '../../src/core/studio/library';
import { simulateMethod } from '../../src/core/studio/simulation';
import { starterBlockIssues, starterItems } from '../../src/core/studio/starter-items';

/**
 * Empreintes des versions livrées : une version figée ne change plus. Gel effectif à la livraison de chaque tranche
 * (stu-T3a, stu-T3b), intégration seulement après celle de stu-C1 (contrat des éléments de départ).
 */
const FROZEN: Record<string, string> = {
  'pret.etapes@1.0.0': '4bdbcbc4f3bd579457aa0d63c66702ecfb12036b39d2617d3dcef8fd629aca09',
  'pret.iterations_courtes@1.0.0': '321decec3f194bb6c2e25a9303adb97acbc293d7f34bbaa47f8efad4aa98006c',
  'pret.flux@1.0.0': 'c1df5288fa8adc4dd06c84c3c7cd75699721fb51101e335258e11363d85bcff1',
  'pret.cycle_v@1.0.0': '7f25da1e4ad82cc2e950e619ba4297aeca0a0a4f78aed555741c3e1aa56a4d6e',
  'pret.services@1.0.0': '90054e0433dee7308030d880e08d7e5495a17c0078d3c1425f262fad68a51b85',
  'pret.agile@1.0.0': '1c6221c87aa3904bf0012a7bafc31233496bc34deb1384765016226cad1a5949',
  'pret.cinq_temps@1.0.0': 'bdcb78efe48a5192ef187d46c546854f68ee4bd2175430fae53cf79a7dc6d9c6',
  'pret.hybride@1.0.0': 'a3ef9a1517d9bf2e1fab3dd0de464f34e055a115ec4da7d8a30a313a861b10eb',
  // SM-31 et SM-32 : nouvelles versions 2.0.0, gelées à la livraison ; les 1.0.0 ci-dessus restent intactes.
  'pret.etapes@2.0.0': '0d4dd6b4017ce1689b05238c3e2b904ea86766118afb8e17e13c753c35176c28',
  'pret.cinq_temps@2.0.0': '90ecdab552beb957b459fc367dfba4f0aef6f4b201ae649982daf45bc4077f9e',
  'pret.iterations_courtes@2.0.0': '172edbc1eeaf4b854a46301d1925aea2ccb7940147f481c6029ea916fbe637a5',
  'pret.flux@2.0.0': 'b449783753016b0f4bf42d5bd75208e089da0c01d43da3b595dd91e6569745ee',
  'pret.cycle_v@2.0.0': 'be39ed3726806bac242ed722e51b61699295d776cac71d28c5ebb4c1c5283c7f',
  'pret.services@2.0.0': '2cea8f7da77bd4f2d57dab8de23b6f20ea9fca0e129427f731123a9d2874e084',
  // SM-36 : méthodes de référence neuves (format 2).
  'pret.agilepm@1.0.0': 'f4ecca29127bf1328f19ff41ac62e7a1833e161da6789ded4f07df64bc4bce6b',
  'pret.safe@1.0.0': '9b214e1863a819eb8bf8bc64cd8e9fccd23d5cd1ff4cc61277db1098e6f889d3',
  // METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-264, D-265) : vue « Registre des documents », gelées à la livraison ; les seize ci-dessus restent intactes.
  'pret.etapes@2.1.0': '5880b4e37d6a5ae8e07319e667a8096b6660f78477166d5034189e9c46a07c21',
  'pret.cinq_temps@2.1.0': '24d28f5ff35450a083e4139efeefd84e30dbc0dd120624f08064caeb60fd3717',
  'pret.iterations_courtes@2.1.0': 'a5b77d79e8ff35cd0cc27b427a56d47fd85f15e806b65650cdadbbb9ffe2d997',
  'pret.flux@2.1.0': '5290471bc0aa2fa51247d8bdb7c13dd48e5368405e5f035d147e240a2e967719',
  'pret.cycle_v@2.1.0': '8b416946979b05fb5550d994ea37a59436b27836cf5f01bb1a4fef981e8af258',
  'pret.services@2.1.0': '82b3c27098ea3789ff9b4cfaf7e599a22ddfdeb6614b8a8709d01249ebbabaf3',
  'pret.agile@1.1.0': '6f2706b8c2fe88e92f2021fa1785e8ff2da0750efc2338c2643e35f6a557af91',
  'pret.agilepm@1.1.0': 'c24a4756af6be23fae95bfd7762c56bf2d89a4fd94aebd1b5c51330fcda8e622',
  'pret.safe@1.1.0': 'fd7d55fe1c9b634b8d73f57e2e2a04896b591d85c2a9552f93f5a87df543b35a',
  'pret.hybride@1.1.0': '675fb09092dbbe1ea3c3437f374d9027c3dce6f65f249ff94a6b10015e1fee1a',
  // METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) : mots du budget (« Montant commandé », « Montant payé »), gelées à la livraison ; les vingt-six ci-dessus restent intactes.
  'pret.etapes@2.2.0': '0f042b72fdb8b5cc6249c1f47c9aac593e505d7eedc73120a9001bb2abc26c18',
  'pret.cinq_temps@2.2.0': '65df1ee027997d1cca947abd079c7d0ec24b0b69620866379ba2f47ec139099d',
  'pret.iterations_courtes@2.2.0': 'f469b66130f311905a0e280fe5a3cc1c3f35bfaef91288da935ad4abba34c826',
  'pret.flux@2.2.0': '6cf00bdedd3d3acfc8ebaddcfe0732ccb6c044f65a2bf90eed4c3de5a9e45016',
  'pret.cycle_v@2.2.0': 'aa19e17d30b18bcd532892cf3435d659d343c2717e160ce930b8c4c667782b2e',
  'pret.services@2.2.0': 'eb060395b7993bf7c183435c2dc22206e2dbcebfe82c7c1bfe399ad327b108c0',
  'pret.agile@1.2.0': '22b2d7b08bfd3cc25e875443a4ee1802e19e4881637138a616b7c0bf43f4fb04',
  'pret.agilepm@1.2.0': 'ef13f5a9bc5929efd244ae75167df18d6e2d749b0d1532af7b7ea15c05277519',
  'pret.safe@1.2.0': '745a67be68b457631552977f4e0e814a612279356d7f29c5274f284126784c31',
  'pret.hybride@1.2.0': 'fb798e8a85232dfc0603ff5f1fb80de0bd5ea073535d45a07f996e494988dd77',
  // Mandat D-288, tranche CH-RD-M (D-294) : type « Réserve » et rôle « réserves », gelées à la livraison ; les trente-six ci-dessus restent intactes.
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
  // Suite de STU-08 (choix du propriétaire du 2026-12-23) : rubriques du procès-verbal de mise en production et du dossier d'exploitation ; les quarante-six ci-dessus restent intactes.
  'pret.etapes@2.4.0': '8b037f032fac9541826c0085b464a9d91088991001f721de0e1cc9d3662308e7',
  'pret.cinq_temps@2.4.0': '830551d4d096d20e4efd16c52eeff034e289aafe92972bcb6c0eb0e4d75917ff',
  'pret.iterations_courtes@2.4.0': 'c11b50fce5d7dd6a1b76649cf4b57fd131833968098e9c803e4f34655f396b49',
  'pret.flux@2.4.0': 'cc49a158efe1bdedab8165adbd96d68384cf5b6476251f8ff6bfb4757382ece6',
  'pret.cycle_v@2.4.0': '47cd619cc139709c26757579e4b97b15c9566e37616aa7cbea93924269fc46ce',
  'pret.services@2.4.0': '2d8a52c3d213228f29018230091ba7bea96d1a101b4cc43b5eda58fc786564be',
  'pret.agile@1.4.0': '000303518d46e1cbf608486684d64859c4614e6cd72542dd2c067b577fc91da5',
  'pret.agilepm@1.4.0': '6908e037e3a90fd0e12e4da338f1210fe639d05f644dd8efd460310a1800457c',
  'pret.safe@1.4.0': 'b343863761ac6ef084c707e12f8679fde825e0eb76938d65198ce94671d3975a',
  'pret.hybride@1.4.0': '17f0df042ba280c7f1c0609a0046f51e4ecb5aa8463094f4315f5726351c5c32',
  // D-709 : « Suivi des sprints » réglé d'avance, objectif et bilan demandés au passage ; les cinquante-six ci-dessus restent intactes.
  'pret.iterations_courtes@2.5.0': '8eba5a608968317ddb42349cefeca90c2139b10f6812c53cbdbdc34b0af80173',
  'pret.agile@1.5.0': '3bcf7af254fff0b34b6103863523d41f8c32777ac15b6acd5591de3f23e8a109',
  'pret.hybride@1.5.0': 'a412d546d3664e24954616377c8616d0cf6021297300cbf6ccf52633bad342ce',
  // D-803 : anomalies et versions, comptées dans « Suivi des sprints » ; les cinquante-neuf ci-dessus restent intactes.
  'pret.iterations_courtes@2.6.0': 'c83f8803ebf3a12d7fce908953fb5efe176fd9317f4ce2b1dc842cc6f4200165',
  'pret.agile@1.6.0': '2fa2e22303970962077909eb034ca10d6971f03514e7a355b8e8c3201f8440b7',
  'pret.hybride@1.6.0': 'bc6b1ad1d4259c15c67054e3cd3c962aa56c41ceb0e8bc7b32fdd282688192d6',
  // D-811 : registre des enseignements ; D-809 : une méthode par type de projet. Les soixante-deux ci-dessus restent intactes.
  'pret.cycle_v@2.5.0': 'bbad64a938259c97cd1441745d740d0a4b064ff6499ed2a2376c23561b7d3be7',
  'pret.flux@2.5.0': '2cd3e9fd66826552a02911fbeb71d8ef84ee7f8c5e1b857f4c6391063d0c68a8',
  'pret.services@2.5.0': '0b81a017ae1a4a2623c3fb0e05d6785bb5e3eaa68599bcc22a581d068ce3e9e7',
  'pret.agilepm@1.5.0': '1c355b58a859aed35e18d6f62287948351d4ad3fc97e7ed5df8fb88fb9f414a3',
  'pret.safe@1.5.0': '6adfcd7132e46b720c7edeb020dc18858a7dec00b24716859c52a38c089c0622',
  'pret.achat_materiel@1.0.0': '0aca27d1de2eb71e07932d52f76fa5254dbe603b541a414f576e951ff75e50c0',
  'pret.deploiement@1.0.0': 'fce68a08ce6844069f3241c5aa65e8048c8928ff252c65d82141db821b72ddd5',
  'pret.travaux@1.0.0': 'e9ddd7f6f95d72af759f08bc650553d05dabb54158b470bb0410852c46635498',
  'pret.evenement@1.0.0': '0e120b344e578889213b4fcf9c6b4867c2a2092c0eec600f0cba2c5792f63827',
  'pret.accompagnement@1.0.0': 'd06f6f2540b07527f15fc24b36fa1242a5b717b1f9ea03787a0889ff20ee5bd6',
  // D-870 à D-873 : recette du Cycle en V, encart « En retard », noms de rubriques, suivi des livrables. Les soixante-douze ci-dessus restent intactes.
  'pret.cycle_v@2.6.0': 'b79b18373db352988d3c598f27f6bcbdfa3ca62876a2bee5edcd3637516b1016',
  'pret.agile@1.7.0': '61fa2ce300711432e0aa5eb5bd063e8ae78e16e600ce4b1d702a29d9e7a2389c',
  'pret.iterations_courtes@2.7.0': 'a429feaed1dc154c9cb226b319151ef7dcc245d803ed568e6a542339fd21b089',
  'pret.agilepm@1.6.0': 'ebd256d7a093f5a1b5011aecfeb8bef2bdcacb90c6b82e99eb976c65e4483a15',
  'pret.services@2.6.0': 'c92773c724e6efc9b6b2a040c82382dd8363c0ee5d0e7fffca51122aaf3b5d09',
  'pret.safe@1.6.0': '18d0bd306bde57ad48a1bf79fa91af0ba744b8406ec4f40d3c2b27aca2ddf18b',
  'pret.achat_materiel@1.1.0': 'ee3bcc4811739ee575b661f2cd0ae69e2c984194e672fc1ce5d0e4fcd87ee5d6',
  'pret.travaux@1.1.0': '67d790423bed5fde914ac5dce7a3252824361ecc58ea723b1412d079b9feabd7',
  'pret.deploiement@1.1.0': 'ecb020514bc51a9895a8df412c95418bfdf8fa8dabfc449fafe26271dd3aa722',
  'pret.accompagnement@1.1.0': '17874f4d929ad6307ab0d5ff4c3789ac48abbc77edbe046ae666e94b8b063cdb',
  // D-1110 à D-1116 : invités et programme, convocations, plusieurs preuves. Les quatre-vingt-deux ci-dessus restent intactes.
  'pret.deploiement@1.2.0': '3f266db4724800eb2d7c39e51276eeba517092a50ab0d3a12777159eeca25ed2',
  'pret.travaux@1.2.0': '67e3b002cdceb8eddcb3f986e631adeb0cfff1a296d4b6041ef904f030051864',
  'pret.evenement@1.1.0': 'd6fb03671f690cb64099a80c7c844b68c2592204b346788c26aeaf167e6a79a7',
  'pret.accompagnement@1.2.0': 'cb9894ee36a6b923526be83efbb1ec29960147aab0d8056c20d544b6d7250021',
  // D-1343 : journal de chantier. Les versions ci-dessus restent intactes.
  'pret.travaux@1.3.0': '8db395c0e8df387691c47fbd8d4233e31f4984d95ed21d9d84a6c461152c21c1',
  // D-1231 et D-1232 : campagnes de tests du Cycle en V, fin après le début. Les versions ci-dessus restent intactes.
  'pret.cycle_v@2.7.0': '347ed2f6c0b7b6b1c37bc2ff597471bfda1783cd054cebe61fcfc36e8ccb5de7',
  'pret.flux@2.6.0': '46f871136840850e15440bc170fc2a6c5c24010cdd943a7c950737feeb662509',
  'pret.cinq_temps@2.5.0': '6bdaacb65027635f3225b6b6ad9c2675b951f9217e8a82ddabcfc56933938fdf',
  // D-1376 et D-1377 : l'étape de l'événement reprend la date de la fiche ; un incident signalé, à résoudre et résolu.
  'pret.evenement@1.2.0': '65bf238e45d9ca270dbe6e81f03d1fb1ac9233427be8a0c30ee43ec0c478e8bb',
  'pret.services@2.7.0': '7e385e0a6f38afd3e9e161f10bbab285dcfa0d871151d842e577d8c77c4844fd',
  // D-1497 : une carte garde le jour où elle commence et celui où elle finit ; la limite de la fiche vaut pour la colonne.
  'pret.flux@2.7.0': '2a0aaa89c6f2edf6a019f355fe7ca0a444ef643041c7cdb2b4c603967d7aaf07',
};

const EX = 'Valeurs d’exemple, modifiables dans Méthodes';
const MARKS = /ITIL|PRINCE2|PMBOK|PMI\b|PeopleCert|AXELOS/;
const all = METHOD_LIBRARY.map((e) => e.definition);
const typeWith = (def: MethodDefinition, trait: Trait) => def.objectTypes.find((t) => t.traits.includes(trait));

describe('stu-T3a : bibliothèque des méthodes prêtes à l’emploi', () => {
  it('quatre-vingt-treize versions (huit 1.0.0 de stu-T3a et stu-T3b, six 2.0.0 de SM-31 et SM-32, AgilePM et SAFe de SM-36, les dix versions « Registre des documents » de D-265, les dix versions « mots du budget » de D-271, les dix versions « Réserve » de D-294, les dix de la suite de STU-08, les trois de D-709, les trois de D-803, les dix de D-809 et D-811 les dix de D-870 à D-873 les deux de D-1376 et D-1377 et celle de D-1497), clés réservées `pret.`, jamais parmi les méthodes installées d’office (Q-STU-6)', () => {
    expect(all.map((d) => `${d.key}@${d.version}`)).toEqual(expect.arrayContaining(Object.keys(FROZEN)));
    expect(Object.keys(FROZEN)).toHaveLength(93);
    for (const d of all) expect(d.key.startsWith(METHOD_LIBRARY_PREFIX) && isLibraryKey(d.key)).toBe(true);
    expect(BUILTIN_METHODS.some((m) => isLibraryKey(m.key))).toBe(false);
    const ids = all.map((d) => `${d.key}@${d.version}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('empreintes épinglées (version figée)', () => {
    for (const d of all) {
      const id = `${d.key}@${d.version}`;
      const sum = createHash('sha256').update(canonicalJson(d)).digest('hex');
      if (FROZEN[id]) expect(sum, id).toBe(FROZEN[id]);
      else expect(id in FROZEN, `${id} : empreinte à épingler`).toBe(true);
    }
  });

  for (const def of all) {
    describe(def.key, () => {
      it('valide, blocs de modules sans problème avec les validateurs réels, zéro alerte de simulation', () => {
        const v = validateMethodDefinition(def);
        expect(v.issues).toEqual([]);
        expect(validateRisksBlock(def.modules?.risks, def)).toEqual([]);
        expect(validateFinanceBlock(def.modules?.finance, def)).toEqual([]);
        expect(validateMeetingsConfig(def.modules?.meetings).issues).toEqual([]);
        expect(starterBlockIssues(def)).toEqual([]);
        expect(simulateMethod(def).warnings).toBe(0);
      });

      it('socle complet (§3.2) : actions, décisions, réunions, documents, risques, budget, charge, phases, jalons, vues, rôles, départ', () => {
        const action = typeWith(def, 'action');
        expect(action, 'type action').toBeDefined();
        expect(action!.roles?.assignee && (action!.roles?.start || action!.roles?.due)).toBeTruthy();
        expect(typeWith(def, 'decision')).toBeDefined();
        expect(typeWith(def, 'meeting')).toBeDefined();
        expect(typeWith(def, 'document')?.fields.some((f) => f.key === 'nature' && f.type === 'enum')).toBe(true);
        expect(typeWith(def, 'risk')).toBeDefined();
        expect(typeWith(def, 'cost')).toBeDefined();
        const meetings = def.modules?.meetings as { meetingTypes: unknown[] };
        expect(meetings.meetingTypes.length).toBeGreaterThanOrEqual(2);
        expect((def.modules?.finance as { workload?: { types: { typeKey: string }[] } } | undefined)?.workload?.types[0]?.typeKey).toBe(action!.key);
        expect(def.projectFields.some((f) => f.key === 'enveloppe_budgetaire')).toBe(true);
        expect(def.phases.length).toBeGreaterThanOrEqual(2);
        expect(def.phases.some((p) => (p.exit?.checks.length ?? 0) > 0)).toBe(true);
        expect(def.phases.every((p) => (p.deliverableTypes ?? []).length > 0)).toBe(true);
        expect(def.closure?.checks.length).toBeGreaterThan(0);
        expect(def.views.some((v) => v.kind === 'kanban')).toBe(true);
        expect(def.views.some((v) => v.kind === 'timeline')).toBe(true);
        expect(def.views.some((v) => v.kind === 'calendar')).toBe(true);
        expect(def.dashboard?.cards.length).toBeGreaterThan(0);
        expect((def.projectRoles ?? []).length).toBeGreaterThan(0);
        expect(starterItems(def).length).toBeGreaterThanOrEqual(3);
        expect(starterItems(def).length).toBeLessThanOrEqual(8);
      });

      it('valeurs marquées « exemple, modifiable » : description de la méthode et des types porteurs d’exemples', () => {
        expect(def.description).toContain(EX);
        for (const trait of ['risk', 'cost', 'document'] as const) expect(typeWith(def, trait)!.description, trait).toContain(EX);
      });

      it('marques : seulement dans le nom (mention courte) et la description (mention complète en tête) ; nom de 105 caractères au plus', () => {
        expect(def.name.length).toBeLessThanOrEqual(105);
        const { name, description, ...rest } = def;
        expect(JSON.stringify(rest)).not.toMatch(MARKS);
        const mark = name.match(MARKS)?.[0];
        if (mark) {
          expect(name).toMatch(new RegExp(`\\(inspirée (?:de |du |d’)${mark}®[^)]*\\)$`));
          expect(description).toMatch(new RegExp(`^${mark}® est une marque déposée (?:de |du )`));
          expect(description).toContain('n’est ni affiliée ni approuvée');
        } else {
          expect(description).not.toMatch(MARKS);
        }
      });

      it('aucune règle d’organisation, aucun livrable « Expression de besoin », aucun nom de méthode fournie', () => {
        const text = JSON.stringify(def);
        expect(text).not.toMatch(/Expression[ _]de[ _]besoin|Expression_Besoin/i);
        expect(`${def.name} ${def.description}`).not.toMatch(/Méthode simple|Méthode par phases|Méthode vierge/);
      });
    });
  }

  it('origine « prête à l’emploi » seulement pour le contenu exact ; états d’une entrée dans l’espace', () => {
    const entry = METHOD_LIBRARY[0]!;
    expect(matchesLibrary(entry.definition)).toBe(true);
    expect(matchesLibrary({ ...entry.definition, name: 'Autre' })).toBe(false);
    expect(matchesLibrary({ ...entry.definition, version: '9.9.9' })).toBe(false);
    const summary = (status: 'draft' | 'published' | 'deprecated') =>
      [{ key: entry.definition.key, version: entry.definition.version, status }] as unknown as Parameters<typeof libraryEntryState>[1];
    expect(libraryEntryState(entry, [], null)).toBe('absent');
    expect(libraryEntryState(entry, summary('published'), true)).toBe('added');
    expect(libraryEntryState(entry, summary('deprecated'), true)).toBe('deprecated');
    expect(libraryEntryState(entry, summary('published'), false)).toBe('key_taken');
    expect(libraryEntryState(entry, summary('draft'), null)).toBe('key_taken');
  });

  it('témoin : un bloc des risques absent est détecté par ces contrôles', () => {
    const def = structuredClone(METHOD_LIBRARY[0]!.definition);
    delete def.modules!.risks;
    expect(validateRisksBlock(def.modules?.risks, def).length).toBeGreaterThan(0);
  });
});
