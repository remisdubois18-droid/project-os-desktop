# Recette Windows du 2026-10-05 sur `755e5bf3` : tri et suites de la coordination

- **Source** : rapport de l'agent de recette sur le poste du propriétaire, publié sur `claude/recette-windows` :
  - commit `733be7a` : recette complète ;
  - commit `0fc58b7` : contrôle de confidentialité de la nuit.

  Fichiers : `rapports/2026-10-05-755e5bf3-recette-agent.md` (686 lignes), `rapports/2026-10-05-755e5bf3-journaux/`,
  `rapports/2026-10-05-755e5bf3-captures/` et `DERNIER.txt`.
- **Copie reçue** : le propriétaire a aussi remis une archive. Contenu identique à `0fc58b7` aux fins de ligne près,
  avec en plus `comptes-verdicts.json`.
- **Version testée** : révision `755e5bf3` (version 0.8.0, `N07` = 17), assemblage du 2026-10-04 vers 23:30Z, avant
  les moments C MC63 à MC65 (documentation seule). Aucun fichier de code ni de test n'a changé depuis.
- **Tri** : fait par la coordination le 2026-10-05 vers 07:00Z. Rien n'a été rejoué sous Windows par la coordination.
  Les constats viennent du rapport ; l'interprétation de la coordination est marquée [H].
- **Confidentialité** : contrôlée par la coordination sur la copie publiée. Le seul chemin `C:\Users\…` non masqué est
  un nom fictif tiré d'un essai du dépôt (`essais-2026-09-28-relance2-K`). Le nom du compte est masqué partout ailleurs
  (`<COMPTE_ANONYMISE>`). Aucune adresse électronique. L'installateur n'est pas publié.

## Ce qui passe (rapport, non rejoué)

| Domaine | Constat |
|---|---|
| Corrections RW-* du 2026-10-04 | Les dix (K-1, K-2, O-1 à O-3, R-1, R-2, N-1, Q-1, Q-2) confirmées OK sous Windows. |
| Parcours Electron | 97 réussis, 1 ignoré, sur les sources, le paquet et l'application installée. |
| Installateur | Construit, inspecté. Installation silencieuse OK. Empreinte de l'application installée identique au paquet. Non signé (R-47). |
| Charges des extensions (RW-N-1) | 9,3 s et 9,7 s seuls, 11,5 s et 12,9 s dans la suite complète. Délai : 120 s. |
| Suite qualité | 35 cas réussis, dont les 17 cas à deux postes. 1 échec attendu (QA-04), 1 ignoré. |
| Migration 0.7 → 0.8 | 17 mises à jour. Sauvegarde automatique valide. Données conservées. 0.7 refuse ensuite l'espace migré. |
| Parcours A à N sur l'application installée | 98 lignes OK sur 129 (phase 3). Couvrent notamment : Word, Excel, PowerPoint, ODT, RTF et DOTX générés et rouverts ; exports XLSX, ODS et CSV ; coffre Windows ; point local ; équipe à deux postes ; conflits ; extensions à code refusées sous Windows (aucun code exécuté). |
| Windows | Chemins accentués, noms réservés (`CON`, `Aux`, `nul.txt`), double lancement, arrêt forcé, désinstallation et réinstallation (34 fichiers d'espace identiques). |

## Ce qui échoue

| N° | Constat (rapport) | Responsable | Suite (choix R-42 de la coordination) |
|---|---|---|---|
| RW2-K-1 | `sync-historique-poste.test.ts:217` : `ENREGISTRÉS` et `Enregistrés` désignent le même dossier sur NTFS, insensible à la casse. | K | [H] Défaut de l'essai, non du produit. Détecter la sensibilité à la casse du dossier d'essai. Garder l'attente stricte là où elle s'applique. Sinon, vérifier ce que le produit garantit sur un système insensible à la casse. |
| RW2-K-2 | `sync-magasin-espace.test.ts:210, 315, 503` : mode `0o666` au lieu de `0o600`. Ligne 573 : `0o444` au lieu de `0o400`. | K | Même cas que RW-R-1, déjà corrigé par R. NTFS ne garde pas les droits POSIX. Sous `win32`, vérifier ce que Windows conserve, par exemple l'attribut lecture seule. Sous POSIX, rien ne change. |
| RW2-K-3 | Mêmes fichiers, lignes 670, 911 et 1197 : `EPERM` au renommage d'un dossier du magasin pendant une copie. Essais MC51-K-6, MC52-K-4, MC54-L-1. | K | [H] Windows refuse de renommer un dossier qui contient un fichier ouvert : la substitution simulée est impossible sous Windows. Sous `win32`, l'essai doit prouver ce qui reste vrai : renommage refusé par le système, copie intacte, aucune écriture hors du magasin. Jamais un essai sauté. |
| RW2-K-4 | Ligne 1153 (MC53-K-4) : avec un composant de 300 caractères, `has()` ne lève aucune erreur sous Windows (`caught` vaut `null`). | K | [H] Sous Windows, l'appel répond normalement (fichier absent) au lieu de lever une `PosError`. Choisir et justifier : soit le magasin contrôle lui-même la longueur des composants (même `PosError` partout), soit l'essai admet une réponse normale sans erreur brute. Le comportement doit être identique dans les deux cas. |
| QA-04 | Suite qualité : l'action validée dans l'assistant n'est pas reliée à la réunion source. Échec attendu, déjà connu (`ANOMALIES.md`). | Q (`QUAL.anomalies`) | Le produit est **déjà corrigé** par M (`cae13ed`, 2026-09-30). L'onglet « Assistants » propose « Réunion source (facultatif) » et transmet `sourceItemId` (e2e `providers-meeting-source.spec.ts`). Le test de Q ne choisit pas la réunion et garde sa marque d'échec attendu ; `ANOMALIES.md` est périmé. À Q : faire choisir la réunion par le test, retirer la marque, clore l'anomalie. |
| P2-2 | Portefeuille, médiane après une écriture : `overview` 204,5 ms à 12 000 objets ; à 30 000 objets, plusieurs appels dépassent 200 ms. | R (EC-19, lot R4) | Limite connue, mesurée dans R4 sous Linux (243 et 672 ms dans Electron). Windows est un peu plus rapide. Règle REP-20260927-0150-F-11 : on n'optimise que si le seuil est dépassé sur des **données réelles**. Ces jeux sont générés : aucune relance. |
| M6 | Journal → « Exporter en CSV… » : la colonne Action contient des codes internes (`key_set`, `key_cleared`…). Séparateur et accents corrects. | coordination (CH-18 `backup/audit.ts`, CH-46 `action-labels.ts`) | `audit.csv()` écrit le code brut (`audit.ts`, ligne 342). Seule la colonne Genre est traduite. Les libellés de l'écran sont dans le renderer, que le backend ne peut pas importer. À faire par la coordination (EC-59) : une seule table de libellés partagée par l'écran et l'export, et un essai sur la colonne Action. |
| W2 | Espace dont le chemin fait 333 caractères : « Erreur interne inattendue. L'opération n'a pas été enregistrée. », sans explication. Ni plantage ni perte. À 201 caractères, tout fonctionne ; Word ouvre le document en mode protégé. | coordination (`UC02.espace-local`, `workspace/manager.ts`) | La création (`manager.ts`, lignes 104 à 153) ne contrôle pas la longueur et relance l'erreur du système telle quelle. Le répartiteur la change en `INTERNAL`. La traduction de `ENAMETOOLONG` existe pour la sauvegarde (`core/backup/errors.ts`) mais n'est pas branchée ici. À faire par la coordination (EC-60) : message clair pour un chemin trop long à la création et à l'ouverture, avec un essai. Word en mode protégé : réglage de Word, hors produit. |
| L2 | Accord d'extension affiché « Accord de l'espace » au lieu de « Propre à ce poste », dans un espace individuel. | coordination (scénario) | **Le produit est conforme.** ADR-N10 (fiche N) et décision D2-9 : en mode individuel ou sur un poste non inscrit, seuls les accords de l'espace existent. « Propre à ce poste » n'apparaît que sur un poste inscrit à un point. **Le scénario de recette se trompait** : attente corrigée dans `RECETTE_WINDOWS_AGENT.md` (L2). |
| P0-4 | Dossier de travail organisé autrement que proposé. | — | Sans effet sur le produit. Aucune suite. |
| Nuit | `BLOQUÉ` : le rapport brut contenait le nom du compte (ligne « Rapport : C:\Users\…\verification-windows.txt »). | coordination | **Corrigé** par la coordination, voir § Recette de nuit. |

## Recette de nuit

Le contrôle §0.3 a bloqué à juste titre : `nuit.ps1` publiait `verification-windows.txt` tel quel, et
`verifier-windows.ps1` y écrivait le chemin complet du rapport et de l'application installée.

Corrections de la coordination, tenue des scripts Windows (registre `UC01.installation`) :

- `verifier-windows.ps1` écrit les chemins du profil sous la forme `%USERPROFILE%`, messages d'échec compris.
- `anonymiser.ps1`, nouveau, produit une copie masquée : dossier de profil sous toutes ses graphies, nom court
  compris, nom du compte et nom du poste. Il sort en code 2 si le nom du compte subsiste.
- `nuit.ps1` ne publie que cette copie. Si le masquage échoue ou si le rapport manque, il publie seulement un avis
  « BLOQUÉ (masquage) ». Les commits portent l'identité neutre « Recette Windows <recette-windows@invalid> », jamais
  celle configurée sur le poste.
- `docs/RECETTE_WINDOWS_AGENT.md` §0.3 : le contrôle porte sur la copie masquée, plus sur le fichier brut ; l'auteur
  du commit publié est vérifié.

**Vérifié** sous Linux avec PowerShell 7.4.6, sur des données fictives :

- `anonymiser.ps1` : chemins `\`, `/` et JSON (`\\`), casse différente, nom court `~1`, préfixes `\\?\` et
  `\\localhost\C$`, nom contenant un point, nom du poste ; accents conservés. Cas « nom trop court » : code 2. Cas
  « source absente » : code 1.
- `nuit.ps1`, deux passages complets contre un dépôt local et sa branche de rapports :
  - rapport masqué publié, aucune occurrence du nom, auteur neutre, code de sortie 1 conservé ;
  - masquage en échec : seul l'avis publié.

**Non vérifié** : Windows PowerShell 5.1 sur le poste. La tâche n'est toujours pas installée. Elle le sera par
l'agent de recette, §0.3 seul, à la demande du propriétaire.

## Suivi

| N° | État au 2026-10-05 vers 07:00Z |
|---|---|
| RW2-K-1 à K-4 | Corrigés par K (`8b257a4`), revues MC66-K et MC66-K-windows levées sous réserves, intégrés `6dc8f4a`. Réserve MC66-K-1 levée par K (`cbf87b3`, intégré `00bb010`, revue MC67) : borne en unités UTF-16 sous Windows, en octets UTF-8 ailleurs. À revérifier sous Windows. |
| QA-04 | **Close** : produit corrigé par M (`cae13ed`), essai de Q `73095d4` (réunion choisie à l'écran), revue MC66-Q levée, intégré `6dc8f4a`. |
| P2-2 | Aucune livraison : limite déjà consignée par R (lot R4). |
| M6, W2 | Corrigés sous Linux par la coordination (EC-59 ; EC-60 en partie), intégrés `6dc8f4a`. À revérifier sous Windows. |
| L2 | Scénario corrigé par la coordination. |
| Nuit | Scripts corrigés par la coordination. À reprendre sous Windows (§0.3). |

## À faire par le propriétaire (aucun agent ne peut le faire à sa place)

- **Sauvegarder ses propres espaces** avant de les rouvrir avec 0.8.0 : la migration empêche le retour à 0.7.
- **Word, Excel, PowerPoint** (`HUMAIN`, B6, B12, C2, C5, F2, F4 à F11) : ouvrir les documents fictifs et vérifier
  l'absence de message de réparation, la mise en forme, les formules, et que l'auteur et la société sont vides
  (Fichier → Informations). Liste exacte : § « À faire avec le propriétaire » du rapport, points 2 à 4.
- **Micro réel** (E5 à E12, `BLOQUÉ`) : seul un micro virtuel est présent. Il faut un vrai micro et ta présence.
- **Win+V** (J11) : vérifier si l'historique du presse-papiers garde le jeton fictif.
- **Dialogues natifs** : pages de l'installateur, confirmation de remplacement d'un export, progression de la
  migration.
- **Facultatif** : mise en veille d'une minute, affichage à 150 %, invite du pare-feu.
- **K10, partie document** : non faite.
- **Recette de nuit** : relancer l'agent sur le §0.3 seul, maintenant que le masquage est corrigé.
