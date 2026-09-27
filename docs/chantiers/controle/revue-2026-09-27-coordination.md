# Revue indépendante des tranches de la coordination — 2026-09-27

Revue en lecture seule, par un agent distinct de la coordination, des commits `d451ddf` (EC-25 : ouverture qui met
l'espace à jour, progression et annulation), `8a73345` (suites de la revue de la relance 5 de I), `61bf439` (CH-29,
C-I-10 : règle commune de chemin d'archive, copies retirées) et `816bbcc` (EC-13 : tableau de bord composé par la
méthode), sur une copie jetable à `816bbcc`. Vérifications de la revue : lecture complète des quatre diffs et des
fichiers touchés ; vitest ciblé (8 fichiers, 99 tests) ; `npm run typecheck` et `lint:boundaries` ; une mutation ; essais
jetables B1 à B6, C1 à C3, D1, E1 (conservés hors dépôt, dans le dossier de travail de la session). Non vérifié par la
revue : comportement sous Electron (arrêt réel, course au démarrage, délai d'apparition de la fenêtre), liste officielle
des noms réservés de Windows (documentation inaccessible depuis l'environnement).

**Verdict : aucun défaut bloquant ; un défaut à corriger en priorité (NOUVEAU-C-1), introduit par CH-29.** Pour EC-25,
le point essentiel tient : aucun espace à moitié migré n'est possible (dernier contrôle d'annulation avant les
migrations, synchrones). `8a73345` : rien à signaler.

| Constat | Gravité | Objet | Décision et traitement de la coordination |
|---|---|---|---|
| NOUVEAU-C-1 | à corriger (prioritaire) | Les noms réservés de Windows (`nul.txt`, `aux/`…) étaient refusés partout, à la création **et à la restauration** : une sauvegarde antérieure n'était plus ni inspectable ni restaurable ; l'import gardait le nom d'origine (`aux.csv`) et l'application refusait ensuite sa propre sauvegarde ; avec EC-25, un tel espace ne s'ouvrait plus après une mise à jour | **Corrigé.** Le nom réservé n'est plus une règle de sécurité du chemin (`isSafeArchivePath`) mais une question d'écriture possible : `unwritableEntries(chemins, système)` le refuse seulement à la restauration sous Windows, avant toute écriture, avec un message qui nomme les fichiers et indique la marche à suivre ; création, inspection et restauration ailleurs acceptées. Les fichiers écrits par le logiciel portent un nom portable (`portableFileName`, `avoidReservedName` : `aux.csv` → `aux_.csv`) : import, documents, pièces des réunions, extensions (règle unique au lieu de trois copies de `safeFileName`). Extensions : un nom réservé dans une archive n'est plus refusé (l'archive n'est jamais extraite sous ses noms, chaque contribution est lue sous un nom portable). Rupture de `61bf439` consignée et annulée dans `CONTRACTS.md` |
| NOUVEAU-C-2 | mineur | Modèle nommé « Aux », « Con »… : `extensions.create` échouait avec un message trompeur | **Corrigé** : nom de fichier portable (`templates/aux_.docx`) ; test |
| NOUVEAU-C-3 | information (hypothèse) | Liste partielle : `COM0`, `LPT0`, chiffres en exposant, `CONIN$`, `CONOUT$`, `nul .txt` acceptés | **Aligné** sur la liste de la page Microsoft « Naming Files, Paths, and Namespaces » telle que connue (source non consultable ici : hypothèse à confirmer sur un poste Windows, recette) ; espaces finaux du nom ignorés ; tests |
| NOUVEAU-C-4 | mineur | `app.startup.reopenError` jamais remis à zéro : le bandeau « Le dernier espace utilisé n'a pas pu être rouvert » (et la reprise du verrou) réapparaissait après l'échec ou l'annulation d'une ouverture ultérieure | **Corrigé** : toute autre ouverture ou création oublie l'échec de la réouverture du démarrage ; test |
| NOUVEAU-C-5 | mineur | Réouverture lancée avant la création de la fenêtre : son premier pas synchrone (contrôle, instantané de la base, inventaire) retardait l'affichage | **Corrigé** : réouverture annoncée avant la fenêtre (`prepareReopen`, `app.startup.reopening`), lancée une fois la fenêtre affichée ; l'écran de chargement attend sa fin, toujours signalée (`workspace.opening` à `null`) ; test d'intégration. Délai d'affichage non mesuré (Electron) |
| NOUVEAU-C-6 | mineur | À l'arrêt de l'application, l'annulation n'était pas attendue : verrou et base libérés seulement si un tour de boucle suivait | **Corrigé** : `will-quit` attend `shutdown()` (annulation puis fin de l'ouverture, espace fermé) avant de quitter ; test d'intégration (crochet qui ignore l'annulation : l'arrêt attend, verrou libéré ensuite). Comportement réel sous Electron non vérifié |
| NOUVEAU-C-7 | information (course) | Espace rouvert entre les deux appels initiaux de l'écran : l'accueil restait affiché | **Corrigé** : un événement d'espace reçu avant la réponse initiale la rend périmée (même garde que pour l'ouverture). Non provoqué par un test (course) |
| NOUVEAU-C-8 | information | (a) branche `disposed` inatteignable ; (b) `workspace.close` accepté puis ignoré pendant une ouverture ; (c) annulation pendant un crochet suivant celui de la sauvegarde : sauvegarde de sécurité complète laissée | (a) **retirée** ; (b) **refusée** (`CONFLICT`, test) ; (c) **contrat précisé** (`beforeMigrate` : ce qu'un crochet terminé a produit reste en place et doit être sans effet si les migrations n'ont pas lieu) ; aucun module actuel concerné |
| NOUVEAU-C-9 | mineur | Projet avec documents mais méthode sans type « document » : l'encart « Documents à examiner » du défaut disparaissait à la composition | **Corrigé** : encart possible pour toute méthode (`anyMethod`), affiché selon le projet comme le défaut ; « Composer » le garde ; test |
| NOUVEAU-C-10 | mineur | Cocher « À faire » et « En cours » excluait les types sans workflow, que le défaut inclut ; constante inutilisée et contradictoire | **Corrigé** : un élément sans catégorie d'état compte comme ouvert, retenu dès qu'un état ouvert l'est ; constante remplacée par `OPEN_STATE_CATEGORIES` (utilisée) ; indication dans l'éditeur ; test |
| NOUVEAU-C-11 | mineur (texte) | Message avec la clé brute de l'usage (« risk ») | **Corrigé** : libellé de l'usage (`TRAIT_LABELS`) |
| NOUVEAU-C-12 | mineur | Retrait d'un type : la vue vidée était retirée, pas l'encart qui la citait | **Corrigé** : `withoutViewCards` retire les encarts d'une vue disparue (retrait d'un type ou d'une vue) ; plus aucun encart : tableau de bord par défaut ; test |
| NOUVEAU-C-13 | mineur | Nombre d'éléments listés : saisie vide ou hors limites ramenée en silence à 6 ; clés de liste par index | **Corrigé** : saisie invalide signalée (la valeur retenue reste affichée), clés stables qui suivent l'encart |

Incident de la revue (consigné) : un lien `node_modules/node_modules` créé par erreur dans le dépôt principal, supprimé
aussitôt par l'agent ; aucun fichier suivi modifié, rien de commité.

## Seconde revue : `a04a9e8` (suites ci-dessus) et `5afea6d` (EC-30, classeur XLSX des connecteurs)

Revue en lecture seule par un agent distinct, sur une copie jetable à `5afea6d` : lecture complète des deux diffs ;
vitest ciblé (10 fichiers, 163 tests) ; `typecheck` et `lint:boundaries` ; essais jetables P1 à P14, R1 à R4
(unitaires) et I1 à I17b (intégration par l'API réelle) ; 17 mutations (11 détectées). Non vérifié : ouverture des
classeurs produits dans Excel (LibreOffice indisponible dans l'environnement), comportement sous Electron et Windows.

**Verdict : aucun défaut bloquant ; des défauts à corriger.** Faits vérifiés sans défaut par la revue : autres parties
du classeur identiques octet pour octet, empreinte, copie de la version précédente, lignes et cellules sans référence,
préfixe d'espace de noms, feuille dans un sous-dossier, formule partagée bloquée, textes partagés intacts, classeur
1904, archive en double, taille déclarée énorme et bombe de décompression refusées, fichier modifié entre analyse et
application refusé ; `unwritableEntries` conforme.

| Constat | Gravité | Objet | Traitement de la coordination |
|---|---|---|---|
| NOUVEAU-D-1 | à corriger | Cellules couvertes par une formule matricielle, le débordement d'une formule dynamique ou une table de données (sans élément `f`) écrasées sans blocage | **Corrigé** : plages `ref` des formules `t="array"` et `t="dataTable"` traitées comme calculées (cellule existante ou absente de la plage) ; test |
| NOUVEAU-D-2 | à corriger | Connexion `.xlsx` sans feuille acceptée par l'API : un changement d'ordre des onglets faisait synchroniser une autre feuille | **Corrigé** : feuille résolue et enregistrée par le serveur à la création et à la modification (première feuille du classeur existant, sinon « Feuille1 ») ; sans feuille, l'analyse la demande ; test |
| NOUVEAU-D-3 | mineur | Ligne retirée vidée entièrement sans annonce ; formule dans une colonne non synchronisée de cette ligne : blocage avec un conseil faux, lignes masquées | **Corrigé** : vidage entier annoncé avant confirmation ; ligne qui contient une formule non vidée, message propre (garder la ligne ou la retirer dans le tableur) ; en cas de blocage dû au classeur, les lignes restent affichées et les décisions modifiables ; test |
| NOUVEAU-D-4 | mineur | Feuille sans en-tête : lignes existantes vidées sans annonce | **Corrigé** : seules les lignes retirées sur choix explicite sont vidées |
| NOUVEAU-D-5 | mineur | Échappement `_xHHHH_` asymétrique (différence à chaque analyse), `_x` littéral non protégé, U+FFFE et U+FFFF bruts | **Corrigé** : `encodeXstring` à l'écriture, `decodeXstring` à la lecture (textes partagés, en ligne et résultats texte de formule, import compris : même lecture que le tableur) ; test d'aller-retour |
| NOUVEAU-D-6 | mineur | Feuille dont le nom commence par une espace impossible à choisir | **Corrigé** : nom lu tel quel (jamais vide) ; test |
| NOUVEAU-D-7 | mineur | Ligne de titre au-dessus de l'en-tête : colonnes annoncées ajoutées et écrites dans la ligne de titre | **Corrigé** : en-tête reconnu comme la première des 20 premières lignes non vides qui porte une colonne attendue, si la première ligne n'en porte aucune ; lignes au-dessus laissées telles quelles (CSV comme XLSX, inspection comprise) ; test |
| NOUVEAU-D-8 | information | Valeurs enregistrées des formules dépendantes périmées | **Choix réversible de la coordination** : classeur qui contient des formules marqué pour être recalculé à l'ouverture (`calcPr fullCalcOnLoad="1"`, seul changement de `workbook.xml`) dès qu'une cellule change ; sans formule, `workbook.xml` inchangé ; tests |
| NOUVEAU-D-9 | mineur (tests) | Six mutations survivantes | Tests ajoutés : partie en double, taille décompressée déclarée excessive, style de la ligne modèle transmis, garde de « rien à synchroniser », retrait de `cm` ; refus des formules à l'application : garde défensive, inatteignable après l'analyse (empreinte), consignée |
| NOUVEAU-D-10 | information | Copie du classeur dans le dossier temporaire du système | **Corrigé** : lecture et écriture ZIP en mémoire (`ZipReader.fromBytes`, `ZipWriter.inMemory`) ; test |
| NOUVEAU-D-11 | information (limites) | Cellule fusionnée hors ancre ; trou après une ligne vidée dans la même synchronisation ; `<v></v>` compté rempli ; colonne des références trop à droite ; `t="d"` ; entrée de dossier réécrite comme fichier | `<v></v>` : ne remplit plus une ligne ; cellules vides de fin de ligne ignorées pour la largeur ; `t="d"` lu comme une date ; entrée de dossier gardée comme dossier ; cellule fusionnée hors ancre et trou après une ligne vidée : limites consignées (EC-30) |
| NOUVEAU-D-12 | à corriger | Refus de restauration sous Windows : le conseil « renommez ces fichiers » casserait les références de l'espace | **Corrigé** : conseil retiré, avertissement de ne pas renommer à la main ; un renommage pris en charge par l'application reste un point ouvert |
| NOUVEAU-D-13 | mineur | Encart de module dont l'usage disparaît (type retiré, usage décoché) laissé dans la composition | **Corrigé** : `withoutUnavailableCards` retire aussi ces encarts (retrait d'un type, d'une vue, d'un usage) ; test |
| NOUVEAU-D-14 | information | Relance pendant l'arrêt attendu : ignorée en silence | **Corrigé** : message « termine la fermeture d'un espace en cours d'ouverture » |
| NOUVEAU-D-15 | information | Nom portable d'un caractère trop long | **Corrigé** ; test |
