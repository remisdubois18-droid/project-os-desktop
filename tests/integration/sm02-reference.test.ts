/**
 * SM-02, étape 1 — référence de non-régression des 19 méthodes fournies (D-139, B-§38 de la matrice du Studio).
 * Fige ce que le moteur tire AUJOURD'HUI de chaque méthode (étapes, jalons, prérequis, livrables, réunions, éléments de
 * départ, simulation, évaluation sur projet vide, projet neuf créé par l'API réelle), défauts compris.
 *
 * Mode écriture réservé au script `scripts/fixtures/regenerer-reference-studio.mjs` (variable `SM02_ECRIRE_DANS`) : il
 * écrit la référence calculée dans un dossier temporaire ; c'est le script, pas l'essai, qui exige une ligne d'`ECARTS.md`
 * pour tout changement. Sans cette variable, l'essai compare à `tests/fixtures/studio-reference/` et échoue au moindre écart.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import { starterPublicationIssues } from '../../src/core/studio/starter-items';
import { simulateMethod } from '../../src/core/studio/simulation';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';
import { calculerReference, methodesFournies, nomFichier, serialiser } from '../fixtures/studio-reference/calculer-reference';

const DOSSIER = join(__dirname, '..', 'fixtures', 'studio-reference');

/** Les 131 méthodes fournies à ce jour (dont AgilePM et SAFe de SM-36, les dix versions « Registre des documents » de D-265, les dix versions « mots du budget » de D-271 et les dix versions « Réserve » de D-294, plus builtin.phases 1.4.0, builtin.simple 1.7.0 et builtin.phases 1.5.0, puis builtin.simple 1.8.0 et builtin.phases 1.6.0 de D-335, puis builtin.simple 1.9.0 et builtin.phases 1.7.0 de D-352, puis builtin.simple 1.10.0 et builtin.phases 1.8.0 de D-362, puis builtin.simple 1.11.0 et builtin.phases 1.9.0 du chantier F3, puis builtin.simple 1.12.0 et builtin.phases 1.10.0 du chantier C7, puis builtin.simple 1.13.0 et builtin.phases 1.11.0 du lot S6, puis STU-08 et sa suite, puis builtin.simple 1.15.0 et builtin.phases 1.13.0 de mots-finaux, puis builtin.simple 1.16.0 et builtin.phases 1.14.0 de D-674, puis Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 de D-709, puis builtin.simple 1.17.0 et builtin.phases 1.15.0, livrées, puis Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0 de D-803, puis builtin.simple 1.18.0 et builtin.phases 1.16.0, livrées avec la 0.10.5, puis les onze versions de D-870 à D-873) : une entrée de plus ou de moins impose de revoir la référence (et `ECARTS.md`). */
const ATTENDUES = [
  'builtin.simple@1.17.0', 'builtin.simple@1.16.0', 'builtin.simple@1.15.0', 'builtin.simple@1.14.0', 'builtin.simple@1.13.0', 'builtin.simple@1.12.0', 'builtin.simple@1.11.0', 'builtin.simple@1.10.0', 'builtin.simple@1.9.0', 'builtin.simple@1.8.0', 'builtin.simple@1.7.0', 'builtin.simple@1.6.0', 'builtin.simple@1.3.0', 'builtin.simple@1.2.0', 'builtin.simple@1.1.0', 'builtin.simple@1.0.0',
  'builtin.phases@1.15.0', 'builtin.phases@1.14.0', 'builtin.phases@1.13.0', 'builtin.phases@1.12.0', 'builtin.phases@1.11.0', 'builtin.phases@1.10.0', 'builtin.phases@1.9.0', 'builtin.phases@1.8.0', 'builtin.phases@1.7.0', 'builtin.phases@1.6.0', 'builtin.phases@1.5.0', 'builtin.phases@1.4.0', 'builtin.phases@1.3.0', 'builtin.phases@1.0.0',
  'builtin.blank@1.2.0', 'builtin.blank@1.1.0', 'builtin.blank@1.0.0',
  'builtin.board@1.0.0', 'builtin.board@1.2.0',
  'pret.etapes@1.0.0', 'pret.iterations_courtes@1.0.0', 'pret.flux@1.0.0', 'pret.cycle_v@1.0.0',
  'pret.services@1.0.0', 'pret.agile@1.0.0', 'pret.cinq_temps@1.0.0', 'pret.hybride@1.0.0',
  // SM-31 et SM-32 : nouvelles versions 2.0.0, à côté des 1.0.0.
  'pret.etapes@2.0.0', 'pret.cinq_temps@2.0.0', 'pret.iterations_courtes@2.0.0', 'pret.flux@2.0.0', 'pret.cycle_v@2.0.0', 'pret.services@2.0.0',
  'pret.agilepm@1.0.0', 'pret.safe@1.0.0', // SM-36
  // METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-264, D-265) : dix versions nouvelles, vue « Documents » renommée « Registre des documents ».
  'pret.etapes@2.1.0', 'pret.cinq_temps@2.1.0', 'pret.iterations_courtes@2.1.0', 'pret.flux@2.1.0', 'pret.cycle_v@2.1.0', 'pret.services@2.1.0',
  'pret.agile@1.1.0', 'pret.agilepm@1.1.0', 'pret.safe@1.1.0', 'pret.hybride@1.1.0',
  // METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) : dix versions nouvelles, mots du budget
  'pret.etapes@2.2.0', 'pret.cinq_temps@2.2.0', 'pret.iterations_courtes@2.2.0', 'pret.flux@2.2.0', 'pret.cycle_v@2.2.0', 'pret.services@2.2.0',
  'pret.agile@1.2.0', 'pret.agilepm@1.2.0', 'pret.safe@1.2.0', 'pret.hybride@1.2.0',
  // Mandat D-288, tranche CH-RD-M (D-294) : dix versions nouvelles, type « Réserve » et rôle « réserves »
  'pret.etapes@2.3.0', 'pret.cinq_temps@2.3.0', 'pret.iterations_courtes@2.3.0', 'pret.flux@2.3.0', 'pret.cycle_v@2.3.0', 'pret.services@2.3.0',
  'pret.agile@1.3.0', 'pret.agilepm@1.3.0', 'pret.safe@1.3.0', 'pret.hybride@1.3.0',
  // Suite de STU-08 (choix du propriétaire du 2026-12-23) : rubriques du procès-verbal de mise en production et du dossier d'exploitation
  'pret.etapes@2.4.0', 'pret.cinq_temps@2.4.0', 'pret.iterations_courtes@2.4.0', 'pret.flux@2.4.0', 'pret.cycle_v@2.4.0', 'pret.services@2.4.0',
  'pret.agile@1.4.0', 'pret.agilepm@1.4.0', 'pret.safe@1.4.0', 'pret.hybride@1.4.0',
  // D-709 : trois versions nouvelles, « Suivi des sprints » réglé d'avance
  'pret.iterations_courtes@2.5.0', 'pret.agile@1.5.0', 'pret.hybride@1.5.0',
  // D-803 : trois versions nouvelles, anomalies et versions
  'pret.iterations_courtes@2.6.0', 'pret.agile@1.6.0', 'pret.hybride@1.6.0',
  // D-811 : cinq versions nouvelles, registre des enseignements ; D-809 : cinq méthodes par type de projet
  'pret.cycle_v@2.5.0', 'pret.flux@2.5.0', 'pret.services@2.5.0', 'pret.agilepm@1.5.0', 'pret.safe@1.5.0',
  'pret.achat_materiel@1.0.0', 'pret.deploiement@1.0.0', 'pret.travaux@1.0.0', 'pret.evenement@1.0.0', 'pret.accompagnement@1.0.0',
  // Remise de la 0.10.5 : revue par type de projet
  'builtin.simple@1.18.0', 'builtin.phases@1.16.0',
  // D-870 à D-873 : recette, tableau de bord, noms de rubriques et suivi des livrables
  'builtin.phases@1.17.0',
  'pret.cycle_v@2.6.0', 'pret.agile@1.7.0', 'pret.iterations_courtes@2.7.0', 'pret.agilepm@1.6.0', 'pret.services@2.6.0',
  'pret.safe@1.6.0', 'pret.achat_materiel@1.1.0', 'pret.travaux@1.1.0', 'pret.deploiement@1.1.0', 'pret.accompagnement@1.1.0',
  // D-1110 à D-1116 : invités et programme, convocations, plusieurs preuves
  'pret.deploiement@1.2.0', 'pret.travaux@1.2.0', 'pret.evenement@1.1.0', 'pret.accompagnement@1.2.0',
  // D-1343 : journal de chantier
  'pret.travaux@1.3.0',
  // D-1231 et D-1232 : fin après le début, campagnes de tests du Cycle en V
  'builtin.board@1.3.0', 'pret.cycle_v@2.7.0', 'pret.flux@2.6.0', 'pret.cinq_temps@2.5.0',
  // D-1376 et D-1377 : date de l'événement suivie, incident daté
  'pret.evenement@1.2.0', 'pret.services@2.7.0',
  // D-1497 : dates d'une carte posées par son statut
  'pret.flux@2.7.0',
];

describe('SM-02 — référence des 58 méthodes fournies', () => {
  it('le catalogue compte exactement les 58 méthodes attendues (clé@version)', () => {
    const vues = methodesFournies().map((m) => `${m.definition.key}@${m.definition.version}`);
    expect(vues).toHaveLength(132); // + Kanban 2.7.0 (D-1497) ; + Événement 1.2.0 et Services 2.7.0 (D-1376, D-1377) ; + Tableau libre 1.3.0, Kanban 2.6.0, Management de projet 2.5.0 et Cycle en V 2.7.0 (D-1231, D-1232) ; + quatre versions de D-1110 à D-1116 ; + phases 1.17.0 et dix versions de D-870 à D-873 ; + simple 1.18.0 et phases 1.16.0 (remise de la 0.10.5) ; + cinq méthodes par type de projet (D-809) et cinq versions avec les enseignements (D-811) ; + Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + simple 1.16.0 et phases 1.14.0 (D-674) ; + simple 1.15.0 et phases 1.13.0 (mots-finaux) ; + dix versions de la bibliothèque et builtin.blank 1.2.0 (suite de STU-08) ; + phases 1.12.0 (STU-08) + simple 1.14.0 (STU-08) ; 47 + onze versions de D-294 + simple 1.7.0 et phases 1.5.0 (FUN-01) + simple 1.8.0 et phases 1.6.0 (D-335) + simple 1.9.0 et phases 1.7.0 (D-352) + simple 1.10.0 et phases 1.8.0 (D-362) + simple 1.11.0 et phases 1.9.0 (F3) + simple 1.12.0 et phases 1.10.0 (C7) + simple 1.13.0 et phases 1.11.0 (S6)
    expect([...vues].sort()).toEqual([...ATTENDUES].sort());
  });

  // Deux calculs de toutes les méthodes : 8 à 16 s sur GitHub, et un peu plus à chaque méthode ajoutée ; la limite commune (20 s) ne suffit plus.
  it('la référence calculée est identique à celle du dépôt, et identique deux fois de suite', { timeout: 60_000 }, async () => {
    const premiere = await calculerReference();
    const seconde = await calculerReference();
    const noms = Object.keys(premiere).sort();
    expect(noms).toHaveLength(132); // + Kanban 2.7.0 (D-1497) ; + Événement 1.2.0 et Services 2.7.0 (D-1376, D-1377) ; + Tableau libre 1.3.0, Kanban 2.6.0, Management de projet 2.5.0 et Cycle en V 2.7.0 (D-1231, D-1232) ; + quatre versions de D-1110 à D-1116 ; + phases 1.17.0 et dix versions de D-870 à D-873 ; + simple 1.18.0 et phases 1.16.0 (remise de la 0.10.5) ; + cinq méthodes par type de projet (D-809) et cinq versions avec les enseignements (D-811) ; + Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + simple 1.16.0 et phases 1.14.0 (D-674) ; + simple 1.15.0 et phases 1.13.0 (mots-finaux) ; + dix versions de la bibliothèque et builtin.blank 1.2.0 (suite de STU-08) ; + phases 1.12.0 (STU-08) + simple 1.14.0 (STU-08) ; 47 + onze versions de D-294 + simple 1.7.0 et phases 1.5.0 (FUN-01) + simple 1.8.0 et phases 1.6.0 (D-335) + simple 1.9.0 et phases 1.7.0 (D-352) + simple 1.10.0 et phases 1.8.0 (D-362) + simple 1.11.0 et phases 1.9.0 (F3) + simple 1.12.0 et phases 1.10.0 (C7) + simple 1.13.0 et phases 1.11.0 (S6)
    // (1) deux calculs successifs : mêmes octets.
    for (const nom of noms) expect(serialiser(seconde[nom]), nom).toBe(serialiser(premiere[nom]));

    const ecrire = process.env.SM02_ECRIRE_DANS;
    if (ecrire !== undefined && ecrire !== '') {
      mkdirSync(ecrire, { recursive: true });
      for (const nom of noms) writeFileSync(join(ecrire, nom), serialiser(premiere[nom]));
      return;
    }
    // (2) contre le dépôt : mêmes fichiers, mêmes octets.
    const surDisque = readdirSync(DOSSIER).filter((f) => f.endsWith('.json')).sort();
    expect(surDisque).toEqual(noms);
    for (const nom of noms) expect(readFileSync(join(DOSSIER, nom), 'utf8'), nom).toBe(serialiser(premiere[nom]));
  });

  it('une méthode fournie est valide et le nom de fichier de chaque version est distinct', () => {
    const noms = methodesFournies().map((m) => nomFichier(m.definition));
    expect(new Set(noms).size).toBe(noms.length);
  });

  it('le jeu volumineux du §33 (×1 et ×3, deux formes) a les comptes annoncés et est déterministe ; limites actuelles des blocs de modules constatées', () => {
    for (const facteur of [1, 3] as const) {
      for (const types of ['options', 'types'] as const) {
        const def = methodeVolumineuse({ types, facteur });
        expect(canonicalJson(methodeVolumineuse({ types, facteur })), `${types} ×${facteur} déterministe`).toBe(canonicalJson(def));
        expect(def.phases).toHaveLength(30 * facteur);
        expect(def.objectTypes.reduce((n, t) => n + (t.rules?.length ?? 0), 0)).toBe(100 * facteur);
        expect((def.modules!.meetings as { meetingTypes: unknown[] }).meetingTypes).toHaveLength(50 * facteur);
        const livrables = types === 'options' ? def.objectTypes.find((t) => t.key === 'livrable')!.fields.find((f) => f.key === 'sorte')!.options!.length : def.objectTypes.filter((t) => t.key.startsWith('livrable_')).length;
        expect(livrables).toBe(200 * facteur);
        // Validation structurelle d'aujourd'hui : acceptée aux deux facteurs (les blocs de modules ont leur propre contrôle).
        const v = validateMethodDefinition(def);
        expect(v.ok, `${types} ×${facteur} : ${v.ok ? '' : JSON.stringify(v.issues.slice(0, 2))}`).toBe(true);
        expect(simulateMethod(def).findings).toEqual([]);
        // Blocs de modules : le ×1 passe ; le ×3 dépasse les 50 types de réunion et 50 éléments de départ que le moteur accepte
        // aujourd'hui (constaté, non corrigé : SM-04 pose les bornes ×3, ARB-I-19).
        const problemes = starterPublicationIssues(def).length + validateMeetingsConfig(def.modules!.meetings).issues.length;
        if (facteur === 1) expect(problemes).toBe(0);
        else expect(problemes).toBeGreaterThan(0);
      }
    }
    // Le ×3 aux modules plafonnés à 50 : sans aucun problème de bloc, pour mesurer la taille sans cette limite.
    const plafonne = methodeVolumineuse({ types: 'options', facteur: 3, modulesPlafonnes: true });
    expect(plafonne.phases).toHaveLength(90);
    expect(validateMethodDefinition(plafonne).ok).toBe(true);
    expect(starterPublicationIssues(plafonne).length + validateMeetingsConfig(plafonne.modules!.meetings).issues.length).toBe(0);
  });
});
