# Suivi de réalisation — UC → tranche → responsable → état → preuve

Mis à jour le 2026-09-26 par la coordination. Statuts : `non commencé`, `en conception`, `en développement`,
`intégré`, `vérifié`, `bloqué` (`DELIVERY_PLAN.md`). « Vérifié » = parcours e2e réussi dans l'application assemblée ;
pour UC-01, la vérification sur Windows reste à faire (voir `VERIFICATION_WINDOWS.md`).

## Tranches

| Tranche | Contenu | État | Preuve |
|---|---|---|---|
| T1 — socle et première tranche complète | Espace local → méthode simple → projet → action → Liste/Kanban/Planning/Calendrier → fermeture → réouverture | **Intégrée et vérifiée sous Linux** (sources et application empaquetée) | `npm run verify` : 65 tests unitaires/intégration, 6 parcours e2e ; e2e sur `release/linux-unpacked` |
| T1-W — installateur Windows | NSIS par utilisateur | Installateur **construit** dans le Cloud (111 Mo, commit 1917871, SHA-256 `66b24c26…62bed`) et **transmis** en 4 morceaux ; **exécution sur Windows non vérifiée** | `npm run dist:win` ; vérification : option A ou B de `VERIFICATION_WINDOWS.md` |
| T2 — cockpit (coordination) | Onglet « Tableau de bord » du projet | **Intégré, vérifié sous Linux** (hors jalons, faute de type jalon fourni) | `tests/unit/cockpit.test.ts`, `tests/e2e/cockpit.spec.ts` |
| T4 — migration de méthode (coordination) | Examen d'impact, migration acceptée, instantané et retour arrière | **Intégré, vérifié sous Linux** | `tests/integration/project-migration.test.ts`, `tests/e2e/migration.spec.ts`, test de mise à jour d'un espace ancien |
| T3 — règles, calculs, dérogations (coordination) | Champs calculés, contrôles, comparaison entre champs, dérogations ; méthode simple 1.2.0 | **Intégré, exécution vérifiée sous Linux** | `tests/unit/rules-formulas.test.ts`, `tests/integration/rules.test.ts`, `tests/e2e/rules.spec.ts` |
| Vague 3 — chantiers A, B, C | Résilience, Studio, Réunions | En cours dans 3 sessions Cloud | `docs/chantiers/` |

## Cas d'usage

| UC | Intitulé court | Tranche / chantier | Responsable | État | Preuve ou limite |
|---|---|---|---|---|---|
| UC-01 | Installer et lancer | T1 / T1-W | Coordination | intégré | Lancement sans serveur vérifié (Linux, sources + empaqueté). Installateur Windows construit ; à vérifier sur Windows |
| UC-02 | Espace local | T1 | Coordination | vérifié (Linux) | e2e `tranche1.spec.ts` (réouverture automatique après redémarrage) ; `workspace.test.ts` (verrou, dossier invalide, base endommagée, version plus récente) |
| UC-03 | Sauvegarde, export, restauration | Chantier A | A | en développement | — |
| UC-04 | Choisir une méthode | T1 | Coordination | vérifié (Linux) | e2e choix explicite méthode simple et méthode vierge ; méthode et version épinglées |
| UC-05 | Créer un projet guidé/expert | T1 | Coordination | vérifié (Linux) | e2e : nom seul suffit ; paramètres avancés (code, version, champs) conservés. Limite : aide contextuelle minimale |
| UC-06 | Importer un projet | Vague 5 | — | non commencé | Provenance « import » prévue au contrat |
| UC-07 | Objets, champs, relations | Noyau T1 + chantier B | Coordination / B | en développement | Noyau : champs validés, références contrôlées, nouveau champ sans code (`methods.test.ts`). Studio : chantier B |
| UC-08 | Formulaires, vues, tableaux de bord | Noyau T1 + B | Coordination / B | en développement | Vues pilotées par la méthode. Formulaires et tableaux de bord : à faire |
| UC-09 | Phases, livrables, jalons, rôles | B (déclaratif) + vague 4 | B / F | en conception | Phases déclaratives seulement |
| UC-10 | États et transitions | Noyau T1 + B | Coordination / B | en développement | Exécution vérifiée (e2e : blocage expliqué ; commentaire obligatoire). Définition dans le Studio : chantier B |
| UC-11 | Règles, calculs, dérogations | T3 (coordination) + B | Coordination / B | en développement | Exécution **vérifiée** (e2e `rules.spec.ts` : durée calculée, contrôle bloquant, alerte, dérogation tracée ; tests unitaires et d'intégration). Reste : saisie des formules, contrôles et dérogations dans le Studio |
| UC-12 | Simuler une méthode | Chantier B | B | en développement | — |
| UC-13 | Publier, versionner, importer | Noyau T1 + B | Coordination / B | en développement | Noyau : publication immuable, import sans remplacement silencieux (`methods.test.ts`). Interface : B |
| UC-14 | Migration de méthode | T4 (coordination) | Coordination | vérifié (Linux) | e2e `migration.spec.ts` : impact présenté, migration acceptée, retour arrière ; intégration : correspondances d'états obligatoires, pertes de valeurs à confirmer (conservées dans l'historique), type supprimé bloquant, retour arrière refusé après modification |
| UC-15 | Cockpit | T2 (coordination) | Coordination | intégré | e2e `cockpit.spec.ts` : avancement, retards, blocages (indicateur `blocked` de la méthode), prochaine action, décisions attendues, prochaine réunion, propositions, activité, depuis les données réelles. Jalons : calcul testé (unitaire), aucun type jalon dans les méthodes fournies avant UC-09/UC-20 |
| UC-16 | Actions multi-vues | T1 | Coordination | vérifié (Linux) | e2e : A-1 modifiée dans la liste et dans le Kanban, identique dans les 4 vues |
| UC-17 | Risques | Vague 4 | E | non commencé | Trait `risk` réservé |
| UC-18 | Budget, achats, ressources | Vague 4 | E | non commencé | Modèle de ressources : question ouverte (A5) |
| UC-19 | Changement majeur | Vague 4 | F | non commencé | — |
| UC-20 | Valider un jalon | Vague 4 | F | non commencé | — |
| UC-21 | Portefeuille | Vague 5 | H | non commencé | Liens inter-projets à ajouter au contrat |
| UC-22 | Clôturer et archiver | Vague 4 | F | en conception | Projet clôturé en lecture seule dans le noyau (non exposé) |
| UC-23 | Modèles documentaires | Vague 4 | D | non commencé | Formats à arbitrer (A4) |
| UC-24 | Lier modèle et champs | Vague 4 | D | non commencé | — |
| UC-25 | Générer un document | Vague 4 | D | non commencé | — |
| UC-26 | Ouvrir avec un éditeur | Vague 4 | D | en conception | `shell.openPath` restreint à l'espace (réalisé) |
| UC-27 | Statut, version, recherche | Vague 4 | D | non commencé | — |
| UC-28 | Divergence documentaire | Vague 4 | D | non commencé | — |
| UC-29 | Préparer une réunion | Chantier C | C | en développement | — |
| UC-30 | Tenir une réunion | Chantier C | C | en développement | Sans enregistrement audio (A6) |
| UC-31 | Transcrire | Vague 5 | G | bloqué | Confidentialité et conservation à arbitrer (A6) |
| UC-32 | Compte rendu par type | Chantier C | C | en développement | Manuel (sans IA) |
| UC-33 | Examiner les propositions | Noyau T1 + C | Coordination / C | en développement | Noyau : acceptation/rejet humains (`items.test.ts`). Interface : C |
| UC-34 | Source, doublons, contradictions | Chantier C | C | en développement | Extrait source conservé par le noyau |
| UC-35 | Intégrer les éléments validés | Noyau T1 + C | Coordination / C | en développement | Noyau : objet créé avec provenance + lien vers la réunion |
| UC-36 | Comptes, rôles, droits | Vague 5 | H | en conception | Modèle à arbitrer (A5) |
| UC-37 | Historique | Noyau T1 + A | Coordination / A | intégré | Journal en ajout seul (déclencheurs SQL), historique projet et objet (e2e après redémarrage). Écran d'audit : A |
| UC-38 | Extensions | Vague 5 | G | non commencé | — |
| UC-39 | Connecteurs | Vague 6 | H | non commencé | — |
| UC-40 | Fournisseurs | Vague 5 | G | non commencé | — |
| UC-41 | Assistants IA | Vague 5 | G | non commencé | Facultatif (D-07) |
| UC-42 | Collaboration future | Préparation continue | Coordination | en conception | UUID v7, journal d'événements, contrôle de révision |

## Parcours transversaux de recette

| Parcours | État |
|---|---|
| 1. Sans IA (installer → … → clôture) | Partiel : jusqu'aux vues ; documents, réunion manuelle et clôture à venir |
| 2. Méthode personnalisée | Partiel : noyau prêt (brouillon, publication, projet épinglé) ; Studio : chantier B |
| 3. Réunion assistée | Non commencé (C puis G) |
| 4. Résilience | Partiel : réouverture ; sauvegarde/restauration : chantier A |
| 5. Extension | Non commencé |

## Points bloquants et actions attendues de vous

Voir `ANALYSE.md` §5 (arbitrages A1 à A8). Action concrète la plus utile maintenant : exécuter la recette Windows
(option A, 5 minutes) avec l'installateur fourni.
