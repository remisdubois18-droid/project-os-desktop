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

## Corrections de la relecture du moment A (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-282.)*

Relecture indépendante (niveau 3, Fable 5.2) : « prête avec corrections » ; A et B1 lançables avec M2 à M5 ; C après C1 à C4 et M1.

- **M2 (toutes)** : le journal a une sous-section par tranche (« ### AP-FIN-A », « ### AP-FIN-B1 », « ### AP-FIN-C ») ; chaque session
  écrit seulement sous la sienne, en ajout.
- **M3 (A)** : le message exact d'O-22 est dans la fiche AP, `docs/conception/propositions-2026-10-17/assistants-projet-admin.md`
  l. ~1550-1552 (lecture seule).
- **M4 (B1)** : le témoin FP-1 de `tests/unit/providers-secret-confinement.test.ts` est ancré sur la ligne
  `  askPreview(_p: AskInput): Promise<AskPreview> {` (essai l. ~399 et ~417), et le garde-fou l. ~420 exige
  `private prepare(p: AskInput)`. Si B1 retire l'enveloppe, B1 déplace l'ancre sur une ligne réelle qui reste, et prouve la
  **mutation exacte** : ancre absente → le `toContain` échoue (pas de faux vert). Les membres `#` de `providers/service.ts` sont
  hors de B1.
- **M5 (B1)** : la constante du Projet `NOTICE_NO_VERIFIED_SOURCE` reste **au mot près** (vérifiée par
  `tests/unit-web/assistant-projet.test.ts` et `tests/e2e/providers-assistant-projet.spec.ts`) ; une constante **distincte** sert à
  l'Administration.
- **C1 (C)** : la branche « mode équipe » (`providers/service.ts` l. ~1074, issue `drafted`, `warnings: JSON.stringify([...parsed.warnings,
  'Mode équipe…'])`) écrit aussi du texte du modèle : la plage attribuée à C devient **l. ~1040-1156** ; cas rouge ajouté avec
  `recordingGuard.defer`.
- **C2 (C)** : règle générale, sans toucher `anonymize.ts` : **tout avertissement sans forme codée devient un code générique dans la
  trace, jamais son texte** (couvre `withoutUnknownLabels` d'`anonymize.ts` l. ~224-235, qui cite des étiquettes venues de la réponse,
  et « Texte envoyé en N parties », l. ~1040, gardé comme code avec son nombre).
- **C3 (C)** : essais existants attribués à C (assertions nommées seulement ; passage COORD, SEC et fuites étant clos) :
  `tests/integration/audit-provider-citations.test.ts` l. ~44 (SEC-005 : la trace garde un avertissement persistant, désormais codé) ;
  `tests/integration/providers-message-garde.test.ts` l. ~402-405 et ~441 si la forme des lignes gardées change. À vérifier sans y
  toucher : `tests/unit/providers.test.ts`, `recordings.test.ts` l. ~486, `ia-anon-etape4.test.ts` l. ~132-135 (lisent la réponse de
  l'appel, inchangée) ; `acces-fuites-executions-assistant.test.ts` (traces fabriquées à la main).
- **C4 (C)** : forme codée : `AssistantRun.warnings` reste `string[]` (ni contrat, ni migration) ; les signatures de
  `parseMeetingActions` et `mergeActions` ne reçoivent que des ajouts ; liste minimale des codes (rien d'utile perdu, intention de
  SEC-005 gardée) : citation retirée, citation absente, échéance non reprise, responsable non repris, élément sans titre, plafond de
  propositions, doublons (nombre), parties (nombre), étiquette inconnue, valeurs non reprises (code d'erreur), refus (code d'erreur).
- **M1 (C)** : seulement les nouvelles traces ; les lignes déjà écrites de `provider_runs.warnings` gardent leur texte : **aucune
  purge** (irréversible, décision du propriétaire) ; point ouvert au journal. Le nom du compte déjà présent dans les lignes gardées
  (« pour le compte « Noé » », l. ~1146 ; aussi dans `by_name`) n'est pas étendu.
- **M6** : Q1 (appliquée (a) en attendant) et Q3 (tranchée (1) comme ergonomie) restent **à confirmer par le propriétaire**, comme Q2.

## Journal

### AP-FIN-A

### AP-FIN-B1

### AP-FIN-C

*Session AP-FIN-C, 2026-12-05 (branche `claude/ap-fin-c`, base `4adb278`) ; niveau prévu 3, mené sous Opus 5.5, effort élevé,
par décision du propriétaire.*

**UC** : UC-41 (trace des envois d'assistant), UC-31 (extraction depuis une transcription). **Décisions appliquées** : Q1 (a)
de la coordination (D-267, D-255), corrections C1 à C4 et M1 du moment A.

**Résultat (vérifié)** — la trace d'une extraction « Réunion — actions » (`provider_runs.warnings`, rendue par
`providers.runs`) ne garde plus aucun texte écrit par le modèle :
- **formes codées** dans `src/core/providers/assistants.ts` : `ASSISTANT_WARNING_CODES` (citation retirée, citation absente,
  échéance non reprise, responsable non repris, élément sans titre, plafond de propositions, doublons (nombre), parties
  (nombre), étiquette inconnue, valeurs non reprises (code d'erreur), refus (code d'erreur), générique), `CodedWarning`
  (rang de partie et d'élément, nombre, motif fixe, code d'erreur), `codedWarningText` (phrase fixe choisie par le code,
  rangs et nombres seulement), `keptWarningTexts` (une forme par avertissement, même ordre ; **code générique pour tout
  avertissement sans forme codée, jamais son texte** : C2), `padWarningCodes` ;
- `ParsedActions.coded?` (ajout facultatif) ; `parseMeetingActions` et `mergeActions` remplissent les formes, sans
  changement de signature (C4) ; `AssistantRun.warnings` reste `string[]` : ni contrat, ni migration ;
- `src/backend/modules/providers/service.ts` : `keptWarnings` tirée des formes codées ; avertissements ajoutés par
  `withoutUnknownLabels` codés « étiquette inconnue » de leur partie (`anonymize.ts` inchangé) ; « Texte envoyé en N
  parties » gardé comme code avec son nombre ; **branche « mode équipe »** (C1) : la trace garde les formes codées et la
  mention fixe, la réponse de l'appel garde le texte complet ; refus et valeurs non reprises : mêmes textes qu'avant, produits
  par le formateur (code d'erreur filtré : une valeur qui n'est pas un code de Project OS devient `ERREUR`) ;
- `warnings` de la réponse de l'appel (au seul appelant) : **inchangée**, y compris pour les brouillons du mode équipe ;
- avertissements fixes de Project OS (« Aucune proposition n'a pu être créée pour ce compte (droits). », « L'assistant n'a
  proposé aucune action. », mention du mode équipe) : gardés tels quels (textes fixes, aucun contenu du modèle).

**Fichiers modifiés** : `src/core/providers/assistants.ts` ; `src/backend/modules/providers/service.ts` (bloc
l. ~1035-1165 et, en plus de la plage, cinq noms ajoutés à la liste d'import l. ~49-78) ;
`tests/integration/ap-fin-trace-reunion.test.ts` (nouveau) ; `tests/integration/audit-provider-citations.test.ts` (assertion
SEC-005 l. ~44 seulement, C3 : avertissement persistant, désormais codé, sans titre ni citation) ; ce journal.
`tests/integration/providers-message-garde.test.ts` : **aucun changement nécessaire** (formes de refus et de valeurs non
reprises identiques).

**Essais rouges d'abord** (commit `889ecc0`, poussé avant le code) : cinq cas de `ap-fin-trace-reunion`, tous rouges sur la
base pour la bonne raison (témoins trouvés dans `provider_runs`) : (1) mode individuel, titre et nom témoins « Relancer Sophie
avant le 12 », « Sophie », échéance « le 12 mars », responsable, citation inventée : absents de `provider_runs` (recherche brute,
toutes colonnes) et des événements `provider_run` de l'historique, présents dans la réponse de l'appel ; formes codées
exactes ; relues identiques après réouverture ; (2) **mode équipe** (`recordings.extractActions` après `access.enableTeam`,
`recordingGuard.defer`, issue `drafted`) : mêmes vérifications ; (3) texte en deux parties : nombre de parties, doublon
(nombre), partie citée ; (4) étiquette que ce poste n'a pas posée (IA-ANON en ligne simulé) : ni l'étiquette, ni le titre, ni le
nom dans la trace ; (5) règle générale : avertissement sans forme codée → code générique ; code d'erreur non conforme → `ERREUR`.

**Mutations** (une à la fois, fichier restauré après chacune) : **11 sur 11 tuées**. M1 `keptWarnings = [...parsed.warnings]`
(mutation de la consigne) : 3 essais rouges ; M2 trace des brouillons en texte : 1 ; M3 brouillons rendus à l'appelant sans
texte : 1 ; M4 étiquette inconnue sans code (`padWarningCodes` retiré) : 1 ; M5 repli sur le texte d'un avertissement sans
forme : 1 ; M6 nombre de parties sans forme codée : 1 ; M7 doublons sans forme codée : 1 ; M8 codes de citation inversés : 5 ;
M9 partie citée pour un envoi d'une seule partie : 4 ; M10 refus sans le nom du compte : `providers-message-garde` 1 ; M11 code
d'erreur recopié tel quel : 1.

**Vérifications exécutées** (2026-12-05) :
- `node scripts/controle/check-overlaps.mjs --statique --chantier AP-FINALISATION` au début : code 0, « aucun chevauchement
  trouvé » (3 constats « à examiner » de la fiche AP, hors de cette tranche ; 3 informations sur `docs/CONTRACTS.md`).
- `npm run typecheck` : réussi ; `npm run lint:boundaries` : « conformes » ; `node scripts/build.mjs` : réussi.
- vitest, **un fichier à la fois**, 63 fichiers nommés (`tests/unit` et `tests/integration` : `providers*`, `ap-fin*`,
  `acces-fuites-*`, `audit-provider-*`, `ia-anon-*`, `recordings*`, `access-recordings`, `acces-rattachement-*`) : **62 fichiers
  entièrement réussis** ; **1 échec attendu**, voir la demande D-C1 ci-dessous. Vérifiés sans y toucher (C3) :
  `tests/unit/providers.test.ts` 23/23, `tests/integration/recordings.test.ts` 71/71 (l. ~486 lit la réponse de l'appel),
  `ia-anon-etape4.test.ts` 7/7, `providers-message-garde.test.ts` 11/11, `acces-fuites-balayage-complet.test.ts` 8/8.
- e2e (après la construction, un fichier à la fois, `node scripts/run-e2e.mjs <fichier> --trace off`) : `providers-meeting-source` 1/1, `recordings` 2/2, `recordings-shares` 2/2, `fin-b2-transcription-externe` 1/1, `ia-anon-etape4` 1/1, `fin-b2-fournisseurs` 1/1 (l'essentiel sans fournisseur) : tous réussis.
- `node scripts/controle/check-overlaps.mjs --statique --chantier AP-FINALISATION` à la fin : code 0, « aucun chevauchement trouvé » (mêmes constats « à examiner » et informations qu'au début, hors de cette tranche).
- Non fait ici : suite complète (`npm run verify`) et fusion à blanc sur l'assemblage (moment C, coordination).

**Demande au coordinateur D-C1 (fichier hors attribution, non modifié)** :
`tests/integration/acces-fuites-executions-assistant.test.ts`, cas « compte qui ne lit pas les propositions créées… » échoue
désormais : sa **sonde de départ** (l. ~113) exige que la trace cite les deux titres et la valeur d'échéance — c'est la fuite
que cette tranche supprime. La relecture du moment A (C3) le croyait fait de traces fabriquées à la main ; ce cas-là lance un vrai
envoi. Correctif proposé, **vérifié ici puis retiré** (7 essais sur 7 réussis avec lui) :
`l. ~113 : …toEqual(['SECRET-IA-UN', 'SECRET-IA-DEUX', 'pas-une-da'])` → `…toEqual([])` (commentaire : « la trace ne cite plus
ni titre ni valeur, dès l'écriture (AP-FIN-C) ») ; `l. ~123 : expect(run).toEqual({ ...original, proposalIds: [], warnings:
[...original.warnings.filter((w) => !w.startsWith('« ')), NEUTRAL_DETAIL] })` → `expect(run).toEqual({ ...original, proposalIds:
[] })` (plus aucun avertissement à retirer, donc plus de message neutre). À appliquer par la coordination (ou passage P-6) à
l'intégration.

**Limites** :
- **M1** : seules les nouvelles traces changent ; les lignes déjà écrites de `provider_runs.warnings` gardent leur texte
  (titres, échéances, responsables, étiquettes) : **aucune purge**, point ouvert pour le propriétaire (irréversible). Le filtre
  d'accès (`filterAssistantRun`, `access/service.ts`) continue de les traiter comme avant.
- Le nom du compte reste dans la forme du refus (« pour le compte « Noé » ») comme avant (M1 : non étendu) ; il figure aussi
  dans `by_name`.
- La trace dit le rang de l'élément dans la liste rendue par le modèle (« Élément 2 »), pas son titre : pour comprendre un
  refus, il faut la réponse montrée à l'envoi (choix (a) de Q1 : moins utile que (b), plus sûr).
- Un avertissement ajouté plus tard par un autre traitement que `parseMeetingActions`, `mergeActions` ou
  `withoutUnknownLabels`, sans forme codée, apparaîtra dans la trace sous le code générique (jamais son texte), au risque
  d'un code moins précis. Si `withoutUnknownLabels` ajoutait un jour un autre genre d'avertissement en fin de liste, il serait
  codé « étiquette inconnue » (imprécis, jamais son texte).
- Les propositions elles-mêmes (`proposals`) gardent leur titre et leurs valeurs : c'est leur objet (« rien ne reste hors des
  propositions »). Linux seulement, serveurs d'IA simulés.

**Choix de la session, à confirmer** :
- phrases fixes des formes codées en français lisible (pas d'identifiant brut du code dans le texte), pour l'historique affiché ;
- textes fixes de Project OS gardés tels quels, et formes du refus et des valeurs non reprises inchangées (nom du compte
  compris, M1).

**Questions ouvertes** : Q1 reste à confirmer par le propriétaire (M6) ; purge des anciennes traces (M1) : décision du
propriétaire ; D-C1 à appliquer par la coordination.
