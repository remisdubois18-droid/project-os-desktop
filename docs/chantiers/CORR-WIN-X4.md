# WIN-X4 — Qualification Windows réelle sans activation prématurée

- **Branche** : `codex/resolution-windows-x4`
- **UC** : UC-38
- **État** : actif ; moment A du 13 octobre 2026
- **Responsable fonctionnel** : N, sous-lot de qualification ; COORD conserve l’intégration et les interfaces communes
- **Base** : d5d20c1a, corrections intégrées
- **Autorisation** : arbitrages explicites du propriétaire, 13 octobre 2026 ; preuve externe AUTORISATIONS.json. Aucun coût supplémentaire ni affaiblissement du sandbox autorisé.

## Fichiers attribués après revue A/B

- `scripts/windows/qualify-extensions.ps1`
- `tests/fixtures/extensions/windows-qualification/**`
- `tests/integration/windows-extension-qualification.test.ts`
- `.github/workflows/qualification-extensions-windows.yml`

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

Aucune instrumentation implémentée et exécutée n’atteint ici ces appels dans le vrai renderer confiné. L’inspection du token, l’absence d’une API JavaScript, un refus de session Chromium ou un processus extérieur ne remplacent pas cette preuve. Il n’existe ni routine native d’injection ni processus déclaré équivalent. L’instrumentation native manquante et l’absence d’exécution Windows expliquent cette limite technique ; le propriétaire a déjà autorisé les essais réels.

En conséquence, même si tous les parcours fonctionnels passent sur le futur runner, **le rapport ne peut pas être `qualified` et la recette termine en échec de qualification**. L’instrumentation doit être complétée dans les attributions annoncées, avec revue indépendante B/C et preuves réelles ; aucune nouvelle autorisation utilisateur de sécurité n’est requise pour ces essais déjà demandés. Cette livraison n’active Windows en aucun cas. `windows-2022` ne constituerait pas non plus une qualification Windows 11.

## Parcours fonctionnels préparés

Les 27 cas fonctionnels couvrent le refus du produit ordinaire, le compte standard, la sonde réelle, les permissions de lecture et portées voisines, les API ambiantes, les fichiers/réseau du Worker, la session sans réseau, la révocation et désactivation avec rejeu, un jeton d’une autre exécution, les propositions d’écriture, signatures et éditeurs, les permissions ajoutées lors d’une mise à jour, les fichiers choisis et une jonction, le réseau HTTPS du courtier, les limites boucle/mémoire/rafale/résultat/parallélisme, le changement de compte, le panneau, la planification, l’identité du renderer et son arrêt.

Les témoins positifs utilisent des fichiers fictifs réellement présents, un serveur canari local joignable avant/après le refus, une origine HTTPS explicitement accordée avec certificat d’essai, des appels au courtier accordés et des résultats dans les limites. Les refus et rejeux sont contrôlés dans les journaux réels. Les courses attendent une observation effective ; les limites produit ne sont pas augmentées. Le choix de fichier utilise le port de dialogue de test et ne prouve pas une interaction humaine avec une fenêtre système. Le certificat injecté est limité au client de test, sans désactivation globale de TLS.

Cette liste est une préparation de parcours, **pas une preuve de leur réussite sous Windows ni une couverture exhaustive de la conception X4**. Une assertion ou un prérequis manquant produit `FAIL`, `INFRA_ERROR` ou `NOT_TESTED` ; aucun cas absent ne devient un succès.

## Compte, données et nettoyage

Le script de préparation demande un compte administrateur seulement pour créer et supprimer un nouveau compte local standard. L’enfant Electron est lancé avec ce compte par `CreateProcessWithLogonW`. Un Job de durée de vie, configuré uniquement avec `KILL_ON_JOB_CLOSE`, reçoit l’enfant suspendu avant son démarrage normal : il sert au nettoyage des descendants et n’ajoute pas de restriction réseau/fichier/mémoire attribuable au produit.

La racine temporaire a des ACL explicites. Le runtime et les entrées sont en lecture/exécution pour le compte ; seul son répertoire de travail est inscriptible. Le profil Electron, le coffre et l’espace sont fictifs. Les chemins/PID/adresses testés appartiennent exclusivement à cette recette.

L’environnement enfant est reconstruit par dictionnaire fermé de chemins Windows indispensables, profil et temporaires jetables. Aucun héritage des variables GitHub, jeton, proxy authentifié ou secret du runner. Le témoin environnement est une valeur aléatoire synthétique. Le mot de passe temporaire est transmis au mécanisme de connexion, sans argument de ligne de commande ni journal. Le rapport n’accepte pas de pile, chemin, jeton, environnement ou texte libre dans ses preuves ; seulement codes bornés, compteurs et booléens.

Le nettoyage ferme le Job propre à l’invocation, supprime le profil par le SID créé, supprime ce compte puis la racine. Aucun arrêt par nom de processus ni nettoyage d’un compte préexistant. Ces opérations Windows restent à exécuter et à vérifier. Les artefacts autorisés sont seulement `report.json` (128 Kio maximum), `recipe.json`, `cleanup.json` et éventuellement `infra-error.json` ; aucun profil, base, coffre, dump ou clé de test n’est téléversé.

Échec de l’attente du fils (2026-10-16, portage à la main de la PR #11, issue #5) : un `WAIT_FAILED` de la première attente lève `CHILD_WAIT_FAILED` avant toute terminaison et toute lecture du code de sortie ; le `finally` termine quand même le fils et ferme le Job. `Get-SafeFailure` relit l’exception interne que PowerShell enveloppe (4 niveaux au plus) et ne publie que les dix codes fermés du lanceur ; ces codes (`JOB_CREATE_FAILED`, `CHILD_START_FAILED`…) paraissent donc désormais sous leur nom dans `infra-error.json` au lieu de `EXCEPTION_MethodInvocationException` [déduit de la sémantique de PowerShell 7, non observé sous Windows]. Point ouvert, sans faux succès possible : la seconde attente (5 s après `TerminateJobObject`) ignore toujours son propre `WAIT_FAILED` ; un fils encore actif rend alors un code non nul ou `CHILD_EXIT_QUERY_FAILED`, jamais un succès.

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

## Actualisation documentaire COORD — P-6, 13 octobre 2026

COORD reprend cette fiche pour distinguer autorisation utilisateur déjà donnée et instrumentation native manquante. La clarification documentaire n’autorise aucune activation et ne change aucun test/rapport ; revue indépendante favorable. Ajouter le précontrôle Actions réel sans runner et l’arbitrage de coût en attente.

## État externe réel — 13 octobre 2026

Le workflow manuel est enregistré dans main par la PR #2
(https://github.com/remisdubois18-droid/project-os-desktop/pull/2), fusion
fffce757016e3a4ee75140e06ee7192215801cb5. La recette est sur
`codex/resolution-windows-x4`, source 01c3649537df77344e4130930390ac7b0b9c9223.
Le précontrôle réel https://github.com/remisdubois18-droid/project-os-desktop/actions/runs/38382371516
est SKIPPED avec `cost_authorized=false`, aucun runner alloué et zéro essai
Windows. Il valide seulement l’enregistrement et la fermeture du lancement.
Le quota gratuit n’est pas vérifiable avec les droits disponibles ; l’éventuel
coût d’un unique job Windows de 30 minutes, sans nouvelle tentative, attend
l’arbitrage demandé au propriétaire. Une absence de réponse n’autorise pas
ce coût. Les dix opérations natives restent NOT_TESTED, même si les 27
parcours fonctionnels préparés passaient ; FONC-004 reste ouverte.

## Exécutions réelles — 15 et 16 octobre 2026 (GitHub Actions `windows-2022`, coût autorisé par le propriétaire)

Autorisation : « go pour les github actions / fait tout ceux que tu peux faire sans moi » (propriétaire, 15 octobre 2026).
Machine hébergée : Windows Server 2022, 4 cœurs, Electron 44.7.0, Defender actif ; compte local **standard** jetable créé
et supprimé par le script, lancé par `CreateProcessWithLogonW(LOGON_WITH_PROFILE)` dans un Job `KILL_ON_JOB_CLOSE`,
environnement fermé. `PLATFORM_ACTIVATION.win32.active` reste `false` ; aucune activation n'a été faite.

**Résultat vérifié (run 38873814039, source `2993651798fdd3464fa41b4f6600f8e48b5d6a77`)** : les **27 parcours
fonctionnels sont `PASS`** sur Windows réel ; les **10 cas natifs restent `NOT_TESTED`**
(`NATIVE_INSTRUMENTATION_NOT_IMPLEMENTED`) ; le rapport n'est donc **pas** `qualified` et le job termine en échec de
qualification, comme prévu par le protocole. Nettoyage : profil, compte et racine retirés (`cleanupOk=True`).

Défauts trouvés en route et corrigés (tous dans le harnais de recette ; **aucun changement du produit** pour X4) :

| Constat réel | Cause établie | Correction |
|---|---|---|
| `electron.exe --version` sortait en code 1, sans sortie, pour le compte jetable (runs 38750638684 → 38753459215) | La racine de recette était sous `%TEMP%` du profil administrateur, non listable par un compte standard ; Chromium échoue avant toute sortie. Établi par la sonde (lecture des fichiers possible, liste du parent refusée) puis par le correctif | Racine déplacée à la racine du volume système (`C:\project-os-win-x4-<guid>`), DACL explicite (019cebb0, 39095e98) |
| Fichier de configuration non trouvé | `--enable-logging` décale `argv` | Configuration prise en dernier argument (39095e98) ; Electron lancé directement, sans `cmd.exe` (019eef2d) |
| `vault.create` répondait `UNSUPPORTED` | Le harnais ne fournissait pas de gestionnaire de coffre à `BackendApp` | `VaultManager` avec magasin mémoire (40a7c92c) |
| Nettoyage `UnauthorizedAccessException` | Les ACL de SEC-D-5 excluent Administrateurs des dossiers durcis | Reprise de propriété (`takeown`) et réinitialisation (`icacls /reset`) avant retrait (676fb47e) |
| `broker_network` en échec | Le harnais attendait un refus de la redirection ; la règle produit (essai Linux extensions-x3) rend la 302 à l'extension et ne la suit jamais | Attente alignée : 302 rendue, `/forbidden` jamais atteint (356f1239) |
| `file_reparse` en échec | Le produit ne refuse que les liens en dernier composant et contrôle le chemin réel contre les dossiers interdits ; le harnais exigeait le refus d'une jonction bénigne | Jonction bénigne acceptée (contenu vérifié) ; jonction vers les réglages refusée (code `file`, témoin jamais lu) (356f1239) |
| `rate_limit` instable | Courtier plus rapide que l'arrivée des messages : la limite d'appels en attente n'était pas atteinte | Délai de courtier de 20 ms dans l'hôte de qualification seulement, remis à zéro après chaque cas (356f1239) |
| `worker_files` en échec | Preuve fermée (`msgCodeUnreadable=1`, `msgLength=71`) = « Code illisible : Unexpected token ')' » : accolade manquante dans le code d'extension écrit par le harnais ; le produit refusait à juste titre | Accolade ajoutée (29936517) ; preuves recopiées en lignes `EVID:` bornées (f937ef80) |

Coût Actions consommé pour X4 (15–16 octobre, relevé par l'API des runs) : 16 lancements `workflow_dispatch` sur
`windows-2022`, environ 69 minutes cumulées, sans nouvelle tentative automatique.

**Ce qui reste ouvert (décision du propriétaire)** : les dix cas natifs exigent une instrumentation qui atteigne les
appels dans le vrai renderer confiné ; la portée revue A/B exclut l'injection, l'écriture de mémoire distante et
l'exécution native dans un autre processus. Les compléter suppose une nouvelle attribution et une revue B/C. Tant
qu'ils ne sont pas `PASS`, l'activation des extensions sous Windows reste fermée (UC-38 non qualifié sous Windows).
