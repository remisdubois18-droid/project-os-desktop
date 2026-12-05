# AP-FINALISATION — Assistants : derniers écrans, nettoyage du serveur, traces sans texte du modèle, classes nommées

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; reprend les restes du chantier
  AP (assistants de projet et d'administration, session de domaine du 2026-10-20), d'après son bilan de reprise
  `docs/chantiers/bilans-2026-12-05/AP.md` (lecture seule) ; passage CH-310. AP est clos à cette inscription : sa zone
  (`src/core/providers/**`, `src/backend/modules/providers/**`, `src/renderer/features/providers/**`) et ses restes passent ici.
  *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- **Tranches lancées maintenant, en parallèle** (fichiers disjoints, vérifiés ci-dessous) : **AP-FIN-A** (écrans, niveau 2, Sonnet
  5.5, effort moyen), **AP-FIN-B1** (nettoyage du serveur et mention de l'Administration, niveau 2, Sonnet 5.5, effort moyen),
  **AP-FIN-C** (trace de l'extraction sans texte du modèle, niveau 3, Fable 5.2, effort moyen : données personnelles). Branches
  `claude/ap-fin-a`, `claude/ap-fin-b1`, `claude/ap-fin-c`, parties de `claude/orch-sauvegarde`. **UC** : UC-40, UC-41 (UC-31 pour
  l'aperçu de l'extraction). Passage **CH-310**. *(Orchestrateur, moment A, D-282.)*
- **Ensuite** (consignes écrites ci-dessous, lancées plus tard) : **AP-FIN-B2** *après l'intégration de B1* (même `ask-service.ts`,
  même contrat) ; **AP-FIN-E** *après l'intégration de A* (même `ProvidersPage.tsx`). **Pas construite** : AP-FIN-D (retrait de classes
  au moment de l'envoi : Q2, la coordination garde le comportement actuel, réglage de l'administrateur appliqué en entier).
  **AP-FIN-F** (documents, registre, clôture) : coordination, à la fin.
- **Au début et à la fin** de chaque tranche : `node scripts/controle/check-overlaps.mjs --statique --chantier AP-FINALISATION`.

## Décisions de la coordination (D-267, au plus prudent, réversibles)

- **Q1 (trace de « Réunion — actions »)** : (a) la trace ne garde que des **nombres et des codes**, jamais le texte écrit par le
  modèle (titres, échéances, responsables) : rien de ce que l'IA écrit sur des personnes ne reste hors des propositions (D-255,
  « on anonymise au maximum »). Le texte reste dans la réponse rendue au seul appelant.
- **Q2** : pas de retrait de classes au moment de l'envoi (AP-FIN-D non construite) ; à proposer au propriétaire.
- **Q3** : un bouton **« Modifier l'accord »** rouvre les mêmes cases (AP-FIN-E) ; la règle D6 reste (tout ajout redemande l'accord).
- Une réponse de l'Administration sans source garde son comportement, seule sa mention change (AP-FIN-B1).
- **Transferts écrits ici, inscrits au registre à AP-FIN-F** : T8 (droits par défaut des neuf modèles, essai
  `providers-ask-droits`) → EQUIPE-DROITS ; T19 (connexion et clé d'IA de l'espace), T14 (publication en équipe,
  `UC41.publication-equipe`), réplication du réglage T15 → SD ; `UC41.modules-en-option` → COORD, « prévu, après la v1 ». D'ici
  là, ces deux lignes de fonctions restent « prévu » sous AP-FINALISATION.

## Fichiers attribués

- **AP-FIN-A** : `src/renderer/features/providers/ProvidersPage.tsx` (fonction `EnableDialog` seulement, l. ~72-90 : branche
  « assistant » inutile et appel inutile à `providers.catalog`, l. ~76) ; `src/renderer/features/recordings/RecordingsPage.tsx`
  (bloc de l'aperçu de l'extraction seulement, l. ~318-345 : afficher `consentGaps`, demande O-22 ; zone AUDIO close, **passage
  COORD annoncé**) ; nouveau `tests/unit-web/ap-fin-ecrans.test.ts` ; ce journal.
- **AP-FIN-B1** : `src/backend/modules/providers/answer.ts` (mention d'une réponse sans source, l. ~21 et ~117-118) ;
  `src/backend/modules/providers/ask-service.ts` (l. ~48 `ASK_UNAVAILABLE`, l. ~175-176 `askPreview(_p)`, et l'appel à `readAnswer`
  pour l'Administration, l. ~295, seulement) ; en-têtes de commentaire de `src/backend/modules/providers/index.ts` (l. ~9-13),
  `src/backend/modules/providers/contexts/types.ts` (l. ~8-9), `src/core/providers/ask.ts` (l. ~11-12) ;
  `src/core/contracts/api/providers.ts` (commentaire l. ~19-23 seulement) ; `tests/unit/providers-secret-confinement.test.ts` (ancre
  du témoin FP-1, l. ~396-421) ; `tests/unit/providers-answer.test.ts` ; `tests/integration/providers-admin-ask.test.ts` ; ce journal.
- **AP-FIN-C** : `src/backend/modules/providers/service.ts` (l. ~1087-1151 : `warnings` et `keptWarnings` de « Réunion —
  actions ») ; `src/core/providers/assistants.ts` (formes codées des avertissements) ; nouveau
  `tests/integration/ap-fin-trace-reunion.test.ts` ; ce journal.
- **AP-FIN-B2** (après B1) : `src/backend/modules/providers/migrations.ts` (migration `providers.0008_runs_classes` : une colonne
  qui peut être vide, après `providers.0007_formula_runs`) ; `src/backend/modules/providers/ask-service.ts` ;
  `src/core/contracts/api/providers.ts` (`AskRun.classes`, ajout seulement) ; nouveau
  `tests/integration/ap-fin-trace-classes.test.ts`. **À la charge de la coordination** : l'empreinte dans
  `tests/unit/migrations-frozen.test.ts`, la liste de `tests/integration/providers-migration-0003.test.ts` (l. ~90), la ligne de
  `docs/CONTRACTS.md`.
- **AP-FIN-E** (après A) : `src/renderer/features/providers/AssistantConsentChoices.tsx`, `src/renderer/features/providers/ProvidersPage.tsx`
  (point de montage seulement), `tests/e2e/providers-assistants-accord.spec.ts`, nouveau `tests/unit-web/assistant-accord.test.ts`.
  **Au moment A de E** : vérifier si `providers.enable` sur une connexion déjà activée est refusé ; si oui, la tranche touche aussi
  `src/backend/modules/providers/service.ts` (après l'intégration de C).

## Travail

### AP-FIN-A (niveau 2)

1. Essais **rouges d'abord** (`ap-fin-ecrans`) : pour une connexion de transcription, aucun appel `providers.catalog` ; un aperçu
   d'extraction avec `consentGaps` affiche le message exact d'O-22 (fiche AP, l. ~485 et ~777) ; aucun message sans écart.
   **Mutations** : rendre l'appel au catalogue ; masquer le message.
2. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest (`ap-fin-ecrans`, `providers*` d'unit-web), build, e2e
   `providers.spec.ts`, `providers-meeting-source.spec.ts`, `recordings.spec.ts`.

### AP-FIN-B1 (niveau 2)

1. Retirer le code mort et les commentaires périmés (« `UNSUPPORTED` jusqu'à T1 et T2 », « v8 », `ASK_UNAVAILABLE` cité nulle part)
   sans changer de comportement ; garder le témoin FP-1 de l'essai de confinement (recaler son ancre : la mutation « membre remis en
   `private` » doit toujours le faire échouer).
2. Une réponse de l'Administration sans source dit une **mention propre aux méthodes** (pas « aucun élément du projet ») ; la
   mention de l'assistant Projet ne change pas. Essais **rouges d'abord** dans `providers-answer` et `providers-admin-ask`.
3. Vérifications : typecheck, `lint:boundaries`, vitest (`providers-*`), build, e2e `providers-assistant-projet.spec.ts` et
   `providers-assistant-administration.spec.ts`.

### AP-FIN-C (niveau 3)

1. `keptWarnings` (gardée dans `provider_runs.warnings`, rendue par `providers.runs` à d'autres comptes) ne garde plus le texte de
   `parsed.warnings` : seulement des **formes codées** (rang, code), définies dans `src/core/providers/assistants.ts` ; `warnings`
   (réponse de l'appel, au seul appelant) est inchangée.
2. Essai **rouge d'abord** (`ap-fin-trace-reunion`) : un titre et un nom témoins (« Relancer Sophie avant le 12 ») sont absents de
   `provider_runs` (recherche brute dans la base) et présents dans la réponse de l'appel. **Mutation** : remettre
   `keptWarnings = [...parsed.warnings]`.
3. Vérifications : typecheck, `lint:boundaries`, vitest (`ap-fin-*`, `providers-*`, `fuites-*` des fournisseurs), build, e2e
   `providers-meeting-source.spec.ts`.

### AP-FIN-B2 (niveau 1, après B1)

1. La trace d'un envoi réussi nomme les **classes** de données parties (D10 d'AP-T15, D-255) : `AskRun.classes` ; colonne nouvelle par
   `providers.0008_runs_classes` (une base d'avant reste lisible).
2. Essais **rouges d'abord** : « Montants » cochée → `['amounts']` ; sans classe → `[]` ; Administration → `null` ; un montant témoin
   n'apparaît dans aucune table (recherche brute) ; base d'avant la migration lisible.

### AP-FIN-E (niveau 1, après A)

1. Bouton « Modifier l'accord » qui rouvre les mêmes cases ; tout ajout redemande l'accord (D6) ; retrait immédiat.
2. Essais rouges d'abord : e2e (Marc ajoute « Projet » à la connexion « Mistral » accordée à « Réunion — actions ») ; unit-web.

**Jamais** (toutes tranches) : le registre, `.github/`, `src/core/access/**`, `src/backend/modules/sync/**`, une dépendance
obligatoire à un modèle d'IA (l'essentiel marche sans fournisseur : e2e `fin-b2-fournisseurs`).

## Journal
