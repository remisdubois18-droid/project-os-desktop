# Recette finale du Studio — liste du §45 (SM-34)

**Statut** : liste cochée **sur preuve exécutée sous Linux** seulement. Une case n’est cochée (☑) que si un essai ou une commande l’établit, cité ; sinon ☐ avec la raison. **Aucune personne n’a fait cette recette ; rien n’est essayé sous Windows.** Les résultats d’ensemble sont en fin de page.

Légende : ☑ prouvé par essai exécuté (Linux) · ◐ prouvé en partie (écart dit) · ☐ non fait / non prouvable ici.

## Fonctionnel

| Entrée du §45 | Case | Preuve (essai, parcours) | Limite |
|---|---|---|---|
| Création | ☑ | `tests/e2e/sm30-recette-principale.spec.ts`, `sm25-assistant.spec.ts` (assistant « Créer ma méthode » en 7 pages), `tests/integration/sm30-chaine-studio-projet.test.ts` | |
| Modification | ☑ | `sm09-frise-etapes.spec.ts`, `sm14-points.spec.ts`, `sm17-documents-attendus.spec.ts`, `sm20-reunions-attendues.spec.ts`, `sm22-regles.spec.ts` | |
| Duplication | ☑ | `sm12-galerie.spec.ts` (copie d’une méthode), `tests/unit/sm12-galerie.test.ts` | |
| Publication | ☑ | `sm10-problemes-publication.spec.ts`, `sm30-recette-principale.spec.ts`, `tests/integration/sm29-publication-modeles.test.ts` | |
| Archivage | ☑ | `sm11-versions.spec.ts`, `tests/integration/sm11-versions.test.ts` | |
| Versionnement | ☑ | `sm11-versions.spec.ts`, `sm16-ce-qui-change.spec.ts`, `tests/integration/sm13-cycle-v2.test.ts` | |
| Règles | ☑ | `sm22-regles.spec.ts`, `tests/unit/sm22-regles-evaluation.test.ts`, `sm22-regles-retroactif.test.ts`, `tests/integration/sm22-regles-moteur.test.ts` | Une question rendue obligatoire par une règle n’est pas bloquante au passage (Q3 aux questions) |
| Criticité | ☑ | `sm15-criticite.spec.ts`, `tests/integration/sm15-criticite-cycle.test.ts` | |
| Simulation | ☑ | `sm23-essai-scenarios.spec.ts`, `tests/unit/sm23-scenarios.test.ts`, `tests/integration/sm23-essai-parite-moteur.test.ts` | L’essai joue les règles et les points, pas les prérequis propres d’une étape (SM-23 D3, limite dite) |
| Import / export | ☑ | `sm18-fichier-v2.spec.ts`, `tests/integration/sm18-import.test.ts`, `sm31-export-import.test.ts`, `tests/unit/sm13-fichier-methode.test.ts` | |
| Migration (changement de version d’un projet) | ☑ | `sm26-changement-version.spec.ts`, `tests/integration/sm26-changement-version.test.ts` | |

## UX

| Entrée du §45 | Case | Preuve | Limite |
|---|---|---|---|
| Utilisateur débutant | ☐ | Test A en **7 actions** mesuré par `sm30-tests-a-e.spec.ts` (visé : 7, plafond : moins de 10) | **Il faut une personne non informaticienne** (§48, ARB-R-13) : non faite. Le parcours automatique n’est qu’un signal |
| Utilisateur expert | ☐ | Parcours B à F de `sm30-tests-a-e.spec.ts` | Idem : une personne |
| Erreurs compréhensibles | ◐ | Messages épinglés par `sm10-problemes-publication.spec.ts`, `tests/unit/sm10-issue-text.test.ts`, `sm24-controles.test.ts` | L’audit §57 écrit onze défauts mineurs, dont huit de texte (M-1 à M-8, `AUDIT_FINAL_SM34.md`) ; aucun n’efface une information |
| Navigation claire | ◐ | `sm29-accessibilite.spec.ts` (focus, contraste), `sm29-petit-ecran.spec.ts` | Aucune relecture humaine ; thème sombre absent (Q1) |

## Technique

| Entrée du §45 | Case | Preuve | Limite |
|---|---|---|---|
| Persistance | ☑ | `tests/integration/sm21-restauration-studio.test.ts`, `sm34-retour-arriere.test.ts` | |
| Performances | ☑ | `sm29-performance.spec.ts`, `tests/unit/sm29-performance-noyau.test.ts` (seuils du §33 ratifiés, D-210) ; 1000 règles validées en environ 55 ms (relevé de l’audit) | Mesures sous Linux, conteneur ; non sous Windows |
| Intégrité | ☑ | `sm21-mise-a-jour.test.ts` (chaque ligne d’avant retrouvée), `sm02-espace-reference.test.ts`, `sm26-parite-attendus.test.ts` | |
| Migration (base) | ☑ | `core.0014` à `core.0017` et `documents.0005` : `sm21-mise-a-jour`, `sm34-retour-arriere`, `sm11-migration-0014.test.ts` ; migration forcée à échouer : espace utilisable | Aucune migration ne s’annule (sens unique, dit) |
| Sécurité | ◐ | `sm08-confidentialite.test.ts`, `sm14/17/20-confidentialite.test.ts`, `sm05-journal-technique.test.ts` ; audit §57 : liste blanche du journal, fichier non fiable borné | Revue indépendante par un agent, un passage ; aucune revue de sécurité officielle |

## Compatibilité

| Entrée du §45 | Case | Preuve | Limite |
|---|---|---|---|
| Installation propre | ☑ | `tests/integration/sm34-retour-arriere.test.ts` (espace neuf : toutes les migrations, remplir, sauvegarder, restaurer) | Paquet installé non rejoué ici (`dist:linux` / `dist:win` non exécutés) |
| Mise à jour | ☑ | `sm21-mise-a-jour.test.ts`, `sm34-retour-arriere.test.ts` (espace « avant Studio » de SM-02) | **Version précédente du logiciel non rejouée** (aucune désignée) ; le fichier d’espace fabriqué avant `core.0014` tient lieu |
| Anciens projets | ☑ | `sm11-espace-avant-studio.test.ts`, `sm02-reference.test.ts` (19 méthodes fournies : parité), `sm13-fichier-projet.test.ts` | |
| Anciennes méthodes | ☑ | `tests/unit/sm13-lecteur.test.ts` (v1 lue à l’identique), `sm13-cycle-v2.test.ts` (v1 inchangée), `git diff 10a66ffd0 HEAD -- src/core/methods` vide | |

## §46 — mise en production : les cinq zéros

| Critère | État | Preuve |
|---|---|---|
| 0 test critique en échec | ◐ | Voir « Résultats » : les échecs sont ceux, connus, du conteneur (`formats-matrix`, `documents-one`, `formats-pieces`, `one-wasm-*`), tous hors Studio, plus un essai de portée du contrôle des chevauchements que mes fermetures de registre ont rendu rouge, **corrigé** |
| 0 migration non testée | ☑ | Cinq migrations, essais cités ci-dessus |
| 0 vulnérabilité critique connue | ☑ | `npm audit` : 0 critique, 0 haute ; 9 alertes moyennes ou basses dans l’outil de construction (`AUDIT_DEPENDANCES_SM34.md`) |
| 0 erreur bloquante connue | ◐ | `AUDIT_FINAL_SM34.md` : aucun défaut bloquant prouvé, par **un seul** auditeur en un seul passage, sans suite complète ; revue d'intégration g42 (D-212) : aucune régression trouvée |
| 0 perte fonctionnelle identifiée | ☑ | Parité SM-02 (`sm02-reference`), `git diff` des méthodes fournies vide |

**Le §46 n’est tenu qu’en partie** : sur les preuves exécutables sous Linux, avec les échecs classés connus du conteneur (ligne « 0 test critique en échec » : ◐) et un seul audit (ligne « 0 erreur bloquante connue » : ◐) — corrigé à l’intégration g42 (D-212). Il n’autorise pas à lui seul une diffusion** : la recette humaine (débutant, expert), l’essai Windows et les questions du propriétaire sont ouverts.

## Résultats d’ensemble (exécutés le 2026-11-12, conteneur Linux)

- `npm run typecheck` : 0 erreur. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : sortie 0.
- vitest complet (`npx vitest run`) : **1 408 fichiers, 1 398 réussis, 3 ignorés, 7 en échec ; 15 507 essais, 15 339 réussis, 147 ignorés, 1 échec attendu, 20 échecs**. Échecs : `documents-one` (4), `formats-pieces` (intégration 1, unité 1), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2) — **fichiers connus du conteneur**, causes lues : module wasm de ONE absent (`build/one/win32-x64/project-os-one.wasm`) — plus `controle-chevauchements-portee` (1), **rendu rouge par SM-34** (Q devenue close n’avait plus de constat), corrigé puis relancé : 4 sur 4 verts.
- e2e complet (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs`, 41,9 min) : **557 réussis, 7 ignorés, 2 échecs** : `documents-one` (connu du conteneur) et `f1b-signature-fichier` (nouveau dans ce passage ; **2 sur 2 verts relancé seul** : instable sous la charge de la machine, non attribué au Studio).
- Spec de qualité `tests/qualite/studio-performance.spec.ts` (R6, relevés communs) : 2 sur 2 réussis.
- Les parcours cités ci-dessus (sm09 à sm30, sm33) font partie des 557 réussis.
