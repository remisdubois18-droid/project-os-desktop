# Revue indépendante du moment A des chantiers K, L, M, N — 2026-09-28

Revue en lecture seule, par un agent distinct de la coordination, du lancement des chantiers K (Collaboration), L
(Formats), M (Fournisseurs) et N (Extensions qui exécutent du code) : fiches, registre des responsabilités, conception,
et pré-câblage de la coordination (`b3df3d5` : crochet de contrôle d'accès `guardApi`, coffre des secrets du poste,
modules vides `access` et `providers`).

## Ce que la revue a vérifié

- `git fetch --all --prune` : les 13 branches distantes n'ont aucun commit non intégré par rapport à
  `origin/claude/cool-curie-c6snmd` (têtes A `dada806`, B `447cba7`, C `d339477`, D `f6ab71f`, E `9b3c804`, F
  `27ee8a4`, G `c28c9ca`, H `9ca0b14`, I `cff2f09`, J `9b959c6`, CTRL `a8ed693`, main `a168adf`) ; les branches K, L, M,
  N n'existaient pas encore.
- Contrôle automatique (`scripts/controle/check-overlaps.mjs`) : `--chantier K`, `L`, `M`, `N` : aucun constat ; sans
  option : un constat « à examiner » (`METHOD_STATUS_LABELS`, NOUVEAU-KLMN-14) et 12 informations rattachées à des
  chevauchements acceptés ; `--statique` : 5 informations. Limites relevées : l'outil ne vérifie ni les lignes dont le
  responsable est clos (il a manqué NOUVEAU-KLMN-4) ni le texte de `STATUS.md` et de `ECARTS.md`.
- Aucun fichier attribué deux fois ; motifs de K, L, M, N disjoints entre eux et des lignes de la coordination.
- Recherche d'une implémentation existante (assemblage et têtes de toutes les branches) : aucun compte, rôle ni
  contrôle d'accès (seulement les permissions du manifeste d'extension et le point d'accroche `assertCanPublish` des
  réunions) ; rien sur ODF ; aucun fournisseur ni adaptateur d'IA ; aucun code réseau ; aucun `utilityProcess` ni
  `child_process` ; aucune signature ; `safeStorage` seulement dans le pré-câblage. **Aucune seconde implémentation.**
- `tsc --noEmit` et `check-boundaries` : conformes. Non exécuté par la revue : la suite de tests (exécutée par la
  coordination), Electron (`safeStorage` réel), le bac à sable Chromium dans le Cloud, Windows.

**Verdict : chevauchement à résoudre.** Parties bloquées : déclaration des capacités (NOUVEAU-KLMN-1) ; application
par politique des connecteurs (NOUVEAU-KLMN-2) ; lignes de la matrice hors du module Documents (NOUVEAU-KLMN-3) ;
fonctions et fichiers non attribués (NOUVEAU-KLMN-4). Parties libres : K (comptes, rôles, décision, aperçu, ADR) ; L
(FMT-0 du module Documents, ODT et OTT, `.dotx`, écran des formats) ; M (P1, P5, P2 avec application confirmée) ; N (X1,
X2 sauf le parcours positif dans le Cloud).

## Constats et traitement par la coordination (avant le lancement)

| Constat | Nature | Objet | Traitement |
|---|---|---|---|
| NOUVEAU-KLMN-1 | responsabilité ambiguë, spécification incohérente (bloquant) | Déclaration des capacités à deux endroits (contrats des modules via un « contrat partagé » tenu par K, contre catalogue déduit et règles de K) ; test de K qui aurait échoué à chaque nouvelle méthode d'un autre chantier | **Résolu par RC-03** (`docs/coordination/REGISTRE_DECISIONS.md`) : catalogue déduit de `API_PARAM_SCHEMAS` ; précisions en un seul endroit (`src/core/access/**`, K) ; règle par défaut (portée espace, écriture, permission explicite) qui ne fait échouer aucune autre branche ; portée plus fine = demande. Corrigés : `conception/COLLABORATION.md` §4, choix de R-21, `DELIVERY_PLAN.md` (dont « module `accounts` » → `access`), `CONTRACTS.md` (inventaire), fiches K, L, M, N |
| NOUVEAU-KLMN-2 | spécification incohérente (bloquant pour M) | Règle 5 de `CONTRACTS.md` (propositions ou confirmation de chaque application) contre RC-01 (permission et politique) | **Résolu par RC-04** : règle 5 complétée d'un troisième régime « application par politique » (non IA : noyau, provenance et compte, trace, réversible quand possible, opérations sensibles confirmées avec des valeurs prudentes par défaut) ; confirmation ligne par ligne = régime par défaut ; sorties d'IA toujours en propositions (D-08). Fiche M mise à jour |
| NOUVEAU-KLMN-3 | responsabilité ambiguë (bloquant) | Formats traités hors du module Documents (import, journal, connecteurs) dans la matrice de L | **Règle écrite** dans les fiches L et M : L possède le type de déclaration, l'inventaire, le banc, le générateur et `docs/formats/**` ; chaque module déclare ses formats dans ses fichiers après FMT-0 ; branchement et régénération de la matrice à l'intégration par la coordination ; lignes non déclarées jamais « couvertes » |
| NOUVEAU-KLMN-4 | transfert incomplet (bloquant) | `UC06.provenance-documents` restée à D sur un fichier de L ; `tests/fixtures/documents/**` et `tests/unit/active-content.test.ts` attribués à personne | **Corrigé** : ligne déplacée vers L ; fixtures et test attribués à L (fixtures : ajouts seulement, car utilisées par N et la coordination) |
| NOUVEAU-KLMN-5 | risque de double modèle de portée | Courtier de N et contrôle de K conçus en parallèle | **Écrit** dans les fiches K et N : les lectures du courtier passent par le dispatcher (contrôle de K) ; accord des permissions d'extension à N ; modèle de portée unique publié par K, repris par N au lot X3 |
| NOUVEAU-KLMN-6 | spécification incohérente | Dans le Cloud, `--no-sandbox` (harnais e2e) et exécution en root : parcours positif impossible sans repli | **Écrit** dans la fiche N : dans cet environnement, l'échec explicite est le résultat attendu et vérifié ; parcours positif là où l'isolation est vérifiée ; harnais = demande |
| NOUVEAU-KLMN-7 | fichier partagé non inscrit | `src/core/documents/xml.ts` (L) utilisé par l'import (COORD) et les connecteurs (M) | **Ligne `TECH.xml`** (L) : modifications additives, tests des utilisateurs rejoués au moment C ; rappel dans les fiches L et M |
| NOUVEAU-KLMN-8 | responsabilité ambiguë | UC-40 : parties « documents » et « stockage » sans responsable ; citation tronquée dans la fiche M | **Corrigé** : `UC40.fournisseurs` (stockage, transcription, IA : M) et `UC40.fournisseurs-documents` (L) ; citation complète dans la fiche M ; `STATUS.md` |
| NOUVEAU-KLMN-9 | statuts contradictoires | `STATUS.md` (UC-36, 40, 41 « non attribué », UC-42 à la coordination, DOTX dit vérifié), `ECARTS.md` (EC-08, EC-17), responsables des chevauchements CH-26, 27, 28, 30, 32, paragraphe « Moment A » (import), README des chantiers (I, J, D), `DELIVERY_PLAN.md` (« accounts », « coffre » pour M), fiche K (publication des comptes rendus, identité des ressources) | **Corrigé** partout ; DOTX : « accepté, non testé » (FMT-1) ; responsables reportés (CH-26 → M ; CH-27, CH-28 → N ; CH-30, CH-32 → L) et dettes citées dans les fiches ; fiche K : capacité `meetings.publishMinutes` (question C-6), identité des ressources (E-5, F-4) à proposer en ADR |
| NOUVEAU-KLMN-10 | défaut du pré-câblage | Coffre : (a) fichier de version inconnue lu comme vide puis écrasé ; (b) repli `basic_text` de Linux compté comme chiffrement ; (c) aucun cloisonnement entre modules | **Corrigé** : (a) fichier illisible, de version inconnue ou de forme inattendue refusé, jamais réécrit ; (b) `safeStorageCipher` : sous Linux, `basic_text` ou stockage inconnu = indisponible ; (c) après la contre-revue (une première correction, `BackendApp.secretsFor(moduleId)` public, laissait tout module demander la vue d'un autre) : chaque module reçoit dans **son** contexte une vue limitée à ses clés (`ctx.secrets`, `FORBIDDEN` sinon) ; le coffre complet n'est plus conservé sur l'application ni dans ses options. Limite écrite : cloisonnement entre modules du produit (même processus), pas une isolation contre un code hostile ; le code d'extension s'exécute hors de ce processus (RC-02). Tests `tests/unit/secrets.test.ts` (7) et `tests/integration/secrets-context.test.ts`. Comportement réel de `safeStorage` sous Linux sans trousseau et sous Windows : non vérifié (Electron non lancé pour ce test) |
| NOUVEAU-KLMN-11 | défaut mineur du pré-câblage | Une erreur non `PosError` d'un contrôle pouvait être rendue `CONFLICT` ou `IMMUTABLE` ; appels imbriqués non documentés | **Corrigé** : panne d'un contrôle → `INTERNAL` (« Le contrôle des droits a échoué : l'opération est refusée. ») ; règle des appels imbriqués (contrôlés, sans marque « interne ») écrite dans `types.ts`, `CONTRACTS.md`, le registre et les fiches K et N ; tests `tests/integration/api-guard.test.ts` (4) |
| NOUVEAU-KLMN-12 | dépendance croisée | Critère « aucun secret ni empreinte d'authentification dans l'export ou la sauvegarde » absent de la fiche K ; libellés du journal absents pour les nouveaux modules | **Corrigé** : critère ajouté à K (crochet d'exclusion de l'export = demande) ; libellés `access` et `providers` ajoutés par la coordination (`JournalPage.tsx`, `history-text.ts`) |
| NOUVEAU-KLMN-13 | dépendance croisée | Fichiers hors attribution dont N aura besoin | **Écrit** dans la fiche N (« Demandes prévisibles ») : `main.ts`, `backend-app.ts`, `check-boundaries.mjs`, `vite.config.mts`, `package.json`, `electron-builder.yml`, `DEPENDENCIES.md`, `tests/e2e/app.ts` |
| NOUVEAU-KLMN-14 | fonction en double (conclusion : non) | `METHOD_STATUS_LABELS` des extensions importe la table commune et ajoute `missing` | **CH-34** accepté (information) |

## Contre-revue du traitement (agent distinct, lecture seule)

Contre-revue des modifications ci-dessus avant leur commit : lecture du diff complet et de ce compte rendu, contrôle
des chevauchements statique et par chantier (aucun). Verdict : **à corriger avant lancement**, corrections courtes :

| Point | Objet | Traitement |
|---|---|---|
| CR-1 | Cloisonnement du coffre seulement conventionnel : `BackendApp.secretsFor(moduleId)` était public, tout module pouvait demander la vue d'un autre | **Corrigé** : `ModuleContext.secrets`, un contexte par module (vue de ses clés) ; le coffre complet n'est conservé ni sur l'application ni dans `BackendApp.opts` ; `secretsFor` retiré ; test d'intégration `secrets-context.test.ts`. Limite écrite (`secrets.ts`) : cloisonnement entre modules du produit dans un même processus, pas une isolation contre un code hostile |
| CR-2 | Listes d'opérations sensibles différentes (règle 5, `FOURNISSEURS.md`, `EXTENSIONS_CODE.md`, fiche M) | **Aligné** : règle 5 et RC-04 donnent un minimum commun, **plus** les opérations fixées par la conception du domaine ; fiche M complétée |
| CR-3 | README des chantiers : UC de L (UC-40 formats, UC-06 provenance) et de M (UC-40 stockage, transcription, IA) incomplets | **Corrigé** |
| Remarques | `currentTemplates()` du module Extensions masque un refus `FORBIDDEN` ; cas « UNIQUE » du test de panne ; `keys('../x')` ; nom de la liste agrégée des formats ; « H ou D » ; « 17 appels » ; `DELIVERY_PLAN` (demande croisée périmée) ; transcription de `UC40.fournisseurs` | Point à reprendre écrit dans la fiche N ; tests ajoutés (panne « UNIQUE » → `INTERNAL`, `keys('../connectors')` → vide) ; liste agrégée nommée dans la fiche L (`src/core/formats/declarations.ts`, fichier de L) ; textes corrigés ; ligne du registre précisée |

Vérification de la coordination après traitement : voir le message du commit qui publie ce compte rendu
(`npm run verify`, contrôle des chevauchements statique et par chantier).
