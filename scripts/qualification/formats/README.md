# Recette XLSB / Excel supervisée — candidat du chantier #6

Mise à jour du 14 octobre 2026, à partir de `7919ec7` (PR #13).
**Code candidat, non intégré, Windows/Excel non exécutés dans cette livraison.**

## Chaîne prévue

1. `prepare-excel.mjs` réutilise le vrai producteur ProjectOS (`exportXlsbValues`), la fixture existante et SheetJS figé. Aucun moteur alternatif ni téléchargement.
2. `supervise-excel.ps1` lance l’observateur dans un processus PowerShell séparé, surveille son délai et conserve les handles natifs de ses processus. L’instance Excel doit être identifiée avant toute ouverture de classeur.
3. `verify-supervised-excel.mjs` exige le rapport du superviseur ET l’observation Excel, liés par empreinte, puis appelle le comparateur de contenu existant.

`verify-excel.mjs` reste le comparateur historique de contenu. Il ne remplace pas la troisième étape et son code 0 ne prouve pas une terminaison native d’Excel.

## Préparation et publication des exports

Les trois cas restent : XLSX/dates 1900, XLSX/dates 1904 et XLTX. Valeurs, formats, fusions, Unicode, chaînes vides, cellules absentes, feuilles masquées et zéros initiaux gardent leurs attentes d’origine.

Le préparateur exige un checkout propre au SHA demandé. Il refuse aussi les fichiers non suivis OU ignorés sous `src/` et `scripts/`, qui pourraient masquer un import TypeScript suivi. Les liens symboliques et sous-modules dans ces entrées sont refusés ; les variables `GIT_*` héritées ne redirigent pas ses contrôles. Ce contrôle n’authentifie pas une installation arbitraire de `node_modules` : celle-ci doit provenir de l’installation verrouillée autorisée.

Le producteur contrôle les parties binaires attendues et lit les entrées avec le lecteur ZIP existant (CRC compris). Les sorties sont préparées hors destination. La publication réserve exclusivement un nouveau répertoire ; un marqueur `INCOMPLETE.json` interdit la consommation d’un lot interrompu. Le manifeste n’est écrit qu’après réussite des trois cas et recontrôle des sources. Une destination précédente n’est ni écrasée ni supprimée.

## Supervision native candidate

Prérequis : Windows x64, PowerShell >= 7.4, bureau interactif, compte standard réel, session jetable dédiée, Excel déjà installé et droits d’utilisation adaptés. Une session ouverte ne prouve pas que l’automatisation sans assistance est autorisée. `OfficeUseAuthorized` est une confirmation d’exploitation, pas un vérificateur de licence.

L’exécutable Excel attendu est fourni explicitement avec son SHA-256, vérifié et gardé ouvert en lecture sans partage en écriture/suppression. Aucun Excel ne doit déjà tourner dans cette session. Aucun achat, modification du registre, déploiement Office, tâche planifiée ou élévation n’est effectué.

Le worker attend un premier signal AVANT de créer Excel. Le superviseur l’associe d’abord à son Job Windows. Les flux stdout/stderr sont drainés sans conserver leur contenu, avec seuil de rejet ; l’environnement transmis est limité et exclut les variables CI et `NODE_OPTIONS`.

Après création COM, l’observateur refuse une instance contenant un classeur. Il transmet le HWND, le PID et l’heure de création. Le superviseur ouvre un handle natif et recoupe ces informations, l’image exécutable, l’utilisateur, la session et le niveau d’intégrité standard. Il conserve ce handle et associe Excel au Job, puis seulement autorise l’ouverture des trois fichiers synthétiques. Une instance rejetée ne reçoit pas `Quit` de l’observateur. Pas de `GetActiveObject`, de `taskkill`, de terminaison par nom ou par PID choisi seul.

Le délai d’observation est de 120 secondes par défaut (10–300), indépendant des appels COM bloquants. Après retour, une grâce bornée vérifie la sortie d’Excel. Le nettoyage vise le Job et les handles déjà détenus, puis contrôle les processus suivis et le résultat natif de fermeture du handle. Les délais de nettoyage restent distincts du budget d’observation ; le watchdog n’est pas une garantie temps réel en cas de panne du noyau/disque.

**Limite importante :** COM peut se bloquer pendant l’activation, avant que son HWND soit disponible, et lancer un processus hors du Job du worker. Si cela arrive, le superviseur ne choisit pas un processus inconnu à tuer : `untrackedActivationPossible=true`, `cleanupSucceeded=false`, verdict en échec, et la session/VM doit être restaurée avant un nouvel essai. Ne pas transformer cette situation en réussite. Les éventuels services/brokers Office non associés au Job ne sont pas déclarés terminés par cette recette.

La réussite du nettoyage ne vise que les processus suivis de la recette. Le Job est un mécanisme de durée de vie, **pas** une isolation fichiers/réseau ni une qualification du sandbox de ProjectOS.

## Exploitation après revue et qualification native

Sur le checkout complet et propre, avec ses dépendances verrouillées :

```text
node scripts/qualification/formats/prepare-excel.mjs --out C:\qualification\cases --source-sha SHA_EXACT
```

Conserver le `manifestSha256` retourné séparément des entrées. Dans la session de recette dédiée, après validation des droits Office et de l’empreinte de l’installation :

```text
pwsh -NoProfile -File scripts/qualification/formats/supervise-excel.ps1 -PreparedDirectory C:\qualification\cases -EvidenceDirectory C:\qualification\evidence-new -NodeExecutable C:\runtime\node.exe -ExcelExecutable "C:\Program Files\Microsoft Office\root\Office16\EXCEL.EXE" -ExcelSha256 SHA_EXCEL_VERIFIE -ManifestSha256 SHA_MANIFESTE -DisposableSessionConfirmed -OfficeUseAuthorized
node scripts/qualification/formats/verify-supervised-excel.mjs --prepared C:\qualification\cases --manifest-sha SHA_MANIFESTE --observation C:\qualification\evidence-new\observation.json --supervision C:\qualification\evidence-new\supervision.json
```

Les valeurs ci-dessus sont des emplacements d’exploitation à configurer, pas des chemins vérifiés d’une VM actuellement accessible. Ne pas appeler `observe-excel.ps1` directement. Ne pas collecter le dossier `control/` comme preuve publique : seuls les rapports canoniques et leurs empreintes sont nécessaires.

Un `OBSERVATION_COMPLETE` du superviseur signifie lecture retournée + nettoyage suivi rapporté, pas contenu correct. Le vérificateur final distingue `OBSERVED_MATCH`, `MISMATCH`, `NOT_TESTED` et `SUPERVISION_FAILED`; les entrées invalides donnent le code 3. Les indicateurs `productWindowsQualified` et `authenticityAttested` restent false. Un fichier JSON fourni par un tiers n’est pas une attestation native.

## Essais disponibles

```text
node --test tests/formats-excel/contract.node.mjs tests/formats-excel/supervision.node.mjs
```

136 tests locaux réussis sous Linux/Node 22.16.0 : 80 tests existants et 56 supplémentaires, dont 7 gardes de structure textuelle. Ces dernières ne compilent pas C# et n’analysent pas PowerShell. Git, fichiers, lectures et publications de test sont réels ; observations Excel et octets de corpus de ces tests sont synthétiques et ne sont pas des XLSB fonctionnels.

`tests/formats-excel/native-lifetime.ps1` est une recette Windows candidate pour compiler le helper et éprouver la terminaison d’un Node et de son descendant dans le Job. Elle ne lance pas Excel et n’a pas été exécutée ici. La recette avec le véritable Excel doit ensuite couvrir ouverture bloquée, Quit bloqué, identité invalide, Job refusé, processus préexistant, timeout avant/après identification et absence de résidus suivis.

## Validation non acquise

Aucun export XLSB réel, Excel, Windows, PowerShell, C# compilé, UI ProjectOS, compte standard exécuté, typage complet ni non-régression produit dans cette passe. La revue de code réalisée dans cette conversation est une auto-revue, pas la revue indépendante A/B/C. #4/#5 restent ouverts ; FONC-002 reste partielle et FONC-004 ouverte. Les protections et les limites ONE/XLSB/ODB/MPP sont inchangées.

## Références primaires utilisées pour la conception

- https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects
- https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-assignprocesstojobobject
- https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowthreadprocessid
- https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-queryfullprocessimagenamew
- https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getprocesstimes
- https://learn.microsoft.com/en-us/office/vba/api/excel.application.hwnd
- https://learn.microsoft.com/en-us/previous-versions/troubleshoot/microsoft-365/microsoft-365-apps/office-suite-problems/getobject-createobject-behavior

La dernière référence décrit notamment des versions historiques d’Office ; elle n’est pas utilisée comme preuve du comportement d’un Excel actuel non essayé. Les comportements COM et les signatures sont à vérifier sur l’installation de recette.
