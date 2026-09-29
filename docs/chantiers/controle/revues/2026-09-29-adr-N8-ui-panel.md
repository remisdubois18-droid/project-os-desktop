# Revue indépendante de l'ADR-N8 (`ui.panel`) — demande N-6, points (1) et (3)

- Date : 2026-09-29
- Objet : revue de sécurité et d'architecture de l'ADR-N8 (« panneaux d'interface d'une extension — ADR seulement »),
  réponse à N-6 (1) (revue) et (3) (option B) ; proposition pour le contrat P3-7.
- Relecteur : agent indépendant de la coordination, en lecture seule (aucun fichier modifié, aucun commit) ; aucun test
  lancé (ADR sans code) ; vérifications par lecture et recherche.
- Publication : texte du rapport rendu par le relecteur, reproduit par la coordination sans modification de fond.

## Sources lues

- `origin/claude/chantier-n-extensions-code` = `b33cf76` (base `a68f84d`) : `docs/chantiers/N-extensions-code.md`
  (ADR-N1, N2, N3, N6, N7, **N8**, demandes N-6 et N-7, compte rendu de la mission 3),
  `src/backend/modules/extensions/{broker,service,host-port,index,scheduler}.ts`,
  `src/core/extensions/{permissions,manifest}.ts`, `src/core/contracts/api/extensions.ts`,
  `src/main/extension-host/{host,sandbox-page}.ts`, `src/renderer/features/extensions/{index.tsx,CodePanel.tsx}`.
- `origin/claude/cool-curie-c6snmd` = `d8daedc` : `docs/coordination/REGISTRE_DECISIONS.md` (R-17, R-29, RC-01 à
  RC-04), plan du moment A des missions 3 (D3-5, D3-6, D3-9, §6 N, §8 P3-7) et sa revue, `docs/conception/EXTENSIONS_CODE.md`
  (§3, §4 : plan de sécurité), `src/renderer/features/{types,registry}.ts`, `src/renderer/index.html` (politique de
  contenu), `src/main/main.ts`, `src/preload/preload.ts`, `src/renderer/shell/{WorkspaceLayout,navigation}.tsx`,
  `src/renderer/features/projects/{ProjectPage,CockpitView,ProjectsPage}.tsx`, `src/core/access/catalog.ts`,
  `scripts/check-boundaries.mjs`, registre des responsabilités.
- Recherche sur toutes les branches distantes (`ui.render`, `ExtensionPanel`, `extensionPanels`, `PanelPlacement`…) :
  aucun emplacement de panneau existant ; P3-7 n'était ni écrit ni commencé.

## Faits vérifiés

1. Le code de l'extension ne sort jamais du processus isolé : seul canal `pos.call` → hôte → `RunBroker.handle`
   (`broker.ts:173-243`) ; le courtier ne répond qu'au Worker ; aucun chemin courtier → interface aujourd'hui.
2. L'interface dispose de toute l'API dans son monde principal (`contextBridge.exposeInMainWorld('projectOs', bridge)`
   avec `invoke`, `preload.ts:25`) ; `ipcMain.handle` fait confiance à tout expéditeur `file://` (`main.ts:33-35`, `:181`).
3. Politique de contenu (`index.html:7`) : `script-src 'self'`, `style-src 'self' 'unsafe-inline'`, `object-src 'none'`,
   pas de `frame-src` (donc `default-src 'self'` pour les cadres).
4. Aucun `dangerouslySetInnerHTML` ni `innerHTML` dans `src/` (deux branches) ; aucune règle de lint ne les interdit.
5. Bornes : 10 s de calcul, 50 messages par seconde, 500 appels par exécution, 4 exécutions simultanées
   (`permissions.ts:150-162`) ; paramètres d'un appel ≤ 48 Kio en JSON (`permissions.ts:191`, `broker.ts:193-194`) ;
   au-delà de 4 exécutions, refus immédiat (`host.ts:134-137`) ; une exécution à la fois par extension (`CONFLICT`,
   `service.ts:1413`).
6. Compte : exécution liée au compte qui la lance (`service.ts:1447-1458`, surveillance toutes les 200 ms) ; tout appel
   refusé après un changement de compte (`broker.ts:183-186`) ; `extensions.run` est une écriture pour K
   (`catalog.ts:296`) ; « Changer de compte » mène à la section « Accès » (`WorkspaceLayout.tsx:101`), ce qui démonte
   l'écran du projet.
7. Catalogue : `ui.panel` `scoped: false`, description « Ajouter un panneau, une action de menu ou un encart »
   (`permissions.ts:56`).
8. Nom d'une extension : non vide, 200 caractères au plus, sans filtre de caractères (`manifest.ts:104`, `:198`) ; le
   filtre du titre du dialogue (`broker.ts:392`) ne retire pas les contrôles bidirectionnels.
9. Emplacements existants : `projectTabs` vide chez N (`features/extensions/index.tsx:12`) ; `hasProjectData` déclarable
   (`modules/types.ts:111`) ; un tableau de bord composé n'affiche un encart de module que si la méthode le cite
   (`CockpitView.tsx:241-245`) ; l'accueil (`ProjectsPage`) n'a aucun point d'extension ; `ProjectContext.openItem(id)`
   n'ouvre qu'un objet du projet courant ; `Route` ne désigne pas un objet (`navigation.tsx:4-7`).
10. Exécutions planifiées : le courtier ignore le déclencheur ; une exécution planifiée peut appeler `files.choose` et
    ouvrir le dialogue du système.

## Constats

| Id | Gravité | Constat | Preuve | Correction proposée |
|---|---|---|---|---|
| ADRN8-1 | **bloquant** | **Cycle de vie d'une description non défini** : quand une exécution produit le panneau, où la description est gardée, qui la lit, quand elle est retirée. Sans cela, révocation, désactivation et changement de compte ne sont ni spécifiables ni testables. | ADR-N8 ; le courtier ne répond qu'au Worker (`broker.ts:173-243`) : chemin backend → interface à créer, non décrit ; arrêts par `stopRuns` depuis sept chemins (`service.ts:591-592, 797-798, 956, 1049, 1249`), fermeture de l'espace, changement de compte (`:1453-1458`). | (a) **Déclenchement** par une personne (« Afficher/Actualiser » ou clic d'action) ; rendu automatique à l'affichage seulement avec au plus une exécution par (extension, emplacement, projet, compte) et par période. (b) **Publication** unique par exécution, à l'issue `completed` (les `ui.render` intermédiaires remplacent un brouillon) ; `limit`, `stopped`, `failed`, `isolation_unavailable` : rien publié, issue affichée. (c) **Stockage** en mémoire de la session backend seulement (jamais en base ni dans une table répliquée) ; journal : taille, nombre d'éléments, empreinte ; clé : extension, version, emplacement, projet ou `null`, compte, exécution. (d) **Lecture** par une méthode d'API qui revérifie à chaque lecture : extension active, version inchangée, `ui.panel` en vigueur et dans le plafond, emplacement couvert, politique de signature, même compte, même espace. (e) **Retrait** à chaque `stopRuns`, changement de plafond ou de politique, changement de compte, fermeture de l'espace. `trigger: 'panel'` dans `ExtensionRunRecord`. |
| ADRN8-2 | **bloquant** | **Changement de compte et mode équipe non traités pour ce qui est déjà rendu** : des données lues sous A (filtrées par K pour A) affichées à B contournent K pour B ; en mode équipe l'accord vaut pour l'espace, le même panneau serait visible par tous. | ADR-N8 (« même compte » ne vise que le clic) ; `broker.ts:183-186`, `service.ts:1447-1458` arrêtent l'exécution, rien pour une donnée déjà rendue ; D2-9, `CodePanel.tsx:132`. La navigation vers « Accès » protège l'écran, sans garantie. | Description liée au compte qui l'a produite ; la lecture ne rend rien si le compte actif diffère ; le clic porte l'identifiant de l'instance affichée, refusé (« panneau périmé ») si elle n'est plus la description en vigueur pour ce compte ; panneau de projet affiché seulement si le compte peut lire le projet (précision RC-03, ADRN8-10) ; tests en mode équipe (T11, T12). |
| ADRN8-3 | réserve | Révocation : l'ADR ne dit pas quel accord retire le panneau ; retirer ou resserrer `data.read` laisse à l'écran des données que l'extension n'a plus le droit de lire. | ADR-N8 (plan de sécurité) ; principe inverse déjà appliqué aux réponses au Worker (`broker.ts:210-224`). | Retrait à tout retrait ou resserrement d'un accord, du plafond, durcissement de la politique de signature, désactivation, désinstallation, mise à jour ; revérification à la lecture (ADRN8-1 d). |
| ADRN8-4 | réserve | Liens vers un objet : contrôlés au rendu seulement ; libellé libre trompeur ; réponse de refus non précisée (oracle d'existence) ; contrôle d'accès du compte non cité ; aucune navigation vers un objet d'un autre projet. | ADR-N8 ; réponse unique existante (`broker.ts:96-97, 116-120`, R1-N-1) non reprise ; fait 9. | `link { itemId, caption? }` ; au rendu, règle d'`items.get` (`peekItem` puis `scopeCovers` sur les accords `data.read` en vigueur), refus = description entière refusée avec la réponse unique `unavailable` ; à l'affichage, référence et titre lus par l'interface sous le compte (le texte de l'extension n'est qu'une légende ; « lien indisponible » sinon) ; au clic, navigation ordinaire et revérification ; pour un panneau de projet, liens limités à ce projet (proposition) ; `openItem(projectId, itemId)` fourni par l'hôte (P3-7). |
| ADRN8-5 | réserve | Textes non bornés un par un ; contrôles, bidirectionnels et invisibles admis (React n'en neutralise aucun). | ADR-N8 (« 200 éléments, 64 Kio ») ; fait 8. | Schéma qui **refuse** (sans retrait silencieux) C0/C1 sauf `\n` borné dans un paragraphe, U+061C, U+200B-200F, U+2028-2029, U+202A-202E, U+2066-2069, U+FEFF ; NFC ; longueur par champ (proposition : titre 120, paragraphe 2 000, cellule 200, libellé 80, option 80) ; chaque texte isolé (`<bdi>` ou `dir="auto"` + `unicode-bidi: isolate`) ; même traitement pour le nom de l'extension dans le cadre. |
| ADRN8-6 | réserve | Imitation de l'application : « Panneau de l'extension « nom » » ne suffit pas (nom libre) ; un message d'état ou un champ peut imiter une alerte ou une demande de mot de passe. | ADR-N8 ; `manifest.ts:104, 198`. | Cadre rendu par l'application, non remplaçable : nom assaini, identifiant (motif ASCII), éditeur vérifié ou « non vérifiée », « contenu fourni par l'extension » ; style distinct des alertes, bannières, fenêtres, notifications ; titres à un niveau subordonné fixe ; aucun champ masqué, aucune mise au point automatique, aucune notification ni fenêtre ; champs annotés « sera remis à l'extension » (avec les origines réseau accordées). |
| ADRN8-7 | réserve | Rendus répétés et exécutions concurrentes : ~500 `ui.render` par exécution ; des rendus à l'affichage occuperaient les 4 emplacements ; clic pendant une exécution planifiée → `CONFLICT`. | Fait 5. | `ui.render` borné par exécution (ex. 5, le dernier remplace) ; publication unique ; boutons désactivés pendant une exécution de l'extension ; aucun clic en file ; pas de rendu automatique à chaque affichage (ou période minimale) ; message clair quand les 4 emplacements sont occupés. |
| ADRN8-8 | remarque | Bornes incohérentes : 64 Kio inatteignable (paramètres ≤ 48 Kio) ; « 200 éléments » contre « 100 × 8 ». | `permissions.ts:191`, `broker.ts:193-194`. | Borne ≤ 48 Kio mesurée sur les paramètres (ou moins) ; décompte défini (blocs + éléments de liste + cellules + actions + champs + options). |
| ADRN8-9 | réserve | Actions : entrée non fermée, contrôle côté backend non décrit, flux d'information non annoncé à la personne. | ADR-N8 ; entrée actuelle `{ projectId }` (`extensions.ts:437`, `service.ts:1463`). | Méthode d'API dédiée ; entrée construite par le backend `{ panel: { placement, projectId \| null }, action, values }` ; `action` présente dans la description **en vigueur côté backend pour ce compte** ; `values` : clés = champs déclarés (sans `__proto__`), texte ≤ 500 caractères sans contrôle, choix parmi les options ; rien d'autre ; exécution sous le compte actif, soumise à K, tracée. |
| ADRN8-10 | réserve | Méthodes d'API et précisions d'accès (RC-03) absentes : sous la règle par défaut, un membre en lecture seule ne verrait aucun panneau. | `catalog.ts:296` ; RC-03 ; A3-G-1. | Lister les méthodes (lecture des panneaux d'un emplacement ; action) ; demande de précision à K : lire un panneau de projet = lire le projet ; action = règle d'`extensions.run` ; jamais « toujours permise ». |
| ADRN8-11 | remarque | Catalogue incohérent avec l'ADR (`scoped: false`, description promettant menus et encarts). | `permissions.ts:56`. | `scoped: true` limité aux portées espace et projet ; libellé limité aux panneaux ; menus et encarts : ADR à part s'ils sont voulus. |
| ADRN8-12 | remarque | « Canal unique » décrit de façon inexacte : les événements passent par le dispatcher (API, K) et deviennent l'entrée d'une nouvelle exécution. | `broker.ts:1-11` ; fait 2. | Décrire les deux sens : extension → interface : `ui.render` (courtier) → mémoire du backend → méthode de lecture ; interface → extension : méthode d'API (dispatcher, K) → nouvelle exécution ; aucune autre voie. |
| ADRN8-13 | remarque | Garde-fous de rendu non écrits ni testés. | Fait 4 ; le renderer peut importer `core`. | Schéma pur dans `src/core/extensions/**` : union discriminée, objets stricts, tableaux bornés, **sans récursion** ; revalidation par l'interface ; `switch` exhaustif ; texte de l'extension seulement en enfant texte React, jamais dans `href`, `src`, `style`, `className`, `id`, `data-*`, `aria-*` ; test statique dans les tests de N. |
| ADRN8-14 | remarque (liée à N-7) | Dialogue ouvert sans action de la personne : une exécution non lancée par un clic (planifiée, rendu automatique) peut ouvrir le choix de fichier. | Fait 10 ; ADR-N7. | `files.choose` refusé hors d'une exécution lancée par un clic (à trancher dans N-7). |
| ADRN8-15 | remarque (coordination) | La politique de contenu de production autorise `connect-src … ws://localhost:5173`. | `index.html:7` ; `vite.config.mts` ne la transforme pas. | Retirer cette source en production ; ajouter `frame-src 'none'`. |

## Réponses

- **Question 1 (principe sûr ?)** : oui. « Interface décrite par des données, rendue par l'application, aucun HTML ni
  script tiers dans l'interface » est cohérent avec R-17, ADR-N1, la politique de contenu (aucune exception) et le canal
  du courtier. Surfaces restantes : imitation (ADRN8-6), liens (ADRN8-4), rendus répétés (ADRN8-7), caractères et
  tailles (ADRN8-5, ADRN8-8), actions (ADRN8-9), révocation et désactivation (ADRN8-1, ADRN8-3) ; changement de compte et
  mode équipe **non couverts** (ADRN8-2).
- **Question 2 (vocabulaire fermé)** : suffisant pour une première tranche et vérifiable par un schéma zod fermé, avec
  des bornes par texte et par type (listes ≤ 50, actions ≤ 10, champs ≤ 10, options ≤ 50, liens ≤ 50), une profondeur
  fixe sans récursion, des identifiants uniques (motif ASCII), des variantes énumérées, des nombres finis mis en forme par
  l'application, des libellés non vides sans saut de ligne, un décompte défini.
- **Question 3 (un clic = une nouvelle exécution isolée)** : cohérent avec l'hôte « une exécution, un processus » ; les
  limites de 4 exécutions simultanées et d'une exécution par extension imposent ADRN8-7 ; le clic passe par K
  (`extensions.run`, écriture ; ADRN8-10). Après un changement de compte, avec la correction d'ADRN8-2 : instance refusée
  (« panneau périmé »), aucune exécution, emplacement relu pour le nouveau compte.
- **Question 4 (emplacement, contrat P3-7)** : l'écran d'un projet peut être servi par un onglet de N (`projectTabs`,
  `hasProjectData`) ; l'accueil n'a aucun emplacement ; le tableau de bord composé n'affiche un encart que si la méthode
  le cite. Contrat proposé : `ModulePanelPlacement = 'project' | 'workspace'`, contexte **minimal** `{ placement,
  projectId, openItem(projectId, itemId) }` (ni objets, ni méthode, ni création, ni compte), `ModulePanel { key, order,
  placements, render }`, `FeatureModule.modulePanels`, `registry.modulePanels(placement)` ; l'hôte fournit une zone dans
  l'écran du projet quelle que soit la composition du tableau de bord, une zone dans `ProjectsPage`, `openItem` vers un
  autre projet (route étendue), une barrière d'erreur par panneau et, en défense supplémentaire, une remontée au
  changement de compte. `ProjectContext` n'est pas réutilisé : il transmet tous les objets du projet et des fonctions de
  création, au-delà de ce que `data.read` accorde.
- **Question 5 (options B et C)** : **(B) vue web isolée : à garder écartée** (HTML et JavaScript tiers visibles et
  durables : imitation au pixel près, capture du focus et de la frappe, processus tiers de longue durée, sonde du
  processus dédié à étendre, confiance de `ipcMain.handle` à durcir) ; à reconsidérer seulement avec une ADR propre et
  une revue indépendante, pour un besoin qu'un élargissement du vocabulaire ne couvre pas. **(C) `iframe` : à refuser**
  (même processus que l'interface, aucune frontière du système ; un cadre de même origine atteint
  `parent.projectOs.invoke` ; un `srcdoc` exigerait d'assouplir la politique de contenu).
- **Question 6 (tests minimaux)** : T1 description hors schéma (partiel dans l'ADR) ; T2 lien hors accord, réponse
  unique (partiel) ; T3 lien valide puis `data.read` retiré (**manque**) ; T4 HTML ou script dans chaque champ et dans le
  nom (partiel) ; T5 contrôles, bidirectionnels, invisibles (**manque**) ; T6 action sans accord, action ou champ
  inconnus, choix hors liste, texte > 500 (partiel) ; T7 `ui.panel` retiré pendant l'affichage et l'exécution (partiel) ;
  T8 `data.read` ou plafond resserré, politique durcie, mise à jour sans identité commune (**manque**) ; T9
  désactivation et désinstallation (partiel) ; T10 épuisement, 4 emplacements occupés, double clic (partiel) ; T11
  changement de compte (**manque**) ; T12 mode équipe (**manque**) ; T13 fermeture ou changement d'espace (**manque**) ;
  T14 e2e root `--no-sandbox` : échec explicite sans contenu, parcours positif non root (**manque**) ; T15 journal sans
  contenu (**manque**) ; T16 test statique (aucun `dangerouslySetInnerHTML`, `innerHTML`, `href`/`src`/`style` alimentés
  par la description) et revalidation par l'interface (**manque**) ; T17 exécution planifiée qui appelle `ui.render` ;
  `files.choose` hors clic selon la règle retenue (**manque**).

## Certitude

- Faits vérifiés : section « Faits vérifiés » et colonne « Preuve ».
- Hypothèses : la protection de l'interface au changement de compte (fait 6) n'est pas une garantie durable ; la
  politique de contenu de production n'a été vue que sur un `dist/` local non versionné.
- Propositions : colonne « Correction », contrat P3-7, valeurs de bornes ; techniques et réversibles.
- Points ouverts (N et coordination) : déclenchement (sur demande ou automatique avec période) ; emplacement exact ;
  liens limités au projet de l'emplacement ; `ui.render` dans une exécution planifiée ; `files.choose` hors clic (N-7).
- Aucun point ne demande l'arbitrage du propriétaire (R-29 déléguée ; choix techniques).

## Verdict

**ADR à corriger avant implémentation** : constats bloquants **ADRN8-1** (cycle de vie : déclenchement, publication,
stockage en mémoire, relecture, retrait) et **ADRN8-2** (liaison au compte, mode équipe). Une fois corrigés, l'ADR est
acceptable sous les réserves ADRN8-3 à 7, 9 et 10. N-6 (3) : option B écartée, option C refusée.
