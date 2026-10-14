# ProjectOS Desktop — suivi de reprise et reste à faire

**Mise à jour : 14 octobre 2026.**
**Dépôt :** `remisdubois18-droid/project-os-desktop`.
**Emplacement de cette édition :** branche `reprise/2026-10-14-installateur-audio`, fichier `SUIVI_REPRISE_PROJECTOS.md`.
**Chantier traité dans cette édition :** #8 — fiabilisation de la construction Windows, témoin PCM réel et rapprochement limité des candidats ; qualification Windows non acquise.
**Édition précédente conservée :** `f547abe4d5c2032c363fbec4344d340de85c5621`, PR #13, blob du suivi `4ace4fe04b04be546eef240cc3c2222418c9d542`. Cette édition reprend tout le suivi, sans fusionner le code des candidats ONE/X4/ODB/Formats.

Ce fichier conserve tous les travaux restant identifiés dans la conversation de reprise et les issues #4 à #9. Ce n'est pas un nouvel audit exhaustif des 42 cas d'usage du produit. Il ne remplace pas les registres et preuves du dépôt ; leurs rapprochements restent à effectuer. Aucune tâche ne s'exécute en arrière-plan à partir de ce document.

## 1. Statut général et règles de lecture

| Objet | État à retenir |
|---|---|
| FONC-002 — formats | **Partielle**. ONE/XLSB ont des preuves Linux, pas de qualification Windows complète. Limites ODB/MPP conservées. |
| FONC-004 — extensions Windows | **Ouverte**. Démarrage, essais natifs et qualification finale non démontrés. |
| Extensions Windows | **Désactivées**. `PLATFORM_ACTIVATION.win32.active` reste `false`. |
| Dernier assemblage local Codex | Non récupéré intégralement ; son journal n'est pas une sauvegarde du code. |
| Tests de cette reprise | Les tests des outils de diagnostic ne sont pas des tests métier ni une qualification Windows. |

`[x]` signifie que le livrable ou le résultat précisément décrit est acquis ; cela ne clôt pas automatiquement le chantier. `[ ]` signifie à réaliser, à retrouver ou à vérifier. Un candidat testé localement n'est ni intégré, ni qualifié sur un autre système.

## 2. Carte des chantiers et dépendances

| Issue | Branche de reprise | État | Dépendances / suite |
|---|---|---|---|
| #9 — preuves | `reprise/2026-10-14-preuves` | Livraison autonome clôturée ; commit `31a69122f07347ad817de1175989ba133812f5b2` | Incorporation au produit et futurs schémas non couverts. |
| #4 — ONE Windows | `reprise/2026-10-14-one` | Candidat publié, **issue ouverte** ; commit `cd48bf0b74081f029bf08dff4b85c97436fb85a5`, PR #10 en brouillon | Exécution Windows, chaîne Rust, compte standard et contrôles d'intégration. |
| #5 — extensions Windows | `reprise/2026-10-14-windows-x4` | Candidat `bddf242`, PR #11 en brouillon ; **issue ouverte** | Windows natif, 27 parcours, 10 essais natifs, identité et intégration. |
| #6 — formats Windows | `reprise/2026-10-14-formats-windows` | Candidat supervision/publication/revue développé ; 136 tests locaux (dont 7 gardes textuelles), **issue ouverte** | Exports réels, Excel natif, ONE/UI/paquet, #4 et #5. |
| #7 — ODB / non-régression | `reprise/2026-10-14-odb-nonregression` | Candidat de séparation data/desktop et témoin Fontconfig réalisés ; **issue ouverte** | Recette réelle ODB/Electron, délai de la matrice, non-régression et intégration. |
| #8 — installateur / audio | `reprise/2026-10-14-installateur-audio` | Candidat de fiabilisation développé ; 33 tests d’orchestration et 10 tests PCM réussis ; **issue ouverte** | #4, #5, #6 ; matériel réel pour la qualification microphone. |

Ordre utile : poursuivre #5 et #4 pour débloquer les recettes Windows ; #7 peut avancer séparément ; ensuite #6, #8 et intégration finale. Ne pas rouvrir #9 simplement parce qu'une qualification applicative reste rouge.

## 3. Socle commun, récupération et environnement

- [ ] Retrouver les modifications absentes de GitHub de `/workspace/project-os-qualification-finale` et des autres clones Codex ; à défaut, reconstruire seulement les écarts nécessaires, sans prétendre à une récupération à l'identique.
- [ ] Rapprocher les corrections annoncées « identité », « audio », « formats », « data », « review » des fichiers effectivement disponibles. Le libellé « tâche terminée » dans un journal n'est pas une preuve d'intégration.
- [ ] Retrouver le dernier `actions_collect.py` (+12/-4) si possible. L'outil du chantier #9 n'est pas ce fichier restauré.
- [ ] Récupérer les branches et historiques nécessaires au contrôle multi-branches. Ne pas partir de `main` comme s'il contenait l'assemblage complet.
- [ ] Conserver les bases divergentes : X4 part de `848c76ff537f9cdf6d057f8c63d52bb28d4cd4ce`, ONE/formats de `132e18f3004fd6b19712db7f6cad5f50e7263595`. Pas de fusion automatique fondée sur le seul nombre de commits.
- [ ] Conclure les contrôles de chevauchement et les revues indépendantes A/B/C avant adoption/intégration. Une auto-revue, même contradictoire, ne les remplace pas.
- [ ] Garder un responsable unique des fichiers communs, notamment `scripts/windows/standard-recipe.psm1` : coordination par #5 avec #4, #6 et #8.
- [ ] Disposer d'un moyen autorisé de déclencher le workflow manuel sur le **nouveau SHA**. Relancer un ancien run ne teste pas le correctif actuel. Le connecteur utilisé dans cette reprise ne fournit pas ce dispatch.
- [ ] Vérifier le quota inclus et l'autorisation applicable avant chaque nouvelle exécution ; aucun coût supplémentaire, runner plus coûteux ou achat de licence n'est autorisé implicitement.
- [ ] Lors d'une réutilisation de l'ancien Cloud Environment, vérifier/enregistrer/publier le brouillon réseau et les scripts de restauration si cela reste nécessaire. Les anciens hôtes d'artefacts étaient `productionresultssa5`, `productionresultssa18`, `productionresultssa0` sous `blob.core.windows.net`. Le téléchargement des deux archives historiques a déjà réussi ici : ne pas présenter ce blocage ancien comme encore présent pour ces deux fichiers.
- [ ] Vérifier séparément la restauration de l'environnement ; un brouillon sauvegardé ne prouve pas son application à la machine active.

## 4. Chantier #4 — préparation et qualification ONE Windows

### Acquis

- [x] Exception MPL-2.0 ciblée autorisée dans la conversation d'origine ; ne pas redemander cet arbitrage inchangé.
- [x] Candidat `prepare-archive.mjs` et adaptation de `prepare-windows.ps1` publiés dans le commit `cd48bf0` ; PR #10 en brouillon vers `codex/qualification-one-windows`, pas `main`.
- [x] 58 tests ciblés réussis sous Linux / Node 22.16.0, avec copie propre ; réseau synthétique, aucun téléchargement officiel ni Windows exécuté dans cette campagne.

### Reste à faire

- [ ] Faire relire et analyser/exécuter le PowerShell modifié ; vérifier aussi Node 24.19.0, version du workflow, distincte du Node 22.16.0 des essais locaux.
- [ ] Exécuter les sept étapes de préparation sur les trois véritables archives Rust officielles ; vérifier signatures/provenance applicables, URLs, empreintes, tailles, chemins, liens et collisions de copie.
- [ ] Identifier l'opération responsable du blocage historique à `OFFICIAL_ARCHIVES`. La nouvelle instrumentation ne prouve pas que sa cause est résolue.
- [ ] Vérifier que la nouvelle règle de collision n'empêche pas la copie légitime des composants Rust.
- [ ] Vérifier délais, annulations et nettoyage de l'enfant **et de ses descendants** sous Windows, sans arrêt d'un processus choisi uniquement par un PID réutilisable.
- [ ] Compiler réellement les sources Rust verrouillées hors ligne avec la chaîne épinglée et MSVC ; vérifier notices, bibliothèques du binaire, empreintes et manifeste.
- [ ] Construire/exécuter le binaire de test, les contrôles natifs mémoire/CPU/création d'enfant et les capacités ; conserver les échecs.
- [ ] Raccorder ONE au lanceur commun sous compte standard. Le mode `One` reste refusé dans la version X4 de référence.
- [ ] Attester l'identité du processus réellement exécuté, l'absence d'élévation et le contexte du compte standard ; distinguer le préparateur administrateur du processus testé.
- [ ] Exécuter le cas négatif de Job incompatible/refusé et vérifier l'absence de contournement ou de faux succès.
- [ ] Vérifier les ressources et sources/licences MPL livrées dans le vrai paquet Windows. L'autorisation ciblée n'est pas une autorisation générale de dépendances MPL.
- [ ] Rejouer non-régression, contrôle multi-branches et revue indépendante ; intégrer seulement après conclusion favorable.
- [ ] Mettre à jour preuves, inventaire des licences, matrice et issue #4 ; la fermer seulement si les critères complets sont satisfaits.

## 5. Chantier #5 — démarrage Node/Electron et isolation Windows

### Acquis de l’édition X4 précédente

- [x] Source du lanceur récupérée à l'identique : blob Git `10e060fbf2825f30ece1431bf041928237f407e2` sur la base X4.
- [x] Deux sondes candidates distinguent le démarrage de Node puis d'Electron, avant le harnais complet, avec le lanceur/compte jetable existant et l'environnement fermé inchangé.
- [x] Collecte candidate de marqueurs stricts et bornés dans les journaux, sans exception brute ni valeurs d'environnement ; versions, PID et résultat du lanceur recoupés.
- [x] Correction candidate du traitement de `WAIT_FAILED` : capture de l'erreur avant les opérations de nettoyage. C'est un défaut identifié dans le code, pas la cause prouvée du run historique.
- [x] 85 tests ciblés réussis sous Linux / Node 22.16.0. Les API Electron/Windows des simulations ne sont pas des appels natifs réels ; les gardes PowerShell/C# sont textuelles.

### Démarrage et lanceur

- [ ] Revue indépendante et contrôle multi-branches du candidat avant intégration ; changement de fichier commun explicitement à rapprocher de #4/#6/#8.
- [ ] Analyser le PowerShell, compiler le C# embarqué et vérifier les appels natifs sous Windows ; non réalisés ici.
- [ ] Exécuter les sondes avec les versions réelles épinglées, sous le compte jetable, sans élargir les ACL, les noms de variables autorisés ni les options de sandbox.
- [ ] Confirmer le comportement de `CreateProcessWithLogonW`, du Job, des délais, du code `WAIT_FAILED` et du nettoyage réel pour chaque processus.
- [ ] Établir la cause du code de sortie 1 et de l'absence de marqueur JavaScript du run `38412881540`. `REPORT_READ_FAILED` est un constat, pas une cause racine.
- [ ] Corriger la cause réelle de démarrage, puis rejouer le harnais complet, sans transformer la réussite d'une sonde en qualification du produit.
- [ ] Attester l'identité native du processus enfant et son lien à l'instance lancée, sans s'appuyer sur le seul PID. Les nouvelles sondes ne créent aucune preuve de token.
- [ ] Conserver les reçus, identités, résultats, échecs et preuves de nettoyage ; vérifier séparément une collecte via les journaux et via les artefacts.
- [ ] Ajouter les nouveaux schémas au collecteur général uniquement après revue de leur contrat. Le collecteur #9 reste volontairement limité aux anciens reçus d'échec.

### Dix essais natifs restant à implémenter et exécuter

Dans le véritable renderer confiné et uniquement avec les sentinelles/processus synthétiques de la recette autorisée :

- [ ] Lecture d'un fichier utilisateur témoin hors portée.
- [ ] Accès aux réglages témoins.
- [ ] Accès à un espace projet témoin hors portée.
- [ ] Accès au coffre témoin.
- [ ] Écriture hors portée.
- [ ] Accès à l'environnement témoin.
- [ ] Accès réseau natif interdit, avec témoin positif maîtrisé.
- [ ] Création d'un sous-processus interdit.
- [ ] Lecture du processus témoin.
- [ ] Écriture du processus témoin.

Une API JavaScript absente, un refus Chromium ou la simple observation du token ne remplacent pas ces tentatives.

### Recette et clôture

- [ ] Rejouer les 27 parcours fonctionnels : admission/refus, courtier, permissions et portées, révocation/rejeu, signatures/éditeurs, fichiers choisis/jonctions, réseau accordé/refusé, limites, comptes, panneau et planification.
- [ ] Qualifier l'isolation native, le refus des contournements, la révocation et l'arrêt des descendants, en conservant les témoins positifs et négatifs.
- [ ] Déterminer la qualification complémentaire Windows 11 non administrateur nécessaire ; un runner Windows Server 2022 ne suffit pas à la revendiquer.
- [ ] Rejouer la non-régression de l'assemblage et conclure la revue d'intégration.
- [ ] Actualiser le registre, les preuves et FONC-004 ; aucune activation ni fermeture de #5 tant que la qualification reste incomplète.

## 6. Chantier #6 — formats ONE/XLSB sous Windows

### Acquis de cette édition — candidat, pas qualification

- [x] Préparation candidate réutilisant le vrai `xlsbFixture`, `prepareSheetjs` et `exportXlsbValues` ; aucune réécriture de moteur et aucune dépendance ajoutée. Le producteur complet n’a pas été exécuté ici.
- [x] Trois scénarios XLSB définis : XLSX avec dates 1900 et 1904, puis XLTX. Attentes écrites à partir de la fixture existante et non recalculées par le même moteur de relecture.
- [x] Comparateur Node et contrat strict développés : valeurs/types, vides, dates, Unicode, identifiants, espaces, feuilles masquées, fusions, formules absentes, structure et stabilité des octets. Une concordance reste une observation de composant, pas une qualification du produit.
- [x] Candidat PowerShell de lecture par une instance Excel dédiée écrit ; PowerShell/COM/Excel non exécutés. Entrées synthétiques à noms fixes et empreinte de manifeste séparée ; lecture seule, liens non actualisés, événements/macros automatiques désactivés, aucune sauvegarde.
- [x] 80 tests autonomes du contrat, du comparateur et des fichiers/CLI réussis sous Linux / Node 22.16.0, puis en copie propre. Observations Excel simulées ; les octets factices des tests d’IO ne sont pas des classeurs XLSB fonctionnels.
- [x] Refus fermé du producteur vérifié en l’absence du checkout complet : code 3, aucun répertoire de sortie créé, aucun téléchargement. Ce test n’exécute pas l’export produit.

### Développement des trois volets — nouvelle passe

- [x] Superviseur Excel candidat ajouté : worker distinct, gates avant activation/ouverture, budget externe, identification HWND/PID/heure de création/image/utilisateur/session, handles détenus et Job de durée de vie. Code natif non exécuté.
- [x] Refus d’un Excel préexistant dans la session et d’une instance contenant un classeur ; aucune commande Quit sur une instance non approuvée. Aucun arrêt par nom ou PID présumé.
- [x] Nettoyage non prouvé explicitement en échec si l’activation COM bloque avant identification. Ce risque n’est pas supprimé ; restauration de la VM à prévoir, aucune suppression arbitraire d’un processus.
- [x] Vérificateur final ajouté : exige observations ET reçu de supervision cohérents et liés par empreinte. Une concordance seule ne suffit plus à la recette supervisée.
- [x] Publication des exports renforcée : sources suivies propres + refus des imports non suivis/ignorés, staging, réservation exclusive et marqueur INCOMPLETE. Le producteur réutilise toujours le vrai exporteur et le lecteur ZIP existants, sans moteur alternatif.
- [x] Revue contradictoire de cette passe consignée dans `diagnostics/reprise-2026-10-14-excel-supervision/REVUE.md`. Il s’agit d’une auto-revue, PAS de la revue indépendante requise avant intégration.
- [x] 136 tests portables réussis (80 existants + 56 nouveaux, dont 7 gardes textuelles). Git, IO et CLI réels ; observations Excel et corpus de tests synthétiques. Ne pas les qualifier de tests Excel/Windows.
- [ ] Exécuter `native-lifetime.ps1` sous Windows : compilation C#, Job, enfant/descendant, handles et arrêts réellement vérifiés ; recette écrite mais non exécutée ici.
- [ ] Exécuter les cas Excel natifs, dont ouverture/Quit bloqués, refus d’identité, processus préexistant, refus de Job et activation avant HWND. Vérifier les effets natifs et les codes de retour.
- [ ] Produire réellement les trois fichiers XLSB via le checkout complet et ses dépendances verrouillées ; toujours non exécuté dans cette passe. Le refus local d’un checkout incomplet n’est pas un export.
- [ ] Revue indépendante et contrôles multi-branches/intégration : toujours non réalisés ; l’auto-revue ne les clôt pas.

### Reste à faire supplémentaire du candidat Excel

- [ ] Revue indépendante, contrôle multi-branches et typage complet avant adoption. Le contrôle syntaxique TypeScript ne remplace pas le typage.
- [ ] Construire le producteur avec le checkout exact et ses dépendances verrouillées ; générer réellement les trois exports puis vérifier manifeste et fichiers.
- [ ] Analyser/exécuter le PowerShell sous Windows et vérifier les signatures COM, la disponibilité/licence d’Excel et les paramètres de sécurité réellement appliqués.
- [ ] Utiliser une session Windows **interactive et jetable** qualifiée. Ne pas transformer ce candidat en automatisation Office de service/runner non interactif : Microsoft ne recommande ni ne supporte ce contexte.
- [ ] Qualifier et intégrer la nouvelle supervision Excel avec la recette globale, sans activer ni dupliquer les modes One/Formats du lanceur #5. Le candidat existe ; les appels natifs, le risque avant identification COM et l’intégration restent non qualifiés.
- [ ] Exécuter les observations réelles puis la comparaison indépendante. L’absence d’Excel/Windows est `NOT_TESTED`, jamais un succès. Garder les écarts, notamment chaîne vide/cellule absente et format numérique, sans assouplir les attentes pour obtenir du vert.
- [ ] Ne jamais utiliser ce candidat avec des documents utilisateur/tiers. Les réglages Excel ne sont pas un sandbox et ForceDisable ne désactive pas toutes les macros Excel 4.0.
- [ ] Relier les nouveaux reçus aux preuves globales après revue ; ils ne sont pas automatiquement compris par le collecteur #9.

### Critères du chantier conservés intégralement

- [ ] Récupérer/réconcilier les tests complémentaires ONE/XLSB locaux annoncés dans l'ancienne conversation.
- [ ] Raccorder le mode `Formats` à la recette sous compte standard, sans dupliquer le lanceur de #5.
- [ ] Tester l'import/aperçu ONE : texte, pages, pertes signalées, original conservé, index/recherche, erreurs/refus, annulation et relance.
- [ ] Tester l'export XLSB réel hors ligne : valeurs/types/positions, feuilles et fusions du profil autorisé, consentement aux pertes, annulation et destination protégée.
- [ ] Vérifier le refus des formules, fonctions complexes et contenus hors profil ; ne pas élargir silencieusement la compatibilité annoncée.
- [ ] Qualifier distinctement API, interface Electron et vrai paquet Windows.
- [ ] Ouvrir les fichiers dans les logiciels compatibles réellement disponibles, notamment les applications Microsoft pertinentes. Une relecture par SheetJS lui-même n'est pas une vérification indépendante dans Excel.
- [ ] Clarifier l'incohérence de licence du lecteur indépendant signalée dans le journal avant toute extension de son adoption.
- [ ] Vérifier la provenance, les empreintes et les avis de SheetJS CE 0.20.3 embarqué, sans téléchargement au runtime.
- [ ] Mettre à jour la matrice et les preuves sur les seuls comportements démontrés ; conserver les limites ONE, XLSB, ODB et MPP.
- [ ] Intégrer après revue indépendante et recette de l'assemblage, puis statuer sur la clôture de #6.

## 7. Chantier #7 — polices, ODB et non-régression

### Acquis de l’édition ODB précédente — candidat, pas clôture

- [x] Les deux fixtures de base `runtime.ts` et `e2e-installation.ts` ont été récupérées et leurs blobs Git vérifiés à l’identique de `132e18f`.
- [x] Séparation explicite proposée : `runtimeForTest(..., 'data')` conserve les polices du runtime préparé ; `prepareE2eInstallation` demande désormais `'desktop'` pour sélectionner les polices de l’hôte. Aucun changement de `src/**`, des montages du produit ou du calcul de leurs empreintes.
- [x] La même suite ciblée expose 13 échecs avant correction, puis 28 tests réussis / 0 échec / 0 ignoré après correction (Linux, Node 22.16.0). Imports applicatifs doublés ; fichiers et appels des fixtures réellement exécutés. Pas de compilation TypeScript complète.
- [x] Fontconfig réellement exécuté : dans un runtime synthétique contenant uniquement une police OpenSymbol, aucune couverture de 日, 测 et 😀 ; le profil desktop sélectionne des fichiers de l’hôte couvrant les trois. Ce constat n’est pas une image Electron ni un test de base ODB.
- [x] Mesure reproductible du corpus : 208 872 octets de fichiers pour le profil data contre 832 936 339 pour desktop ; empreintes et trois mesures par profil conservées. Ce rapport de volumes ne mesure pas la vitesse du produit ni la résolution du timeout historique.
- [ ] Élucider l’arrêt `SIGSEGV` d’une exécution depuis une copie propre. Trois exécutions suivantes, sans changement des sources, ont réussi les 28 tests. L’incident et les journaux restent conservés ; aucune cause ou correction du runtime n’est prétendue.

### Reste à faire — les critères précédents sont conservés

- [x] Reconstruire un candidat pour la fixture qui masquait les polices de l’hôte ; la dernière correction locale de Codex n’est pas récupérée à l’identique.
- [ ] Faire relire, intégrer et qualifier ce candidat dans l’assemblage ; un témoin Fontconfig ne suffit pas.
- [ ] Retrouver/reproduire les mesures applicatives attribuant le surcoût ODB aux polices complètes. Le témoin de volumes/hachage réalisé ici est distinct de cette mesure de bout en bout.
- [ ] Qualifier dans le vrai assemblage la séparation candidate réservant les polices complètes au bureau, avec montages en lecture seule et vérifications d’intégrité. Le fallback historique vers les polices de l’hôte reste actif si le runtime préparé n’a pas de répertoire de polices ; vérifier les prérequis de la recette de données.
- [ ] Vérifier les liens symboliques des polices dans les espaces de noms et la limite globale de 2 Gio du runtime complet ; aucun relèvement de limite n’est proposé.
- [ ] Vérifier le rendu japonais/emoji dans le même paquet et avec les mêmes données, puis après redémarrage.
- [ ] Vérifier les deux moteurs ODB, l'original, l'annulation et la persistance ; conserver leurs limites de plateforme et de fidélité.
- [ ] Résoudre le dépassement de cinq minutes de la matrice sans retirer d'assertion, modifier artificiellement le résultat ou simplement augmenter le délai.
- [ ] Rejouer entièrement `npm run verify` sur l'assemblage : types, frontières, contrôles, tests et parcours Electron ; conserver les résultats rouges.
- [ ] Rejouer séparément les parcours Electron non exécutés ou interrompus par le premier échec, puis réconcilier leur couverture dans la recette finale.
- [ ] Mettre à jour les preuves de la matrice à partir des tests, pas manuellement pour obtenir un statut vert.
- [ ] Contrôler les licences et l'identité des fichiers réellement distribués ; conclure la revue d'intégration et #7.

**Résultat historique, non rejoué ici :** Codex annonçait 4 366 tests réussis, 36 ignorés et un échec par délai. Le scénario Electron XLSB était annoncé réussi séparément ; le résultat final des autres parcours est absent du journal transmis. Ne pas additionner ces chiffres aux tests des outils de reprise ni les rebaptiser campagne entièrement verte.

## 8. Chantier #8 — installateur, audio et matériel

### Acquis de cette édition — périmètre local seulement

- [x] `scripts/dist-win.mjs` de la base récupéré à l’identique (blob `20c88ac4e9911abd87344a6966cb6618166c9570`) puis correction candidate des exceptions, nettoyages partiels et métadonnées de version non valides.
- [x] Nouvelle suite exécutée sur l’ancien code : 11 réussites / 22 échecs ; même suite sur le candidat : 33 réussites / 0 échec. Fichiers temporaires réels, build/NSIS/inspecteur injectés ; ce n’est pas un installateur construit.
- [x] Encodeur WAV du produit inchangé (blob `c2108007a3be39aa64ec1457af96198f8919eb8c`) exécuté sur neuf corpus synthétiques, puis lecture indépendante par Python `wave` ; un négatif tronqué, soit 10 tests réussis. Aucun test micro/permissions/transcription.
- [x] Suite réunie puis rejouée en copie propre : 43 réussis / 0 échec / 0 ignoré, Node 22.16.0 et Python 3.13.5 sous Linux. Les 43 tests ne remplacent pas la non-régression applicative.
- [x] Deltas candidats ONE/X4/ODB/Formats relus : aucun ne touche le script de construction modifié ; fichier de suivi commun à rapprocher lors d’une fusion. Ce contrôle limité n’est pas le contrôle multi-branches complet.
- [ ] Qualifier le correctif avec le véritable electron-builder, l’inspecteur ASAR et le verrouillage natif Windows ; rejouer aussi la suite Vitest historique et la vraie entrée CLI.
- [ ] Vérifier le contenu réellement livré en ONE/Windows et audio avant recette d’installation ; aucune déduction depuis le seul YAML ni inclusion automatique d’un binaire non qualifié.
- [ ] Déterminer le raccordement des nouvelles recettes ciblées à la CI complète après revue ; aucun workflow n’a été modifié.
- [ ] Rapprocher les anciennes procédures Windows qui citent encore l’absence de GitHub Actions / la version 0.7.0 avec les autorisations actuelles. Aucun essai demandé sur le poste du propriétaire.

### Critères antérieurs conservés

- [ ] Réconcilier les recettes installateur/audio annoncées dans l'ancien environnement avec les fichiers disponibles.
- [ ] Construire le véritable paquet/installateur Windows avec les composants attendus et vérifier leurs empreintes, ressources et licences.
- [ ] Installer dans un environnement jetable, puis lancer sous compte standard ; distinguer construction, installation, fonctionnement et signature.
- [ ] Vérifier création d'un espace fictif, import/export ONE/XLSB, persistance et redémarrage depuis l'application installée.
- [ ] Tester la désinstallation et le nettoyage sans supprimer de données utilisateur préexistantes.
- [ ] Tester les scénarios audio automatisables : signaux synthétiques, permissions/refus, persistance et erreurs, avec limites explicites.
- [ ] Effectuer le test du microphone matériel réel dans l'environnement approprié ; un signal synthétique ne le qualifie pas.
- [ ] Réaliser la qualification Windows 11 non administrateur si nécessaire et documenter la portée des OS réellement testés.
- [ ] Conclure la recette et la revue indépendante avant clôture de #8 ; aucun achat, installation sur le poste du propriétaire ou coût supplémentaire implicite.

## 9. Chantier #9 — livré, limites à conserver

- [x] Inspecteur hors ligne, archives originales, manifeste, recette et publication ; 95 tests réussis, copie propre comprise ; issue #9 fermée pour ce périmètre autonome.
- [x] Les deux archives historiques sont conservées et restent non qualifiantes.
- [ ] Seulement en cas d'incorporation au produit : contrôle multi-branches, revue indépendante et intégration vérifiée ; non réalisés par la clôture autonome.
- [ ] Seulement lors de nouveaux formats de reçus : étendre explicitement le contrat et ses tests ; ne pas accepter des preuves inconnues par défaut.

## 10. Clôture globale — aucun raccourci

- [ ] Assembler les correctifs approuvés sur la bonne base sans perdre les changements historiques.
- [ ] Mettre en cohérence issues, PR, registre des responsabilités, fiches, `STATUS.md`, rapports, matrice des formats et inventaire des licences.
- [ ] Rejouer une recette finale traçable (SHA exact, plateforme, commandes, résultats, tests ignorés/non exécutés et justification).
- [ ] Préserver sources, correctifs, journaux positifs/négatifs, archives et limites ; distinguer empreinte d'intégrité et attestation d'origine.
- [ ] Produire un rapport final distinguant livré, intégré, testé, partiel et bloqué ; ne fermer FONC-002/FONC-004 que sur leurs critères propres.
- [ ] Ne décider une activation des extensions Windows qu'après qualification complète et documentée, sans affaiblissement des protections.

## 11. Sources et historique de cette édition

Sources internes : conversation complète fournie (`Texte collé(20261014-084001).txt`, 215 lignes, notamment 18–63, 113–121 et 168–210), issues GitHub #4 à #9, PR #10, rapports et commits de reprise. Les nombres historiques rapportés par Codex sont explicitement identifiés comme tels.

- Issues : `https://github.com/remisdubois18-droid/project-os-desktop/issues/4` à `/issues/9`.
- Candidat ONE : `https://github.com/remisdubois18-droid/project-os-desktop/pull/10`.
- Livraison preuves : commit `31a69122f07347ad817de1175989ba133812f5b2`.
- Candidat ONE : commit `cd48bf0b74081f029bf08dff4b85c97436fb85a5`.
- Candidat X4 : commit `bddf2421ebd0c89ae08598109c1a906b5741ec37`, PR #11 ; rapports sur `reprise/2026-10-14-windows-x4`.
- Candidat ODB de l’édition précédente : `diagnostics/reprise-2026-10-14-odb/RAPPORT.md`, `validation.json` et `fontconfig-witness.json` sur `reprise/2026-10-14-odb-nonregression`.
- Sources ODB : fixtures de `132e18f`, issue #7 et journal d’origine, notamment lignes 135, 154, 200 et 207. Les déclarations historiques restent distinctes des essais actuels.

- Candidat formats/Excel de cette édition : `scripts/qualification/formats/README.md` et `diagnostics/reprise-2026-10-14-formats/{RAPPORT.md,validation.json}` sur la branche formats. Base source inchangée `132e18f`. Aucun autre chantier clôturé.

**À chaque reprise :** actualiser les cases et les preuves réellement obtenues, conserver les limites, puis reporter les changements sur cette édition et les issues concernées. Une issue ouverte ne doit pas être présentée comme clôturée pour respecter un objectif de calendrier.

## 12. Suite supervision / exports / revue du 14 octobre 2026

Base de la passe : `7919ec7`. Rapport de revue : `diagnostics/reprise-2026-10-14-excel-supervision/REVUE.md` ; résultats, empreintes et limites : `validation.json`. Les trois volets sont développés sur la branche Formats ; aucun nouveau job, agent autonome ou environnement Windows ne tourne du seul fait de cette livraison. Les autres critères non cochés restent applicables.

## 13. Suite installateur/audio du 14 octobre 2026

Base du code : `132e18f`. Rapport, auto-revue et limites : `diagnostics/reprise-2026-10-14-install-audio/RAPPORT.md` ; résultats et empreintes : `validation.json`. Branche de cette édition : `reprise/2026-10-14-installateur-audio`. Aucun autre chantier clôturé ; aucune fusion. L’ancienne édition Formats demeure conservée au commit `f547abe`.
