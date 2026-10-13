# WIN-X4 — Recette Windows préparée, qualification non acquise

- Date : 13 octobre 2026. Responsable : N, sous-lot WIN-X4. COORD garde l’intégration, GitHub et l’arbitrage des coûts.
- État : **harnais construit et contrôles Linux exécutés ; aucun essai Windows exécuté**. Le produit conserve `PLATFORM_ACTIVATION.win32.active=false`.
- Clone : `/workspace/project-os-windows-x4`, branche `codex/resolution-windows-x4`, base produit `ea5abe21`, proposition `d410e533`, cession documentaire COORD `289e33a0` (reprise locale `fc72a454`).
- La revue A/B autorise uniquement les fichiers de recette ci-dessous. La portée finale exclut toute injection, écriture de mémoire distante ou exécution native dans un autre processus. La proposition initiale reste conservée dans les preuves externes ; cette fiche décrit la livraison finale.

## Périmètre livré

| Fichier | Responsabilité |
|---|---|
| `tests/fixtures/extensions/windows-qualification/main.ts` | Entrée Electron de recette, identité du passage, environnement fermé, rapport strict. |
| `tests/fixtures/extensions/windows-qualification/qualification-host.ts` | Admission Windows uniquement dans la fixture ; délégation au vrai hôte et observation en mémoire des appels. |
| `tests/fixtures/extensions/windows-qualification/cases.ts` | Parcours du vrai BackendApp, courtier, sonde, Worker et session Electron ; sentinelles fictives. |
| `tests/fixtures/extensions/windows-qualification/native/inspect-token.ps1` | Observation en lecture seule du token et des mitigations du PID demandé par le harnais. |
| `tests/fixtures/extensions/windows-qualification/report.ts` | Schéma fermé, statut des essais et refus d’une qualification incomplète. |
| `tests/integration/windows-extension-qualification.test.ts` | Construction réelle du bundle, gardes du rapport et vérification Windows sur rapport explicitement fourni. |
| `scripts/windows/qualify-extensions.ps1` | Compte standard jetable, compilation, lancement borné, collecte et nettoyage. |
| `.github/workflows/qualification-extensions-windows.yml` | Un lancement manuel borné, soumis à l’arbitrage COORD. |
| `docs/chantiers/CORR-WIN-X4.md` | Cette fiche et les résultats de qualification disponibles. |

Aucun fichier `src/**`, contrat public, dépendance, ancien harnais ou packaging modifié. Les charges historiques et le builder d’extensions sont réutilisés en lecture seule. Les bundles de recette sont temporaires. Toute correction produit découverte exige une attribution B distincte.

## Admission de recette et maintien des protections

Le premier parcours utilise l’hôte ordinaire : sous Windows, l’API doit refuser l’exécution avec `UNSUPPORTED`, sans nouvelle fenêtre ni appel au courtier, et journaliser `isolation_unavailable`.

La fixture dérive ensuite de `ElectronExtensionHost`. Son admission exige Windows x64, un compte observé non administrateur et non élevé, l’intégrité moyenne attendue, l’absence des options affaiblissantes du produit et l’unique motif d’indisponibilité correspondant à Windows encore inactif. Aucun port `probe` permissif n’est fourni. `run`, la sonde réelle des métriques Electron, le preload, le Worker, la session sans réseau et les limites restent ceux du produit. Les callbacks du courtier sont transmis inchangés ; des copies de jetons synthétiques restent seulement en mémoire pour les essais de rejeu.

L’observateur natif utilise uniquement `OpenProcess` avec droits de consultation et `OpenProcessToken(TOKEN_QUERY)`. Il relève identité temporelle, intégrité, restriction, élévation, groupes, Job et mitigations. Il ne change aucun droit ou état du renderer. Cette lecture **ne prouve aucune tentative native de fichier, réseau, sous-processus ou mémoire**.

## Ce qui demeure obligatoirement NON TESTÉ

Les dix cas natifs — fichier utilisateur, réglages, espace, coffre, écriture hors portée, environnement, réseau, enfant, lecture du processus témoin, écriture du processus témoin — sont émis `NOT_TESTED`, avec `attempted=false` et le motif `NATIVE_INSTRUMENTATION_NOT_IMPLEMENTED`. Le schéma rejette un `PASS` forgé pour l’un de ces cas dans cette livraison.

Aucun mécanisme autorisé et exécuté n’atteint ici ces appels dans le vrai renderer confiné. L’inspection du token, l’absence d’une API JavaScript, un refus de session Chromium ou un processus extérieur ne remplacent pas cette preuve. Il n’existe ni routine native d’injection ni processus déclaré équivalent. Le périmètre autorisé et l’absence d’exécution Windows expliquent cette limite.

En conséquence, même si tous les parcours fonctionnels passent sur le futur runner, **le rapport ne peut pas être `qualified` et la recette termine en échec de qualification**. Une future instrumentation requiert une nouvelle décision de portée et une revue ; cette livraison n’active Windows en aucun cas. `windows-2022` ne constituerait pas non plus une qualification Windows 11.

## Parcours fonctionnels préparés

Les 27 cas fonctionnels couvrent le refus du produit ordinaire, le compte standard, la sonde réelle, les permissions de lecture et portées voisines, les API ambiantes, les fichiers/réseau du Worker, la session sans réseau, la révocation et désactivation avec rejeu, un jeton d’une autre exécution, les propositions d’écriture, signatures et éditeurs, les permissions ajoutées lors d’une mise à jour, les fichiers choisis et une jonction, le réseau HTTPS du courtier, les limites boucle/mémoire/rafale/résultat/parallélisme, le changement de compte, le panneau, la planification, l’identité du renderer et son arrêt.

Les témoins positifs utilisent des fichiers fictifs réellement présents, un serveur canari local joignable avant/après le refus, une origine HTTPS explicitement accordée avec certificat d’essai, des appels au courtier accordés et des résultats dans les limites. Les refus et rejeux sont contrôlés dans les journaux réels. Les courses attendent une observation effective ; les limites produit ne sont pas augmentées. Le choix de fichier utilise le port de dialogue de test et ne prouve pas une interaction humaine avec une fenêtre système. Le certificat injecté est limité au client de test, sans désactivation globale de TLS.

Cette liste est une préparation de parcours, **pas une preuve de leur réussite sous Windows ni une couverture exhaustive de la conception X4**. Une assertion ou un prérequis manquant produit `FAIL`, `INFRA_ERROR` ou `NOT_TESTED` ; aucun cas absent ne devient un succès.

## Compte, données et nettoyage

Le script de préparation demande un compte administrateur seulement pour créer et supprimer un nouveau compte local standard. L’enfant Electron est lancé avec ce compte par `CreateProcessWithLogonW`. Un Job de durée de vie, configuré uniquement avec `KILL_ON_JOB_CLOSE`, reçoit l’enfant suspendu avant son démarrage normal : il sert au nettoyage des descendants et n’ajoute pas de restriction réseau/fichier/mémoire attribuable au produit.

La racine temporaire a des ACL explicites. Le runtime et les entrées sont en lecture/exécution pour le compte ; seul son répertoire de travail est inscriptible. Le profil Electron, le coffre et l’espace sont fictifs. Les chemins/PID/adresses testés appartiennent exclusivement à cette recette.

L’environnement enfant est reconstruit par dictionnaire fermé de chemins Windows indispensables, profil et temporaires jetables. Aucun héritage des variables GitHub, jeton, proxy authentifié ou secret du runner. Le témoin environnement est une valeur aléatoire synthétique. Le mot de passe temporaire est transmis au mécanisme de connexion, sans argument de ligne de commande ni journal. Le rapport n’accepte pas de pile, chemin, jeton, environnement ou texte libre dans ses preuves ; seulement codes bornés, compteurs et booléens.

Le nettoyage ferme le Job propre à l’invocation, supprime le profil par le SID créé, supprime ce compte puis la racine. Aucun arrêt par nom de processus ni nettoyage d’un compte préexistant. Ces opérations Windows restent à exécuter et à vérifier. Les artefacts autorisés sont seulement `report.json` (128 Kio maximum), `recipe.json`, `cleanup.json` et éventuellement `infra-error.json` ; aucun profil, base, coffre, dump ou clé de test n’est téléversé.

## Workflow et commande de recette

Le workflow est exclusivement `workflow_dispatch`, avec un seul job `windows-2022`, 30 minutes maximum, sans matrice ni relance automatique. Il demande `contents: read`, utilise des actions épinglées par SHA et désactive la persistance des identifiants checkout. Node est fixé à 24.19.0 ; les dépendances proviennent du lockfile. Préparation : 9 minutes maximum ; recette : 19 minutes ; enfant : 15 minutes. Les preuves sont conservées 3 jours.

L’entrée `source_sha` doit être le SHA exact relu et égal à celui du workflow. `cost_authorized` vaut **false par défaut** et signifie explicitement : COORD a vérifié un quota inclus **ou** l’utilisateur a autorisé le coût supplémentaire. Ce champ n’atteste pas fictivement la gratuité et n’autorise pas l’activation du produit.

Le dépôt est privé ; les lectures de configuration Actions/facturation renvoient 403. Le lancement reste retenu tant que COORD n’a pas établi l’absence de coût supplémentaire ou obtenu un nouvel arbitrage. Aucun push, dispatch ni opération facturée n’a été effectué par ce sous-lot.

Sur le futur runner autorisé, après `npm.cmd ci --no-audit --no-fund` puis `node node_modules/electron/install.js` :

```powershell
./scripts/windows/qualify-extensions.ps1 -EvidenceDirectory (Join-Path $env:RUNNER_TEMP 'project-os-x4-evidence')
```

Le répertoire de preuves doit être neuf. Le script construit le bundle puis vérifie le rapport avec le test d’intégration existant et un chemin de rapport réservé à la recette. Ce test OS est ignoré hors de ce lancement explicite ; les huit gardes et la construction du bundle sont toujours testables sous Linux. Un code 2 indique une qualification incomplète/refusée ; un code 3 indique un incident de préparation, exécution ou nettoyage. Les deux restent bloquants.

## Vérifications et preuves locales

Les journaux immuables sont sous `/workspace/resolution-fonc002-fonc004-2026-10-13/preuves/`, générés par `diagnostics/run.py` avec le clone de recette déclaré.

- `win-x4-protocol-build-2` : **8 tests réussis, 1 test OS ignoré** ; bundle réel construit avec BackendApp, hôte, sonde, courtier et Worker.
- `win-x4-types-2` : typage Node réussi. L’essai initial `win-x4-types-1` conserve le mauvais nom de paramètre de rejet de proposition, corrigé dans la fixture.
- `win-x4-product-build-1` : construction applicative réussie ; aucun fichier produit modifié.
- `win-x4-powershell-syntax-3` : analyse syntaxique des deux scripts et compilation C# embarquée réussies avec PowerShell Linux officiel 7.5.4. **Aucune API Windows appelée.** Le premier essai conserve l’échec lié au chemin XDG non inscriptible ; les essais suivants utilisent un cache XDG dédié, sans modifier HOME.
- `win-x4-official-action-pins.md` : existence des références officielles des trois actions et de Node 24.19.0 vérifiée par lectures publiques ; ce n’est pas un audit exhaustif de leur code.

Campagne finale du 13 octobre : `win-x4-final-types` (Node/Web), `win-x4-final-protocol` (8 réussis, 1 OS ignoré), `win-x4-final-powershell` (analyse/compilation seulement), `win-x4-final-boundaries`, `win-x4-final-overlaps` (aucun chevauchement trouvé) et `win-x4-final-artifacts` (YAML, 16 sorties `dist/` sans marqueur de recette, produit/dépendances inchangés) ont tous terminé avec le code 0. Le rapport externe conserve les commandes exactes. Aucun résultat Linux ne doit être présenté comme une qualification OS Windows.

## Relance du 13 octobre 2026 — diagnostics fermés, moment A/B et P-6

COORD attribue au sous-lot WIN-X4 les trois chemins exacts déjà sous N :
- scripts/windows/qualify-extensions.ps1
- tests/fixtures/extensions/windows-qualification/report.ts
- tests/integration/windows-extension-qualification.test.ts

Mission limitée : étape enum et code fermé, éventuellement erreur Win32
numérique issue des seuls appels propres au lanceur ; aucune exception brute,
commande, mot de passe ou valeur d’environnement publiée. Détection des
échecs secondaires de nettoyage sans modifier ses actions ni son lookup.
Le run Actions 38393403157 a échoué (exit1 à la recette) ; cause inconnue
tant que l’artefact/logs ne sont pas récupérés. Résultats des 27 parcours
inconnus, dix opérations natives toujours NOT_TESTED, aucune activation.
Proposition et preuves : qualification-windows-actions-2026-10-13 ; avis B
technique favorable, verdict définitif attendu après contrôle indépendant.
Aucun push ni autre dispatch par le sous-lot. COORD conserve les fiches et GitHub.

L’autorisation du propriétaire couvre les essais déjà demandés ; cette
limite relève de l’instrumentation et des preuves techniques manquantes.

## Relance bootstrap du 13 octobre 2026 — COORD, moment B et P-6

Après récupération des preuves originales, la cause du childExitCode=1 reste inconnue.
COORD annonce les cinq chemins ; N possède les quatre fichiers recette/test,
COORD possède seul la modification du workflow partagé :
- `tests/fixtures/extensions/windows-qualification/main.ts`
- `tests/fixtures/extensions/windows-qualification/report.ts`
- `scripts/windows/qualify-extensions.ps1`
- `.github/workflows/qualification-extensions-windows.yml`
- `tests/integration/windows-extension-qualification.test.ts`

Mission : enveloppe bootstrap et boot.json canonique borné, import différé,
collecte fermée après fermeture du Job. Proposition externe :
`qualification-complete-2026-10-13/preuves/proposition-bootstrap-windows-moment-b.md`.
Aucune modification de la liste des treize variables autorisées, des permissions,
du sandbox, des dépendances, du compte ou des opérations de nettoyage.
Aucun src/** ni instrumentation native dans ce lot. COORD conserve publication
et dispatch manuel borné, après revue C ; N attend le verdict A/B indépendant
avant édition. Aucun résultat fonctionnel ou natif Windows ne devient couvert.

## COORD — extraction du lanceur standard unique, moment B/P6

Proposition : qualification-complete-2026-10-13/preuves/proposition-lanceur-standard-unique-moment-b.md.
COORD propose à N seul les huit chemins :
- `scripts/windows/standard-recipe.psm1`
- `scripts/windows/qualify-extensions.ps1`
- `tests/fixtures/windows-qualification/protocol.ts`
- `tests/fixtures/windows-qualification/observe-token.ts`
- `tests/fixtures/extensions/windows-qualification/report.ts`
- `tests/fixtures/extensions/windows-qualification/cases.ts`
- `tests/integration/windows-standard-recipe.test.ts`
- `tests/integration/windows-extension-qualification.test.ts`

Extraction pure C#/compte/ACL/environnement/Job/nettoyage, API fermée
Invoke-StandardRecipe (Recipe Extensions|Formats|One, Repository,
PreparationDirectory, EvidenceDirectory). Deux arguments enfant seulement,
aucune commande/env/flag libre. Ancien observateur PowerShell unique réutilisé.
Compte réellement observé nonadmin/nonélevé ; préparation runner admin
rapportée distinctement, pas de preparedAdministrator=false ambigu.
ONE entry/config restent à figer avec ENGINE : raccordement One bloqué avant
contrat exact, aucune recette de remplacement ni attestation simulée.
Formats entry/config existants sous FORMATS, workflow COORD. RestrictionUI
négative ONE distincte et hors extraction, nouvelle B avant toute extension.
Aucun src/deps/admission/nativeRenderer/workflow modifié par N dans ce lot.
A/B avant code ; C avant publication. SHA5d diagnostique reste gelé dans
run38406925927, aucune modification rétroactive de sa preuve.

Complément COORD P6 au B lanceur : copier dans la console seulement le
boot.json déjà validé/canonique et borné4096 après collecte, source SHA connu
corrélé. Aucun rapport brut, exception, chemin ou valeur d'environnement.
Ce diagnostic fermé permet lecture via les journaux Actions déjà accessibles
sans hôte d'artefact supplémentaire, aux prochains essais causalement justifiés.
Extraction/Extensions libres après verdictB ; Forms/One raccordements attendent
contrats/inventaires exacts, aucune mise en œuvre simulée.

COORD annonce P6 le seul ajout standard-recipe.json à la liste exacte
de l'upload de .github/workflows/qualification-extensions-windows.yml.
Reçu partagé strict≤16Kio, pas identity.json brut ; déclencheur/permissions/
SHA/budget inchangés. Revue C avec le module b0c2c46a avant publication.
