# Vérification de levée (P-5) — moment A des missions 3 (K, L, M, N) et mission 2 de G (EC-39) — version 2

Agent de revue indépendant du contrôle des chevauchements, **lecture seule** : aucun fichier du dépôt modifié, aucun
commit, aucun push, aucune pull request, aucun message à une session (lecture `get_session` seulement).
Base : `origin/claude/cool-curie-c6snmd` = `f6c01c0`. Objet : `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md`
(version 2), contre les constats A3-* de `docs/chantiers/controle/revues/2026-09-29-moment-A-missions3.md` (§3).
Abréviation : « Doc » = le document du moment A, version 2 (numéros de ligne de `f6c01c0`).

## VERDICT : aucun chevauchement trouvé

Le seul constat bloquant (A3-GP-1 : second format d'archive de contenu à côté de l'extension de N) est levé **sur son
fond** : un pack de G ne transporte plus aucun fichier de modèle, `dependencies` du pack de méthode n'est pas un
troisième chemin. Aucune responsabilité double, aucun fichier attribué à deux responsables, aucun travail poussé non
intégré ; contrôle automatique sans bloquant ni « à examiner ». **Réserves** (pas des chevauchements, mais à écrire
avant le lancement des parties concernées, qui attendent déjà P3-1 ou P3-8) : quatre nouveaux constats **majeurs**
(A3L-1 : la « clé » d'un modèle de la bibliothèque de l'espace n'existe pas ; A3L-2 : critère de K contradictoire sur
l'identifiant de nœud ; A3L-3 : identifiant de nœud lisible par le seul module `sync`) et des mineurs. Rien n'est
« résolu » au sens de P-5 : aucune correction n'est intégrée (documentation seulement).

---

## 1. Faits vérifiés — branches, sessions, contrôle automatique

- `git fetch --all --prune` ; `git rev-list --count f6c01c0..<branche>` = **0** pour les 17 branches distantes (chantiers
  A à N, `cool-curie-c6snmd`, `youthful-brown-6f5hvz`, `main`) : aucun commit non intégré (P-8).
- `git log 968023d..f6c01c0 -- src/` : vide. `f6c01c0` ne touche que de la documentation (13 fichiers, `git show --stat`).
  `docs/chantiers/G-studio-2.md` et `docs/STATUS.md` **non modifiés** par `f6c01c0`.
- Sessions (lecture seule) : G `session_01EH1Lst7xDfpzM5mu6YJLm1` (dernière activité 2026-09-26T23:55Z), K
  (2026-09-28T21:42Z), L (2026-09-29T00:08Z), M (2026-09-28T21:42Z), N (2026-09-28T23:01Z) : toutes `IDLE`, aucune
  activité après `968023d` ni `f6c01c0` → **aucune mission lancée** (fait vérifié). `LIVRAISONS.md` : seule entrée
  nouvelle = R-32 « sans envoi » (l.954-962).

| Commande | Code | Verdict | Bloquants | À examiner | Informations |
|---|---|---|---|---|---|
| `node scripts/controle/check-overlaps.mjs` (complet) | 0 | aucun chevauchement trouvé | 0 | 0 | 13 |
| `… --statique` | 0 | aucun chevauchement trouvé | 0 | 0 | 5 |
| `… --chantier G` / `K` / `L` / `M` / `N` | 0 | aucun chevauchement trouvé | 0 | 0 | 0 |

Sorties : `scratchpad/gen/lev_*.txt`. Conclusion écrite : aucun « bloquant » ni « à examiner ». Les 13 informations
sont les mêmes qu'à la revue de la version 1, toutes rattachées à des chevauchements connus **acceptés** (CH-33 ×4,
CH-08, CH-11 ×3, CH-22, CH-28, CH-27, CH-34, CH-16), hors périmètre. Limite : le contrôle ne voit pas les fichiers
des pré-câblages non inscrits au registre (A3L-5) ni une seconde implémentation sous un autre nom.

## 2. Faits de code vérifiés (appuis de la version 2)

| Appui de la version 2 | Preuve | Conclusion |
|---|---|---|
| `ctx.secrets` dans `ModuleContext` (D3-1) | `src/backend/modules/types.ts:67-72` ; `scopedSecrets` `src/backend/app/secrets.ts:106-120` (clés `<module>/…`, `FORBIDDEN` sinon) | Exact ; vue **propre au module** : seul `sync` lit `sync/…` (voir A3L-3) |
| Jeton déjà dans le coffre, « à côté du jeton » | `src/backend/modules/sync/service.ts:126-128` (`sync/point-<id espace>`), `:153` (état `unavailable`), `:222` | Exact : la synchronisation dépend **déjà** du coffre |
| Coffre indisponible | `secrets.ts:14-16,54,176` (écriture refusée sans chiffrement réel ; `basic_text` refusé sous Linux `:92-96`) ; `secrets.ts:183-190` (lecture : `UNSUPPORTED`, ou `INTERNAL` « saisissez-le de nouveau » si non déchiffrable) | Compatible en principe (même dépendance que le jeton), comportement non écrit (A3L-4) |
| Nœud dans les horodatages | `src/core/sync/hlc.ts:1-18` (HLC = temps, compteur, **nœud** ; ordre total par nœud) ; `operations.ts:13` (`hlc`) | Le nœud figure dans chaque opération (A3L-2) |
| `documents.importTemplate` utilisé par l'extension de N | `src/backend/modules/extensions/service.ts:9-10,673-678` (`library: true`) ; `studio.importPack` `:665` ; `create` `:1494,1583` | Exact |
| Réutilisations imposées à G exportées | `workflow-models.ts:126`, `editing.ts:24,34,86`, `form-layout.ts:73,120`, `method-validation.ts:25` ; privés `method-validation.ts:41,62` ; `checksumOf` `src/backend/util/hash.ts:9` ; empreinte injectée `src/core/studio/pack.ts:47,76,102` | Exact ; le rendu peut importer `src/core/**` (`scripts/check-boundaries.mjs:8-14`) |
| `dependencies` réservé et refusé | `src/core/studio/pack.ts:11,108` | Exact |
| « Clé du modèle dans la bibliothèque générique de l'espace » (D3-8, §7) | `TemplateSummary` `src/core/contracts/api/documents.ts:198-226` : `id` local, `name`, `originRef` « pour information » ; modèle importé : `origin 'imported'`, `originRef null`, `id = newId()` (`src/backend/modules/documents/service.ts:458-472`) ; clés seulement pour les modèles **fournis** (`src/core/documents/library.ts:30`, `documents.addFromLibrary` `documents.ts:474`) ; empreinte `TemplateVersion.sha256` `documents.ts:162` | **Aucune clé portable** d'un modèle de la bibliothèque de l'espace (A3L-1) |
| EC-45 fermé pour les déclarations | `src/core/formats/declarations.ts:5-6,14` (Documents, Imports, Journal, Connecteurs) ; `.odb`, `.accdb`, `.vcf`, `.mpp` attendus du module `imports` : `src/core/formats/inventory.ts:78,79,92,96` | Fermeture partielle exacte ; reste bien reporté dans EC-05 |
| Pont `invoke` (D3-6 d) | `src/core/contracts/bridge.ts:18-19` ; `src/preload/preload.ts:14` (`ipcRenderer.invoke`, clonage structuré) ; `src/main/main.ts:172-179` | Des octets (`Uint8Array`) peuvent passer ; « le pont suffit si la méthode accepte des octets » est plausible (non essayé) |
| Appels d'API typés par le contrat | `src/renderer/api/client.ts:45` ; `src/core/contracts/api/index.ts:24-25` | Un bouton qui appelle `documents.exportView` ne compile pas avant la ligne du contrat (A3L-7) |
| Texte de `MeetingView` | `src/renderer/features/meetings/MeetingView.tsx:67` | Existe ; mise à jour prévue D3-6 b |

## 3. Tableau de levée

| Id A3-* | Statut | Preuve (fichier:ligne) | Reste à faire |
|---|---|---|---|
| A3-GP-1 (bloquant partie) | **levé en partie** | Doc l.129-135 (option (a), références seulement, transport par N au moment B, `dependencies` pas un troisième chemin), l.297-300, l.308-311 (§7 points 1 et 4), l.310 (hors mission) ; code `extensions/service.ts:673-678`, `pack.ts:108` | Le risque de second format d'archive est levé. La référence « clé + empreinte » s'appuie sur une clé **qui n'existe pas** (A3L-1, majeur) ; traçabilité de l'option (a) absente de la fiche G, du registre, d'EC-39 et de STATUS (A3L-6). Le point 4 de G et la partie « références » du point 1 attendent A3L-1 |
| A3-GP-2 (majeur) | levé | Doc l.120-128 (contrat du brouillon, réutilisation imposée, contrôles croisés exportés sur demande), l.304-306, l.332 (P3-8) ; exports vérifiés §2 | Information A3L-12 (remappage des clés citées par formules et conditions : aucune aide n'existe) |
| A3-GP-3 (mineur) | levé | Doc l.95-98, l.117-119, l.327, l.332 ; registre l.221 (`UC30.ecran-reunion`), l.225 (`UC13.emplacements-packs`) | — |
| A3-GP-4 (information) | levé | Doc l.136-141 | — |
| A3-L-1 (majeur) | levé | Doc l.84-89 (D3-5 c, `documents.exportView`, précision d'accès K), l.211-212, l.328 ; registre l.218 | Ordre de la ligne du contrat entre P3-4 et L (A3L-7, mineur) |
| A3-L-2 (mineur) | levé | Doc l.81-84 (D3-5 a, b : options de l'écran, `ListView.tsx` consomme), l.328 | — (`displayValue`, `moduleColumnsFor` non cités : même responsable, sans risque) |
| A3-L-3 (mineur) | levé en partie | Doc l.86-88 (CSV sur `src/core/domain/csv.ts` ; vues de la méthode ; registres des modules hors mission), l.218 (hors mission) | Registre l.218 `UC23.export-vues` dit encore « Export des vues **et registres** » (voir A3L-5) |
| A3-M-1 (majeur) | levé | Doc l.68-73 (D3-3), l.250-252 (M point 7), l.148 (D3-9), l.326 (P3-2 : import par la coordination) | A3L-9 (test « refus par objet » en mode équipe : dépend aussi de la décision de K) |
| A3-M-2 (mineur) | levé | Doc l.92-94 (D3-6 a), l.101-104 (D3-6 d), l.327 ; registre l.221 (`src/backend/util/files.ts`) ; M fiche : `util/files.ts` en lecture seule | A3L-8 (morceaux d'audio et contrat de capture) |
| A3-M-3 (mineur) | levé | Doc l.237-239 (M point 2), l.99-100 (D3-6 c) | — |
| A3-M-4 (mineur) | levé | Doc l.105-111 (D3-7 : adoption du programme = demande à la coordination, option « déjà installé »), l.339-341 | — |
| A3-M-5 (mineur) | levé | Doc l.74-79 (ordre coordination → M → N, test d'équivalence, chevauchement connu temporaire à la publication), l.245-246, l.329 | Inscrire le chevauchement temporaire au registre **à la publication** de la constante (prévu) |
| A3-N-1 (majeur) | levé | Doc l.142-149 (D3-9) = l.267-269 (§6 préalables) ; l.148-149 et l.282-283 (point 5 après l'inscription d'un poste par K ; mode individuel) | A3L-3 (comment N connaît le nœud courant) |
| A3-N-2 (mineur) | levé | Doc l.275-278 (N point 3 : compte d'une exécution planifiée dans l'ADR avec K) | — |
| A3-K-1 (majeur) | levé en partie | Doc l.49-67 (D3-2 : rejeu sous le compte auteur, identifiants imposés jusqu'à `src/backend/modules/core/**`, point **et** postes, appels imbriqués), l.325 (P3-1) | Registre l.215 `TECH.capture-operations` non aligné : chemins sans `src/backend/modules/core/**`, `core.ts`, import ; description « identifiant imposé du rejeu **réservé au point** » contraire à Doc l.62-63 (A3L-5) |
| A3-K-2 (majeur) | levé | Doc l.42-48 (D3-1 : coffre, `ctx.secrets`, clé `sync/…`), l.164-165 ; code `types.ts:67-72`, `sync/service.ts:126-128` | Nouveaux points A3L-2, A3L-3, A3L-4 ouverts par ce choix |
| A3-K-3 (mineur) | levé | Doc l.57-59, l.162-163 ; `docs/conception/COLLABORATION.md:117-123` | — |
| A3-K-4 (mineur) | levé | Doc l.169-173 (ADR de K avant le code ; créations concurrentes refusées, conservées, présentées) | — |
| A3-G-1 (mineur) | levé | Doc l.150-152 (D3-9), l.182 (K point 6), l.140-141 (`resolveAccessTarget` de `packs`), l.89 | — |
| A3-G-2 (mineur) | levé | `docs/coordination/ECARTS.md` l.14, l.15, l.44, l.50 (colonne « Responsable » : coordination et P3-n), l.55 (EC-45 fermé pour les déclarations ; reste → EC-05 l.15) ; `docs/chantiers/README.md:15` (G « prévu ») ; code `declarations.ts:14` | Information : commentaire `src/core/imports/formats.ts:3-4` (« branchement demandé au chantier L ») périmé (A3L-13) |
| A3-G-3 (mineur) | levé | Fiches : K l.139, L l.117, M l.126, N l.110 (« Mission 3 — prévue, non lancée ») ; journaux K l.1294, L l.918, M l.927, N l.1199 ; registre l.218, l.222, l.223 (chemins) ; L l.4 (UC-16) ; contrôles `--chantier` rejoués | Les sections renvoient à la section « Fichiers attribués » existante (acceptable) |
| A3-G-4 (mineur) | levé | K fiche l.155-160 (M2R4-M-6 à K, macOS limite, M2R7-K-1, K-2) ; Doc l.247-249 ; ECARTS l.51 (M2-M-9), l.52 (m6), l.59 (EC-49, relance 6 de L) ; Doc l.200-204, l.153-154 (D3-10), l.333 (P3-9) | Information A3L-11 (quelques limites des bilans non reprises) |
| A3-G-5 (mineur) | levé | `COLLABORATION.md:117-123` ; `FORMATS.md:139` | `COLLABORATION.md:112` (« chaque opération porte le compte et le poste ») à rapprocher d'A3L-2 ; `inventory.ts:25,48,69` (lot FMT-5 des variantes à macros, fichier de L : information A3L-13) |
| A3-G-6 (information) | levé | `docs/coordination/LIVRAISONS.md:954-962` | — |
| A3-G-7 (information) | levé | Doc l.339-346 (§9 point 2 : modèle ; programme selon D3-7 ; point 4 = action) | — |

## 4. Nouveaux constats

| Id | Type | Chantiers | Fichiers | Constat | Action proposée | Gravité |
|---|---|---|---|---|---|---|
| A3L-1 | dépendance manquante (fonction sans responsable ; risque de seconde implémentation de l'identité d'un modèle) | G, L, N | Doc l.129-131, l.297-299, l.308 ; `src/core/contracts/api/documents.ts:153-162,198-226` ; `src/backend/modules/documents/service.ts:458-472` ; `src/core/documents/library.ts:30` | **Fait vérifié** : un modèle de la bibliothèque générique de l'espace n'a **aucune clé portable** (id local `newId()`, `originRef` nul pour un modèle importé, clés seulement pour les modèles fournis). « Clé du modèle dans la bibliothèque générique de l'espace » n'est donc définie nulle part. Pour la réaliser, G devrait soit toucher le contrat ou les tables de L (hors attributions), soit tenir dans `packs` son propre index des modèles de L (seconde identité du catalogue de L). **Hypothèse non vérifiée** : l'empreinte d'un modèle réinstallé dans un autre espace (retrait des métadonnées à l'export puis à l'import) est identique octet pour octet | Préciser dans D3-8 et P3-8 **avant** le lancement du point 4 de G : référence = empreinte `TemplateVersion.sha256` de la version publiée **lue par l'API de L** (`documents.listTemplates` / `getTemplate`, lecture seule) + nom et format indicatifs ; G ne stocke aucune copie de l'identité des modèles ; ou demande à L d'une clé portable (moment B). Faire établir par L (ou par un test de G) que l'empreinte survit à l'aller-retour export → extension → import ; sinon, écrire la limite (référence indicative) | **majeur** |
| A3L-2 | contradiction interne (critère irréalisable) | K, COORD, N | Doc l.188 (critère de K, **nouveau en v2** : « jeton **et identifiant de nœud** jamais dans l'espace, l'historique, la sauvegarde ni l'export » ; v1 l.106 : « jeton » seul) contre Doc l.46-47 (« lignes d'un autre nœud sont inertes » : le nœud est écrit dans les tables propres au poste, donc dans l'espace) ; `src/core/sync/hlc.ts:1-18` (nœud dans chaque horodatage, ordre total) ; `COLLABORATION.md:112` | Le nœud figure nécessairement dans chaque opération (HLC) et dans les lignes propres au poste ; le critère ne peut pas être tenu sans casser l'ordre total de K ou le marquage des lignes de D3-1 | Réécrire le critère : « jeton jamais dans l'espace… ; l'identifiant de nœud **de ce poste** n'est lu que dans le coffre, jamais déduit de l'espace ni d'une sauvegarde restaurée ; il figure dans les horodatages et les lignes propres au poste, inertes ailleurs » | **majeur** |
| A3L-3 | dépendance manquante (contrat partagé) | K, N, COORD | Doc l.42-48, l.282-283 ; `src/backend/app/secrets.ts:106-111` ; `src/backend/modules/sync/service.ts:126-128` | **Fait vérifié** : la vue du coffre est propre au module ; seul `sync` (K) lit `sync/…`. Or N (point 5 : accord propre au poste, « une fois le poste inscrit ») et le mécanisme des tables propres au poste (D3-2, « lignes d'un autre nœud inertes ») doivent connaître le nœud courant et l'état d'inscription. Aucun canal n'est écrit | Dans P3-1 (D3-2) : nœud courant et état d'inscription exposés en lecture (fournis par `sync`, contrat de la coordination) ou méthode `sync.*` de K appelée par `ctx.app.call` ; l'écrire avant le lancement de K et du point 5 de N | **majeur** |
| A3L-4 | point non écrit (comportement dégradé) | K, N | Doc l.42-48 ; `secrets.ts:14-16,54,176,183-190` ; `sync/service.ts:153` | Coffre indisponible : compatible (le jeton en dépend déjà ; inscription impossible → « aucun nœud, comportement actuel »). Non écrit : coffre devenu illisible **après** l'inscription (trousseau changé : `get` lève `INTERNAL` « saisissez-le de nouveau », inapplicable à un nœud) : synchronisation suspendue ? file d'envoi (opérations horodatées avec l'ancien nœud) ? réinscription = nouveau nœud ? accords propres au poste considérés absents, **sans repli** sur l'accord de l'espace en mode équipe ? `forget()` (`service.ts:211`) efface-t-il aussi le nœud ? | Écrire dans D3-1 (ou exiger dans l'ADR de K, avec N pour les accords) : indisponible = état affiché comme pour le jeton ; perte = réinscription, nouveau nœud, lignes de l'ancien nœud inertes, file d'envoi conservée et présentée ; jamais de repli silencieux vers l'accord de l'espace en mode équipe | mineur |
| A3L-5 | statut contradictoire (P-10 ; registre en retard sur le document) | COORD, K, L | Registre l.215 `TECH.capture-operations` ; l.218 `UC23.export-vues` | l.215 : chemins limités à `session.ts`, `types.ts`, `dispatcher.ts` (D3-2 v2 ajoute `src/backend/modules/core/**`, `src/core/contracts/api/core.ts` ; D3-3 et P3-2 ajoutent l'adaptation de l'import, fonctions `UC06.*` de H clos) ; description « identifiant imposé du rejeu **réservé au point** » contraire à Doc l.62-63 (« sur le point **et** sur chaque poste »). l.218 : « vues **et registres** » alors que les registres des modules sont hors mission (Doc l.88, l.218) | Aligner les deux lignes (chemins, description, portée) ; même responsable (COORD, L) : aucune double attribution | mineur |
| A3L-6 | oubli (traçabilité de la décision A3-GP-1) | G, N, COORD | `docs/chantiers/G-studio-2.md:4,30-32` (« packs … **et de modèles** » ; « version 1 soumise à la revue indépendante ») ; registre l.197 `UC13.packs-grain-fin` (« Packs de workflows, formulaires **et modèles** ») ; `ECARTS.md` l.49 (EC-39) ; `docs/STATUS.md:53` | La limite « références de modèles seulement ; aucun fichier transporté ni créé par G » n'est écrite qu'au document du moment A ; la suite « transport d'un pack de G et de ses modèles par une extension (N, moment B) » n'a de trace ni dans ECARTS ni au registre ; la fiche G cite la version 1 | Reporter l'option (a) dans la fiche G (section « Mission 2 », journal), la ligne `UC13.packs-grain-fin`, EC-39 (reste : transport combiné, demande à N au moment B) et STATUS UC-13 | mineur |
| A3L-7 | dépendance d'ordre (contrat typé) | COORD, L | Doc l.84-86, l.146, l.328 ; `src/renderer/api/client.ts:45` ; `src/core/contracts/api/index.ts:24-25` ; `src/core/contracts/api/documents.ts` (fichier de L) | P3-4 pré-câble une entrée « Exporter » qui appelle `documents.exportView`, mais L n'écrit la méthode qu'après P3-4 (D3-9) ; l'appel étant typé par le contrat, l'entrée ne compile pas avant la ligne du contrat, et qui l'écrit dans `documents.ts` (fichier de L) n'est pas dit (P-6) | Choisir et écrire : (a) la coordination pré-câble la signature vide dans `documents.ts` avec annonce au journal de L (P-6), ou (b) l'entrée est un point d'extension des vues rempli par le module d'interface de L (fichiers de L), la coordination ne livrant que la fonction pure et l'emplacement | mineur |
| A3L-8 | dépendance manquante (contrat de capture) | COORD, K, M | Doc l.54-56 (paramètres validés captés), l.101-104 (morceaux d'audio en octets par `recordings.*`), l.161-162 (« méthodes du poste … jamais captées ») ; `extensions/service.ts:665,673` (chemins locaux) | D3-2 ne déclare que des **tables** ; la notion de « méthode du poste » (K point 1) n'est pas dans le contrat. Des appels dont les paramètres sont des octets (morceaux d'audio) ou des chemins locaux (import d'un pack, d'un modèle, d'une extension) ne sont pas rejouables sur un autre poste et gonfleraient le journal d'opérations | Ajouter à P3-1 la déclaration des méthodes non captées (ou « fichiers » renvoyés à C5) et la règle pour les paramètres binaires ; la vérifier à la revue de P3-1 et de P3-3 | mineur |
| A3L-9 | dépendance d'ordre | M, K, COORD | Doc l.148 (« M point 7 (après P3-2) »), l.250-252, l.174 (K point 4) | Le test « refus par objet présenté à l'analyse, en mode équipe » exige une décision d'accès qui refuse : celle de K (point 4) ou une décision simulée fournie par P3-2 ; D3-9 ne le dit pas | Écrire : P3-2 fournit une décision simulable pour les tests ; test réel après l'intégration du point 4 de K | mineur |
| A3L-10 | inexactitude | COORD | Doc l.12-13 ; message du commit `f6c01c0` | « sept constats majeurs, douze mineurs, trois informations » ; la revue compte **1 bloquant (partie), 6 majeurs, 15 mineurs, 3 informations** (25 constats, correctement listés au §11) | Corriger le résumé | information |
| A3L-11 | oubli (limites de mission 2, reprise non exhaustive) | K, M, N | Fiches K l.139-160 contre bilan l.1204-1215 ; M l.126-148 contre l.864-875 ; N l.110-128 contre l.1151-1161 | Non reprises : K — compte limité à une réunion : transcrit sans extraire (M2R3-K-1), choix du compte non authentifié (ADR-K1) ; M — audio supprimé non écrasé, sauvegardes inchangées, propositions conservées après un retrait ; N — limite du canal (M2R5-N-1). Les bilans restent dans les fiches | Compléter les sections « Mission 3 » ou y renvoyer explicitement au bilan | information |
| A3L-12 | information (réutilisation) | G, COORD | Doc l.120-128 ; `src/core/studio/workflow-models.ts:125-128` ; aucune fonction de remappage dans `src/core/studio/**` (recherche `rename|remap|replace`) | Le remappage des clés de champs citées par formules et conditions (cité par A3-GP-2) n'a pas d'aide existante ; `validateMethodDefinition` signale les références cassées | Dire dans l'ADR de G si G écrit ce remappage (dans `src/core/packs/**`, réutilisable par le Studio) ou s'il refuse l'insertion avec le diagnostic | information |
| A3L-13 | information (documents et commentaires en retard) | L, COORD | `src/core/formats/inventory.ts:25,48,69` (variantes à macros au lot FMT-5, fichier de L) contre `FORMATS.md:139` ; `src/core/imports/formats.ts:3-4` (commentaire « branchement demandé au chantier L ») | Écarts de libellé, sans effet fonctionnel | L aligne le lot à sa mission 3 ; la coordination corrige le commentaire | information |

## 5. Contraintes permanentes (vérifiées sur le texte et l'état)

- Application desktop Electron : conforme (Doc l.35 ; aucune proposition web ou serveur obligatoire ; point de K
  facultatif, mode individuel inchangé).
- Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou une IA : conforme (Doc l.35-36 ; transcription
  facultative R-19 ; moteur local sans modèle livré ; programme « déjà installé » évalué).
- Aucune règle métier d'organisation : conforme (aucune mention Exempleville ; packs d'organisation hors mission, Doc l.311).
- Aucun achat (certificat), aucune diffusion : conforme (Doc l.36, l.288, l.347-349).
- Chantiers existants, sans coordination parallèle : conforme (G, K, L, M, N existants ; sessions existantes).
- Aucune mission lancée : **vérifié** (sessions `IDLE` sans activité postérieure ; LIVRAISONS sans livraison de lancement).
- Arbitrages : aucun arbitrage réel du propriétaire oublié ; l'option (a) d'A3-GP-1 reste un choix technique : R-15
  (`REGISTRE_DECISIONS.md:189-192`) demande des packs de workflows, formulaires **et modèles** partagés par les
  utilisateurs ; les modèles restent partageables par l'extension déclarative existante et le transport combiné est une
  suite nommée (N, moment B) — **appréciation du relecteur**, à tracer (A3L-6) pour ne pas réduire EC-39 par redéfinition.

## 6. Parties bloquées ; parties libres

**Parties bloquées (P-4)** : aucune au titre d'un chevauchement.

**En attente d'une précision écrite (majeurs de cette vérification), en plus des pré-câblages déjà prévus** :
- G : point 4 et partie « références de modèles » du point 1 — A3L-1 (et P3-8).
- K entier — P3-1, P3-2 revus, avec A3L-2, A3L-3, A3L-4, A3L-8 écrits dans P3-1 ou l'ADR de K.
- N point 5 — intégration de l'inscription d'un poste par K **et** A3L-3.
- L point 4 — P3-4 avec A3L-7 ; M points 1, 2 — P3-3 (A3L-8) ; M point 7 — P3-2 (A3L-9) ; M point 5, N point 4 —
  P3-5, P3-6 ; N point 2 (implémentation) — P3-7.

**Parties libres** (sous réserve de l'accord du propriétaire, §9 point 1) : L points 1, 2, 3, 5 ; M points 3
(évaluation écrite), 4, 6 ; N points 1, 3 et ADR du point 2 ; G workflows et formulaires (points 1 à 3 hors
références de modèles) après P3-8 ; travaux de la coordination P3-1 à P3-9 (avec les compléments ci-dessus).

## 7. Non vérifié

- `npm run verify`, `npm run licenses` : non exécutés (aucun code modifié entre `968023d` et `f6c01c0`, vérifié par
  `git log -- src/`).
- Identité octet pour octet d'un modèle après export anonymisé puis import en bibliothèque (condition d'une référence
  par empreinte, A3L-1) : non essayée.
- Passage réel d'octets par `invoke` jusqu'à une méthode validée par `zod` : non essayé (lecture du code seulement).
- Pré-câblages P3-1 à P3-9 : inexistants ; leur forme relève de leurs revues propres.
- e2e du micro avec source audio simulée sous Linux ; composants de transcription locale ; Windows, macOS : hors de
  portée.
- Bilans de mission 2 lus sur leurs sections « Limites » seulement ; rapports de revue détaillés des missions 2 non relus
  un par un.
- Rien n'est marqué « résolu » (P-5 exige attribution reçue, correction et intégration vérifiée).
