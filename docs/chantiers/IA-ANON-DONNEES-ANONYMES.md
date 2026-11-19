# IA-ANON — Données anonymisées avant l'IA et remplissage annulable

- **Branche** : `claude/ia-anon`
- **UC** : UC-41 (et UC-31, UC-32 pour les réunions)
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), signalé au propriétaire
- **Mission** : Décision du propriétaire (2026-11-18, D-255/D-256, mot pour mot) : « si possible on envoi pas ces données
  on anonymise au maximum et l'ia créer les formules par exemple juste ou renseigne un champs mais ne garde rien en mémoire
  elle ecrit directement ». Principe validé : « Oui, ce principe » (étiquettes à la place des noms et des montants, calculs
  sur le PC, IA du PC en priorité, sinon service en ligne réglé pour ne rien conserver). Remplissage : « Remplit,
  annulable » (le champ est rempli tout de suite, marqué « rempli par l'assistant », un clic annule). Textes libres :
  « Masquer et montrer » (noms connus, adresses de courriel, téléphones et montants masqués ; la personne voit le texte
  exact qui part avant l'envoi). À construire, en cinq étapes numérotées, **chacune livrable seule** :
  1. **Étiquettes et aperçu exact (assistant Projet).** Avant tout envoi à une IA en ligne, le poste remplace les noms
     connus (liste des personnes, comptes, champs « personne »), les adresses de courriel, les téléphones et les montants
     par des étiquettes stables (« Personne 1 », « Montant A »…). La table de correspondance reste dans la mémoire du poste
     le temps d'une demande seulement : jamais envoyée, jamais écrite. La réponse est retraduite sur le poste. L'aperçu
     montre le texte exact qui part (étiquettes comprises).
  2. **IA du PC en priorité, « ne rien conserver ».** Une connexion locale (Ollama, LM Studio, adresse de ce poste) est
     proposée avant une connexion en ligne. Pour une connexion en ligne, la requête demande au service de ne rien conserver
     quand il le permet (paramètre documenté) ; sinon l'aperçu le dit honnêtement.
  3. **Remplissage annulable.** Quand l'assistant remplit un champ, il l'écrit tout de suite, marqué « rempli par
     l'assistant », annulable en un clic par l'historique existant. L'IA ne garde rien : aucune réponse gardée pour ce
     geste.
  4. **Réunions.** Même masquage pour le résumé (« Réunion — résumé ») et les actions (« Réunion — actions »).
  5. **Formules calculées sur le PC.** Pour un calcul, l'IA reçoit la structure (colonnes, types), jamais les valeurs, et
     rend une formule. La formule est vérifiée et appliquée sur le poste.

  L'anonymisation **s'ajoute** aux règles d'AP-T15 (classes de données, accord par classe) ; elle ne les remplace pas.

## Résultats attendus

- Étape 1 : sur serveur simulé « en ligne », aucun nom connu, courriel, téléphone ni montant du projet n'est dans le corps
  reçu ; le corps reçu est celui de l'aperçu ; la réponse affichée porte les vrais noms ; la table n'est dans aucune table,
  aucun fichier, aucune trace, aucun journal (essai qui fouille la base et le dossier de l'espace).
- Étape 2 : une connexion locale est choisie par défaut quand il y en a une ; l'aperçu d'une connexion en ligne dit si
  la demande « ne rien conserver » a été **envoyée** au service, ou qu'il n'en offre pas. Le texte reste prudent : la
  demande n'est **pas une garantie** (par exemple `store: false` d'OpenAI ne désactive pas toute conservation chez le
  service) ; l'écran et le guide ne promettent jamais que rien n'est gardé.
- Étape 3 : un champ rempli par l'assistant porte la marque ; « Annuler » rend la valeur d'avant par une écriture
  ordinaire, visible à l'historique ; un champ changé depuis n'est pas écrasé.
- Étape 4 : le texte de réunion envoyé est masqué ; les propositions d'actions et le résumé sont retraduits.
- Étape 5 : l'IA reçoit seulement clés, libellés et types ; la formule rendue est validée par les règles existantes et
  son résultat est calculé sur le poste.
- Chaque étape : essais rouges puis verts, e2e de son parcours, guide ch. 12 complété.

## Fichiers attribués (seuls modifiables)

- `src/core/providers/anonymize*.ts`
- `src/core/providers/retention*.ts`
- `src/core/providers/local-first*.ts`
- `src/core/providers/formula-request*.ts`
- `src/backend/modules/providers/anonymize*.ts`
- `src/backend/modules/providers/fill*.ts`
- `src/backend/modules/providers/formula*.ts`
- `src/backend/modules/providers/contexts/fill*.ts`
- `src/backend/modules/providers/contexts/formula*.ts`
- `src/core/contracts/api/assistantFill.ts`
- `src/renderer/features/providers/AnonymizedPreview*.tsx`
- `src/renderer/features/providers/AssistantFill*.tsx`
- `src/renderer/features/providers/FormulaByAssistant*.tsx`
- `src/renderer/features/providers/anonymize-texts.ts`
- `tests/unit/ia-anon-*.test.ts`
- `tests/integration/ia-anon-*.test.ts`
- `tests/unit-web/ia-anon-*.test.ts`
- `tests/e2e/ia-anon-*.spec.ts`
- `docs/chantiers/IA-ANON-DONNEES-ANONYMES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : entrées des méthodes nouvelles `assistantFill.*`, dans un bloc commenté « Chantier
  IA-ANON », groupe existant « Utilisation de l'IA » (`providers`) ; aucun groupe nouveau.
- `src/core/contracts/api/index.ts` : lignes d'inscription du contrat `assistantFill.ts` (les lignes `ApiSpec` et
  d'export peuvent être prolongées, comme AP-T15 D8 ; dis-le au journal).
- `src/backend/modules/sync/recovery-fields.ts` : les seules entrées de tes méthodes nouvelles, placées **juste après le bloc
  `providers.*` (vers la l. 296)**, jamais en fin de table (RES-PERS2 ajoute à la suite du bloc RES-PERS, en fin de table).
- `src/renderer/features/providers/index.tsx` : inscription d'un emplacement du Studio (`studioInserts`, étape 5).
- `docs/guide/12-connecteurs-assistants.md` : un paragraphe par étape livrée (« Ce qui part vers l'IA en ligne »,
  « Remplir un champ avec l'assistant », « Formule proposée par l'assistant »), **dans la section « Assistants de projet,
  d'administration et « Réunion — résumé » » (l. 378 et suivantes) seulement** ; les sections Jira et Trello (CONN-JT2) et
  Outlook (CONN-M365-2) ne sont pas à toi.

## Passages bornés

- `src/backend/modules/providers/ask-service.ts` (zone AP ; AP-T15 clos) : appeler le masquage après la construction du
  contexte et avant `ledger.chatRequest` (l. 140-141), **question comprise** ; retraduire `reply.text` avant `readAnswer`
  (l. 281) ; empreinte de l'aperçu (l. 144) calculée sur le texte masqué. Aucune autre modification.
- `src/backend/modules/providers/service.ts` (zone AP) : dans `#prepare` (l. 844-891), masquer `p.text` avant
  `splitForAssistant` (l. 869) pour une connexion en ligne ; dans `run`, retraduire chaque réponse avant
  `parseMeetingActions` (l. 1007). Passer l'option « ne rien conserver » aux deux `buildChatRequest` (l. 871 et
  l. 1348). Rien d'autre (le moteur local de transcription reste à M, transféré à COORD).
- `src/backend/modules/providers/contexts/meeting.ts` (zone AP) : masquer `body` (l. 61) avant le délimiteur (l. 68) ; une
  mention de l'aperçu. Rien d'autre.
- `src/backend/modules/providers/contexts/index.ts` (zone AP) : inscription des constructeurs `fill` et `formula`.
- `src/backend/modules/providers/index.ts` (zone AP) : gestionnaires `assistantFill.*` ; table nouvelle dans
  `stationTables` ; `'assistantFill.*'` dans `uncapturedMethods` si l'essai du début le confirme (voir précisions).
- `src/backend/modules/providers/migrations.ts` (zone AP) : une migration nouvelle à la fin (table des marques de
  remplissage), aucune migration existante modifiée.
- `src/core/providers/protocols.ts` (zone AP) : une option facultative « ne rien conserver » dans `EndpointSettings`
  (l. 37-43), lue par `chatBody` (l. 138-156) **seulement** quand elle est posée ; sans elle, corps inchangé octet pour
  octet.
- `src/core/providers/ask.ts` (zone AP) : seulement l'ajout des tâches `project.fill` et `project.formula` à `ASK_TASKS`
  (l. 57-71), si le contrat `providers.ts` n'a pas à changer pour cela ; sinon demande.
- `src/renderer/features/providers/ProjectAssistantPanel.tsx` (zone AP) : choix par défaut local d'abord (l. 170) ; montage
  de l'aperçu masqué (l. 66-105) et de la liste « Champs remplis par l'assistant » avec « Annuler ».
- `src/renderer/features/providers/AdminAssistantPanel.tsx` (l. 139) et `AssistantsTab.tsx` (l. 176) (zone AP) : choix par
  défaut local d'abord ; rien d'autre.
- `src/renderer/features/meetings/MinutesAiSummary.tsx` (zone COORD) : choix par défaut local d'abord (l. 65), par l'aide
  pure de `src/core/providers/local-first.ts` ; rien d'autre.
- `src/renderer/features/types.ts` (zone COORD) : un point d'extension facultatif nouveau pour la fiche d'un élément
  (par exemple `itemFieldMarks`), ajout seul, commenté au nom du chantier.
- `src/renderer/features/projects/ItemEditor.tsx` (zone COORD) : montage de ce point d'extension près du champ et de
  l'historique (l. 541-553) ; aucune autre ligne. Le module `projects` n'importe pas `providers`
  (`scripts/check-boundaries.mjs`, l. 122-126) : passe par `registry`.
- `src/renderer/features/registry.ts` (zone COORD) : une fonction de lecture du point d'extension nouveau, à côté de
  `studioInserts()` et `meetingPanels()` (l. 70-81), sur le même modèle ; rien d'autre.
- `src/renderer/features/providers/MeetingProposalsPanel.tsx` (zone AP) — **seulement si** l'aperçu des actions de réunion ne
  montre pas déjà le texte masqué venu du serveur (vérifie-le d'abord par un essai) : l'affichage de ce texte ; rien d'autre.

## Règles de la session (communes aux chantiers de D-256)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour IA-ANON

**À lire d'abord** : `docs/chantiers/AP-T15-DONNEES-IA.md` (en entier : limites, D4, D6, D10) et
`docs/chantiers/RES-PERS-PERSONNES.md` (liste des personnes, alias). Zone AP « actif » mais sans activité ; l'orchestrateur
annonce tes passages à sa fiche.

**Ordre et livraison.** Livre et pousse les étapes dans l'ordre 1, 2, 4, 3, 5 (3 et 5 demandent plus de passages). Une
étape est close par ses essais et son e2e ; écris au journal l'étape atteinte. Si le temps manque, 1 et 2 livrées valent
mieux que cinq étapes à moitié.

**Étape 1 — points d'appui.**
- Chemin d'envoi : `ask-service.ts` l. 131-160 (`#prepare`), 186-232 (`#send`), 281 (`readAnswer`), 293-305 (réponse
  gardée, T6). La réponse gardée et la question gardée sont celles **retraduites** (elles restent sur le poste).
- Le corps de l'envoi doit être **identique** à celui de l'aperçu : seul le jeton du délimiteur est repris
  (`#remember`/`#recall`, l. 419-432). Les étiquettes doivent donc être **déterministes** (même contexte → même table,
  par exemple dans l'ordre de première apparition). Ne garde jamais la table dans `#previews` : elle est recalculée à
  l'envoi.
- Noms connus : liste des personnes **par ses seules fonctions exportées** (`src/core/people/index.ts`) — lue comme
  `src/backend/modules/finance/service.ts:59` :
  `this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory()` ; alias regroupés par
  `personResolver(dir).canonical` / `namesOf` (même personne → même étiquette). Comptes : par une lecture d'API que le
  compte appelant a le droit de faire (jamais une table d'un autre module). Valeurs des champs « personne » du contexte.
- Comparaison des noms : `normalizeName` et `sameName` (`src/core/domain/workcal-resolve.ts:45-49`). **Pas une quatrième
  façon de comparer les noms** (CH-12). Remplace les noms les plus longs d'abord, en mots entiers.
- Ne réutilise **pas** `src/backend/modules/backup/anonymize.ts` (zone SAV, pseudonymes d'export ; un module backend
  n'importe pas un autre module) : lis-le pour les cas limites (variante de casse, noms orphelins), c'est tout.
- Texte du contexte : `buildContextPack` (`context-pack.ts:89`) retire `[`, `]`, `<`, `>` par `neutralize` (l. 76-80,
  privée) ; les références citées `[A-12]` ne doivent **jamais** être masquées (sinon les sources vérifiées tombent).
  Masque **après** le paquet et après `applyDataClasses` (`contexts/classes.ts:105`), sur le texte entier.
- Un texte qui contient déjà « Personne 1 » ou « Montant A » : il faut l'échapper ou choisir des étiquettes qui ne s'y
  trouvent pas ; une étiquette inconnue dans la réponse reste telle quelle, avec une mention.
- Ce que l'anonymisation corrige : la limite d'AP-T15 « un nom écrit dans un titre part toujours ». Ce qu'elle ne
  change pas : une classe non cochée ne part toujours pas ; l'accord par classe reste exigé.
- « En ligne » = `sendsOutside` vrai (`service.ts:450`, `880`, `1333` ; `src/core/providers/endpoint.ts:18-26`). Les
  assistants Administration (clés de méthode seulement) n'ont pas de données personnelles : dis-le, ne les masque pas.

**Étape 2 — points d'appui.**
- Catalogue : `src/core/providers/catalog.ts:171-196` (Ollama, LM Studio). Choix par défaut aujourd'hui : la première
  connexion de la liste (`ProjectAssistantPanel.tsx:170`, `AdminAssistantPanel.tsx:139`, `AssistantsTab.tsx:176`,
  `MinutesAiSummary.tsx:65`). Une seule aide pure `local-first.ts`, appelée par les quatre (CH-12).
- « Ne rien conserver » : pour chaque protocole de `protocols.ts` (`openai`, `anthropic`, `gemini`, `azure-openai`), cherche
  le paramètre **dans la documentation officielle** et cite l'adresse dans le guide et au journal. Pour OpenAI, `store:
  false` est un candidat à vérifier. Un protocole sans paramètre documenté : rien n'est ajouté, et l'aperçu le dit
  (« Ce service ne propose pas de réglage pour ne rien conserver ; ses conditions s'appliquent. »). N'invente aucun
  paramètre. `azure-openai` partage la branche de `openai` dans `chatBody` : traite-le à part.
- **Piège** : le paramètre n'est ajouté que pour une connexion en ligne. Ollama et LM Studio passent par le protocole
  `openai` en boucle locale : leur corps ne change pas. Sans l'option, le corps reste identique octet pour octet (essais
  qui figent le corps, par exemple `tests/unit/providers.test.ts`).

**Étapes 1, 2 et 4 — piège des essais.** Les serveurs simulés écoutent sur `127.0.0.1` : ils comptent comme « ce poste »
(`sendsOutside` faux) et ne déclencheraient pas le masquage. Trouve un moyen d'essai honnête **sans variable
d'environnement lue par le produit** : par exemple un nom en `*.localhost` (traité comme hors du poste,
`endpoint.ts:21-22`) s'il se résout ici, ou un transport injecté dans un essai d'intégration. Dis au journal lequel.

**Étape 3 — points d'appui.**
- Il n'existe **pas** d'« annuler » générique : l'historique (`history.list`, `ItemEditor.tsx:134` et 541-553) montre les
  événements et leurs `changes` (`before`, `after` : `src/core/contracts/entities.ts:787-810`). L'annulation est une
  écriture ordinaire qui remet `before`, seulement si la valeur actuelle est encore `after` et la révision attendue
  (sinon refus clair, rien n'est écrasé).
- Modèle à reprendre (CH-12) : le lot d'import relie ses écritures par `correlationId` et sait les défaire
  (`src/backend/modules/imports/service.ts:919-946` ; `revert`, l. 1499-1553 ; option de service `correlationId`,
  `src/backend/modules/core/items.ts:285-296`). Mais une écriture par `this.s.items` ne passe pas par les contrôles du
  compte : refais d'abord le contrôle d'accès (`ctx.app.checkAccess`, `providers/index.ts:61`) et l'écriture permise
  (`assertWritable`), ou écris par `ctx.app.call('items.update', …)`. Décide par un essai rouge et dis-le au journal.
- La marque « rempli par l'assistant » : une table propre au poste (identifiant de l'élément, clé du champ, événement ou
  corrélation, date, compte) **sans aucune valeur** — les valeurs sont dans l'historique. L'IA ne garde rien : pour ce
  geste, aucune ligne dans `provider_answers`.
- **Piège équipe** : vérifie par un essai rouge, au début, ce que devient en équipe une écriture d'élément faite depuis
  une méthode non captée (`uncapturedMethods`). L'écriture du champ doit partir comme un `items.update` ordinaire ; la
  marque reste propre au poste tant que le partage est en pause. Si ce n'est pas possible sans toucher `sync/**`, livre
  le remplissage en espace individuel seulement et écris une demande.
- Champs calculés exclus (`rejectComputedFields`, `src/core/domain/item-decisions.ts:59`).

**Étape 4 — points d'appui.** Résumé : `contexts/meeting.ts:60-68` (une demande, espace individuel seulement, l. 52) ; la
réponse est retraduite avant `readAnswer` (`ask-service.ts:281`, `plain`). Actions : `service.ts` `#prepare`
(`splitForAssistant`, l. 869-871) puis `run` ; le chemin imbriqué `recordings.extractActions`
(`src/core/access/partial-write.ts:97-100`) passe par le même `#prepare`. `parseMeetingActions` compare la réponse au
texte source (`service.ts:1007`, `sourceParts`) : compare la réponse **retraduite** au texte **d'origine**, ou la réponse
masquée au texte masqué, mais jamais l'un avec l'autre. Les responsables proposés (« Personne 2 ») sont retraduits avant
la création des propositions.

**Étape 5 — points d'appui.** Moteur existant, **à ne pas réécrire** (CH-12) : `evaluateExpression`, `formulaOrder`,
`applyFormulas`, `COMPUTABLE_TYPES` (`src/core/domain/expressions.ts:20`, 111, 155, 167) ; schéma `ExpressionSchema`
(`src/core/contracts/method.ts:203`, champ `formula` l. 86) ; validation de la méthode
(`src/core/domain/method-validation.ts`). L'IA reçoit clés, libellés et types des champs du type choisi (aucune valeur,
aucun titre d'élément) et rend une expression JSON ; le poste la valide par ces fonctions et montre le résultat calculé
sur quelques éléments du projet, sans rien envoyer. Point d'entrée sans toucher au Studio : un emplacement
`studioInserts` (`src/renderer/features/types.ts:66-85`, exemple `src/renderer/features/packs/StudioInsert.tsx`) qui rend
un brouillon modifié, appliqué comme une modification ordinaire du brouillon. **Rien n'est publié** : la publication
reste un geste humain.

**Contrat.** `src/core/contracts/api/assistantFill.ts` est **nouveau et à toi** (méthodes `assistantFill.*` : aperçu et
remplissage, marques, annulation, aperçu et proposition de formule). N'élargis pas `providers.ts` (non attribué) : un
manque va en demande, comme AP-T15 D4 et D10. Écris dans ta fiche le texte de ta ligne du journal des contrats.

**Inventaires et essais qui figent une liste** (deviendront rouges ; à mettre en Demande avec la ligne exacte,
l'orchestrateur les adapte) :
- `src/backend/modules/sync/recovery-fields.ts` (tes seules entrées) ; `tests/integration/recovery-fields-inventory.test.ts`
  et `tests/integration/f3b-garde-inventaire.test.ts` (chaque méthode nouvelle classée).
- `tests/unit/migrations-frozen.test.ts` (`INTEGRATED`, empreinte relevée par `MIGRATIONS_FINGERPRINTS_OUT`) ;
  `tests/integration/providers-migration-0003.test.ts` (liste des migrations `providers`). **Numéro** : la dernière
  migration est `providers.0005_data_settings` (`migrations.ts:170`) ; AP-T15 D10 proposait aussi une `0006` : prends le
  numéro libre au lancement et dis-le.
- `tests/integration/connectors-portees.test.ts:66` (tables et méthodes non captées du module `providers`) ;
  `tests/integration/connectors-station.test.ts`.
- `tests/unit/providers-ask-contract.test.ts:116` (méthodes servies par le module `providers` : ajouter
  `assistantFillParams`).
- `tests/unit/presets-sans-assistant.test.ts` (toute lecture nouvelle du groupe « Utilisation de l'IA ») ;
  `tests/unit/access.test.ts` (plafonds éventuels).
- Catalogue des droits `src/core/access/catalog.ts` : bloc « Chantier IA-ANON » après celui d'AP-T15 (l. 598-604),
  groupe `providers`, **aucun groupe nouveau** dans `ACCESS_GROUPS`. Remplir un champ et annuler sont des **écritures**
  sur le projet : porte-les comme telles (portée projet), pas comme des lectures.
- Si tu ajoutes des tâches à `ASK_TASKS` : `tests/unit/providers-consent.test.ts` (l. 36 et 149) et l'écran de l'accord
  (`AssistantConsentChoices.tsx`, non attribué) — la case d'accord de ces tâches est une demande.

**Voisins de cette vague.** RES-PERS2 tient `src/core/people/**` (chefs de projet, refus de fusion mémorisé) : ne lis que
les exports ; si une signature change, adapte ton seul appel. BAO-20 (éditeur riche, étude) : un texte long riche
deviendra du texte à masquer. BAO-25 (sondages, étude) : réponses nominatives, hors de ce chantier. CONN-M365-2 : aucun
fichier commun attendu.

## Limites connues dès le moment A

- **Transcription en ligne** : elle envoie la voix (`providers/catalog.ts` l. 239, `recordings/service.ts` l. 1224), donc les
  noms prononcés, sans masquage possible. En attendant la réponse du propriétaire (question 7), rien ne change dans le choix
  du moteur ; écris cette limite au guide (section des assistants) et, si un écran de transcription en ligne est dans tes
  fichiers, un avertissement clair. Aucun changement de la zone de transcription (M, transférée à COORD).

## Demandes au coordinateur

**D1 — Cinq fichiers d’essais hors de ma zone figent une liste et sont rouges du seul fait de mes ajouts (7 essais ; je n’y ai pas touché).**

1. `tests/unit/migrations-frozen.test.ts`, liste `INTEGRATED` : ajouter
   `'providers.0006_fills': '423c69d67f71a52309cc52e740bd5cf499a506ae596d93ddde3caa04579a107d',`
   (empreinte relevée par l’essai lui-même, `MIGRATIONS_FINGERPRINTS_OUT`). **Numéro pris : `0006`**, libre au lancement ; la
   `0006` qu’AP-T15 D10 proposait devra prendre le numéro suivant.
2. `tests/integration/providers-migration-0003.test.ts` (liste des migrations `providers`) : ajouter `'providers.0006_fills'` à la fin.
3. `tests/integration/connectors-portees.test.ts` (déclaration du module `providers`) : `stationTables` reçoit `'provider_fills'`,
   `uncapturedMethods` reçoit `'assistantFill.*'`.
4. `tests/unit/providers-ask-contract.test.ts` (« un gestionnaire par méthode du contrat ») : le module `providers` sert aussi les six
   méthodes `assistantFill.*` ; comparer aux clés de `providersParams`, `assistantSettingsParams` **et** `assistantFillParams`.
5. `tests/unit/presets-sans-assistant.test.ts`, liste `ASSISTANT_READS` (3 essais) : ajouter `'assistantFill.preview'` et
   `'assistantFill.marks'` (lectures du groupe « Utilisation de l’IA » ; Contributeur, Valideur et Observateur ne les ont pas — même
   règle que D9 d’AP-T15), ou les accorder à ces préréglages selon la réponse du propriétaire.

Les deux inventaires des écritures (`recovery-fields-inventory`, `f3b-garde-inventaire`) passent : mes quatre entrées sont dans
`src/backend/modules/sync/recovery-fields.ts`, juste après le bloc `providers.*` / AP-T15.

**D2 — Ligne proposée pour le journal des contrats (`docs/CONTRACTS.md` § 8).**

> | 2026-11-18 | `src/core/contracts/api/assistantFill.ts` (neuf : `assistantFill.preview { configId, itemId, fieldKey, instruction? }`, `assistantFill.fill { …, fingerprint }`, `assistantFill.marks { projectId, itemId? }`, `assistantFill.undo { id, itemId }`, `assistantFill.formulaPreview { configId, typeLabel, fields[{ key, label, type }], targetKey, instruction }`, `assistantFill.formula { …, fingerprint }` ; `FillPreview`, `FillMark`, `FillResult`, `FormulaPreview`, `FormulaProposal`) ; inscription dans `api/index.ts` ; gestionnaires : module `providers` (chantier IA-ANON ; UC-41 ; D-256) | **Remplissage annulable et formule proposée.** **Tout champ non calculé** d’un élément (texte court ou long, nombre, date, oui/non, liste, **personne**, adresse web ; sauf la référence à un autre élément) est rempli par l’assistant après aperçu, par une écriture ordinaire de l’élément ; vers une connexion hors du poste, les données de l’élément **et les options d’une liste** partent sous étiquettes (le libellé du champ et la consigne de son type restent de la structure) ; la réponse est convertie selon le type du champ — une liste : exactement une option ; un champ « personne » : une seule personne de la liste des personnes ou un compte ; un nombre : un nombre seul ou un montant à une seule lecture — et une réponse qui ne convient pas au type, qui cite une étiquette que le poste n’a pas posée ou une écriture voisine d’une étiquette (« personne 1 », « Montant a ») n’est jamais écrite ; une marque sans valeur permet d’annuler tant que le champ n’a pas changé ; aucune réponse gardée ; espace individuel seulement. Une formule est demandée à partir de la seule structure d’un type (aucune valeur dans le schéma) ; l’appel ne valide, n’écrit ni ne publie rien. | Additif |

(Texte mis à jour à la relance 1 : « tous les champs », réponse du propriétaire à la question 4 ; puis à la **relance 2** : options
masquées, champ « personne » borné à la liste et aux comptes, montant accepté dans un nombre, forme voisine d’une étiquette refusée.
Les **formes** du contrat n’ont pas changé depuis la première session : mêmes méthodes, mêmes paramètres, mêmes résultats ; à la
relance 1, seuls le commentaire d’en-tête du fichier et le commentaire de `FillPreview.notices` ont été réécrits ; à la relance 2,
`src/core/contracts/api/assistantFill.ts` n’a pas été touché.)

Aucun autre contrat modifié : `providers.ts` n’est pas touché (les mentions du masquage passent par `AskPreview.notices` et, pour
« Réunion — actions », par `AssistantPreview.dataSent`, deux listes de phrases existantes).

**D3 — Passages faits autrement que la fiche, ou élargis : à valider ou à défaire.**

- `src/renderer/features/meetings/MinutesAiSummary.tsx` (zone COORD) : en plus de la l. 65, `summaryConnections` (l. 23-27) transmet
  `sendsOutside` quand il est connu, et le type de `connections` l’accepte. Sans cela la liste ne dit pas quelle connexion est locale et
  le choix « local d’abord » du résumé est impossible. L’essai existant `c1-compte-rendu-choix` passe inchangé.
- `src/backend/modules/providers/service.ts` (zone AP) : `preview()` est devenue **asynchrone** (elle rend une promesse) et `#prepare`
  reçoit le masquage déjà calculé, parce que les noms connus se lisent par le dispatcher (lectures filtrées par compte). Les deux
  appelants (`providers/index.ts`, `recordings/service.ts:1590`) l’attendaient déjà. Les mentions du masquage et de la demande « ne rien
  conserver » sont ajoutées à `preview.dataSent` (seule liste de phrases de l’aperçu de « Réunion — actions »), **seulement pour une
  connexion hors du poste**.
- `src/backend/modules/providers/contexts/meeting.ts` : **non modifié**. Le résumé est masqué par le chemin commun d’`ask-service.ts`
  (texte entier du contexte, balises protégées), ce qui évite un second point de masquage (CH-12).
- `src/core/providers/ask.ts` et `contexts/index.ts` : **non modifiés** (aucune tâche ajoutée à `ASK_TASKS`, voir D6 ; le remplissage et
  la formule ont leurs propres services et ne passent pas par `contextBuilder`).
- `src/backend/modules/providers/ask-service.ts` : outre les trois points de la fiche, le champ `masked` de `Prepared` et l’ajout des
  mentions à `preview.notices`.
- `src/renderer/features/providers/index.tsx` (partagé) : deux inscriptions au lieu d’une — `studioInserts` (étape 5) **et**
  `itemFieldMarks` (étape 3, le point d’extension nouveau a besoin d’un inscrit).
- `src/core/contracts/api/index.ts` (partagé) : trois lignes existantes prolongées (`ApiSpec`, les deux exports), comme AP-T15 D8.
- `src/renderer/features/providers/MeetingProposalsPanel.tsx` : **non touché** — l’aperçu de « Réunion — actions » (`AssistantsTab`)
  montre déjà le texte masqué venu du serveur (prouvé par `tests/e2e/ia-anon-etape4.spec.ts`).
- Liste des personnes : lue par l’API `people.list` et non par `session.service(PEOPLE_DIRECTORY_SERVICE)` comme la fiche le
  proposait, car `tests/unit/providers-secret-confinement.test.ts` interdit à tout fichier du module autre que son service propriétaire
  de nommer le registre de la session. Même contenu, lecture soumise aux droits du compte.

**D4 — Équipe : le remplissage est refusé, l’essai du « piège équipe » n’a pas été fait.** `assistantFill.preview`, `fill` et `undo`
refusent en espace d’équipe (`VALIDATION`, « espace individuel seulement »), avant toute lecture. Je n’ai **pas** éprouvé ce que devient
un `items.update` imbriqué depuis une méthode non captée : cela demande un espace d’équipe à deux postes et la zone `sync/**` (en pause).
À instruire avec cette zone avant d’ouvrir le remplissage en équipe ; la marque (`provider_fills`) resterait propre au poste.

**D5 — Phrases d’AP-T15 devenues inexactes pour une connexion en ligne (fichiers non attribués, non modifiés).**

- `src/core/providers/data-classes.ts` (l. 158-161, montrées par `DataSettingsPanel`) et `docs/guide/12-connecteurs-assistants.md`
  (paragraphe « Ce réglage ne concerne que l’assistant « Projet » ») disent que « Réunion — résumé » et « Réunion — actions » envoient
  la transcription entière, « noms et propos compris ». Vers une connexion hors du poste, les noms connus partent désormais sous
  étiquettes. Proposition : « …envoient la transcription entière ; vers une IA en ligne, les noms connus de ce poste y sont remplacés
  par des étiquettes (voir « Ce qui part vers l’IA en ligne ») ».
- Même guide, « Un nom écrit dans le titre d’un élément part toujours » : vrai pour une connexion de ce poste ; en ligne, un nom
  **connu** écrit en entier part sous étiquette.

Mes paragraphes du guide le disent ; les phrases d’origine restent à corriger par leur responsable.

**D6 — Accord et trace des deux gestes nouveaux.** Aucune tâche n’a été ajoutée à `ASK_TASKS` (cela touche
`tests/unit/providers-consent.test.ts` et l’écran `AssistantConsentChoices.tsx`, non attribués). En attendant : le remplissage exige
l’accord de la connexion pour l’assistant **« Projet »** (il n’envoie qu’un sous-ensemble de ses données : un élément) et la demande de
formule celui de l’assistant **« Administration »** (structure d’une méthode). Si chaque geste doit avoir sa case d’accord
(question 8), il faut ouvrir `ask.ts`, `consent.ts`, l’écran de l’accord et leurs essais. **Trace** : le remplissage est tracé dans
`provider_fills` (réussite et échec, sans contenu) ; la **demande de formule n’écrit aucune trace d’envoi** (pas de table à moi qui s’y
prête, et `provider_runs` exige une tâche connue) — à ajouter avec la même ouverture.

**D7 — « Ne rien conserver » : Gemini et Azure OpenAI à vérifier par lecture directe.** Les sites `platform.openai.com`,
`ai.google.dev` et `learn.microsoft.com` ne sont pas joignables depuis cette session ; seul `platform.claude.com` a été lu directement.
D’après des extraits de recherche (non vérifiés mot pour mot) : `generateContent` de Gemini aurait un champ `store`, et Azure OpenAI un
paramètre `store` selon la version d’API. Rien n’a été ajouté pour eux ; l’aperçu dit « Aucune demande « ne rien conserver » n’est
envoyée à ce service ». À vérifier puis à ajouter dans `src/core/providers/retention.ts` (une ligne par service) et `protocols.ts`.
Pour OpenAI, `store: false` est lui aussi relevé d’extraits de recherche de la documentation officielle, cohérents avec la fiche.

**D8 — Avertissement de la transcription en ligne à l’écran.** L’écran de la transcription (`recordings/TranscribeStep.tsx`) n’est pas
dans mes fichiers : la limite (la voix part, rien n’est masquable) est écrite au guide seulement.

**D9 — Captures et documents générés.** `docs/formats/MATRICE.md`, `docs/STATUS.md`, `docs/DECISIONS.md`, le registre et le journal des
contrats ne sont pas touchés. Les captures des parcours (`ia-anon-01` à `ia-anon-11`) ne sont pas versées au guide.

**D10 (relance 1) — Listes figées : une migration et une table de plus.** D1 est dite appliquée par l’orchestrateur ; la relance 1
ajoute, pour la trace d’envoi de la formule (D6), une **seconde migration** et une table du poste. À compléter dans les mêmes fichiers,
que je n’ai pas touchés (les 7 essais de D1 restent rouges **sur ma branche**, avec ces lignes en plus) :

1. `tests/unit/migrations-frozen.test.ts`, `INTEGRATED` : `'providers.0007_formula_runs': 'b47c0bd1b61c4e518db496888404dc43431672f5c70cd485d58553156927008d',`
   (relevée par `MIGRATIONS_FINGERPRINTS_OUT` ; lectures : même valeur ; texte de la migration :
   `691857238151aa1cab9701ecabcafa27dcaaa2ec41bcf290354d0a191389ebe9`). L’empreinte de `providers.0006_fills` est **inchangée**
   (`423c69d6…`, texte `1ce1353d…`).
2. `tests/integration/providers-migration-0003.test.ts` : ajouter `'providers.0007_formula_runs'` après `'providers.0006_fills'`.
3. `tests/integration/connectors-portees.test.ts` : `stationTables` reçoit aussi `'provider_formula_runs'`.

Aucune méthode nouvelle, aucune entrée nouvelle au catalogue des droits ni à `recovery-fields.ts` : le contrat n’a pas changé de forme.

**D11 (relance 1) — Passages faits au-delà de ce que la fiche bornait : à valider ou à défaire.**

- `src/renderer/features/projects/ItemEditor.tsx` (zone COORD) : **une ligne ajoutée dans la boucle des champs** (l. 402-403, après
  `</FormField>`), en plus du montage près de l’historique (l. 545, qui passe maintenant `dirty`). C’est la seule façon de montrer la
  marque **à côté du champ** (I6) sans que `projects` importe `providers` : elle appelle `itemFieldMarks()` du registre.
- `src/renderer/features/types.ts` (zone COORD) : le point d’extension d’IA-ANON reçoit deux ajouts facultatifs — `dirty?` dans
  `ItemFieldMarksContext` (l. 144) et `renderField?` dans `ItemFieldMarks` (l. 153). `registry.ts` n’est pas touché.
- `src/renderer/features/recordings/TranscribeStep.tsx` (zone COORD, passage accordé par l’orchestrateur à la relance 1) : un import et
  le paragraphe d’avertissement avant la case d’accord (l. 158-163). `src/backend/modules/recordings/service.ts` : **non touché**
  (l’avertissement n’est pas dans `dataSent`, pour ne pas le montrer deux fois).
- `src/backend/modules/providers/migrations.ts` : une **seconde** migration à la fin (`providers.0007_formula_runs`) ;
  `providers/index.ts` : `provider_formula_runs` dans `stationTables`.
- `src/backend/modules/providers/ask-service.ts` : la condition « Administration non masquée » retirée (I3), même ligne que le masquage.
- `src/backend/modules/providers/service.ts` : la ligne de retraduction de `run` (l. 1026-1030) rend maintenant à part les étiquettes
  inconnues et retire les propositions qui en citent (M6) ; deux commentaires reformulés (« store: false », I4).
- `src/core/providers/protocols.ts` : deux commentaires reformulés (I4) ; aucun code changé.

**D12 (relance 1) — Lecture de la trace des demandes de formule.** La trace existe (`provider_formula_runs`, sans contenu) mais
**aucun écran ne la montre** : la lire demanderait une méthode de plus au contrat (`assistantFill.*`), donc catalogue des droits,
`recovery-fields.ts` et inventaires. Non fait dans cette relance ; à décider.

**D13 (relance 1) — Texte d’origine en accents décomposés et citations de réunion.** Le texte est mis en forme composée (NFC) avant le
masquage (I2). Pour « Réunion — actions », la citation est comparée à la partie envoyée **retraduite**, elle aussi composée : un texte
d’origine décomposé donne donc une position de citation calculée sur sa forme composée. Rien ne part en clair ; l’effet sur le
surlignage d’une citation dans un texte décomposé n’a pas été éprouvé.

**D14 (relance 2) — Passages faits hors de mes fichiers, et un point de fusion à connaître.**

- `src/backend/modules/providers/service.ts` (zone AP ; lignes nommées par l’orchestrateur) : un import de type (`SourcePart`,
  l. 91) ; un champ `sources` dans `Prepared` (l. 303) ; `#prepare` (l. 911-914) : `sourceParts` devient le texte **d’origine** de
  chaque partie, `sources` garde aussi le texte retraduit ; `run` (l. 1035-1037) : la citation est cherchée dans le texte retraduit
  puis ramenée sur le texte d’origine (`citedOnOriginal`). La ligne de l’empreinte (l. 1119) n’est **pas** modifiée : elle lit
  `sourceParts`, qui est maintenant le texte d’origine.
- `src/backend/modules/providers/ask-service.ts` (zone AP) : la seule ligne du masquage (l. 151) reçoit un argument de plus
  (`{ questionOnly: p.assistant === 'administration' }`) ; son commentaire est mis à jour.
- **Fusion avec la reprise de `directoryOf`** (RES-PERS2, arbre d’intégration) : dans `src/backend/modules/providers/anonymize.ts`,
  les trois lignes qui lisent `people.list` et fabriquent la liste (l. 59-61) ne sont **pas touchées** ; mes ajouts sont autour
  (`KnownForSend` l. 47, `inList` l. 74-78, `personOf` l. 113). `knownData` rend désormais `KnownForSend` (un `KnownData` avec
  `personOf`) : aucun appelant existant n’a à changer.
- `docs/guide/12-connecteurs-assistants.md` (partagé) : **mes** paragraphes de la relance 1 ont été réécrits (lignes de mes ajouts
  seulement, l. 452-530) ; aucune ligne d’un autre chantier n’est touchée.
- Essais d’un autre chantier : aucun touché. Les 7 essais des listes figées (D1, D10) restent rouges **sur ma branche** (ils sont
  appliqués dans l’arbre d’intégration) ; je n’y ai pas touché.

## Décisions de l’orchestrateur — relance 2 (2026-11-19)

Rendues après la relecture de suivi indépendante (« à corriger »). Ce sont des **choix prudents de l’orchestrateur**, pas des
réponses du propriétaire ; elles sont appliquées (voir le journal, « Relance 2 ») et restent à confirmer par lui.

1. **Nom seul** : un nom écrit seul reçoit **sa propre étiquette**, retraduite par **le mot tel qu’il était écrit**, jamais par le
   nom entier d’une personne. L’essai qui figeait l’inverse (« Paul Durand seul ») est corrigé.
2. **Assistant « Administration »** : seule **la question** de la personne est masquée (comme pour la formule et le remplissage),
   pas le paquet de méthode (clés, libellés de structure).
3. **Citations de réunion** : positions et empreintes se calculent sur le **texte d’origine**.
4. **Options d’une liste** (remplissage) : masquées comme le reste, dans la même table ; la réponse retraduite doit correspondre
   **exactement à une option**, sinon refus sans écriture ; l’aperçu le montre.
5. **Forme voisine d’une étiquette** : toute écriture voisine (casse, « n° », espaces, ponctuation) est refusée avant conversion ;
   jamais écrite.
6. **Champ « personne »** : la valeur retraduite doit correspondre à **une** personne de la liste ou à un compte
   (`personResolver`). **Mon choix entre les deux voies laissées ouvertes** : **refus** (pas de saisie libre proposée par
   l’assistant) — deux noms sur une ligne, un nom inconnu ou un nom seul ne sont pas écrits ; la personne garde la saisie à la main.
7. **Nom dont l’ordre est inconnu** (« Martin Jean », sans capitales ni virgule) : chaque mot de quatre lettres ou plus compte
   comme nom seul possible ; **sur-masquage accepté**, dit au guide.

Conséquence à connaître pour la question 9 (réponse du propriétaire : « Oui, 4 lettres et + », le prénom restant non masqué) : avec
la décision 7, le **prénom** de quatre lettres ou plus est masqué aussi quand le nom est inscrit sans capitales ni virgule
(« Jean Martin ») — c’est-à-dire dans le cas courant. Il ne reste non masqué que pour « MARTIN Jean » et « Martin, Jean ».

**Décision 7 revue par l’orchestrateur à la relance 3 (2026-11-19)** — elle masquait partout « chef », « projet » (compte « Chef
Projet ») ou « test » (profil « Camille Test ») et rendait des consignes illisibles pour l’IA. Règle appliquée depuis (réponse du
propriétaire : « nom de famille seul, 4 lettres et + ») : le nom de famille seul est **le dernier mot** du nom (ou ce qui suit le
premier mot, « de La Tour »), **sauf** si l’écriture enregistrée marque le nom autrement — mot(s) tout en capitales (« MARTIN
Jean ») ou partie avant une virgule (« Martin, Jean ») ; aucune autre supposition. Le prénom écrit seul n’est donc plus masqué.
**Limite écrite au guide** : « Martin Jean » inscrit sans marque fait prendre « Jean » pour le nom de famille (conseil : inscrire
« MARTIN Jean » ou « Martin, Jean »). Le paragraphe « Conséquence à connaître » ci-dessus ne vaut plus.

## Questions au propriétaire

**Réponses du propriétaire (mot pour mot, 2026-11-18, D-256), transmises par l’orchestrateur à la relance 1 :**

| Question | Réponse du propriétaire |
|---|---|
| 1. Montants | « Étiquette seule » |
| 2. IA du PC | « Non, inutile » |
| 3. Adresses postales | « Oui, les masquer » |
| 4. Champs remplis par l’assistant | « **Tous les champs** » (champ « personne » compris) |
| 5. Formule | « Je vérifie d’abord » (brouillon, conforme) |
| 6. Marque propre au PC | « Oui, ça me va » |
| 7. Transcription en ligne | « **Prévenir avant** » |

Les questions 1 à 7 sont donc **closes** ; le texte d’origine de chacune est gardé ci-dessous. La question 9 a reçu sa réponse le
2026-11-19 (voir plus bas). Restent **ouvertes**, gardées en attente avec les choix prudents en vigueur : 8 (case d’accord propre
au remplissage et à la formule), 10 (montant connu écrit sans devise), et les questions 11 et 12 nées de la relance 1, en fin de
liste. Les décisions de l’orchestrateur de la relance 2 sont dans la section qui précède.

1. **Montants** : étiquette seule (« Montant A ») ou ordre de grandeur (« Montant A, environ 10 000 € ») ? L'étiquette seule
   protège plus ; l'ordre de grandeur laisse l'IA comparer. **En attendant (choix prudent de l'orchestrateur, D-256)** : étiquette seule.
2. **IA du PC** : faut-il aussi masquer quand la connexion est locale (Ollama, LM Studio) ? Proposé : non, les données
   restent sur le poste.
3. **Adresses postales** : à masquer aussi, ou seulement les adresses de courriel ? **En attendant (choix prudent, D-256)** :
   masquer aussi les adresses postales reconnues, sans promettre de toutes les trouver (le guide le dit).
4. **Champs que l'assistant peut remplir** : tous les champs modifiables non calculés, ou seulement les textes (court et
   long) ? Un champ « personne » rempli par l'assistant est-il permis ? **En attendant (choix prudent, D-256)** : seulement
   les textes (court et long) ; aucun champ « personne ».
5. **Formule** : où la poser ? Proposé : dans le brouillon d'une méthode (Studio), publiée ensuite par une personne.
   Autre choix : une colonne calculée dans une vue du projet.
6. **En équipe** : la marque « rempli par l'assistant » reste propre au poste tant que le partage est en pause (les
   autres postes voient une modification ordinaire). Cela vous convient-il ?
7. **Transcription en ligne** : elle envoie la voix, donc les noms prononcés, sans masquage possible. Faut-il la réserver au
   moteur du PC, ou seulement le dire avant l'envoi ? Sans réponse : rien ne change, la limite est écrite au guide.
8. **Accord du remplissage et de la formule** : aujourd’hui le remplissage d’un champ passe sous l’accord « Projet » de la connexion et
   la demande de formule sous l’accord « Administration ». Voulez-vous une case d’accord propre à chacun de ces deux gestes ?
9. **Prénom ou nom de famille seul** : seuls les noms connus écrits en entier sont masqués (« Jean Martin », pas « Martin » seul).
   Masquer aussi chaque mot d’un nom connu protégerait plus, mais remplacerait des mots ordinaires (« Rose », « Blanc »). Lequel
   préférez-vous ?
   **Réponse du propriétaire (2026-11-19, mot pour mot, D-256)** — nom de famille seul d’une personne connue : « **Oui, 4 lettres
   et +** » (« Martin » est masqué ; « Roy » ne l’est pas). Appliquée à la relance 1 (voir le journal, « Relance 1 — nom de famille
   seul »). Le prénom seul reste non masqué.
10. **Montant connu écrit sans devise** : tout nombre égal à un montant d’une ligne budgétaire du projet est masqué, même hors
    budget (« 50 » dans « 50 jours » si une ligne vaut 50). C’est le choix le plus prudent ; faut-il le restreindre ?
11. **Champ qui désigne un autre élément (relance 1)** : « Tous les champs » est appliqué à tout champ non calculé **sauf** le
    champ « référence » (lien vers un autre élément du projet). Le remplir demanderait d’envoyer à l’IA la liste des autres
    éléments (références et titres), ce que la demande actuelle n’envoie pas. Faut-il l’ouvrir, en envoyant cette liste
    (masquée en ligne) ? **En attendant** : refusé, avec la raison dite à l’écran.
12. **Remplissage par une IA de ce poste (relance 1)** : rien n’est masqué (réponse 2), mais une réponse qui contient un texte
    en forme d’étiquette (« Personne 1 ») que la demande ne portait pas est refusée aussi, pour ne jamais écrire une
    étiquette dans un champ. Cela vous convient-il ? *(Relance 2 : le même refus vaut pour une écriture voisine —
    « personne 1 », « Personne n°1 ». Une écriture dont une donnée reconnue déborde — « Adresse 12 rue Victor Hugo »,
    « Adresse : 12 rue… » — n’est plus prise pour une étiquette.)*

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — session IA-ANON lancée ; `check-overlaps --statique --chantier IA-ANON` avant le premier changement : « aucun chevauchement trouvé » (0 bloquant, 13 informations d'attribution double AP / IA-ANON). **Étape 1 livrée** (étiquettes et aperçu exact, assistant « Projet ») : détail au compte rendu de fin de session ci-dessous.
- 2026-11-18 — **Étape 2 livrée** (IA du PC en priorité, demande « ne rien conserver ») : détail au compte rendu de fin de session.
- 2026-11-18 — **Étape 4 livrée** (réunions : résumé et actions masqués en ligne, retraduits sur le poste) : détail au compte rendu de fin de session.
- 2026-11-18 — **Étape 3 livrée en espace individuel** (remplissage annulable ; refusé en espace d'équipe) : détail au compte rendu de fin de session.
- 2026-11-18 — **Session IA-ANON — cinq étapes construites dans l’ordre 1, 2, 4, 3, 5, poussées une à une ; à intégrer et à vérifier
  par l’orchestrateur sur le produit assemblé.** (Les quatre lignes « Étape N livrée » ci-dessus sont les jalons poussés en cours de
  session ; ce compte rendu les détaille.)

  **UC visés** : UC-41 (assistants : ce qui part vers une IA), UC-31 et UC-32 pour les réunions (résumé, actions). Aucun UC n’est clos
  par cette session. Statut le plus haut atteint : essais sur **serveur simulé** et application assemblée sous Linux ; aucun
  fournisseur réel, aucune recette Windows.

  **Résultat vérifié, par étape**
  - *Étape 1 — étiquettes et aperçu exact (assistant « Projet »).* Vers une connexion hors du poste, noms connus (liste des personnes
    et alias, comptes, profil du poste, champs « personne » du projet et de ses éléments, auteurs), courriels, téléphones, montants
    (avec devise, ou égaux à un montant d’une ligne budgétaire) et adresses postales de forme courante partent sous étiquettes
    stables ; même personne, même étiquette ; références citées, balises et dates intactes. Le corps reçu par le serveur simulé est
    celui de l’aperçu ; la réponse affichée et la réponse gardée portent les vrais noms ; la source citée reste vérifiée ; aucune
    étiquette n’est écrite dans la base ni dans un fichier du dossier d’essai (donc aucune correspondance) ; liste des personnes
    changée depuis l’aperçu : `CONFLICT`, rien ne part. Connexion de ce poste et assistant « Administration » : rien n’est masqué, et
    l’écran le dit. S’ajoute à AP-T15 : une classe non cochée ne part toujours pas.
  - *Étape 2 — IA du PC en priorité, « ne rien conserver ».* Les quatre écrans choisissent par défaut une connexion de ce poste
    (`localFirst`, aide unique). `store: false` est envoyé au seul fournisseur `openai` du catalogue, hors du poste ; sans l’option le
    corps est identique octet pour octet ; l’aperçu dit, **d’après le corps qui part**, que la demande est envoyée (« ce n’est pas une
    garantie ») ou qu’aucune ne l’est. **Écart voulu avec la fiche** : la phrase « Ce service ne propose pas de réglage… » n’est pas
    employée, car pour Gemini et Azure un réglage semble exister sans que j’aie pu le vérifier (D7) ; la phrase retenue ne dit que ce
    qui est sûr : « Aucune demande « ne rien conserver » n’est envoyée à ce service : cette version ne connaît pas de réglage vérifié
    pour lui ; ses conditions de conservation s’appliquent. »
  - *Étape 4 — réunions.* « Réunion — actions » : texte masqué avant le découpage, réponses retraduites avant la lecture des actions,
    citations comparées au texte retraduit ; titres, responsables et citations des propositions portent les vrais noms ; aucune
    étiquette en base. « Réunion — résumé » : transcription masquée par le chemin commun, résumé retraduit, toujours non gardé.
  - *Étape 3 — remplissage annulable (espace individuel).* Aperçu du texte exact, puis écriture par `items.update` (dispatcher) :
    événement ordinaire à l’historique avec avant et après ; marque dans `provider_fills` **sans valeur** ; « Annuler » remet la valeur
    d’avant relue dans l’historique, par une écriture ordinaire ; champ modifié depuis : `CONFLICT`, rien n’est écrasé ; un autre champ
    modifié n’empêche pas l’annulation ; aucune ligne dans `provider_answers` ; champs « personne », date, nombre, calculé : refusés ;
    échec du service : rien n’est écrit, trace sans contenu ; espace d’équipe : refus.
  - *Étape 5 — formule.* Le serveur simulé ne reçoit que clés, libellés et types (aucune valeur, aucun titre, aucun nom de projet ;
    le schéma du contrat refuse un champ de plus) ; la réponse est lue par `ExpressionSchema` (opération inconnue ou texte libre :
    refus) ; la formule est jugée par `validateMethodDefinition` et son résultat calculé par `applyFormulas` ; rien n’est écrit ni
    publié par l’appel ; le Studio l’applique au brouillon par `apply`.

  **Moyen d’essai « en ligne » (piège de la fiche)** — aucun code du produit n’est écrit pour l’essai et le produit ne lit aucune
  variable d’essai. *Intégration* : la connexion est saisie sous le nom `ia-en-ligne.localhost` (hors du poste pour `endpoint.ts`), et
  l’essai remplace `fetch` par une fonction qui résout ce nom vers le serveur simulé local (`vi.stubGlobal`). *E2E* : un petit serveur
  compatible OpenAI, propre à chaque parcours, écoute sur toutes les interfaces ; la connexion vise l’**adresse réseau** de la machine
  (ici `192.0.2.2`) ; sans interface réseau le parcours est ignoré et le dit (aucun ignoré dans cette session).

  **Repris de l’existant (CH-12)** : `normalizeLabel` (recherche d’un nom dans un texte, casse et accents) et `personResolver`
  (regroupement par personne) — aucune règle de comparaison de noms nouvelle ; `classValuesOf` (champs « personne » et montants) ;
  `extractJsonObject` ; le registre des envois (`RunLedger`) et ses relectures ; `checkConsent` ; `items.update` et `history.list` pour
  écrire et annuler ; `ExpressionSchema`, `validateMethodDefinition`, `applyFormulas`, `COMPUTABLE_TYPES` ; le modèle `studioInserts` ;
  les classes de style `providers-*` (aucune feuille de style touchée, aucune couleur nouvelle). Lu sans le réutiliser :
  `backup/anonymize.ts` (cas limites : variante de casse, noms orphelins). La neutralisation des données (six lignes) est recopiée
  dans `contexts/fill.ts` et `core/providers/formula-request.ts`, comme AP-T15 D6 (`neutralize` reste privée dans `context-pack.ts`).

  **Fichiers attribués** — neufs : `src/core/providers/{anonymize,retention,local-first,formula-request}.ts`,
  `src/backend/modules/providers/{anonymize,fill,formula}.ts`, `src/backend/modules/providers/contexts/fill.ts`,
  `src/core/contracts/api/assistantFill.ts`, `src/renderer/features/providers/{AnonymizedPreview,AssistantFillPanel,FormulaByAssistant}.tsx`,
  `src/renderer/features/providers/anonymize-texts.ts`, `tests/unit/ia-anon-{masquage,etape2,formule}.test.ts`,
  `tests/integration/ia-anon-etape{1,2,3,4,5}.test.ts`, `tests/unit-web/ia-anon-{apercu,remplissage,formule}.test.ts`,
  `tests/e2e/ia-anon-etape{1,2,3,4,5}.spec.ts` ; modifié : cette fiche.

  **Fichiers partagés, mes ajouts** : `src/core/access/catalog.ts` (bloc « Chantier IA-ANON », six entrées, groupe `providers`, aucun
  groupe nouveau) ; `src/core/contracts/api/index.ts` (D3) ; `src/backend/modules/sync/recovery-fields.ts` (quatre entrées après le bloc
  `providers.*`) ; `src/renderer/features/providers/index.tsx` (D3) ; `docs/guide/12-connecteurs-assistants.md` (cinq paragraphes
  ajoutés dans la section des assistants, avant « Limites » : « Ce qui part vers l’IA en ligne », « Réunions : le même masquage » — avec
  la limite de la transcription en ligne —, « Remplir un champ avec l’assistant », « Formule proposée par l’assistant », « IA de ce poste
  d’abord, et demande « ne rien conserver » » ; aucune ligne existante modifiée).

  **Passages bornés faits** : `ask-service.ts`, `service.ts`, `providers/index.ts` (gestionnaires, `provider_fills` dans `stationTables`,
  `'assistantFill.*'` dans `uncapturedMethods`), `migrations.ts` (`providers.0006_fills`, à la fin), `protocols.ts` (option `noRetention`),
  `ProjectAssistantPanel.tsx`, `AdminAssistantPanel.tsx`, `AssistantsTab.tsx`, `MinutesAiSummary.tsx`, `features/types.ts`
  (`ItemFieldMarks`, `ItemFieldMarksContext`, `itemFieldMarks`), `features/registry.ts` (`itemFieldMarks()`), `projects/ItemEditor.tsx`
  (montage près de l’historique). **Non faits** : `contexts/meeting.ts`, `contexts/index.ts`, `core/providers/ask.ts`,
  `MeetingProposalsPanel.tsx` (raisons en D3).

  **Rouge d’abord — ce qui a été fait et ce qui ne l’a pas été**
  - Étape 1, intégration, avant le câblage : `Tests 8 failed | 4 passed (12)` (les quatre réussis sont des témoins). L’essai unitaire
    du masquage a été écrit avant le code mais lancé après : pas de sortie rouge gardée pour lui.
  - Étape 2, unitaire : rouge par module absent (`Cannot find module …/local-first`, aucun essai compté). L’essai d’intégration a été
    écrit après le code.
  - Étape 4 : les essais ont été écrits juste après le câblage et sont passés d’emblée ; leur pouvoir est prouvé par mutations seulement.
  - Étape 3, intégration, avant le code : 11 échoués sur 11 (méthodes `assistantFill.*` absentes).
  - Étape 5, unitaire : rouge par module absent ; l’essai d’intégration a été écrit avec le service.

  **Mutations** (chacune posée puis retirée, sur les essais du chantier)
  - Étape 1 : 7 posées, 7 tuées — sans masquage (7 échecs) ; masquage aussi en local (1) ; réponse non retraduite (3) ; alias non
    regroupés (3) ; champs « personne » ignorés (5) ; étiquettes déjà présentes ignorées (1) ; zones protégées ignorées : **survivante
    au premier passage**, tuée après l’ajout d’un essai (1).
  - Étape 2 : 6 posées, 6 tuées — paramètre aussi en local (3) ; pour tout service compatible (3) ; pour Azure (2) ; première
    connexion de la liste (2) ; mention toujours « envoyée » (4) ; option non passée au registre (1).
  - Étape 4 : 5 posées, 5 tuées — actions non masquées (3) ; réponse non retraduite (1) ; citation comparée au texte masqué (1) ;
    résumé non masqué (1, après une première pose sur la mauvaise ligne) ; mentions absentes de l’aperçu (1).
  - Étape 3 : 6 posées, 4 tuées — annuler sans contrôle de la valeur (1) ; réponse non retraduite (2) ; tout type de champ (1) ; accord
    non contrôlé (1). **Deux survivantes, équivalentes sur ces essais** : empreinte sans la révision de l’élément (le corps porte déjà la
    valeur du champ) ; annulation deux fois (le contrôle de la valeur refuse déjà).
  - Étape 5 : 5 posées, 4 tuées — réponse non lue par le schéma (2) ; brouillon non validé (1) ; accord non contrôlé (1) ; envoi sans
    aperçu (1). **Une survivante, équivalente** : chevron non remplacé (le retrait du jeton suffit à garder le bloc fermé).

  **Commandes exécutées et décomptes recopiés des sorties**
  - `node scripts/controle/check-overlaps.mjs --statique --chantier IA-ANON`, avant le premier changement et à la fin : « Verdict : aucun
    chevauchement trouvé » ; bloquants nouveaux 0, connus 0, à examiner 0, informations 13 (attributions doubles AP / IA-ANON).
  - `npm ci` (conteneur sans dépendances) : code de sortie 0.
  - Essais du chantier, `npx vitest run ia-anon` (onze fichiers) : voir la ligne de la suite complète ci-dessous pour le dernier passage ;
    dernier passage isolé avant l’étape 3 : `Test Files 5 passed (5)`, `Tests 62 passed (62)`.
  - `npm run typecheck` : code de sortie 0 (dernier passage après l’étape 5). `npm run lint:boundaries` : « Frontières d’architecture :
    conformes. »
  - Essais voisins après l’étape 3, un seul vitest (`npx vitest run providers acces access preset connectors migrations-frozen inventaire
    inventory ap-t15 guide assistant catalog ia-anon contract registry item-editor`) : `Test Files 5 failed | 165 passed (170)` ;
    `Tests 7 failed | 2072 passed | 55 skipped (2134)`. Les 7 échoués sont ceux de D1, rien d’autre.
  - `node scripts/build.mjs` : code de sortie 0 (relancé avant chaque passage e2e).
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, dernier passage, sur les cinq parcours du chantier et treize essais voisins
    (`providers`, `providers-assistant-projet`, `providers-assistant-administration`, `providers-assistants-accord`,
    `providers-meeting-source`, `ap-t15-donnees-ia`, `packs`, `a4-corbeille` ×2, `tranche1` ×4) : `18 passed`, 0 échoué, 0 ignoré. Un
    premier passage avait cassé `providers-assistant-projet` (mon second bloc `pre` dans l’aperçu) : corrigé dans mon composant, le
    parcours voisin n’a pas été touché.
  - Suite complète `npx vitest run`, une fois, à la fin : lancée après l’étape 5, **encore en cours au moment de ce commit** — ses décomptes sont ajoutés par la ligne suivante du journal dès qu’elle se termine.

  **Défauts de ma session, dits ici** : l’étape 2 a été poussée avec un de mes essais de l’étape 1 devenu rouge (corps en ligne
  portant `store: false`) ; corrigé au commit suivant (`0e49ec7`). Deux de mes fichiers (`contexts/fill.ts`, `formula-request.ts`) ont d’abord porté des séparateurs de ligne
  Unicode réels dans une expression régulière (erreur d’écriture) : corrigés, et vérifiés absents.

  **Limites**
  - Le masquage **réduit** ce qui part ; il ne garantit pas qu’aucune donnée personnelle ne parte. Non reconnus : un prénom ou un nom
    de famille seul, un nom inconnu du poste, un nom d’une ou deux lettres, une adresse de forme inhabituelle, un téléphone d’une forme
    non prévue. L’écran et le guide le disent et demandent de relire l’aperçu.
  - Sur-masquage assumé : un montant connu écrit sans devise est masqué partout (question 10) ; un compte ou une personne dont le nom
    est un mot courant le fait masquer partout.
  - Texte long découpé en parties de 20 000 caractères (« Réunion — actions ») : une coupure peut tomber dans une étiquette
    (« Personne » / « 1 ») ; elle n’est alors pas retraduite dans cette partie. Rien ne part en clair pour autant.
  - Une étiquette inconnue dans la réponse d’actions de réunion reste telle quelle sans mention (la mention n’existe que pour les
    réponses des assistants Projet et résumé).
  - Les noms connus sont lus avec les droits du compte appelant : un champ « personne » d’un élément qu’il ne lit pas n’est pas connu.
  - Remplissage : espace individuel seulement (D4) ; textes courts et longs seulement ; la fiche ouverte avec des modifications non
    enregistrées doit être enregistrée avant (l’écran le dit, il ne le vérifie pas) ; un échec d’envoi n’apparaît pas dans la liste
    des demandes aux assistants (trace dans `provider_fills` seulement).
  - Formule : aucune trace de l’envoi (D6) ; l’exemple de résultat demande un projet de la méthode du brouillon, donc aucun exemple
    sur une copie de méthode (l’écran le dit) ; l’application retire « obligatoire » et la valeur par défaut du champ (dit à l’écran).
  - « Ne rien conserver » : OpenAI seulement, non vérifié par lecture directe de la documentation (D7) ; jamais présenté comme une
    garantie.
  - Transcription en ligne : la voix part, rien n’est masquable ; limite écrite au guide, pas à l’écran (D8).
  - Aucun essai en espace d’équipe à deux postes ; en équipe, seuls le refus du remplissage et le masquage du nom d’un compte sont
    prouvés (côté serveur).
  - Parcours d’écran sous Linux seulement ; aucun essai avec un service réel.

  **Décisions ouvertes** : questions 1 à 10 au propriétaire (en vigueur en attendant : étiquette seule pour les montants ; pas de
  masquage vers une connexion de ce poste ; adresses postales masquées ; textes seulement pour le remplissage ; formule posée dans le
  brouillon du Studio) ; D3 (passages élargis à valider), D4 (équipe), D6 (accord et trace), D7 (Gemini, Azure).
- 2026-11-18 — **Suite complète `npx vitest run`, une fois, après l’étape 5** (décomptes recopiés de la sortie) : `Test Files 11 failed |
  1598 passed | 5 skipped (1614)` ; `Tests 26 failed | 17912 passed | 2 expected fail | 202 skipped (18142)`. Les 26 échoués : les **7 de
  D1** (`migrations-frozen` 1, `providers-migration-0003` 1, `connectors-portees` 1, `providers-ask-contract` 1, `presets-sans-assistant`
  3) et **19 dans des fichiers que je n’ai pas touchés** : `one-wasm-component` 10, `documents-one` 4, `one-wasm-parity` 2,
  `formats-pieces` 2 (un par fichier, unitaire et intégration), `formats-matrix` 1. Cause lue pour `one-wasm-parity` : fichier absent du
  conteneur (`build/one/win32-x64/project-os-one.wasm`, composant ONE non construit ici) ; ce sont les mêmes 19 que ceux qu’AP-T15 a
  relevés identiques sur la base. **Je ne les ai pas relancés sur la base moi-même** : à confirmer à l’intégration. Tous les essais
  `ia-anon-*` passent dans ce passage. La suite n’a pas été relancée après ce passage (seule la fiche a changé depuis).
- 2026-11-19 — **Relance 1** (après la relecture adverse « à corriger » et les réponses du propriétaire ; rien n’est intégré ici : à
  vérifier par l’orchestrateur sur le produit assemblé). `check-overlaps --statique --chantier IA-ANON` au début : « Verdict : aucun
  chevauchement trouvé » (13 informations d’attribution double AP / IA-ANON) ; à la fin : voir la ligne suivante du journal.

  **UC visés** : UC-41 ; UC-31 et UC-32 pour les réunions et la transcription. Aucun UC n’est clos par cette relance. Statut le plus
  haut atteint : essais sur serveur simulé et application assemblée sous Linux ; aucun service réel, aucune recette Windows.

  **Réponses du propriétaire** : écrites en tête de « Questions au propriétaire » (questions 1 à 7 closes). Conséquences dans le code :
  « Tous les champs » et « Prévenir avant » (ci-dessous) ; les cinq autres réponses confirment ce qui était déjà en vigueur.

  **Point par point**
  - **B1 — fait.** Une étiquette écrite n’est gardée que si aucune donnée reconnue ne déborde de sa portée
    (`src/core/providers/anonymize.ts:188`, `keptLabels`) ; un rang à zéro initial n’est plus une étiquette (`:152`) ; un masquage qui
    chevauche une zone protégée est **rogné**, plus jamais rejeté (`:214` `outsideGuards`, `:205` `fragment`). « Téléphone 06 12 34 56
    78 », « Adresse 12 rue Victor Hugo 01234 Exempleville » et « Personne 12 500 € » partent sous étiquette : essais unitaires
    (`tests/unit/ia-anon-relance1-masquage.test.ts`) et un essai d’intégration de l’étape 1 (`tests/integration/ia-anon-relance1.test.ts`).
  - **B2 — fait.** Milliers séparés par espace, espace insécable, espace fine insécable, point, virgule, apostrophe droite ou
    typographique (`:96`) ; devises sans égard à la casse, codes placés avant ou après (`:98-100`) ; un montant collé à un mot ou à une
    date est relu après le premier groupe de chiffres (`:343`). Un essai par forme demandée, plus « 12’500 chf », « 12.500 € »,
    « 12,500 € », « $1,234.56 », « EUR 12 500 », « 3 K€ ».
  - **I1 — fait** (`:80` `PERMUTED_GAP`, `:306`) : les mots d’un nom connu dans un autre ordre, avec espace, virgule ou trait d’union ;
    jamais par-dessus un point. L’ordre exact l’emporte quand deux personnes ont des noms permutés.
  - **I2 — fait** (`:392` au masquage, `:195` pour les textes protégés ; la réponse est composée aussi avant retraduction). Voir D13.
  - **I3 — fait.** `src/backend/modules/providers/ask-service.ts:150` : le texte entier de l’assistant « Administration » (question
    comprise) est masqué en ligne ; `ADMIN_INTRO` corrigé (`src/renderer/features/providers/anonymize-texts.ts:12`) ;
    `AnonymizedPreview.tsx:14`. **Choix à connaître** : c’est le texte entier qui est masqué, pas la seule question ; un libellé de
    méthode identique au nom d’une personne connue part donc sous étiquette et la réponse est retraduite.
  - **I4 — fait, « non vérifié » partout.** `src/core/providers/retention.ts:12` (`RETENTION_VERIFIED = { openai: false }`), `:38`
    (mention de l’aperçu : « transmis », « non vérifié », « ne change pas la conservation ordinaire du service ») ; commentaires de
    `protocols.ts:45` et `:151` ; guide. **La documentation officielle d’OpenAI n’a toujours pas été lue** : `platform.openai.com`
    refusé par le proxy de la session (403). Le paramètre reste envoyé au seul service OpenAI en ligne ; rien n’est affirmé sur son effet.
  - **I6 — fait.** Marque à côté du champ : `AssistantFillPanel.tsx:82` (`FieldFillMarkView`), montée par `ItemEditor.tsx:403` (D11) ;
    elle n’apparaît que si le champ porte encore la valeur écrite par l’assistant (`:76`). Blocage tant que la fiche a des
    modifications non enregistrées : `:122` (`FillSendButton`, message `FILL_UNSAVED_BLOCK`), aperçu, remplissage et « Annuler »
    compris. **Limite** : ce blocage est celui de l’écran ; côté serveur, la protection reste la révision de l’élément. L’e2e vérifie
    le champ affiché, la marque dans le formulaire, le blocage et son retrait.
  - **M1 — fait** (`:414` : ce qui dépasse d’un masquage voisin est masqué aussi ; courriel accentué `:85` ; téléphone à espaces
    insécables `:88`). **M2 — fait** (`:150`, `:153` ; une étiquette neuve ne s’écrit jamais « Montant HT », `:157`).
  - **M4 — fait** : les cinq parcours `tests/e2e/ia-anon-etape{1..5}.spec.ts` (l. 62 du premier) et les deux nouveaux échouent sous
    `PROJECT_OS_REQUIRE_ACCESS=1` si l’interface réseau manque. **M5 — fait** : guide l. 453 (« ceux qu’il reconnaît ») et `MASKED_INTRO`.
  - **M6 — fait.** Remplissage : `src/backend/modules/providers/fill.ts:216` (refus, étiquette dite à l’écran, rien d’écrit, y compris
    vers une IA de ce poste — question 12). Actions de réunion : `src/backend/modules/providers/anonymize.ts:160`
    (`withoutUnknownLabels`) appelé par `service.ts:1028` ; la proposition n’est pas créée, un avertissement nomme l’étiquette.
    **Limite** : vers une connexion de ce poste, les actions de réunion ne sont pas contrôlées (rien n’y est masqué). Formule :
    `formula.ts:58`, seule la consigne de la personne est masquée ; clés et libellés partent tels quels.
  - **D6 — fait en partie.** Trace d’envoi de la formule : `formula.ts:92`, table `provider_formula_runs`
    (`migrations.ts:231`), sans contenu. **Non fait** : la lire à l’écran (D12) ; la case d’accord propre (question 8).
  - **Tous les champs — fait, sauf la référence.** `fill.ts:124-126` (calculé : refus ; référence : refus avec la raison, question
    11) ; `:138` (valeur actuelle de tout type, en texte, masquée) ; `:143` (seules les données sont masquées) ; `:218` et
    `fill-value.ts:30` (conversion par type : nombre par `parseNumber`, date AAAA-MM-JJ, option exacte, « Oui »/« Non », personne sur
    une ligne, puis `normalizeFieldValue`) ; `contexts/fill.ts:18` (`FILL_SYSTEM`) et `:29` (consigne par type, options de liste) ;
    `anonymize-texts.ts:65` (`fillableFields`) ; en-tête de `assistantFill.ts`. Essais : celui de `ia-anon-etape3.test.ts` inversé ;
    personne en ligne (aucun nom dans le corps, vrai nom écrit, marque, annulation) ; « Personne 9 » refusée ; nombre et date
    invalides refusés sans écriture ; champ calculé refusé ; un e2e sur un champ « personne ».
  - **Avertissement voix — fait.** `src/core/providers/anonymize-voice.ts` (texte) ; `TranscribeStep.tsx:160`, avant la case
    d’accord, pour tout envoi hors du poste. `recordings/service.ts` non touché. Essais `tests/unit-web/ia-anon-voix.test.ts` et
    `tests/e2e/ia-anon-voix.spec.ts`.
  - **Non faits, comme demandé** : `directoryOf` (RES-PERS2), `CONTRACTS.md` § 8 (texte de D2 mis à jour ici), registre, STATUS,
    `.github/`.

  **Repris de l’existant (CH-12), et un écart à dire** : `parseNumber`, `isIsoDate`, `normalizeFieldValue`, `displayValue` pour la
  valeur d’un champ ; `normalizeLabel` pour les noms. **Écart** : `numberReadings` (`anonymize.ts:122`) lit un nombre écrit pour le
  **masquer** et n’est pas `parseNumber` — celui-ci refuse les écritures ambiguës (« 12.500 », « 12'500 »), alors que le masquage
  doit, dans le doute, retenir les deux lectures. Elle ne sert à aucune saisie. À confirmer à la revue.

  **Rouge d’abord** (sorties gardées pendant la session, décomptes recopiés) : masquage `Tests 23 failed | 4 passed (27)` ; B1 en
  intégration, contre le cœur d’avant, `1 failed | 2 skipped (3)` ; I3 `1 failed | 2 passed (3)` ; I4 `4 failed (4)` ; tous les
  champs `9 failed | 11 passed (20)` ; formule `2 failed | 6 passed (8)` ; étiquette inconnue en réunion `1 failed | 6 passed (7)` ;
  marque à côté du champ et blocage `5 failed | 6 passed (11)` ; voix : rouge par module absent (aucun essai compté). **Pas rouge
  d’abord** : les trois parcours e2e nouveaux ou étendus (écrits après le code, passés d’emblée) ; l’essai « la structure n’est
  jamais masquée » (ajouté pour tuer une mutation).

  **Mutations** : 21 posées puis retirées, sur `npx vitest run ia-anon` ; **20 tuées**, 1 survivante équivalente (« date non
  contrôlée » dans la conversion : `normalizeFieldValue` refait le même contrôle). Tuées : B1 étiquettes jamais abandonnées (3
  échecs), B1 rejet au lieu du rognage (1), B2 casse des devises (5), B2 séparateurs réduits à l’espace (7), I1 (2), I2 (1), M1 (1),
  M2 (2), I3 (2), M6 champ (3), option non exacte (2), champ calculé permis (1), structure masquée (1, **survivante au premier
  passage**, tuée après l’ajout d’un essai), M6 réunion (2), formule structure masquée (1), formule sans trace (1), I4 (2), voix (1),
  I6 blocage (1), I6 marque d’un champ modifié (1).

  **Commandes exécutées et décomptes recopiés des sorties**
  - `npm ci` : code de sortie 0. `npm run typecheck` : code de sortie 0. `npm run lint:boundaries` : « Frontières d’architecture :
    conformes. »
  - Essais du chantier, `npx vitest run ia-anon` (dernier passage, pendant les mutations) : `178 passed (178)`.
  - Essais voisins, un seul vitest (`npx vitest run providers acces access preset connectors migrations-frozen inventaire inventory
    ap-t15 guide assistant catalog ia-anon contract registry item-editor recordings c2- transcri meeting`) : `Test Files 5 failed | 206
    passed (211)` ; `Tests 7 failed | 2529 passed | 54 skipped (2590)`. Les 7 échoués sont ceux de D1 (mêmes essais, voir D10).
  - `node scripts/build.mjs` : code de sortie 0.
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les sept parcours du chantier (`ia-anon-etape1` à `5`, dont deux
    essais dans `etape3`, et `ia-anon-voix`) et douze fichiers voisins (`a4-corbeille`, `ap-t15-donnees-ia`, `c2-transcription`,
    `fin-b2-transcription-externe`, `packs`, `providers`, `providers-assistant-administration`, `providers-assistant-projet`,
    `providers-assistants-accord`, `providers-meeting-source`, `recordings`, `tranche1`) : `25 passed`, 0 échoué, 0 ignoré.

  **Limites nouvelles ou toujours vraies** : le masquage réduit ce qui part, il ne garantit rien (prénom ou nom seul, nom inconnu,
  forme inhabituelle) ; sur-masquage voulu dans le doute (liste « 10,200,300 € » masquée d’un bloc, « Personne 1 200 € » lu comme un
  montant) ; champ « référence » non rempli ; « ne rien conserver » non vérifié ; trace de formule non lisible à l’écran ; blocage
  « non enregistré » fait par l’écran seulement ; remplissage en espace individuel seulement (D4) ; parcours sous Linux, serveur simulé.

  **Décisions ouvertes** : questions 8 à 12 ; D10 (listes figées), D11 (passages élargis), D12 (lecture de la trace), D13 (citations
  et accents décomposés) ; D4, D5 et D7 de la première session.

- 2026-11-19 — **Relance 1 — nom de famille seul (seconde session de la relance 1, voir l’avertissement ci-dessous).**
  **Avertissement à l’orchestrateur : deux sessions « IA-ANON — relance 1 » ont tourné en même temps sur cette branche**
  (même titre, même session parente ; la première lancée à 00 h 11 UTC, celle-ci à 00 h 46 UTC). Celle-ci a découvert l’autre au
  premier envoi (refusé : la branche distante avait deux commits de plus, `ad1c5d0` et `c050fc6`). Pour ne pas construire deux fois
  la même fonction (CTRL-5), cette session **s’est alignée sur le travail déjà poussé** et n’a ajouté que ce qui y manquait : la
  règle du nom de famille seul, que le code poussé ne portait pas (son essai figeait encore « un seul mot du nom : pas reconnu »).
  Son propre travail sur les autres points (B1, B2, I1 à I3, remplissage, formule, marque à côté du champ, avertissement de la
  voix), fait avant la découverte, **n’est pas poussé** ; il n’existe que dans le conteneur de la session.
  - *Fait* — `src/core/providers/anonymize.ts` : `SURNAME_MIN_LETTERS` (4), `surnamesOf` (nom de famille d’une écriture connue :
    partie avant la virgule de « Martin, Jean » ; mots tout en capitales de « MARTIN Jean » ; sinon ce qui suit le premier mot,
    « de La Tour », et le dernier mot, « Tour ») et sa recherche dans `personHits`, en mots entiers, dans l’ordre écrit, nom entier
    d’abord. Une seule personne porte le nom : **même étiquette que la personne entière**. **Choix pour deux personnes connues du
    même nom** : une étiquette propre au nom (« Personne N »), **retraduite par le mot tel qu’il était écrit** (« Martin »), jamais
    attribuée à l’une des deux — ni « Personne A ou B », ni masquage sans retraduction : le texte rendu est exactement celui
    d’origine et rien ne part en clair. Un nom de famille déjà couvert par un nom entier ne pose pas d’étiquette de plus
    (« Marie Paul Durand » reste retraduit à l’identique). `MASK_NOTICE_LIMIT`, `MASKED_CHECK` et le guide (« Ce qui est
    reconnu », « Ce qui ne l’est pas ») disent la règle.
  - *Essais* — rouge d’abord sur le code poussé : `tests/unit/ia-anon-relance1-nom-seul.test.ts`, `Tests 7 failed | 1 passed (8)` ;
    vert ensuite : `Tests 8 passed (8)`. Deux essais existants figeaient l’ancien comportement et ont été alignés sur la réponse du
    propriétaire : `ia-anon-masquage.test.ts` (« Jean | Martin ») et `ia-anon-relance1-masquage.test.ts` (« un seul mot du nom »).
  - *Mutations* (posées puis retirées) : seuil à 3 lettres (2 échecs) ; nom seul cherché à l’intérieur d’un nom entier (1) ; nom
    partagé attribué à la première personne (1) ; capitales de « NOM Prénom » ignorées (1) — 4 posées, 4 tuées.
  - *Limites* — non masqués : un prénom seul ; un nom de famille de moins de quatre lettres ; une partie d’un nom composé
    (« Dupont » pour « Martin-Dupont ») ; pour un nom de trois mots sans capitales ni virgule (« Jean Pierre Martin »), sont pris
    pour nom de famille « Pierre Martin » et « Martin », pas « Pierre » seul. Sur-masquage assumé : un nom de famille qui est un
    mot courant, ou le dernier mot d’un compte qui n’est pas une personne (« Service Technique »), est masqué partout.
  - *Commandes de cette session* (décomptes recopiés) : `node scripts/controle/check-overlaps.mjs --statique --chantier IA-ANON` au
    début : « Verdict : aucun chevauchement trouvé » (13 informations d’attribution double AP / IA-ANON) ; `npm ci` : code 0 ;
    `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
    `npx vitest run ia-anon` : `Test Files 1 failed | 15 passed (16)`, `Tests 1 failed | 175 passed (176)` — le seul échec,
    `tests/unit-web/ia-anon-remplissage.test.ts` (« textes courts et longs seulement »), **existe sans mon changement** : il vient
    du commit `c050fc6` de l’autre session (`fillableFields` élargi, essai d’écran pas encore aligné) ; je n’y ai pas touché.
    Aucun e2e, aucune suite complète dans cette session : le reste de la relance 1 est porté par l’autre session.
  - *Après fusion des trois commits suivants de l’autre session* (`6b4e38d`, `617dc68`, `6157335` ; un seul conflit, dans le
    guide, résolu en gardant les deux textes : écritures de montants et « MARTIN Jean » de l’autre session, nom de famille seul
    de celle-ci) : `npm run typecheck` code 0 ; `npm run lint:boundaries` « conformes » ; `npx vitest run ia-anon guide c2-panneau` :
    `Test Files 23 passed (23)`, `Tests 284 passed (284)` (l’échec noté plus haut a été corrigé par `6b4e38d`) ;
    `check-overlaps --statique --chantier IA-ANON` à la fin : « Verdict : aucun chevauchement trouvé ». Puis, sur cette
    branche fusionnée (`2f32ec9`) : `node scripts/build.mjs` code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les
    six fichiers `tests/e2e/ia-anon-*.spec.ts` : `7 passed (17.8s)`, 0 échoué, 0 ignoré. **Non refaite ici** : la suite complète
    `npx vitest run`. Aucun parcours e2e n’éprouve le nom de famille seul (prouvé par les essais unitaires seulement).
- 2026-11-19 — **Relance 1, fin de la première session — après fusion du travail de la seconde session.** Au dernier envoi, la
  branche distante portait trois commits de plus (`253c942`, `2f32ec9`, `ad2b52f` : nom de famille seul, réponse du propriétaire à
  la question 9) ; fusionnés ici sans réécriture d’historique (`d508cfd`), un seul conflit, dans cette fiche, résolu en gardant les
  deux journaux. **Mon journal « Relance 1 » ci-dessus a été écrit avant cette fusion** : la question 9 y est encore dite ouverte
  et « prénom ou nom seul » y figure parmi les limites — c’est le journal « nom de famille seul » qui fait foi sur ce point. Les
  numéros de ligne d’`anonymize.ts` cités plus haut ont été recalculés après la fusion. Les décomptes des mutations, des essais
  voisins et des 25 parcours e2e datent d’**avant** la fusion et n’ont pas été refaits après ; refaits après la fusion :
  `npm run typecheck` code 0 ; `npx vitest run ia-anon guide c2-panneau` : `Test Files 23 passed (23)`, `Tests 285 passed (285)` ;
  `check-overlaps --statique --chantier IA-ANON` (fait juste avant la fusion) : « Verdict : aucun chevauchement trouvé », bloquants
  nouveaux 0, connus 0, à examiner 0, informations 13.
- 2026-11-19 — **Relance 1 — suite complète `npx vitest run`, une fois, sur l’arbre fusionné** (décomptes recopiés de la sortie) :
  `Test Files 11 failed | 1604 passed | 5 skipped (1620)` ; `Tests 26 failed | 17991 passed | 2 expected fail | 202 skipped (18221)`.
  Les 26 échoués, par fichier : les **7 de D1 / D10** (`migrations-frozen` 1, `providers-migration-0003` 1, `connectors-portees` 1,
  `providers-ask-contract` 1, `presets-sans-assistant` 3) et **19 dans des fichiers que je n’ai pas touchés** (`one-wasm-component`
  10, `documents-one` 4, `one-wasm-parity` 2, `formats-pieces` 2, `formats-matrix` 1) — mêmes fichiers et mêmes nombres qu’au
  passage complet de la première session ; je ne les ai pas relancés sur la base. Aucun essai `ia-anon-*` n’échoue dans ce passage.

- 2026-11-19 — **Relance 2** (après la relecture de suivi indépendante « à corriger » et les décisions de l’orchestrateur, écrites
  dans la section « Décisions de l’orchestrateur — relance 2 » ; rien n’est intégré ici : à vérifier par l’orchestrateur sur le
  produit assemblé). Session **seule** sur la branche, partie de `0be56fae`. `check-overlaps --statique --chantier IA-ANON` au
  début : « Verdict : aucun chevauchement trouvé » ; à la fin : voir « Commandes ».

  **UC visés** : UC-41 ; UC-32 pour les citations de réunion. Aucun UC n’est clos par cette relance. Statut le plus haut atteint :
  essais sur serveur simulé et application assemblée sous Linux ; aucun service réel, aucune recette Windows.

  **Point par point** (fichier:ligne à la fin de la session)
  - **1a — nom seul : fait.** `src/core/providers/anonymize.ts:369` : un nom seul prend toujours la clé `s:` (sa propre étiquette,
    retraduite par le mot écrit) ; la branche qui lui donnait l’étiquette et le nom entier de la personne est retirée. « Appeler Mme
    Martin (Sophie, RH) » avec « Jean Martin » connu revient « Mme Martin » ; un compte « Service Technique » rend « étude
    technique » à l’identique. Les essais qui figeaient l’ancien comportement sont corrigés et le disent
    (`tests/unit/ia-anon-relance1-nom-seul.test.ts`, dont « Paul Durand seul » ; `ia-anon-masquage.test.ts` ;
    `ia-anon-relance1-masquage.test.ts`).
  - **1b — « Administration », question seule : fait.** Option `from` du masquage pur (`anonymize.ts:63`, filtre `:482`) : rien
    n’est masqué avant la borne, mais les étiquettes déjà écrites avant elle restent respectées (les neuves commencent après).
    `src/backend/modules/providers/anonymize.ts:156` (`MaskScope.questionOnly`), `:166` (`questionStart` : après
    « </donnees-…>\nQuestion : » ; forme non reconnue → tout le texte est masqué), `:171` ; appelé par `ask-service.ts:151`.
    Écran : `ADMIN_INTRO` (`src/renderer/features/providers/anonymize-texts.ts:13`). Essai : une personne « Hybride Action » ne
    change pas un octet du paquet de méthode (comparé à celui d’une connexion de ce poste) ; la question part masquée.
    **Reste vrai** : dans la question, `chef_projet` écrit par la personne est reconnu comme le nom entier « Chef Projet » (le
    tiret bas compte comme un séparateur) et revient sous le nom de la liste dans la réponse affichée ; dans le doute, masquer.
  - **1c — citations de réunion sur le texte d’origine : fait.** Le masquage garde, dans l’ordre du texte, l’écriture exacte que
    chaque étiquette remplace (`TextMask.spans`, jamais gardée ni envoyée) ; `sourcePartsOf` (`anonymize.ts:587`) rend pour chaque
    partie envoyée son texte d’origine exact, son texte retraduit et le passage des positions de l’un à l’autre (une donnée
    entamée par la citation est prise en entier). `service.ts:913-914` : `sourceParts` est le texte d’origine (l’empreinte de
    `:1119` s’y calcule, ligne inchangée) ; `:1035-1037` et `citedOnOriginal` (`backend/…/anonymize.ts:203`) : la citation est
    cherchée dans le texte retraduit puis ramenée sur l’origine (positions **et** passage cité). Essai : « DURAND-VASSEUR Mia
    enverra… » — positions de `indexOf` dans le texte fourni, SHA-256 du texte fourni, passage cité dans l’écriture d’origine.
    **Limites** : texte mis en forme composée avant tout (D13, toujours ouverte) ; une étiquette coupée par le découpage en
    parties n’est pas reconnue, la suivante se recale dans une fenêtre de trois étiquettes, sinon elle est rendue par le nom de
    la liste (la citation qui la touche peut alors ne pas tomber juste).
  - **2 — adresses : fait.** Quantième ou date dans la voie, en tête ou après « du », « de », « des » (`STREET_DAY`,
    `anonymize.ts:152`, lue `:434`, particules `:153` et `:450` — pas après « le » : « 3 rue de la Paix le 3 mars » garde sa date) : « 12 rue du 8 Mai 1945, 01234 Exempleville », « 3 rue du 14 Juillet », « 5 avenue du 11 Novembre », « 7 place du
    1er Mai », « 2 rue du 19 mars 1962 ». Voie sans numéro : numéro facultatif (`:146`), acceptée **seulement** suivie de son
    code postal (`:463`) — « rue Victor Hugo, 01234 Exempleville » oui ; « la rue est barrée », « en cours de validation », « place
    de la Structure » non. Code postal et ville après une virgule, un tiret ou un saut de ligne, ville en minuscules admise
    (`:149`). Voie en minuscules : quatre mots au plus après le genre de voie (`:155`, `:448`). Un essai par forme.
  - **3 — options de liste masquées : fait.** `contexts/fill.ts:123` : les options sont dans le texte masqué, avant les balises
    (titre fixe `FILL_OPTIONS_HEADING` `:90`, protégé) ; `fill.ts:152` : un seul masquage, même table. Retour : `fill.ts:229` et
    `optionReply` (`fill-value.ts:37`) — une ligne qui recopie une option **telle qu’elle est partie** désigne cette option ;
    toute autre ligne est retraduite et doit être exactement une option (`convertFillReply`, règle inchangée), sinon refus sans
    écriture. L’aperçu montre les options masquées (c’est le corps de la requête). L’essai de la relance 1 qui figeait « options
    non masquées » est inversé. **Limite** : deux options parties sous la même écriture (« Jean Martin » et « MARTIN Jean ») ne
    sont pas départagées ; la réponse retraduite désigne alors celle qui porte le nom de la liste, ou aucune (refus).
  - **4 — forme voisine d’une étiquette : fait.** `NEAR_LABEL` (`anonymize.ts:525`) et `nearLabels` (`:540`) : le mot d’une
    étiquette sans égard à la casse ni aux accents, au singulier ou au pluriel, puis espaces, ponctuation, « n° », « no »,
    « numéro », puis un rang. `unmaskText` (`:659`) ne la retraduit jamais et la rend dans `unknown` : le remplissage refuse
    (`fill.ts:225`, message `:49`), une proposition de réunion qui la cite n’est pas créée, une réponse d’assistant la signale.
    Une forme déjà écrite dans le texte envoyé n’est pas « inconnue » (`TextMask.nearLiterals`, `writtenIn` `:716` pour une
    connexion de ce poste). Une écriture dont une donnée reconnue déborde (« Adresse : 12 rue Victor Hugo ») n’est pas une
    étiquette (`:538`) — même règle que pour le texte qui part ; elle vaut désormais aussi pour une étiquette exacte inconnue
    dans une réponse. **Choix à connaître** : pour ne pas refuser du français ordinaire, « montant » suivi de **deux ou trois
    lettres minuscules** (« montant de », « montant net ») n’est pas une étiquette ; « a » ou « y » en minuscule suivi d’un mot
    en minuscules non plus (« le montant a été validé ») ; les mots courants en capitales (« MONTANT DU », `AMOUNT_WORDS` `:203`)
    non plus, et une étiquette neuve ne prend jamais ces lettres. « Montant a pour la suite » passe donc ; « Montant a. », « Voir
    Montant a », « Montant b de… » sont refusés.
  - **5 — champ « personne » : fait, par refus.** `backend/…/anonymize.ts:47` (`KnownForSend`), `:74` et `:113` (`personOf` :
    personne de la liste — alias compris, par `personResolver` — ou compte, profil de ce poste compris) ; `fill.ts:234-236` : sinon
    refus (`FILL_PERSON_UNKNOWN` `:51`), rien n’est écrit ; la valeur écrite est le nom que la liste donne à la personne. **Mon
    choix** : refus, pas de saisie libre par l’assistant. Vaut aussi pour une connexion de ce poste. **Conséquence** : un nom
    présent seulement dans un champ « personne » du projet, sans être dans la liste ni un compte, n’est plus écrit par
    l’assistant ; le rapprochement est celui de la liste (écriture exacte, `sameName`), une variante de casse est refusée.
  - **6 — mineurs : faits.** Téléphones (`:112`, garde de huit chiffres `:381`) : dix chiffres français quel que soit le
    groupement, numéro spécial au zéro détaché (« 0 800 123 456 » ; « 0 5 10 15 20 25 » n’est pas un téléphone), forme
    internationale avec parenthèses. Montants (`:133`, `amountUnit` `:138`) : « million(s) / milliard(s) /
    millier(s) d’euros, de dollars », « Md€ », « Mds € », « dollars », « francs » (« francs suisses », « francs CFA »), « livres sterling » ; le multiple et la devise
    entrent dans l’identité du montant (« 500 dollars » ne revient plus « 500 € »). **IBAN** : genre nouveau, étiquette
    « IBAN 1 » (`:123`, `:387` ; aperçu `:744` ; `MASK_NOTICE_LIMIT` `:748` ; guide), sans contrôle de clé. Nombre : un montant
    retraduit seul est lu en nombre (`amountReadings` `:639`, `fill-value.ts:68`) ; « 12.500 € », à deux lectures, est refusé.
    Ordre du nom inconnu (`:301`) : chaque mot de quatre lettres ou plus compte comme nom seul ; dit au guide et à l’écran
    (`MASKED_CHECK`, `anonymize-texts.ts:10`).
  - **7 — garde e2e : faite.** `tests/e2e/ia-anon-relance2.spec.ts` (nouveau) : nom de famille seul et IBAN, de l’aperçu à la
    réponse affichée. Les six fichiers `ia-anon-*` existants rejoués après `node scripts/build.mjs`, avec
    `PROJECT_OS_REQUIRE_ACCESS=1`.
  - **Non faits, comme demandé** : D12, D13, questions 8, 10, 11, 12 ; `.github/` ; `docs/CONTRACTS.md`, registre, STATUS,
    DECISIONS ; les essais des listes figées (D1, D10). Le contrat `assistantFill.ts` n’a pas changé (ni forme, ni fichier) ; le
    texte de ma ligne du journal des contrats (D2) est mis à jour.

  **Repris de l’existant (CH-12)** : `personResolver` pour reconnaître une personne (aucune règle de comparaison nouvelle) ;
  `normalizeLabel` pour plier le mot d’une forme voisine ; `parseNumber` reste la règle des nombres (le montant avec devise passe
  par la lecture du masquage, `numberReadings`, déjà signalée à la relance 1). La fabrique de la liste des personnes n’est pas
  dupliquée (D14).

  **Fichiers** — attribués, modifiés : `src/core/providers/anonymize.ts`, `src/backend/modules/providers/{anonymize,fill,fill-value}.ts`,
  `src/backend/modules/providers/contexts/fill.ts`, `src/renderer/features/providers/anonymize-texts.ts`, cette fiche ; essais
  neufs : `tests/unit/ia-anon-relance2-{masquage,valeurs}.test.ts`, `tests/integration/ia-anon-relance2.test.ts`,
  `tests/e2e/ia-anon-relance2.spec.ts` ; essais alignés : `tests/unit/ia-anon-{masquage,relance1-masquage,relance1-nom-seul,relance1-valeurs}.test.ts`,
  `tests/integration/ia-anon-etape3.test.ts`. Passages hors zone : `service.ts`, `ask-service.ts` (D14). Partagé : le guide
  ch. 12 (mes paragraphes).

  **Rouge d’abord** (sorties gardées pendant la session, décomptes recopiés)
  - Masquage pur, `tests/unit/ia-anon-relance2-masquage.test.ts`, avant tout changement : `Tests 55 failed | 4 passed (59)`
    (quatre essais passaient déjà — des témoins de non-régression ; la sortie gardée ne nomme que les 55 échecs).
  - Intégration, `tests/integration/ia-anon-relance2.test.ts`, contre le code d’avant la session : `Tests 14 failed (14)` —
    échecs de comportement lus un à un (« Rappeler Mme Jean Martin… », empreinte du texte retraduit, option partie en clair,
    forme voisine écrite dans le champ, nom inconnu écrit, « 12 500 euros » refusé).
  - E2E, `tests/e2e/ia-anon-relance2.spec.ts`, sur l’application construite avec le code d’avant : `1 failed` (aperçu sans
    étiquette pour l’IBAN).
  - Resserrements après examen de cas limites (date après « le » avalée par l’adresse, « francs suisses » coupé, suite
    « 0 5 10 15 20 25 » prise pour un téléphone — trois défauts de ma première passe, vus en sondant le masquage à la main) :
    trois essais ajoutés au même fichier, `Tests 3 failed | 59 passed (62)`, puis verts.
  - **Pas rouge d’abord** : `tests/unit/ia-anon-relance2-valeurs.test.ts` (option lue dans le texte masqué, montant dans un
    nombre), écrit après le code — le rouge de ces deux points est celui de l’intégration ; les essais anciens alignés.

  **Mutations** : 21 posées puis retirées, chacune sur `npx vitest run ia-anon` (271 essais pour les 17 premières, 274 pour les
  4 dernières, posées sur le code final) ; **21 tuées** — nom seul retraduit
  par le nom entier (15 échecs) ; borne de la question ignorée (2) ; formes voisines non cherchées (21) ; quantième ignoré (5) ;
  voie sans numéro acceptée sans code postal (1) ; IBAN non masqué (4) ; « Administration » masquée en entier (1) ; citation
  laissée sur le texte retraduit (1) ; champ « personne » sans contrôle (3) ; montant non lu en nombre (6) ; ordre inconnu réduit
  au dernier mot (7) ; empreinte sur le texte retraduit (1) ; devise hors de l’identité du montant (2) ; montant à deux lectures
  accepté (1) ; voie en minuscules arrêtée au premier mot (1) ; forme voisine déjà écrite non reconnue (1) ; options hors du
  masquage (4) ; puis, sur le code final : quantième ignoré, reposée (5) ; date acceptée après toute particule (1) ; zéro détaché
  pour tout numéro (1) ; « francs suisses » coupé (1). **Non éprouvé par mutation** : la lecture d’une option dans le texte masqué (`fill.ts:229`) — avec la méthode
  d’essai, la réponse retraduite suffit ; elle n’est prouvée que par l’essai unitaire d’`optionReply`.

  **Limites nouvelles ou toujours vraies**
  - Le masquage réduit ce qui part, il ne garantit rien. **Sur-masquage accru par la décision 7** : avec un profil « Camille
    Test », le mot « test » est remplacé partout ; il revient tel quel, mais l’IA ne le lit pas. Un nom inconnu du poste, un mot
    de moins de quatre lettres, une voie sans numéro ni code postal, un téléphone d’une forme non prévue partent toujours.
  - Un **nom entier** écrit autrement que dans la liste (alias, « MARTIN Jean ») revient toujours sous le nom de la liste dans les
    réponses (règle « même personne, même étiquette », inchangée) ; seule la citation de réunion garde l’écriture d’origine.
  - IBAN : toute suite « deux lettres, deux chiffres, groupes de quatre » est masquée, même une référence qui n’en est pas un.
  - Forme voisine : « Courriel : 1 par jour » ou « Personne : 1 » dans une réponse sont pris pour une écriture voisine d’une
    étiquette (refus prudent) ; une suite « 05 10 15 20 25 » reste lue comme un téléphone (comportement d’avant, inchangé).
  - « Réunion — actions » vers une connexion de ce poste : toujours pas de contrôle des étiquettes (rien n’y est masqué).
  - E2E : seul le nom seul (avec l’IBAN) a un parcours d’écran neuf ; options masquées, champ « personne », formes voisines,
    question « Administration » et citations sont prouvés par les essais d’intégration.
  - Remplissage en espace individuel seulement (D4) ; parcours sous Linux, serveur simulé.

  **Décisions ouvertes** : confirmation par le propriétaire des décisions de l’orchestrateur de la relance 2 (dont le refus pour
  le champ « personne » et le prénom masqué de fait, voir la section) ; questions 8, 10, 11, 12 ; D12, D13 ; D14 (passages) ;
  D4, D5, D7.

  **Commandes exécutées et décomptes recopiés des sorties** (relance 2, sur le code final sauf mention)
  - `node scripts/controle/check-overlaps.mjs --statique --chantier IA-ANON`, au début et à la fin : « Verdict : aucun chevauchement
    trouvé » ; bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 13 (attributions doubles AP / IA-ANON).
  - `npm ci` (conteneur sans dépendances) : code de sortie 0. `npm run typecheck` : code de sortie 0. `npm run lint:boundaries` :
    « Frontières d’architecture : conformes. »
  - `npx vitest run ia-anon` : `Test Files 20 passed (20)`, `Tests 274 passed (274)`.
  - Essais voisins, un seul vitest (`npx vitest run providers acces access preset connectors migrations-frozen inventaire inventory
    ap-t15 guide assistant catalog ia-anon contract registry item-editor recordings c2- transcri meeting people`), **avant les trois
    resserrements** : `Test Files 5 failed | 210 passed (215)` ; `Tests 7 failed | 2621 passed | 55 skipped (2683)`. Les 7 échoués
    sont ceux des listes figées (D1, D10), non touchés.
  - `node scripts/build.mjs` : code de sortie 0 (« Build terminé »), refait après les resserrements.
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les sept fichiers `tests/e2e/ia-anon-*.spec.ts` (`etape1` à `5`,
    `voix`, `relance2`) et cinq voisins (`providers`, `providers-assistant-projet`, `providers-assistant-administration`,
    `providers-meeting-source`, `ap-t15-donnees-ia`) : `13 passed (41.6s)`, 0 échoué, 0 ignoré (dont 8 parcours `ia-anon-*`).
  - Suite complète `npx vitest run`, une fois, sur le code final : `Test Files 11 failed | 1607 passed | 5 skipped (1623)` ;
    `Tests 26 failed | 18079 passed | 2 expected fail | 202 skipped (18309)`. Les 26 échoués, par fichier : les **7 de D1 / D10**
    (`migrations-frozen` 1, `providers-migration-0003` 1, `connectors-portees` 1, `providers-ask-contract` 1,
    `presets-sans-assistant` 3) et **19 dans des fichiers que je n’ai pas touchés** (`one-wasm-component` 10, `documents-one` 4,
    `one-wasm-parity` 2, `formats-pieces` 2, `formats-matrix` 1) — mêmes fichiers et mêmes nombres qu’aux deux passages complets
    précédents ; je ne les ai pas relancés sur la base. Aucun essai `ia-anon-*` n’échoue dans ce passage.

- 2026-11-19 — **Relance 3 — corrections de la relecture de suivi de la relance 2 (deux importants, trois mineurs, une décision
  revue) ; à intégrer et à vérifier par l’orchestrateur sur le produit assemblé.** Branche `claude/ia-anon` avancée d’abord sur
  les 14 commits distants des relances 1 et 2 (avance rapide, aucun conflit) ; un quinzième commit de la relance 2 (journal de la fiche seulement, `ba90fc1`), arrivé pendant la relance 3, a été fusionné au moment de pousser — conflit dans le journal de cette fiche seulement, les deux textes gardés. `check-overlaps --statique --chantier IA-ANON` au
  début et à la fin : « aucun chevauchement trouvé ». Fichiers attribués seulement, plus le guide (section des assistants) ;
  aucun fichier partagé ni passage borné touché ; contrat `assistantFill` inchangé (ligne D2 du journal des contrats non
  modifiée).

  **Point par point**
  1. **I1 — faux refus d’étiquette sur du français ordinaire : corrigé.** `src/core/providers/anonymize.ts:539` (`NEAR_LABEL`) :
     mot d’étiquette au **singulier** seulement ; séparateurs limités à la même ligne — espace, espace insécable, espace fine
     insécable, « : », « - », « # », « n° », « no », « numéro » — jamais un point ni un saut de ligne ; un rang suivi de « . » ou
     « , » et d’un chiffre n’est pas un rang. `anonymize.ts:565` : le rang d’un montant est en lettres seulement. Les cinq cas
     (« …pour 3 personnes.\n2. Relancer… », « Montant : 1 200 », « personnes : 12 », « à l’adresse 192.168.1.10 », « le
     montant 2025 ») sont ajoutés à l’essai « français ordinaire » (`tests/unit/ia-anon-relance2-masquage.test.ts:161`) et
     rejoués un à un dans `tests/unit/ia-anon-relance3.test.ts` ; « personne 1 », « PERSONNE 1 », « Personne n°1 », « Montant a »,
     « Montant : A » restent refusées (mêmes fichiers). `tests/integration/ia-anon-relance3.test.ts` : le texte long est écrit
     tel quel pour une connexion de ce poste et pour une connexion en ligne ; une forme voisine réelle reste refusée.
     **Écart assumé avec la relance 2** : « Personnes 1 » (pluriel) et « Personne no. 1 » (point) ne sont plus des formes
     voisines ; elles ne sont ni retraduites ni signalées.
  2. **I2 — clé technique altérée : corrigé.** `anonymize.ts:102` : « _ » exclu de `NAME_GAP` ; `PERMUTED_GAP`
     (`anonymize.ts:104`) ne l’acceptait déjà pas (liste fermée : espaces, virgule, trait d’union, apostrophe) — commentaire
     précisé, essai « projet_chef ». Avec un compte « Chef Projet », « chef_projet » ne part plus sous l’étiquette du compte et
     ne revient jamais « Chef Projet » (`ia-anon-relance3.test.ts`, unitaire et intégration par l’assistant « Administration »).
     **Reste vrai** : « projet », nom de famille seul de ce compte, part sous sa propre étiquette (« chef_Personne 1 ») et
     revient « chef_projet » ; l’IA ne lit donc pas la clé entière dans la question (voir « Points ouverts »).
  3. **Décision 7 revue : appliquée.** `anonymize.ts:305-314` (`surnamesOf`) : partie avant la virgule, sinon mots tout en
     capitales, sinon ce qui suit le premier mot et le dernier mot ; plus « chaque mot ». Mention de l’aperçu
     (`anonymize.ts:768`) et texte d’écran (`src/renderer/features/providers/anonymize-texts.ts:10`) alignés. Essais qui
     figeaient l’ancienne règle mis à jour : `tests/unit/ia-anon-masquage.test.ts` (deux), `ia-anon-relance1-masquage.test.ts`
     (un), `ia-anon-relance1-nom-seul.test.ts` (deux), `ia-anon-relance2-masquage.test.ts:43` (un),
     `tests/integration/ia-anon-relance2.test.ts` (question « Administration » : « Action » masqué, « de la méthode Hybride ? »
     lisible). Section « Décisions de l’orchestrateur — relance 2 » annotée. Limite « Martin Jean » écrite au guide.
  4. **M3 — IBAN : corrigé.** `anonymize.ts:129-133` : groupes séparés d’une espace (insécable ou non), d’un tiret ou d’un
     point ; en minuscules, un groupe sans chiffre est accepté en **premier groupe seulement** (code de la banque, « gb29
     nwbk… ») et s’il est suivi d’un groupe qui porte un chiffre, pour ne pas avaler le mot qui suit. Identité de l’IBAN sans
     séparateur ni casse (`anonymize.ts:397`). **M6 — deux options sous la même étiquette : refus.**
     `src/backend/modules/providers/fill-value.ts:38-48` (`optionReply` rend `null`) et
     `src/backend/modules/providers/fill.ts:232` (refus dit à l’écran, `FILL_OPTION_AMBIGUOUS`, `fill.ts:52`) ; essai
     `tests/unit/ia-anon-relance2-valeurs.test.ts:27` corrigé ; intégration par une méthode d’essai dont la liste porte « Jean
     Martin » et « MARTIN Jean » (rien n’est écrit, aucune marque ; « Basse » reste désignée). **M7 — produit arrondi.**
     `anonymize.ts:664` (quinze chiffres significatifs). « 1,2 k€ » valait déjà 1 200 exactement sur ce poste (pas rouge) ; le
     cas rouge est « 8,2 Md€ » (8 199 999 999,999999 avant).
  5. **Limites écrites, non corrigées** : guide `docs/guide/12-connecteurs-assistants.md:486-494` (« Ce qui ne l’est pas ») et
     ci-dessous. Chaque forme a été rejouée sur le code de la relance 3 avant d’être écrite : téléphones « 0044 20 7946 0958 »,
     « 001 555 123 4567 », « (04) 65 71 55 00 », « tel0465715500 » — non masqués ; montants « 3 millions € », « 2 milliards € »,
     « 3 millions » — non masqués ; adresses « 12B rue Victor Hugo », « 12345 rue Victor Hugo » — non masquées ; « 12 rue de
     l’Église demain » — masquée, **avec le mot qui suit** (la capitale derrière l’élision n’est pas vue) ; « Anne d’Ormesson » :
     « Ormesson » seul non masqué (« d’Ormesson » l’est).

  **Rouge d’abord (sorties gardées pendant la session, recopiées ici)**
  - `npx vitest run tests/unit/ia-anon-relance3.test.ts tests/unit/ia-anon-relance2-masquage.test.ts`, avant tout changement de
    code : `Test Files 2 failed (2)`, `Tests 23 failed | 79 passed (102)` — I1 (7, dont l’essai « français ordinaire »), I2 (1),
    nom de famille (5), IBAN (7), options jumelles (2), « 8,2 Md€ » (1).
  - `npx vitest run tests/integration/ia-anon-relance3.test.ts tests/integration/ia-anon-relance2.test.ts`, code de la relance 2
    remis le temps de l’essai (`git stash` des seuls `src/`) : `Test Files 2 failed (2)`, `Tests 5 failed | 16 passed (21)` —
    texte long refusé pour les deux connexions, « Chef Projet » rendu à la place de la clé, première option écrite
    (`expected { …(16) } to be null`), « Hybride » masqué.
  - Après le code, les essais anciens qui figeaient la règle revue : `Tests 8 failed | 205 passed (213)` avant leur mise à jour.

  **Vert (décomptes recopiés de la sortie, un vitest à la fois)**
  - `npx vitest run tests/unit/ia-anon` : `Test Files 10 passed (10)`, `Tests 213 passed (213)`.
  - `npx vitest run tests/integration/ia-anon` : `Test Files 8 passed (8)`, `Tests 78 passed (78)`.
  - `npx vitest run tests/unit-web/ia-anon` : `Test Files 4 passed (4)`, `Tests 30 passed (30)`.
  - `npm run typecheck` : code de sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - `node scripts/build.mjs` : « Build terminé : dist/ (27 paquets regroupés…) ».
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/ia-anon-etape1.spec.ts tests/e2e/ia-anon-etape3.spec.ts` :
    `3 passed (8.9s)`.
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/ia-anon-etape2.spec.ts tests/e2e/ia-anon-etape4.spec.ts
    tests/e2e/ia-anon-etape5.spec.ts tests/e2e/ia-anon-relance2.spec.ts tests/e2e/ia-anon-voix.spec.ts` : `5 passed (11.1s)`.
  - `node scripts/controle/check-overlaps.mjs --statique --chantier IA-ANON`, début et fin : « Verdict : aucun chevauchement
    trouvé ».
  - **Non exécuté** : la suite complète du dépôt (`npm test`, e2e hors `ia-anon-*`) ; aucun essai e2e neuf pour la relance 3
    (ses corrections sont prouvées par les essais unitaires et d’intégration) ; aucune exécution GitHub Actions.

  **Mutations** : 7 posées puis retirées, chacune sur `ia-anon-relance3.test.ts` et `ia-anon-relance2-masquage.test.ts`
  (102 essais) ; **7 tuées** — « _ » remis dans `NAME_GAP` (1 échec) ; chaque mot remis dans `surnamesOf` (5) ; garde du rang
  décimal retirée (3) ; option ambiguë rendue à la première option (2) ; produit non arrondi (1) ; pluriel remis dans
  `NEAR_LABEL` (2) ; séparateurs de l’IBAN réduits à l’espace (5).

  **Limites nouvelles ou toujours vraies**
  - Formes de la liste du point 5, écrites au guide. « Martin Jean » inscrit sans marque : « Martin » seul n’est pas masqué.
  - Le **prénom écrit seul n’est plus masqué** (retour à la réponse du propriétaire) ; le nom de famille qui est un mot courant
    (« Test », « Projet », « Technique ») reste remplacé partout, puis rendu tel quel.
  - IBAN : les séparateurs « - » et « . » élargissent le sur-masquage à des références de même forme (« AB12-3456-7890 »,
    « AB12.3456.7890.12 » : rejoué, masquées) ; en minuscules, « de12 pour 2026 3000 » est pris aussi (cas construit).
  - Forme voisine : le mot au singulier suivi d’un nombre entier sur la même ligne reste refusé, y compris en français ordinaire
    — « 1 personne - 2 jours » (rejoué : « personne - 2 » rendu inconnu), « personne : 12 » au singulier.
  - **Étiquette exacte non resserrée** : « Adresse 192.168.1.10 » avec la majuscule est toujours lue « Adresse 192 » (rejoué :
    rendue inconnue dans une réponse). La garde « rang suivi d’un point et d’un chiffre » n’a été posée que sur `NEAR_LABEL`,
    comme demandé ; `LABEL_NUMBERED` (`anonymize.ts`, étiquettes exactes) n’a pas été touché.

  **Points ouverts (pour l’orchestrateur)**
  - Étendre ou non la garde du rang décimal aux étiquettes exactes (« Adresse 192.168.1.10 » en début de phrase). Contrepartie :
    « Personne 1,2 » dans une réponse ne serait plus retraduite.
  - Le « - » entouré d’espaces comme séparateur de forme voisine (« 1 personne - 2 jours ») : le garder (prudence) ou le
    limiter au tiret collé (« Personne-1 »).
  - Clé technique et nom de famille seul : « chef_projet » part « chef_Personne 1 » pour un compte « Chef Projet ». Ne pas
    chercher un nom seul collé à « _ » rendrait la clé lisible, mais laisserait partir « jean_martin » (identifiant) en entier.
  - Décisions de l’orchestrateur des relances 2 et 3 toujours à confirmer par le propriétaire ; questions et demandes
    antérieures inchangées.
