> Bilan de reprise du 2026-12-05 (D-282), rédigé par un relecteur indépendant en lecture seule pour la coordination ; repères [V] vérifié, [H] hypothèse, [P] proposition. *(Orchestrateur, D-282.)*

# Bilan de reprise du chantier AP (assistants Projet et Administration, UC-40 et UC-41)

J'ai tout lu sur `origin/main` (`c08da9a7e`), avec `git show` et `git grep`. Je n'ai modifié aucun fichier et je n'ai lancé aucun essai, comme demandé. L'arbre `/home/user/wt-i72` a 18 commits d'avance sur `origin/main` (EQUIPE-DROITS, SD-CONTENUS-EMPREINTE), et aucun ne touche la zone AP.

Repères : **[V]** constat vérifié dans le code ou les documents ; **[H]** hypothèse ; **[P]** proposition.

**En bref** : le cœur de la v1 est intégré. Il reste quatre petites corrections lançables tout de suite (A, B1, B2, F), trois tranches qui attendent une réponse du propriétaire (C, D, E), et des parties qui attendent les droits (EQUIPE-DROITS) ou la synchronisation (SD).

---

## 1. Objectif d'origine

Faire répondre deux assistants IA facultatifs :
- « Projet » répond aux questions et fait le point sur un projet, en citant ses sources ;
- « Administration » répond sur les méthodes.

Avec une case d'accord par assistant, des réponses visibles de leur seul auteur et des données envoyées choisies par l'administrateur (v1 simplifiée, REV-IA-4, confirmée par D-49). Plus tard, la connexion et la clé d'IA communes à l'équipe (T19).

## 2. Fait : ce qui est sur `origin/main` [V]

La fiche AP n'a plus été mise à jour depuis le 2026-10-25 : son en-tête dit encore « v14.2 à relire, T3 prête ». En réalité, le travail a été fait par onze sous-chantiers, tous clos. Leurs branches n'ont aucun commit hors de `origin/main`.

| Étape | Preuve dans le code | Essais présents |
|---|---|---|
| T0 contrat commun (`2f9d3406`) | `contracts/api/providers.ts` (`askPreview`, `ask`, `askRuns`) ; `CONTRACTS.md:432` | — |
| T0p (`a094b3f7`) | union `notSent` | `providers-secret-confinement`, `providers-run-ledger`, `providers-ask-contract` |
| T3 (AP-P0-T3, `2d0e45b5`) | `checkConsent` et `checkPreviewConsent` (`ask-service.ts:138-139, 237, 255`) ; `consentGaps` (`service.ts:909`, contrat l. 356) ; membres privés `#secrets`, `#stored`, `#keyOf`, `#secretFor` (`service.ts:338-392, 632`) ; contrôle d'origine dans `send` (`service.ts:1386-1390`) | `providers-consent-assistants`, `providers-private-members` |
| S1 et T8a (AP-PREALABLES) | `tests/helpers/simulated/assistant-echo.ts` ; Contributeur, Valideur et Observateur sans aperçu ni historique | `presets-sans-assistant.test.ts` |
| T1 (T1a et T1b) | `context-pack.ts`, `answer.ts`, `ask-service.ts` (plus de bouchon), `contexts/project.ts` | `providers-context-pack`, `-answer`, `-project-ask`, `-simulated-ask` |
| T6 | migration `providers.0004_answers` (figée), `answers.ts`, `providers.answers` et `deleteAnswer` (`catalog.ts:720-721`) | `providers-answers-comptes`, `-realignement` |
| T4, T5, T7 (écrans) | `AssistantConsentChoices.tsx`, `ProjectAssistantPanel.tsx`, `AnswerView.tsx`, `AdminAssistantPanel.tsx` | e2e `providers-assistants-accord`, `-assistant-projet`, `-assistant-administration` |
| T2 | `admin-context.ts`, `contexts/admin.ts` | `providers-admin-context`, `providers-admin-ask` |
| T15 (AP-T15, D-255) | `data-classes.ts` (cœur et serveur), `contexts/classes.ts`, `DataSettingsPanel.tsx`, `assistantSettings.ts`, migration 0005 ; accord par classe (ratifié par D-255) ; tables propres au poste (`index.ts:56-64`) | `ap-t15-*` (unitaires, intégration, e2e) |
| T16 (D-250) | guide ch. 12, l. 540 et suivantes ; limite « Réglages et clés par poste » (l. 785-786) | — |
| T17 (`bdf95890`) | libellé « Utilisation de l'IA » du groupe de droits | — |

Dans la même zone, d'autres chantiers ont aussi livré : IA-ANON (migration 0006), IA-REF (migration 0007) et « Réunion — résumé ».

- **Statut** : `STATUS.md`, UC-41 « vérifié (Linux) sur serveur simulé » (FIN-B2, D-215). Aucun vrai fournisseur n'a été essayé, aucune recette Windows.
- **Aucune dépendance obligatoire à l'IA** : l'e2e `fin-b2-fournisseurs` prouve que l'essentiel marche sans fournisseur.
- **Branches non intégrées** : aucune, datée après le 2026-10-14, ne touche la zone. Celles qui la touchent (`devin/*`, `codex/*`, `reprise/*`, du 11 au 14 octobre) sont antérieures à AP. [H] Leur contenu a été repris par des fusions ultérieures ; je l'ai vérifié par sondage seulement (`publishProposals`, `local-sherpa`, coffre).

## 3. Reste réel

### En attente : touche les droits (EQUIPE-DROITS, en pause par D-280)

- **T8, droits par défaut des neuf modèles** [V] : l'essai `providers-ask-droits.test.ts` n'existe pas, et les neuf modèles ne sont pas construits (la recherche de « Secrétaire » ou « Gestionnaire financier » dans `core/access` ne trouve rien). La ligne `ia` de la grille existe (`grid.ts:135`, `domains.ts:218-222`) et appartient à G1a d'EQUIPE-DROITS.
- **Lecture « le compte lit tout le type »** (demande A1) [V] : `contexts/project.ts` la déduit de `access.myPermissions`, au plus prudent (il peut refuser à tort, jamais accorder à tort). `readsWholeProject` est désormais public (`access/service.ts:2386`), mais la frontière entre modules interdit de l'appeler. Les points 14 et 1b d'EQUIPE-DROITS couvrent ce sujet.
- **Historique des demandes** [V] : `askRuns` (`ask-service.ts:378-388`) vérifie seulement `projects.get` et l'absence de copie, alors que son commentaire dit « lit en entier ».
- **Compte de portée partielle** [V] : il n'atteint jamais l'onglet Assistants (réserve d'AP-T5, vue partielle de `ProjectPage.tsx`).

### En attente : touche la synchronisation (SD, en pause)

- **T19, connexion et clé d'IA de l'espace** [V] : rien dans le code (aucun `sealSpaceKey` ni `space-keys`). La conception v14.2 n'a jamais été approuvée. Préalables non faits : O-24 (le coffre reste `private` TypeScript, `backend-app.ts:139`), O-27, O-31, O-32.
- **Réglage T15 entre postes** : réplication non faite (demande D3 d'AP-T15).
- **Publication en équipe (T14)** : la ligne `UC41.publication-equipe` est « prévu ».
- **Remplissage par l'assistant en équipe** : refusé (IA-ANON).
- **Q-AP-9** : liée à T19.

### Après la v1, non engagées (REV-IA-4)

T9, T10, T11, T12, T18 et la ligne `UC41.modules-en-option`.

### Restes lançables, hors droits et synchronisation

| # | Reste | Où [V] | UC | Taille | Risque |
|---|---|---|---|---|---|
| R1 | Code mort et commentaires périmés : branche « assistant » inutile et appel inutile à `providers.catalog` dans `EnableDialog` (ce dialogue ne sert plus qu'à la transcription, `AssistantConsentChoices.tsx:65-66`) ; `ASK_UNAVAILABLE` exporté mais cité nulle part ; `askPreview(_p)` gardé pour le témoin FP-1 de l'essai de confinement ; commentaires « UNSUPPORTED jusqu'à T1 et T2 » ou « v8 » | `ProvidersPage.tsx:72-90` ; `ask-service.ts:48, 175-176` ; `providers-secret-confinement.test.ts:396-421` ; `providers/index.ts:9-11` ; `contexts/types.ts:8-9` ; `core/providers/ask.ts:11-12` ; `contracts/api/providers.ts:19-21` | 41 | 0,5 point | faible |
| R2 | Une réponse Administration sans source affiche « aucun élément **du projet** envoyé » (demande 3 d'AP-T7) | `answer.ts:21, 117-118` | 41 | 0,5 | faible |
| R3 | La trace d'un envoi réussi ne nomme pas les classes de données parties (D10 d'AP-T15, « suite » écrite par D-255 et au registre l. 597) : `AskRun` n'a pas de champ, `provider_runs` pas de colonne | `providers.ts:436-448` ; migrations 0001 à 0007 | 41 | 1 | moyen (migration figée) |
| R4 | O-22 : l'aperçu de l'extraction n'affiche pas `consentGaps` ; aucun usage dans `src/renderer` | `RecordingsPage.tsx:318-330` (zone AUDIO, close) | 41, 31 | 0,5 | faible |
| R5 | (décision) La personne ne peut pas retirer des classes au moment de l'envoi (D4 d'AP-T15 ; fiche §2.2.2) | contrat, `ask-service`, panneau Projet | 41 | 2 | données personnelles |
| R6 | (décision) Pas de bouton « Modifier l'accord » : il faut désactiver puis réactiver | `AssistantConsentChoices.tsx` | 41 | 1 | faible |
| R7 | (décision) La trace de « Réunion — actions » garde les titres, échéances et responsables écrits par le modèle (`keptWarnings = parsed.warnings`) | `service.ts:1089-1098` ; AUD-5 D-11 | 41 | 1 | données personnelles |

**R8, documents et registre (coordination)** [V] :
- La fiche AP est figée à son état du 2026-10-25.
- `CONTRACTS.md` n'a aucune ligne pour T0p (`notSent`), T3 (`enable.assistants`, `consentGaps`) ni T6 (`answers`, `deleteAnswer`, `ProviderAnswer`), alors que le contrat les porte (`providers.ts:175, 244-246, 356`).
- `DECISIONS.md` : D-23 (l. 31) et REV-IA-1 (l. 604) ne sont pas annotées de Q-AP-2 et Q-AP-3.
- `STATUS.md`, lignes UC-40 et UC-41 : le responsable indiqué est encore « M ».
- Registre :
  - les lignes `UC41.*` citent encore « fiche v8 » ;
  - les files de passage gardent `ap-T9`, `ap-T11`, `ap-T14` ;
  - CH-127 est « accepté » alors qu'IA-REF est clos ;
  - aucune ligne pour T19 ni pour T8.
- **Bloquant pour la clôture** : `UC41.publication-equipe` et `UC41.modules-en-option` sont « prévu ». Si AP est clos sans les transférer, le contrôle rend `RESPONSABLE_CLOS` bloquant (`overlaps-lib.mjs:422, 467-468`).

**R9, au propriétaire seulement** : un essai réel (Ollama sans clé, ou une clé fournie) et la recette Windows 11.

## 4. Décisions du propriétaire

**Q1 (R7) : que garde la trace d'une extraction ?**
Exemple : Marc fait extraire les actions de la réunion d'Alpha ; la trace garde « Relancer Sophie avant le 12 ».
- (a) **Garder seulement des nombres et des codes (recommandé)** : rien de ce que l'IA écrit sur des personnes ne reste hors des propositions, comme le veut « on anonymise au maximum » (D-255).
- (b) Garder le texte : utile pour comprendre un refus.

La coordination peut appliquer (a) au plus prudent en attendant ; c'est réversible.

**Q2 (R5) : retrait de classes au moment de l'envoi**
Exemple : Marc a coché « Montants » pour tout l'espace. Paul pose une question sur Alpha sans vouloir envoyer les montants. Peut-il les décocher pour cette question ?
- (1) **Oui, Paul peut seulement retirer, jamais ajouter (recommandé)** : moins de données partent ; c'est la conception §2.2.2.
- (2) Non, le réglage de Marc s'applique en entier (comportement actuel).

La coordination peut garder (2) sans rien construire : cela ne bloque pas la clôture.

**Q3 (R6) : bouton « Modifier l'accord »**
Exemple : la connexion « Mistral » est accordée à « Réunion — actions » ; Marc veut y ajouter « Projet ».
- (1) **Un bouton « Modifier l'accord » qui rouvre les mêmes cases (recommandé)** : un geste de moins, et la règle D6 reste (tout ajout redemande l'accord).
- (2) Garder « Désactiver puis Activer » (le guide l'explique).

La coordination peut trancher seule : c'est de l'ergonomie, aucune règle ne change, et D-280 donne la priorité à l'écran et au confort.

**Q-AP-9** : ne pas la poser avant le démarrage de T19 ; elle reste au rang (b), n° 19.

**Ce que la coordination peut trancher seule, au plus prudent** :
- clore AP en confiant T8 à EQUIPE-DROITS, et T19, T14 et la réplication de T15 à SD (D-253 : « on fera le partage avec l'équipe… »), et D-280 ;
- les transferts du registre ;
- R1 à R4 ;
- une réponse Administration en prose sans source : garder le comportement actuel (demande 4 d'AP-T2) ;
- les questions 23 à 25 (rang b) d'AP-T15 : les choix prudents déjà appliqués restent.

## 5. Tranches proposées [P]

Les essais sont écrits rouges d'abord. Fin de chaque tranche : `npm run typecheck`, `lint:boundaries`, `lint:overlaps`, `check-overlaps --statique` ; vitest et e2e ciblés ; la suite complète au moment C, faite par la coordination.

**AP-FIN-A : écrans (niveau 2, Sonnet). Aucune dépendance ; en parallèle avec B1.**
- Fichiers : `src/renderer/features/providers/ProvidersPage.tsx` (fonction `EnableDialog` seulement) ; `src/renderer/features/recordings/RecordingsPage.tsx` (bloc de l'aperçu de l'extraction seulement, passage annoncé : zone AUDIO close, donc COORD) ; nouveau `tests/unit-web/ap-fin-ecrans.test.ts`.
- Essais :
  - pour une connexion de transcription, aucun appel `providers.catalog` (rouge aujourd'hui) ;
  - un aperçu avec `consentGaps` affiche le message exact d'O-22 ; aucun message sans écart.
- Vérification : e2e `providers`, `providers-meeting-source` et `recordings*` qui touchent l'extraction.

**AP-FIN-B1 : nettoyage du serveur et mention Administration (niveau 2, Sonnet). En parallèle avec A.**
- Fichiers : `src/backend/modules/providers/answer.ts` ; `ask-service.ts` (l. 48, l. 175-176 et l'appel à `readAnswer` pour l'Administration) ; en-têtes de `providers/index.ts`, `contexts/types.ts` et `src/core/providers/ask.ts` ; `src/core/contracts/api/providers.ts` (commentaire l. 19-23 seulement) ; `tests/unit/providers-secret-confinement.test.ts` (ancre du témoin FP-1) ; `tests/unit/providers-answer.test.ts` ; `tests/integration/providers-admin-ask.test.ts`.
- Essais :
  - une réponse Administration sans source affiche une mention propre aux méthodes ;
  - la mention de Projet ne change pas ;
  - FP-1 reste vert, et la mutation « membre remis en `private` » le fait toujours échouer.
- Vérification : e2e `providers-assistant-projet` et `-administration`.

**AP-FIN-B2 : classes nommées dans la trace d'un envoi réussi (niveau 1, Opus). Après B1** (même `ask-service.ts` et même contrat).
- Fichiers : `providers/migrations.ts` (`providers.0008_runs_classes`, une colonne nullable) ; `ask-service.ts` ; `contracts/api/providers.ts` (`AskRun.classes`, ajout) ; nouveau `tests/integration/ap-fin-trace-classes.test.ts`.
- À la charge de la coordination : l'empreinte dans `migrations-frozen.test.ts`, la liste de `providers-migration-0003.test.ts:90`, la ligne de `CONTRACTS.md`.
- Essais :
  - « Montants » cochée : la trace rend `['amounts']` ; sans classe : `[]` ; Administration : `null` ;
  - un montant témoin n'apparaît dans aucune table (recherche brute) ;
  - une base d'avant la migration reste lisible.

**AP-FIN-C : trace de l'extraction sans texte du modèle (niveau 3, Fable). Après Q1 ; en parallèle avec B** (fichiers disjoints).
- Fichiers : `src/backend/modules/providers/service.ts` (l. 1089-1151) ; `src/core/providers/assistants.ts` (formes codées des avertissements) ; nouveau `tests/integration/ap-fin-trace-reunion.test.ts`.
- Essais : un titre et un nom témoins sont absents de `provider_runs` et présents dans la réponse de l'appel seulement.

**AP-FIN-D (facultative) : retrait de classes à l'envoi (niveau 3, Fable). Après Q2 et B2.**
- Fichiers : `providers.ts` (`AskInput.perimeter.classes`), `ask-service.ts`, `contexts/project.ts`, `contexts/classes.ts`, `ProjectAssistantPanel.tsx`, essais `ap-fin-reduction` (unitaire, intégration, e2e).
- Essais :
  - un sous-ensemble est admis ;
  - un élargissement est refusé (`FORBIDDEN`), sans aucune requête ;
  - la réduction entre dans l'empreinte ;
  - l'aperçu dit « retirées par vous ».

**AP-FIN-E (facultative) : « Modifier l'accord » (niveau 1, Opus). Après Q3 et A.**
- Fichiers : `AssistantConsentChoices.tsx`, `ProvidersPage.tsx` (point de montage), `tests/e2e/providers-assistants-accord.spec.ts`, `tests/unit-web/assistant-accord.test.ts`.
- [H] `providers.enable` sur une connexion déjà activée est peut-être refusé ; à vérifier au moment A (si oui, il faut aussi toucher `service.ts`).

**AP-FIN-F : documents et registre, puis clôture (coordination). En dernier.**
- Écrire l'état final dans la fiche AP et rendre inactive sa section « Fichiers attribués ».
- `CONTRACTS.md` : lignes de T0p, T3, T6 (et de B2 si elle est faite).
- `DECISIONS.md` : annoter D-23 et REV-IA-1.
- `STATUS.md` : responsable des lignes UC-40 et UC-41.
- Registre :
  - textes des lignes `UC41.*` ;
  - transferts : `publication-equipe` à SD et `modules-en-option` à COORD, tous deux « prévu, après la v1 » ;
  - inscriptions « prévu » : `UC41.connexions-espace` (T19) à SD, et une ligne pour T8 à EQUIPE-DROITS ;
  - retirer les rangs `ap-T9`, `ap-T11`, `ap-T14`, `ap-T15` ;
  - CH-127 et CH-104 passent à « résolu » ;
  - ligne AP passe à « clos », zone `providers` confiée à COORD.
- Puis `npm run lint:overlaps` et `check-overlaps --statique` doivent rendre le code 0.

## 6. Clôture

**Oui**, AP peut être clos après A, B1, F (B2 recommandée) et une vérification complète de l'assemblage par la coordination. C, D et E dépendent des réponses du propriétaire ; elles peuvent se faire après la clôture, comme tranches de COORD. T8, T19, la réplication de T15 et T14 sont transférées, pas « faites ».

**Lignes de fonctions** :
- Aucune ligne nouvelle ne passe à « intégré ».
- Déjà « intégré », à garder (notes à mettre à jour) : `UC40.fournisseurs`, `UC41.assistants-ia`, `UC41.assistant-projet`, `UC41.assistant-administration`, `UC41.accord-par-assistant`, `UC41.libelle-groupe-ia`, `TECH.transport-http`, `TECH.etats-integration`, et `UC41.reglage-donnees-ia` (responsable AP-T15).
- À **transférer** avant la clôture : `UC41.publication-equipe` et `UC41.modules-en-option`.

UC-41 reste « vérifié (Linux) sur serveur simulé ». Jamais « vérifié » au sens plein sans un vrai compte et sans recette Windows.

**Fichiers clés** : `/home/user/wt-i72/docs/conception/propositions-2026-10-17/assistants-projet-admin.md`, `/home/user/wt-i72/docs/conception/AP_PLAN_TRANCHES_2026-10-27.md`, `/home/user/wt-i72/docs/chantiers/AP-T15-DONNEES-IA.md`, `/home/user/wt-i72/docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (l. 90, 590-599, 612-613, 1190-1203).
