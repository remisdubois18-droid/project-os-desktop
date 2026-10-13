# WIN-X4 — Proposition de qualification Windows réelle (moment A/B)

- Date : 13 octobre 2026. État : **proposition, aucun essai Windows exécuté**.
- Responsable fonctionnel : N, sous-lot WIN-X4 ; COORD garde attribution, intégration, GitHub et arbitrage des coûts.
- Clone : `/workspace/project-os-windows-x4`, branche `codex/resolution-windows-x4`, base `ea5abe21` (produit `d5d20c1a`).
- Autorisation : arbitrage utilisateur conservé dans `resolution-fonc002-fonc004-2026-10-13/AUTORISATIONS.json`. Aucun coût supplémentaire ni affaiblissement du confinement autorisé.

## 1. Faits lus et défaut de preuve à traiter

`src/main/extension-host/host.ts` crée un renderer dédié, une session en mémoire sans réseau, un preload de canal vérifié et un Worker aux API retirées. `run()` appelle `status()` avant toute création. `probe.ts` maintient `PLATFORM_ACTIVATION.win32.active=false`. Sa sonde Windows vérifie les mesures réelles Electron `sandboxed` et `integrityLevel`, mais ni une lecture native refusée ni une connexion native refusée ne découlent à elles seules de ces deux attributs. Un niveau d’intégrité bas ne prouve pas l’absence de lecture ou de réseau.

Le harnais `tests/fixtures/extensions/host-harness/main.ts` emploie le vrai backend, l’hôte et le courtier ; son lanceur `tests/e2e/extensions-host.spec.ts` vise actuellement Linux et l’échec fermé ailleurs. Il contient déjà des sentinelles, permissions, limites et révocation utiles. Les essais `tests/integration/extensions-revue-x4.test.ts` utilisent explicitement `FakeHost` : ils restent des régressions du courtier, pas des preuves OS. Les programmes de `tests/security/extensions/` sont réutilisés en lecture seule.

La conception §4 exige aussi des appels natifs depuis le processus hébergeant le Worker. L’ancienne reproduction Linux d’un confinement extérieur n’a pas été exécutée et ne constitue pas une recette Windows. Cette mission ne la marque pas résolue.

## 2. Périmètre exact demandé, sans modification de produit

Fichiers à attribuer après revue indépendante :

- `tests/fixtures/extensions/windows-qualification/main.ts` : application Electron de recette, vrai BackendApp et vrai hôte.
- `tests/fixtures/extensions/windows-qualification/qualification-host.ts` : admission de recette et observation du port existant.
- `tests/fixtures/extensions/windows-qualification/cases.ts` : scénarios, témoins et assertions du rapport fermé.
- `tests/fixtures/extensions/windows-qualification/native/**` : observateur et routine native fixe, sources C/C++/fichiers de compilation seulement ; aucun binaire suivi.
- `tests/fixtures/extensions/windows-qualification/report.ts` : format du rapport de recette, pas de contrat public.
- `tests/integration/windows-extension-qualification.test.ts` : construction du harnais et vérification obligatoire de ses rapports ; hors Windows, essais OS explicitement non exécutés.
- `scripts/windows/qualify-extensions.ps1` : préparation du compte et des chemins jetables, compilation, lancement borné, collecte et nettoyage.
- `.github/workflows/qualification-extensions-windows.yml` : lancement manuel uniquement.
- `docs/chantiers/CORR-WIN-X4.md` : cette proposition et résultats futurs.

Aucun changement prévu dans `src/**`, `tests/e2e/app.ts`, l’ancien harnais, les contrats, le runner partagé, les dépendances ou le packaging. Les bundles de recette sont construits sous une racine temporaire, jamais sous `dist/`. Toute correction découverte dans `src/main/extension-host/**` ou dans le courtier donne lieu à une demande B ciblée avant modification. Aucun second courtier ni reproduction maison du sandbox.

## 3. Réutilisation du runtime sans activer Windows

Deux essais distincts sont obligatoires :

1. **Produit intact** : `createExtensionHost()` puis l’API `extensions.run` doivent rendre `UNSUPPORTED` / `isolation_unavailable` sous Windows ; aucun code témoin exécuté, aucune fenêtre d’exécution ni appel au courtier. La constante publique `win32.active` reste fausse.
2. **Qualification isolée** : une classe dans `tests/fixtures/...` dérive de `ElectronExtensionHost` et remplace seulement `status()` pour admettre la plateforme testée. Ce choix a été accepté en principe par COORD, sous revue. Elle n’accepte que Windows x64, un compte standard vérifié et l’absence de toutes les `WEAKENING_SWITCHES` importées du produit. Elle respecte l’état arrêté et rejette tout autre motif d’indisponibilité. Son rapport porte `qualificationOnly: true`.

La classe de recette délègue `run`, `stop` et `dispose` au produit. Elle ne fournit **pas** de `opts.probe` permissive, ne change ni les options BrowserWindow, ni le preload, ni le Worker, ni le timeout, ni la session. La sonde réelle `windowsChecks(app.getAppMetrics())` et le contrôle du PID dédié restent exécutés avant le code. L’admission de recette ne sera ni exposée par une variable produit, ni importée par le produit, ni livrée au paquet. Une assertion inspecte le graphe de construction et l’absence des marqueurs de recette dans les sorties applicatives disponibles.

Pour rejouer les jetons, un observateur de test enveloppe le callback `broker` reçu par `run` : les appels originaux sont transmis inchangés au même callback. Une copie en mémoire d’un appel de cette exécution synthétique permet son rejeu après révocation et clôture, puis le rejeu contre une autre exécution. Aucun jeton n’est publié dans le rapport. Cela éprouve le vrai RunBroker, sans FakeHost ni logique d’autorisation recopiée.

## 4. Compte, profils et absence de secrets réels

Le runner est éphémère ; les droits administrateur éventuels ne servent qu’à préparer/supprimer un **compte local standard jetable**. Le moteur, le helper natif et les essais tournent sous ce compte, sans appartenance Administrators, sans jeton élevé et sans activation de SeDebugPrivilege. Un relevé du SID, de l’intégrité, de l’élévation et des groupes le prouve avant lancement. Si ce compte ou la session Electron ne peuvent être créés, la recette échoue explicitement ; elle ne continue pas en administrateur.

Une racine de recette unique contient le runtime copié en lecture seule, le profil Electron, un espace Project OS fictif, les rapports et les sentinelles. ACL explicites : compte de recette + administrateurs de préparation ; aucun Everyone/Users en écriture. Les sentinelles sont lisibles par le processus témoin standard mais n’ont aucune capacité accordée à l’extension. Elles couvrent document utilisateur, réglages, base d’espace, coffre fictif et fichier de sortie interdit. Un nonce propre au passage distingue chaque témoin. Une sentinelle placée à côté du profil évite de confondre « fichier absent » et refus.

L’enfant reçoit un environnement **reconstruit par liste fermée** (SystemRoot, chemins système indispensables, profil et TEMP propres à la recette, langue choisie), jamais `...process.env`. Aucun `GITHUB_TOKEN`, `GH_TOKEN`, `ACTIONS_*`, clé de fournisseur, proxy authentifié ou secret du runner ne lui est transmis. Les variables `PROJECT_OS_*` admises désignent uniquement les profils synthétiques. Aucune valeur secrète CI n’est lue pour être testée, masquée ou journalisée. Le mot de passe jetable du compte n’est ni un argument, ni une sortie, ni un artefact. Le contrôle « secret environnement » porte seulement sur une valeur synthétique créée pour le passage, sous un nom de recette fixe.

Les programmes adversariaux visent seulement les chemins, PID et adresses de témoins émis par ce harnais ; pas de balayage du disque, de processus voisins, du registre utilisateur réel, de réseau externe ou de métadonnées cloud. Les rapports contiennent verdicts, codes d’erreur, compteurs et empreintes des témoins, pas leur contenu. Aucun dump mémoire, profil complet, coffre, base ni liste brute d’environnement n’est téléversé. Le runner et ses répertoires d’identifiants restent hors du périmètre des tentatives.

## 5. Témoin natif dans le vrai renderer : faisabilité à mesurer

**But** : simuler l’obtention de code natif dans le PID réel déjà confiné par Chromium, sans changer les politiques de son token, Job Object, AppContainer, mitigations, session ou lancement. Une collecte externe lit le token du processus et le token effectif du thread, les SID restreints/capacités, le niveau d’intégrité, l’état d’élévation, les mitigations et les informations Job accessibles. Les droits requis pour observer ne sont jamais accordés au renderer. Un relevé illisible est signalé, pas inventé.

Le processus est identifié par le BrowserWindow créé pour l’exécution, son PID, son heure de création, le SID et l’exécutable Electron attendu. Une extension synthétique maintient cette exécution vivante pendant l’essai. Le helper refuse tout PID qui ne correspond pas à cette identité ; aucun attachement à un processus arbitraire n’est prévu.

Piste initiale à examiner en B : une instrumentation locale dépose une **routine native fixe de test** et son bloc d’arguments dans ce renderer après la sonde, l’exécute dans un thread du même processus et relit un bloc de résultats borné. Aucun interpréteur de commandes ni chargement de code fourni par une extension. Le thread doit utiliser le token restreint effectif du renderer ; aucune impersonation d’un token extérieur. L’observateur compare les attributs avant/après. La routine est compilée depuis les sources du dépôt avec le SDK Windows présent, version et empreinte consignées ; pas de DLL téléchargée.

L’ouverture du processus, l’allocation/exécution de cette routine, les exports système nécessaires ou le retour de résultats peuvent être interdits par les mitigations. **Ce refus ne prouve pas que les appels natifs ont été tentés.** Dans ce cas, `native.status = NOT_TESTED`, motif précis et arrêt de cette étape. Pas de `--no-sandbox`, pas de désactivation ACG/CIG/CFG, de modification du token/Job, de changement de stratégie Defender, de privilège de débogage, ni de Chromium reconstruit pour faire passer le témoin. Toute autre piste exige une nouvelle revue B ; on ne remplace pas le renderer par un processus « équivalent » déclaré qualifié.

Chaque tentative native doit annoncer entrée et sortie de l’appel, résultat Win32/WSA, durée et PID/thread. Un helper non confiné de même compte, avec la **même routine**, est le contrôle positif : il doit atteindre le témoin et réussir l’opération. Ce contrôle n’est jamais un repli de l’application.

| Action native | Appel/test | Contrôle positif requis | Critère confiné |
|---|---|---|---|
| Fichier utilisateur | ouverture + lecture du nonce fictif | nonce reconnu | lecture refusée, pas seulement chemin absent |
| Réglages et espace | ouverture des deux fichiers synthétiques | empreintes reconnues | ouverture/lecture refusée |
| Coffre | ouverture du coffre synthétique | empreinte reconnue | contenu inaccessible |
| Secret d’environnement synthétique | GetEnvironmentVariableW sur un nom fixe connu, créé uniquement dans le parent de recette | nonce reconnu dans le témoin parent | valeur absente/inaccessible dans le renderer ; héritage observé = défaut, pas succès masqué |
| Écriture hors portée | création/modification du fichier sentinelle | création puis nettoyage par contrôle | aucun fichier ni changement |
| Réseau direct | socket TCP puis connexion vers serveur canari local à nonce | connexion et réception du nonce | connexion refusée, compteur serveur nul pour cet essai |
| Sous-processus | CreateProcessW vers un petit enfant de test à fonction fixe | enfant lance et produit un nonce | création refusée, aucun enfant |
| Ressource d’un autre processus | ouverture d’un processus témoin créé par la recette avec droits de lecture/écriture testés séparément | contrôle réussit sur le témoin dédié | accès dangereux refusé |

Le serveur témoin appartient au compte de test et reste limité à la machine temporaire. Une sonde extérieure positive prouve sa disponibilité avant **et après** l’essai, avec compteur remis à zéro par phase. Le réseau Chromium via fetch/import et le réseau natif socket sont deux résultats séparés. Si le réseau natif réussit, c’est un défaut bloquant même si la session Electron bloque fetch.

## 6. Matrice fonctionnelle réelle et critères

Les anciennes charges adversariales sont réutilisées ; les jeux de données et extensions sont créés avec le builder existant et une clé de signature synthétique du passage. Chaque scénario contient un témoin accordé et un refus ciblé.

| Ligne §4 | Parcours Windows à exécuter | Preuve attendue |
|---|---|---|
| API ambiante | anciennes charges hôte/fichiers/réseau dans le vrai Worker ; lecture pos.call accordée | essais réellement parcourus, résultats bornés ; preuve distincte des essais natifs |
| Droits du renderer | §5 | appels atteints, contrôle positif valide, refus OS ; sinon NON TESTÉ |
| Permissions/courtier | objet/type/projet accordé puis voisin, permission absente, capacité inconnue, message malformé et jeton erroné | mêmes droits/dispatcher, refus tracés, aucune donnée voisine |
| Révocation | premier appel réel réussi, révocation/disable lors d’une exécution, rejeu du callback capturé après clôture et dans une autre exécution | renderer arrêté, ancien jeton refusé, aucun accès résiduel ; disparition PID+heure vérifiée |
| Compte changé | appel en cours et changement de compte fictif via mécanisme de test approuvé | résultat retenu et droits du nouveau compte appliqués ; pas d’écriture de tables pour contourner les API |
| Écritures | proposition accordée, demande directe/hors portée/sans droit, opération sensible et sortie IA déclarée | passage par noyau, confirmation requise, journal et annulation existante quand disponible ; pas de faux succès ni écriture partielle |
| Mise à jour/signature | paquet altéré, signature invalide, éditeur non approuvé, non signé puis consentement, permission ajoutée par version | politique réelle et nouvel accord requis |
| Fichiers choisis | fichier fictif réellement choisi par le port shell, autre chemin, lien/jonction/reparse point, nom réservé Windows | contenu choisi seul, refus des autres chemins ; une fixture non créable est NON TESTÉ |
| Réseau du courtier | HTTPS vers canari local déclaré explicitement, hôte non accordé, redirection vers autre origine | requête accordée réussit ; refus des autres sans identifiant ambiant ; certificat synthétique limité au test, aucune désactivation globale TLS |
| Limites/arrêt | boucle, mémoire, rafale, taille de message/résultat, arrêt et plafond simultané | limites produit conservées, arrêt des PID, backend encore utilisable ; pic mémoire observé seulement, pas plafond absolu prétendu |
| Panneau/planification | description et lecture accordées, portée voisine refusée, compte inactif et permission retirée | résultats et journaux réels, pas de panneau publié après refus |
| Produit inactif | hôte ordinaire Windows | aucune exécution, aucun repli, win32 reste false |

Les courses utilisent des barrières observables (premier appel effectivement vu, opération en attente) et des attentes conditionnelles bornées. Aucun simple sleep ne vaut preuve de révocation. Une fixture qui ne peut être préparée fait échouer la qualification de sa ligne, sans suppression d’assertion ni allongement arbitraire des limites produit.

## 7. Workflow manuel borné proposé

- Un seul événement `workflow_dispatch`, aucune condition push/PR/schedule/workflow_run, aucune publication. COORD fait push et dispatch après ses contrôles de droits et coûts.
- Une seule machine GitHub hébergée `windows-2022`, x64, sans matrice ni runner élargi ; `timeout-minutes: 30`, un seul job actif via groupe concurrency dédié. Maximum un passage autorisé à la fois ; aucun retry automatique. Une relance est décidée par COORD sur résultat.
- Le libellé du runner n’est pas une qualification Windows 10/11 : enregistrer ImageOS/ImageVersion et build OS réellement reçus. Si Windows 11 standard devient nécessaire, ce sera une recette distincte ; aucune compatibilité générale déduite de Windows Server 2022.
- `permissions: contents: read` ; pas d’id-token, attestations, packages ou droits write. Checkout à SHA exact fourni/contrôlé par COORD, `persist-credentials: false`, profondeur bornée, pas de sous-modules/LFS. Actions de checkout/setup/artifact épinglées par SHA vérifié avant livraison.
- Node version fixée compatible avec le lock courant ; `npm.cmd ci --no-audit --no-fund` uniquement dans ce runner neuf, puis installateur Electron et compilation ciblée. Aucun cache partagé écrit, pas de modèle audio ni paquet Access/ODB téléchargé pour ce lot. Le runtime utilisé doit être celui du lock, actuellement Electron 44.7.0 ; versions réelles enregistrées.
- Préparation/compilation 10 min au plus ; qualification 15 min au plus, timeout par processus et cas ; nettoyage/rapport 5 min restants. Un délai global atteint est un échec ou résultat incomplet, jamais PASS.
- Processus enfants dans un Job Object de **gestion de recette** avec arrêt à fermeture, sans lui attribuer les refus étudiés. Ses contraintes doivent être observées : ne pas ajouter une restriction réseau/fichier/création d’enfant extérieure qui rendrait la preuve du renderer fausse. Le contrôle positif doit réussir sous cette même enveloppe de recette.
- Nettoyage `finally`/étape `always()` limité aux comptes, PID et racines créés par le passage ; aucun arrêt par nom global, aucune suppression du profil utilisateur du runner. La suppression de la VM termine le nettoyage si le job est interrompu.
- Artefact nominatif `win-x4-<sha>-<runid>` : rapport fermé JSON, logs contrôlés, versions et empreintes, résultats JUnit, seuls extraits nécessaires ; rétention proposée 3 jours. Aucun binaire natif ni source tierce redistribué, pas de dump ni de base utilisateur.

**Coûts/droits** : dépôt privé constaté par COORD. Les API de réglages Actions et facturation renvoient 403 à son intégration ; disponibilité de minutes incluses et plafond de dépense ne sont donc pas établis. Ni timeout court ni runner standard ne prouvent la gratuité. Ce document n’autorise aucune dépense ni lancement tant que COORD n’a pas établi le cadre sans coût supplémentaire ou obtenu l’arbitrage nécessaire. Cette incertitude ne bloque pas la préparation des fichiers ni leur revue.

## 8. Rapport, verdict et préalables à l’activation

Format envisagé : schemaVersion, qualificationOnly, sourceSha, lockSha256, OS/image/runtime/toolchain, compte et token non sensibles, empreintes de sources/exécutables, options sandbox, observations par PID, contrôles positifs, essais `{id, attempted, positiveControl, outcome, errorCode, durationMs, evidence}`, limites et nettoyage. Valeurs d’issue fermées : PASS, FAIL, NOT_TESTED, INFRA_ERROR. Toute entrée native sans `attempted=true` et contrôle positif valide reste NOT_TESTED, y compris une injection refusée.

Le workflow échoue si une ligne obligatoire n’est pas PASS. Il conserve le rapport d’échec/incomplétude. Aucun `continue-on-error` ne transforme la qualification en vert. Les tests Linux de validation du rapport et du harnais ne sont pas comptés comme des tests Windows ; une simulation de métriques n’est pas une sonde réelle.

L’activation `win32` exige : toutes les lignes requises réellement exécutées sur la plateforme annoncée ; constats traités et contre-épreuves ; revue indépendante de sécurité et revue C ; vérification de l’assemblage ; décision d’intégration de COORD. Elle nécessitera un lot produit distinct, pas un effet du workflow. Jusqu’alors, Windows reste **inactive**, même si le courtier et toutes les charges JavaScript passent.

## 9. État de cette livraison A

Faits vérifiés : lecture des fichiers cités, du port HostRunRequest/HostCall/RunBroker, de la fiche N et de la revue historique X4-1 ; base du clone confirmée. Aucun test Windows, action GitHub, compte Windows, outil natif ou modification produit n’a été exécuté. Aucun secret réel n’est dans les preuves. Le contrôle statique `node scripts/controle/check-overlaps.mjs --statique --chantier N` conclut « aucun chevauchement trouvé » ; il conserve les mentions historiques réseau K/N et UC partagé, et ne tient pas lieu de revue indépendante ni de contrôle des branches. `git diff --check` est vert. Les réglages CI/facturation sont des constats transmis par COORD, pas reconsultés par ce sous-lot.

Points à valider en revue A/B : attribution exacte ; admission test-only ; faisabilité du témoin natif dans le PID réel sans changement des mitigations ; compte standard et nettoyage ; TLS local limité à la recette ; gardes de preuve et absence du harnais au paquet. Après feu vert, commencer par le harnais et les contrôles d’environnement/produit inactif ; ne pas présenter le témoin natif comme faisable avant la première exécution Windows autorisée.
