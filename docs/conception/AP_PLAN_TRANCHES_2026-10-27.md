# Plan des tranches : construire les assistants Projet et Administration (UC-41, décision D-47)

- **Chantier** : `AP-0-PLAN`, branche `claude/ap-0-plan`, base `claude/scr-integration` à `bafdc2df` (`git log -1`, 2026-10-27).
- **Nature** : conception seulement. Aucun code, aucun essai, aucun contrat modifié. Ce document **planifie** ; il ne remplace ni la fiche des assistants ni la ligne AP du registre.
- **Légende** : **[V]** vérifié par lecture ou commande (source citée) ; **[D]** décision confirmée du propriétaire ; **[H]** hypothèse ou estimation ; **[P]** proposition de ce document ; **[O]** point ouvert ou question.
- **Décision à servir** [D] : D-47 (`docs/DECISIONS.md:55`), « Les construire maintenant » (assistants IA, UC-41 : Projet puis Administration). Cadre déjà décidé et non rouvert ici : REV-IA-4 « Simplifier la v1 » (fiche §1.1, l. 136-144) ; D-07, D-08 (IA facultative, sorties = propositions validées).

---

## 0. Trois écarts entre la mission et le dépôt (à lire d'abord)

1. **La fiche de référence n'est pas la « v8 approuvée »** [V]. Le fichier `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` est la **v14.2** (l. 1-10). Seules les v11 et v12 ont été approuvées (§11, l. 1724, 1727) ; la v13 et la v14 n'ont pas été relues ; la v14.1 a été **refusée** (3 majeurs, 12 mineurs) ; la relecture de la v14.2 est **interrompue sans constat** (note de reprise de la branche `claude/chantier-ap-assistants`, § « Reprise après l'arrêt général du 2026-10-25 »). Le registre (`REGISTRE_RESPONSABILITES.md:318-323`) et les commentaires du code (`ask-service.ts:2`, `contexts/*.ts`) disent encore « v8 ». Ce plan suit la v14.2 pour **ce qui est v1 sans T19** (T0 à T8, T15, T17), qui reprend la v12 approuvée ; **T19 (clés chiffrées) n'est pas approuvée** (§5).
2. **La tranche T3 est déjà construite, mais pas dans la base** [V]. Branche `origin/claude/chantier-ap-assistants` : `e82d974f` (« EN RELECTURE (non livré) — ap-T3 ») puis `c25d2496` (« PAUSE (non livré) », 2026-10-25) ; 8 fichiers, +834 −51 (`git diff --stat HEAD...origin/claude/chantier-ap-assistants`) : `service.ts` (+185), `providers.ts` (contrat), `consent.ts` (`checkConsent`, `checkPreviewConsent`, `CONSENT_ASSISTANTS`…), `providers-consent-assistants.test.ts` (385 l.), `providers-private-members.test.ts`, `providers-run-ledger.test.ts`, `providers-consent.test.ts`. Sa relecture hostile n'a **jamais eu lieu**. `grep checkConsent|#secrets src` sur la base : aucun résultat. **Il faut reprendre cette branche, non la refaire** (CLAUDE.md, CTRL-5 ; P-8). Fusion à blanc textuelle (`git merge-tree --write-tree HEAD origin/claude/chantier-ap-assistants`) : aucun conflit ; ni compilation ni essai lancés [V, limite].
3. **Aucun autre travail concurrent** [V] : aucune autre branche non intégrée ne touche `src/backend/modules/providers`, `src/core/providers`, `src/renderer/features/providers`, `contracts/api/providers.ts`, `contracts/api/assistantSettings.ts`, `tests/unit/providers-consent.test.ts` ni le serveur simulé. Balayage des 23 branches d'`origin` non fusionnées dans `HEAD` (`git branch -r --no-merged HEAD`), après `git fetch --unshallow` (un premier balayage sur dépôt tronqué était sans valeur : 222 branches « non fusionnées » à tort) ; seule la branche d'AP ci-dessus ressort.

---

## 1. Ce que j'ai lu

| Source | Lignes lues | Pour établir |
|---|---|---|
| `docs/chantiers/AP-0-PLAN.md` | 1-52 | mission, règles, fichiers attribués |
| `CLAUDE.md` | tout | traçabilité, CTRL-5, preuve d'intégration |
| `docs/DECISIONS.md` | 55 (D-47) | décision à servir |
| `docs/revue/PASSE_COMPLETE_2026-10-27.md` | 17, 73-76, 125 | UC-41 « partiel » : 2 assistants sur 3 absents, `providers.ask*` = « non disponible » |
| Fiche `assistants-projet-admin.md` (v14.2) | 1-1765 en entier | décisions §1.1 (l. 130-182), code §1.2 (l. 186-213), principes §2.1 (252-292), Projet §2.2-2.2.2 (294-426), Administration §2.3 (428-448), accord §2.4 (450-478), réponses §2.5 (480-501), T19 §2.6 (503-675), droits §2.7 (677-701), contrats §2.8 (703-717), limites §2.11 (739-787), tranches §3 (791-1272), ordre §4.2 (1294-1316), questions §4.4 (1328-1445), risques et points ouverts §6 (1507-1655), tailles §7 (1659-1686) |
| Branche `chantier-ap-assistants` | note de reprise (l. 14-33 de la fiche sur la branche) ; `git diff --stat` ; `git show … consent.ts`, `service.ts` (noms) | état réel de T3 |
| `docs/CONTRACTS.md` | 432 (entrée T0 : `providers.ask*`, `AskPreview`, `AskResult`, `AskRun`, migration `0003`) | contrat existant |
| `src/core/contracts/api/providers.ts` | 20-33, 87-115, 197-215, 292-293, 353-432, 459-467 | schémas `askPreview`, `ask`, `askRuns`, résultats |
| `docs/conception/FOURNISSEURS.md` | 1-212 (dont §4.3, l. 177-198) | protocoles, serveurs simulés, état « testé sur serveur simulé » |
| `src/backend/modules/providers/ask-service.ts` | 1-44 | bouchon `UNSUPPORTED` (l. 18-43) |
| `src/backend/modules/providers/contexts/{index,types,project,admin}.ts` | 1-51 | contrats internes des constructeurs de contexte, bouchons |
| `src/core/providers/{ask,assistants,consent}.ts` | 1-92 ; 1-80 ; 1-113 | tâches, genres, `consentCovers`, un seul assistant `meeting-actions` |
| `src/backend/modules/providers/service.ts` | 217-262, 1191-1240 (+ recherche des membres `private`, l. 293-349, 581-586, 760-906) | `RunLedger`, `runLedger()`, membres encore `private` TypeScript |
| `src/backend/modules/providers/index.ts` | 1-68 | tables propres au poste, gestionnaires |
| `src/renderer/features/providers/{AssistantsTab,MeetingProposalsPanel,index}.tsx` | recherche ciblée (l. 16-44, 67-95, 245-255 ; l. 10-29) | écran « Assistants », validation par `proposals.accept` direct |
| `tests/helpers/simulated/assistant-server.ts` | 1-75, 127, 150-215 | serveur simulé : protocoles, modes, `reply`, `echoKey` |
| `tests/integration/providers-simulated.test.ts`, `tests/e2e/providers.spec.ts`, `providers-meeting-source.spec.ts` | 1-60 ; 60-120 ; 20-60 | essais existants de « Réunion — actions » |
| `src/core/access/catalog.ts` | 408-432 | lignes de droits `providers.*` |
| `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` | 70, 87-92, 186, 191, 315-324, 737-744 | responsables, files de fichiers partagés |
| `docs/chantiers/controle/PROCEDURE.md` | 1-80 | moments A, B, C |
| `docs/chantiers/CORR-UC34-ALERTES.md` | 1-44 | fichiers touchés, hors mission |
| `docs/STATUS.md` | 87-88 | UC-40 et UC-41 : « intégré », `ap-T0p` intégrée `a094b3f7` |
| `package.json` | 14-25 | commandes de vérification |

**Non lu** : `assistants-projet-admin-historique.md` (compagnon : parties A à O), `DECISIONS.md` hors l. 55, `uc08-visibilite.md`, les fiches CF, SD, UC08, SEC. Ce que la fiche en dit est repris comme [V par la fiche], non refait.

---

## 2. État réel : ce qui est livré, ce qui manque

### 2.1 Livré et réutilisable [V]

| Brique | Où | Ce qu'elle donne à Projet et Administration |
|---|---|---|
| Contrat commun (T0, `2f9d3406`) | `contracts/api/providers.ts:87-115, 197-215, 353-432` ; `CONTRACTS.md:432` | `providers.askPreview`, `ask`, `askRuns`, `AskPreview` (config, `sent`, `notSent` en union `limit`/`unreadable`, `request` exacte, `costs`, `fingerprint`), `AskResult` (réponse texte, sources `verified`, `error` rendu à l'appelant seul, `warnings`), `AskRun` sans contenu |
| Assistants, tâches, genres de données | `core/providers/ask.ts:17-92`, `consent.ts:24-113` | `project.question`, `project.status`, `admin.question` ; genres `project.summary`, `project.items`, `methods.published`, `instructions.fixed` ; `consentCovers` (pure) |
| Registre des envois (T0p, intégrée `a094b3f7`) | `service.ts:224-262, 1191-1239` | résout la connexion, fabrique la requête avec la clé liée à l'adresse, envoie, relit la connexion, épure, trace un échec sans le message du fournisseur ; essai de confinement `providers-secret-confinement.test.ts` |
| Aperçu exact + empreinte + confirmation | `ProviderService.preview/run` (`service.ts:815-906`) ; `AssistantsTab.tsx:67-95` | modèle à suivre : l'écran montre le corps exact avant l'envoi ; `CONFLICT` si les données changent |
| Droits | `catalog.ts:410-431` ; `presets.ts` | `askPreview`/`askRuns` en lecture, `ask` en écriture, portée projet ; groupe « Utilisation de l'IA » (T17, `bdf95890`) |
| Propositions validées (D-08) | `proposals.accept/reject` du noyau | **ne sert pas** à Projet/Administration en v1 (réponse seule) ; reste le chemin de « Réunion — actions » |
| Serveur simulé par protocole | `tests/helpers/simulated/assistant-server.ts` | 4 protocoles, `reply(texte)`, `failAfterReplies`, modes de panne ; boucle sur tout le catalogue d'assistants (`providers-simulated.test.ts:23-28`) |
| Accord | `consent.ts`, colonne `provider_configs.consent` (`assistants?`, `kinds?`) | structure prête ; **une seule case à l'activation**, jamais relue à l'envoi (fiche l. 189 : `consentCovers` sans appelant de production) |

### 2.2 Ce qui manque

**Pour l'assistant Projet** : le moteur (`ask-service.ts` et `contexts/project.ts` sont des bouchons, `UNSUPPORTED`) ; le constructeur de contexte avec droits, plafond de taille et format ; l'extraction de la réponse et la vérification des sources (`answer.ts`, `context-pack.ts` n'existent pas) ; l'accord **par assistant** à l'envoi (T3, hors base) ; les réponses gardées pour leur auteur (aucune table) ; les écrans (aucun menu n'y mène : `AssistantsTab.tsx` ne connaît que `meeting-actions`, l. 77) ; le choix des données par l'administrateur (aucun réglage) ; les droits par défaut conformes à Q-AP-8.

**Pour l'assistant Administration** : tout ce qui précède, sauf la table de réponses (partagée), plus la liste blanche des champs des méthodes **publiées** (`admin-context.ts`, inexistant) et l'onglet.

**Pas pour la première livraison** (REV-IA-4 [D]) : propositions de création (T9), modifications (T10), brouillon de méthode (T11), aide au guide (T12), publication en équipe (T14), budget/phases/réunions (T18).

---

## 3. Les tranches, dans l'ordre

### 3.1 Principe d'ordre [P]

La fiche (§4.2, l. 1296-1308) fait passer **T2 (Administration, serveur) avant T4 (écran de l'accord)**, donc le premier assistant visible par une personne n'apparaît qu'après **sept** tranches. D-47 dit « Projet **puis** Administration » et CLAUDE.md demande des tranches « fonctionnelles exécutables ». Je **découpe donc en deux lots verticaux** : le lot 1 mène **Projet** jusqu'à l'écran ; le lot 2 ajoute **Administration**. C'est un écart réversible avec l'ordre de la fiche, justifié et chiffré au §3.4 ; il ne change aucun contenu de tranche, sauf trois points listés au §3.4.

```
CORR-UC34-ALERTES ─────────────┐ (fusion préalable : bloque T4, T5)
P0 : reprise de T3 ─▶ T1 ─▶ T4 ─▶ T6 ─▶ T5        = LOT 1 (Projet utilisable)
         T8a, S1 (préalables courts, voir 3.2)
LOT 2 : T2 ─▶ T7                                    = Administration
LOT 3 : T15, T8, T16                                = compléments de la v1
LOT 4 : T19                                         = bloquée, hors chemin critique
Après la v1 : T9, T10, T11, T12, T14, T18
```

**Règles communes** (reprises de la fiche §3, l. 793-823) : critère « terminé » = `npm run verify` vert + essais nouveaux verts + aucun essai existant cassé (annoncé sinon) ; tranche avec écran = en plus un e2e `npm run test:e2e` sur l'application assemblée, avec relance et persistance ; **aucun UC « vérifié »** (au mieux « intégré (Linux) », sur serveur simulé) ; chaque essai positif a son essai négatif dans la même tranche, et un essai de refus vérifie l'absence de requête au serveur simulé ; chaque tranche passe les moments A (avant lancement) et C (avant intégration : fusion à blanc complète + `npm run verify`) de `PROCEDURE.md` ; un seul responsable par fichier et par contrat, une tranche à la fois ; titres de commit `… (UC-41, tranche ap-Tn)`.

**Estimation de coût [H]** : la fiche compte en **points**, pas en dollars. Calibrage **hypothétique** : 1 point ≈ **4 à 8 $** relecture hostile comprise (repère : ORCH estime 2 à 4 $ la correction CORR-UC34-ALERTES, ≈ 1 point d'écran sans relecture hostile). À recaler sur le coût réel de P0, puis de T1. Règle du chantier : au-delà de 1,5 × l'estimation, on s'arrête, on commite, on pousse et on écrit l'état en tête de la fiche.

### 3.2 Lot 0 : préalables

| # | Tranche | Responsable | Contenu | Coût [H] |
|---|---|---|---|---|
| P0 | **Reprise de T3** (accord par assistant et par genre, serveur ; membres privés `#` ; contrôle d'origine de `send`) | AP | **Ne pas reconstruire.** Moment A (P-8 refait). Relecture hostile des 8 fichiers de `e82d974f`, dont les « points à juger » de la note de reprise : aperçu admis pour un accord sans source ; second contrôle d'accord après `guard()` ; `spec` porteur de la clé (consigne seule) ; annonce P-6 à M (`providers.transcribe`, noms `#`). Intégration de la branche par **la coordination** (moment C, fusion à blanc) ; `npm run verify` complet (la suite complète n'a pas été relancée après la dernière fusion de la branche) ; les 24 fichiers d'essai qui appellent `providers.enable` restent verts. Fichiers : ceux de la branche (`service.ts`, `contracts/api/providers.ts`, `consent.ts`, 4 essais) + `tests/unit/providers-secret-confinement.test.ts` (fermetures d'une ligne, fiche l. 899-909) | **5 à 10 $** (relecture et reprises ; construction faite) |
| S1 | **Mode « recopie » du serveur simulé** | coordination (fichier partagé, moment B) | `assistant-server.ts` ne sait ni répondre en recopiant le **texte envoyé** (T1 : « serveur qui répond 400 en recopiant le texte envoyé », fiche l. 967-968), ni recopier la **clé entière** (l. 154 ne montre que 6 + 4 caractères ; T19 exige clair, base64, hexadécimal, l. 1151-1154). Fichier « en lecture seule » pour AP (fiche l. 122). Demande : un fichier nouveau `tests/helpers/simulated/assistant-echo.ts` attribué à AP (élargissement, moment B), ou un mode ajouté par M | 3 à 6 $ |
| T8a | **Q-AP-8 appliquée aux préréglages existants** | coordination, zone IDENTITE (`presets.ts`) | Q-AP-8 [D] « Rien » : les sept autres modèles n'ont ni assistant, ni aperçu, ni historique. Aujourd'hui Contributeur, Valideur, Observateur gardent `preview`, `runs`, `askPreview`, `askRuns` (fiche §2.7). La fiche attend la grille (T8). **Je propose de ne pas attendre** : trois préréglages existants, un essai ; sinon l'écran de T5 exposerait l'aperçu à des rôles que le propriétaire a exclus | 2 à 4 $ |

### 3.3 Lot 1 : Projet utilisable (jalon J1)

| # | Tranche | Dépend de | Fichiers (attribués, fiche §3) | Essais (serveur simulé par protocole, aucun vrai fournisseur) | Coût [H] |
|---|---|---|---|---|---|
| **T1** | **Moteur Projet : questions et point (serveur)** [UC-41 partiel] | P0, S1 | `context-pack.ts`, `answer.ts` (nouveaux) ; `ask-service.ts` (remplace le bouchon ; envoi par le registre des envois ; compte choisi exigé en équipe ; portée d'`askRuns` ; aucun `assertWritable`) ; `contexts/project.ts`, `contexts/index.ts` ; **pas `service.ts`** | `tests/unit/providers-context-pack.test.ts`, `providers-answer.test.ts` ; `tests/integration/providers-project-ask.test.ts`, `providers-simulated-ask.test.ts` : accord sans l'assistant → refus avant réseau ; corps reçu = aperçu ; objet modifié entre aperçu et envoi → `CONFLICT` ; accord/connexion/lecture retirés pendant l'envoi → trace seule ; projet non lu en entier ou copie partielle → message exact, aucune requête ; type lu par règle (« @moi ») ou par objet → nommé « non lisible en entier », rien envoyé ; recherche brute des titres de types non lisibles dans le corps ; équipe sans compte choisi → message exact ; fournisseur qui recopie le texte (S1) → absent de `provider_runs`, `events`, `askRuns` ; clé témoin absente de tout sauf de l'en-tête reçu ; `notSent` (`count` nul / nombre) ; `askRuns` sans donnée illisible et sa portée ; clé `proposals` de la réponse ignorée ; prix = texte saisi ou mention fixe ; boucle sur tous les fournisseurs d'assistant du catalogue | **20 à 40 $** (5 points) |
| **T4** | **Écran de l'accord : une case par assistant** (Projet seulement) | P0, T1, **CORR-UC34** | `AssistantConsentChoices.tsx` (nouveau) ; `ProvidersPage.tsx` (montage) ; `AssistantsTab.tsx` ; e2e `providers.spec.ts`, `providers-meeting-source.spec.ts`, `qualite/parcours3-reunion-assistee.spec.ts` (cocher « Réunion — actions », modification annoncée) ; `providers-assistants-accord.spec.ts` (nouveau) | aucune case cochée d'avance ; activer sans case refusé ; « Projet » seul → accord sans `meeting-actions` ; « Renouveler l'accord » seulement si un genre manque ; **le renouvellement garde par défaut les assistants déjà accordés** et décocher « Réunion — actions » demande une confirmation (ajout de la relecture, §6 A2) ; connexion de transcription : aucune case, essais `local-stt`, `recordings` verts | 8 à 16 $ |
| **T6** | **Réponses gardées pour leur seul auteur** (valable Projet **et** Administration) | T1 ; file de `catalog.ts` | `providers.ts` (`answers`, `deleteAnswer`) ; `migrations.ts` (`0004_answers`, colonne `scope_project_id`, **aucune clé étrangère**) ; `answers.ts` (nouveau) ; `ask-service.ts` ; `providers/index.ts` (table propre au poste) ; `catalog.ts` (deux méthodes « toujours permises », plafond +2 de `access.test.ts`) ; `connectors-portees.test.ts`, `connectors-station.test.ts` (zone CF) ; essais `providers-answers-comptes`, `providers-answers-realignement` | réponse d'Alix jamais rendue à Basile ; `deleteAnswer` par Basile → `NOT_FOUND` ; droit perdu → réponse masquée (refus au Journal une fois par minute) ; compte désactivé, premier administrateur désactivé → invisible et non effaçable ; acteur pris dans `access.status().currentAccount` ; trois cas de réalignement ; **échec d'écriture de la réponse après un envoi réussi → la réponse est rendue avec l'avertissement « non gardée », non perdue** (§6 A8) ; le cas Administration (portée nulle) est essayé au niveau de `answers.ts` ici, au niveau du service dans T2 | 12 à 24 $ (3 points) |
| **T5** | **Écran de l'assistant Projet** [UC-41 partiel] | T1, T4, T6, **CORR-UC34** | `ProjectAssistantPanel.tsx`, `AnswerView.tsx` (nouveaux) ; `AssistantsTab.tsx` ; `contexts/project.ts` ; `tests/e2e/providers-assistant-projet.spec.ts` | e2e sur l'application assemblée : accord, onglet, question, aperçu (éléments, requête exacte, mention fixe, classes autorisées, coûts saisis ou « inconnu »), envoi, réponse à source vérifiée qui ouvre la fiche, **réponse sans aucune source vérifiée affichée comme telle**, relance (réponse retrouvée) ; compte de portée partielle : « L'assistant Projet demande la lecture du projet entier. », aucune requête ; réponse contenant du balisage (`<img onerror>`, lien markdown) rendue en texte brut | 8 à 16 $ (2 points) |

**J1 = Projet répond, sur l'application assemblée, contre un serveur simulé.** Coût du lot 0 + lot 1 : **≈ 58 à 116 $** [H]. Statut maximal après J1 : « intégré (Linux), serveur simulé », jamais « vérifié ».

### 3.4 Lot 2 : Administration (jalon J2) et lots suivants

| # | Tranche | Dépend de | Fichiers | Essais | Coût [H] |
|---|---|---|---|---|---|
| **T2** | **Moteur Administration (serveur)** | T1, T6 | `admin-context.ts` (nouveau), `contexts/admin.ts`, `contexts/index.ts` ; **pas `service.ts`** ; `ask-service.ts` : seulement si T6 n'a pas déjà rendu le chemin d'écriture des réponses générique | `providers-admin-context.test.ts`, `providers-admin-ask.test.ts` : liste blanche des champs (échoue si `projectCount`, `deprecation`, date, `checksum` apparaît) ; versions publiées seules ; blocs de module `finance`/`meetings`/`risks` relus, bloc inconnu absent avec mention fixe ; aucun objet de projet, aucune donnée `access.*`, `history.list` ; **Camille** (portée partielle, Q-AP-ADM) : requête partie, nom et identifiant de Voirie, références et titres, `projectCount`, motif de dépréciation témoins absents de l'aperçu, du corps, de la réponse et de la trace ; même compte sur Projet : refus message exact ; réponse Administration gardée, visible de son seul auteur (cas de service reporté de T6) | 8 à 16 $ (2 points) |
| **T7** | **Écran de l'assistant Administration** | T2, T4, T5 (`AnswerView.tsx`, sans le modifier) | `AdminAssistantPanel.tsx` (nouveau) ; `ProvidersPage.tsx` (montage) ; **`AssistantConsentChoices.tsx` : ajout de la case « Administration »** (fichier créé par T4, passage à T7 : même règle « une tranche à la fois ») ; `tests/e2e/providers-assistant-administration.spec.ts` | onglet absent sans accord ; modèle Essentiel par « Toutes les rubriques » ; question, aperçu, réponse sourcée par clés de méthode ; échec listé sans le message du fournisseur ; relance | 4 à 8 $ (1 point) |

**J2 = Administration répond.** Lot 2 : 12 à 24 $.

**Les trois points où mon ordre diffère du contenu de la fiche** : (1) T4 ne montre que les assistants dont le moteur est intégré (règle déjà dans la fiche, l. 472-474) ; la case « Administration » passe à T7. (2) T6 est antérieure à T2 : l'essai « Administration » de T6 descend dans T2 (ci-dessus). (3) T2 peut toucher `ask-service.ts` en dernier recours ; la fiche disait « pas `service.ts` » seulement, ce qui reste vrai.

**Lot 3 : compléments de la v1** (après J2, ordre de la fiche) :

| # | Tranche | Contenu | Coût [H] |
|---|---|---|---|
| T15 | Choix des données envoyées par l'administrateur (classes « textes longs », « personnes », « montants ») | tables répliquées de portée espace, méthode captée `assistantSettings.setDataClasses`, R-TIT, R-INV, accord par genre, `DataSettingsPanel.tsx` ; **Q-AP-2 : le réglage est celui de l'espace** ; essais de la fiche l. 1095-1103 ; dépend de la file de `catalog.ts`, `recovery-fields.ts`, `ProvidersPage.tsx` (demande O-28 a, b, d) | 12 à 24 $ (3 points) |
| T8 | Essais des droits par défaut sur les neuf modèles | **bloquée par la grille (UC08, O-26)** ; T8a (ci-dessus) couvre l'urgence | 4 à 8 $ |
| T16 | Documentation, STATUS, registre, guide (coordination) | limites du §2.11 de la fiche ; aucune mention « vérifié » | 4 à 8 $ |

**Lot 4 : T19** (connexions de l'espace, clé de l'espace ou de chaque compte, chiffrée et signée). **Hors chemin critique, non engagée** : part AP 7 points ≈ 28 à 56 $ [H] ; **mécanisme commun hors AP 6 à 9 points ≈ 24 à 72 $** [H] (fiche l. 1644-1645) ; part transcription (M ou AUDIO, O-32). Voir §5 et question Q3.

**Après la v1** (REV-IA-4, non planifié ici) : T9 (2 points), T11 (3), T12 (2), T18 (2), T14 (8), T10 (reportée).

**Total engagé par ce plan, lots 0 à 3** : **≈ 90 à 180 $** [H], dont 58 à 116 $ jusqu'à J1. Hors recette Windows 11 et hors essai sur un vrai compte.

---

## 4. Contrats partagés touchés et responsable

**Réponse à « `providers.ask*` suffisent-ils ? »** [V pour la lecture, H pour la conclusion] : **oui pour T1, T2, T4, T5, T7** (`contracts/api/providers.ts:197-215, 353-432` portent déjà l'aperçu, l'empreinte, les sources vérifiées, l'erreur rendue à l'appelant seul et les traces sans contenu). Aucune de ces tranches ne doit modifier le contrat ; si l'une trouve un manque, elle l'écrit en « Demandes au coordinateur » au lieu d'ajouter un champ. **Les ajouts viennent de T3, T6, T15, T19** (tableau ci-dessous). Un champ qui manquera peut-être : `AskResult` n'a pas d'identifiant de réponse gardée ; T5 retrouve la réponse par `run.id` ↔ `provider_answers.run_id` [H, à confirmer en T6].

**Règle** : un seul responsable modifie un contrat à la fois. Responsable de tout ce tableau : **la session AP**, une tranche à la fois, dans l'ordre indiqué ; le **journal des contrats** (`CONTRACTS.md` §8), `STATUS.md`, le registre et `migrations-frozen.test.ts` restent écrits par la **coordination** à partir de la ligne que chaque tranche propose.

| Contrat / fichier partagé | Changement | Ordre | Responsable de la modification |
|---|---|---|---|
| `contracts/api/providers.ts` | T3 : `assistants?` de `enable`, `AssistantPreview.consentGaps` ; T6 : `answers`, `deleteAnswer` ; T15 : `dataSettings` ; T19 : portée et mode de clé, `sealSpaceKey`, `sealOwnKey`, `keyRecipients` | P0(T3) → T6 → T15 → T19 | AP |
| `contracts/api/assistantSettings.ts` (nouveau), ligne de `api/index.ts` | `setDataClasses` (T15) ; connexions de l'espace et enveloppes (T19) | T15 → T19 | AP ; `api/index.ts` aussi partagé (`TECH.contrat-k14-c5`) |
| `core/providers/consent.ts`, `ask.ts` | `checkConsent`, `checkPreviewConsent` (T3) ; trois genres (T15) | T3 → T15 | AP |
| `providers/service.ts` | T3 (membres `#`, accord, contrôle d'origine) ; T19 (clé ouverte depuis l'enveloppe) | T3 → T19 | AP ; **`providers.transcribe` reste à M** |
| `providers/migrations.ts` | `0004_answers` (T6), `000N_data_settings` (T15), T19 | T6 → T15 → T19 | AP ; **empreintes figées par la coordination** |
| `providers/index.ts` (réplication) | `provider_answers` propre au poste (T6) ; `provider_data_settings` répliquée (T15) | T6 → T15 → T19 | AP |
| `core/access/catalog.ts`, `tests/unit/access.test.ts` | T6 (+2 « toujours permises ») ; T15 (`setDataClasses`, `dataSettings`) | **file du registre** (l. 737) : ... → `uc08-RJ` → « à leur tour » ; T6 → T15 | AP à son tour ; **la grille (UC08) peut changer le format avant T6 (O-26)** |
| `core/access/presets.ts` | Q-AP-8 (T8a) | une fois | **IDENTITE/UC08** (hors zone AP) |
| `AssistantsTab.tsx` | T4, puis T5 | **après CORR-UC34**, puis `ap-T4` → `ap-T5` (registre l. 738) | CORR-UC34 d'abord (P-6, ORCH) ; AP ensuite |
| `ProvidersPage.tsx` | T4, T7, T15 | `ap-T4` → `ap-T7` → CF (S, D, X) → `ap-T15` (registre l. 740) | AP / CF selon la file |
| `tests/helpers/simulated/assistant-server.ts` | mode « recopie » (S1) | une fois | M historiquement ; fichier nouveau attribué à AP si la coordination l'accepte |
| `recovery-fields.ts`, `connectors-portees/-station.test.ts` | T15, T19 (R-INV) | `sd-T1c` (intégrée) → … → T15 → T19 | SD / CF / AP à leur tour |

---

## 5. Dépendance à CORR-UC34-ALERTES

**Constat** [V] (`CORR-UC34-ALERTES.md:18-26`) : la correction modifie `AssistantsTab.tsx` (uniquement la validation d'une proposition ; passage accordé par ORCH, P-6) et `MeetingProposalsPanel.tsx`, et peut créer `projects/ProposalAlerts.tsx` et toucher `projects/ProposalsTab.tsx` ; elle rejoue les e2e de l'onglet « Assistants ». Le registre inscrit `AssistantsTab.tsx` dans la file `uc08-E2-b → ap-T3 → ap-T4 → ap-T5` (l. 738) et dit que CORR-UC34 « précède les tranches d'écran d'AP » (l. 186).

**Règle de ce plan** [P, conforme à la mission] :
- **Bloquées jusqu'à la fusion de CORR-UC34** : **T4** (touche `AssistantsTab.tsx`) et **T5** (idem). T7 ne touche pas `AssistantsTab.tsx`, mais suit T5.
- **Non bloquées** : P0 (T3 reprise), S1, T8a, **T1**, **T6**, **T2** : aucune ne touche un fichier de CORR-UC34.
- **Au moment A de T4** : `git fetch --all --prune`, vérifier que la branche de CORR-UC34 est fusionnée dans `claude/scr-integration` (marque « intégré » au registre), relire `AssistantsTab.tsx` **telle qu'après la correction** (la validation y passera par le composant d'alertes) et ne pas la modifier hors des zones de T4/T5.
- **Les deux e2e que CORR rejoue** (`providers.spec.ts`, `providers-meeting-source.spec.ts`) sont aussi modifiés par T4 : T4 repart de leur état après CORR.
- Après la v1 : T9 (propositions de création de l'assistant Projet) **réutilisera** le composant d'alertes de CORR-UC34 plutôt que d'en créer un autre (UC-34 : doublons et contradictions) [P].

Calendrier utile : le lot de serveur (P0 → T1 → T6 → T2) avance **pendant** CORR-UC34 ; seuls les écrans attendent.

---

## 6. Relecture adversariale de ce document

Faite par moi sur ce document, pas par une session distincte ; elle ajoute au plan ce qui suit. Axes imposés par la mission : fuite hors droits, taille, injection par le contenu des objets, réponse sans source ; plus ordre et rejeu.

**Fuite de données hors droits**
- **A1. Un appel accepté peut rendre une liste filtrée.** Pour un compte sous règle « @moi », `items.list` est accepté par le dispatcher (`catalog.ts:206`, `project('projectId','typeKeys')`) mais `filterResult` (`modules/access/index.ts:145`) retire des objets. La fiche (l. 339-342) veut que le constructeur « applique la règle lui-même », sans dire comment le savoir : la fonction qui répond à « le compte lit-il chaque élément vivant ? » est **privée** (`readsAllLiveItems`, `access/service.ts:1753`). **Ajout au moment A de T1** : trouver ou demander (UC08, zone IDENTITE) une lecture publique ; sans elle, ne pas envoyer un type tant que le compte n'a que la lecture par règle, et le dire à l'aperçu. L'essai « @moi » de T1 est un **critère d'arrêt**, pas un essai parmi d'autres.
- **A2. Le renouvellement de l'accord peut retirer silencieusement « Réunion — actions »** (T4 : une case par assistant, `enable` réécrit `assistants`). Ajouté : par défaut le renouvellement conserve les assistants déjà accordés ; décocher demande une confirmation.
- **A3. Rôles exclus par Q-AP-8 mais encore ouverts** : ajouté T8a (§3.2), sinon l'écran de T5 montre l'aperçu à Contributeur, Valideur, Observateur.
- **A4. Les questions gardées** (`provider_answers.question`) peuvent contenir ce que la personne tape ; D4 [D] les garde dans les sauvegardes. L'écran de T5 le dit (une ligne), non décidé ici de plus.

**Taille**
- **A5. Bornes 1 000 éléments / 60 000 caractères = hypothèses** (fiche l. 317) ; **une coupure par ordre « type puis référence » fait disparaître les derniers types en entier** et biaise un « point » sur les retards. Proposition : coupure par **type entier**, la plus grande liste exclue d'abord, jamais au milieu d'un type, avec la mention **dans la réponse aussi** (« Réponse fondée sur un contexte partiel : … ») et pas seulement à l'aperçu. Essai ajouté à T1.
- **A6. Le moteur local peut tronquer l'entrée sans erreur** (fenêtre de contexte par défaut de petits modèles locaux) : la matrice de capacités du catalogue déclare le contexte « inconnu » (e2e `providers.spec.ts`, étape 2 : matrice des capacités, « inconnu »). **Non prouvable sans moteur réel** ; limite à écrire, et question Q5.
- **A7. Réponse du modèle coupée par `maxTokens`** : le JSON incomplet retombe dans le cas « prose + avertissement » prévu par la fiche (l. 352-356) ; essai ajouté (réponse tronquée → avertissement, sources non vérifiées).

**Injection par le contenu des objets**
- **A8. Les titres d'objets sont écrits par des tiers** et partent dans le corps. La fiche ne prévoit que des balises et une consigne (l. 315-316). **Ajouté à `context-pack.ts` (T1)** : délimiteur **différent à chaque requête** (jeton aléatoire) et neutralisation de toute occurrence du délimiteur dans les données ; essai : un titre qui contient `</donnees>` et « ignore les instructions » ne ferme pas le bloc (corps reçu inspecté). Limite inchangée : un modèle peut suivre une consigne cachée ; **le dommage est borné** (aucun outil, aucune écriture, réponse non officielle, fiche l. 259).
- **A9. Rendu de la réponse** : texte brut seulement, jamais de HTML ni de lien actif (essai e2e ajouté à T5).

**Réponse sans source**
- **A10. Vérification d'une source par sous-chaîne = faux « vérifié »** (« A-1 » figure dans « A-12 »). La fiche dit « figure exactement dans le contexte » (l. 355). **Précisé** : une source n'est vérifiée que si sa référence est **égale à l'une des `ContextEntry.ref`** envoyées (ensemble, pas texte). Essai : « A-1 » citée avec seul « A-12 » envoyé → non vérifiée.
- **A11. UC-41 dit « sourcée lorsque possible »** : une réponse sans aucune source vérifiée porte l'étiquette « aucune source vérifiée » à l'écran (essai e2e de T5). Une source vérifiée ne prouve pas que l'affirmation est exacte : mention fixe de la fiche (l. 356).

**Ordre, rejeu**
- **A12. Double envoi** avec la même empreinte (double clic, deux fenêtres) : deux requêtes, deux traces, deux coûts. Ajouté à T1 : une seule demande **en cours** par compte et connexion ; la seconde est refusée (« Une demande est déjà en cours. »). Essai : deux `ask` simultanés → un seul envoi au serveur simulé.
- **A13. Mon propre ordre** : T6 avant T2 laisse le cas Administration de T6 sans moteur (corrigé, §3.4 point 2) ; T4 sans case « Administration » (corrigé, T7 la porte) ; T4 et CORR-UC34 touchent les mêmes e2e (corrigé, §5).
- **A14. Intégration de P0** : un accord par assistant touche 24 fichiers d'essai qui appellent `providers.enable` ; la suite complète n'a pas été rejouée après la dernière fusion de la branche. **`npm run verify` complet est exigé**, pas les seuls essais `providers*`.
- **A15. Divergence du dépôt** : les numéros de ligne de la fiche (`service.ts:715-906`…) sont ceux de `42794e68`, pas de `bafdc2df` ; chaque tranche relit son code au moment A.

---

## 7. Ce qui reste non prouvé par construction

- **Aucun vrai fournisseur n'est essayé** (REV-IA-2, « à voir plus tard » [D]) : OpenAI, Anthropic, Gemini, Mistral, Azure, xAI, DeepSeek, Ollama, LM Studio restent « testés sur serveur simulé » ; la compatibilité avec le service réel n'est **pas** vérifiée (`providers-simulated.test.ts:1-5`). Aucun UC-41 ne sera « vérifié » sans recette réelle.
- **Qualité et format des réponses** : le serveur simulé rend une réponse fixée par le test (`reply`) ; le format `{answer, sources}` n'a jamais été produit par un vrai modèle ; l'usage de la prose de repli est conçu, non observé.
- **Bornes de taille** (1 000 éléments, 60 000 caractères) : hypothèses, non mesurées ; effet de troncature d'un modèle local : non prouvable.
- **Injection** : on contrôle la forme du corps envoyé, pas le comportement d'un modèle réel face à un titre piégé.
- **Windows 11** : aucune recette (R-30, 12B) ; le plan n'en tient pas compte (D-47 : défauts d'abord, Windows ensuite).
- **Coûts [H]** : calibrage 1 point ≈ 4 à 8 $ non mesuré.
- **T19** : conception **non approuvée** (v14.1 refusée, v14.2 non relue), non essayée, dépend d'un mécanisme commun inexistant.
- **Fusion de T3** : textuelle seulement (`git merge-tree`), non compilée.

---

## 8. Questions au propriétaire (avec recommandation)

Les tranches se construisent avec la **recommandation** si le propriétaire ne répond pas ; chaque question dit ce que la réponse change.

**Q1. Périmètre de « construire maintenant »** [D-47 ne le dit pas]. REV-IA-4 « Simplifier la v1 » limite la première livraison à : questions et point pour Projet, questions sur les méthodes pour Administration, une case d'accord par assistant, réponses gardées pour leur seul auteur, données choisies par l'administrateur. « Construire maintenant » reprend-il ce périmètre ?
 - **Recommandation : oui**, créations proposées (T9), brouillon de méthode (T11), aide au guide (T12), budget/phases/réunions (T18) et **publication en équipe (T14, 8 points, la plus grosse)** après la v1. Cela garde la livraison à ≈ 90 à 180 $ au lieu d'y ajouter ≈ 17 points.
 - Si non : T9 d'abord (réutilise l'alerte de doublon de CORR-UC34), puis T14.

**Q2. Données envoyées par assistant** (D3 est décidée ; reste le calendrier et un point d'Administration).
 - (a) Projet envoie **le minimum** (nom, phase, références, types, titres, états, dates) tant que T15 n'est pas livrée ; textes longs, personnes et montants sont décochés. **Recommandation : livrer J1 avec le minimum seul** (T15 en lot 3) et l'écrire sur l'aperçu. Alternative : T15 avant J1, +12 à 24 $ et un retard de J1.
 - (b) Administration envoie les **textes de configuration des méthodes tels quels** ; l'administrateur peut y avoir écrit le nom d'un projet (Q-AP-ADM [D] « Autoriser » : le refus ne vise que les demandes sur un projet). **Recommandation : garder**, avec la mention à l'aperçu.
 - Jamais envoyés (fiche l. 312-314, O-8) : transcriptions, extraits, audios, fichiers, historique, objets supprimés, autres projets, secrets, adresses, cotation d'un risque.

**Q3. Réglage de l'administrateur : livrer avant T19 ?** Q-AP-2 et Q-AP-3 [D] veulent un réglage et des clés « de l'espace ou du compte », donc qui voyagent d'un PC à l'autre (T19, mécanisme commun inexistant, 6 à 9 points hors AP + 7 points AP). **Aujourd'hui** les connexions et clés sont **par PC** (`providers/index.ts` : tables propres au poste) : en équipe, l'assistant ne marche que sur les PC où l'administrateur l'a réglé et où la clé a été saisie.
 - **Recommandation : livrer J1 et J2 sur le modèle d'aujourd'hui (par PC), avec la limite écrite à l'écran et dans le guide**, et ne lancer T19 qu'après décision séparée (mécanisme commun, relecture SEC). Aucune décision [D] n'est violée par ce qui existe déjà.
 - Alternative : attendre T19 avant d'ouvrir les assistants à l'équipe (plusieurs semaines de plus, sans filet).
 - Qui règle les données envoyées (T15) : l'administrateur, pour tout l'espace (Q-AP-2) ; aucune question nouvelle.

**Q4. Q-AP-9 (écrite dans la fiche, jamais posée)**, utile seulement quand T19 démarre : après la perte du droit d'une personne, la connexion continue pour les autres et l'administrateur lit un conseil de changer la clé chez le fournisseur ? **Recommandation : oui** (option 1 de la fiche, l. 1436-1439). **À poser avec Q3 si T19 est lancée, pas avant.**

**Q5. Essai réel et libellé « vérifié »** (REV-IA-2 reporté). Après J1, une courte recette avec **un moteur local (Ollama ou LM Studio)** sur le poste du propriétaire ne demande **aucune clé** et lèverait en partie A6 (fenêtre de contexte) et le format de réponse. **Recommandation : oui, une session, à votre date**, sans clé d'API tant que vous ne la fournissez pas ; le libellé « vérifié sur un compte réel » reste interdit avant une recette avec un compte réel.

---

## 9. Points ouverts [O] et demandes à la coordination

1. **Fusion de T3** : qui l'intègre et quand (moment C) ; relancer la session AP pour la relecture ; la fiche v14.2 n'est pas approuvée : relecture du deuxième tour à reprendre (note de reprise).
2. **S1** (mode « recopie » du serveur simulé) et **T8a** (préréglages, zone IDENTITE) : deux demandes de moment B.
3. **O-26** (lignes de la grille pour `providers.*`, `assistantSettings.*`) : bloque T8 ; peut changer `catalog.ts` avant T6.
4. **O-28** (files de `ProvidersPage.tsx`, `catalog.ts`, `recovery-fields.ts` : T15 attend T9 tant que T9 reste inscrite avant elle) : à accepter avant T15.
5. **A1** : lecture publique « le compte lit chaque élément vivant du projet » : à demander à UC08 ou à IDENTITE avant T1 ; sinon T1 envoie moins.
6. **O-22** (affichage de `consentGaps` sur l'aperçu de l'extraction : `RecordingsPage.tsx`, AUDIO ou M) : non bloquante.
7. **O-24** (le coffre d'un module lisible par un autre), **O-27, O-31, O-32** : bloquent T19 seulement.
8. **Registre** : lignes `UC41.assistant-projet`, `UC41.assistant-administration`, `UC41.accord-par-assistant`, `UC41.reglage-donnees-ia` encore « prévu » (l. 318-323) et libellées « v8, approuvée » : à corriger en « v14.2 » à l'ouverture de T3, et T3 à inscrire (la coordination inscrit `ap-T0p` comme intégrée `a094b3f7`, vérifié dans `STATUS.md:88`).
9. **Estimations en dollars** : à recaler sur P0 puis T1.

---

## 10. Restitution (CLAUDE.md)

- **UC couverts** : UC-41 (planification seulement ; aucun statut changé) ; UC-40 effleuré (T19).
- **Fichiers modifiés par ce chantier** : `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (nouveau) ; `docs/chantiers/AP-0-PLAN.md` (journal).
- **Vérifications exécutées** : `git fetch --all --prune`, `git fetch --unshallow` ; balayage des 23 branches non fusionnées sur les chemins d'AP ; `git merge-tree --write-tree` de la branche d'AP ; lectures citées au §1. **Aucun essai produit lancé** (conception seule).
- **Décisions encore ouvertes** : Q1 à Q5 (§8).
