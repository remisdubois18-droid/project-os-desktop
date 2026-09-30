# Vérification Windows — 30 septembre 2026

Le script a été exécuté sur Windows 10 Famille (10.0.19045), depuis une copie isolée de `remisdubois18-droid/project-os-desktop`, branche `claude/cool-curie-c6snmd`, révision `09cba6d8350a5245542d3d35f2e6c4dee58cd406` (version déclarée : 0.7.0).

Commande exécutée :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/windows/verifier-windows.ps1
```

## Résultat et portée

**Nouvelle exécution après installation de Node.js : arrêt sur les tests unitaires et d'intégration, code de sortie 1.** Node.js v24.21.0 et npm 11.19.0 sont disponibles. Le chemin `C:\Program Files\nodejs` a été ajouté au PATH du processus de vérification ; aucun réglage permanent du poste n'a été changé.

Résultat Vitest : **1 755 tests réussis, 88 échoués, 9 ignorés, sur 1 852 tests**. Fichiers : 141 réussis, 14 échoués, 2 ignorés (157). Durée de cette étape : 111,41 secondes. Le script s'arrête au premier groupe en échec, conformément à son fonctionnement.

| Vérification prévue | Résultat de cette exécution |
|---|---|
| Informations Windows | Lues |
| Prérequis node, npm, git | Réussis |
| Installation des dépendances | Réussie (14 s, 330 paquets) |
| Contrôle des types | Réussi (4 s) |
| Frontières d'architecture | Réussies (1 s) |
| Tests unitaires et d'intégration | Échec : 88 tests échoués, 1 755 réussis, 9 ignorés |
| Parcours de bout en bout sur sources | Non exécutés |
| Construction de l'installateur | Non exécutée |
| Installation silencieuse | Non exécutée |
| Parcours sur application installée | Non exécutés |

La validation Windows reste incomplète. npm n'est plus le blocage. Les étapes suivantes n'ont pas été atteintes : parcours sur sources, construction, installation et parcours sur application installée. Le rapport brut contient seulement le résultat des étapes ; le journal `execution-verification-windows.log` conserve le détail des tests.

## Analyse des erreurs

- **Nettoyage Windows (`EPERM`)** : de nombreuses erreurs remontent de `tests/helpers/backend.ts:37`, lors de `rmSync` sur un dossier temporaire. L'aide de test ferme uniquement les applications créées par `env.makeApp()`. Plusieurs suites construisent directement `new BackendApp(...)` sans les enregistrer dans cette aide : leurs bases restent ouvertes lors du nettoyage. C'est une cause probable de fichiers verrouillés sous Windows ; ces erreurs de fin de test ne prouvent pas à elles seules un échec des assertions métier.
- **Outils auxiliaires absents du PATH** : deux tests échouent avec `spawnSync openssl ENOENT` et un avec `spawnSync unzip ENOENT`, dans `access-review-m2.test.ts` et `extensions-x3-securite.test.ts`. `openssl.exe` existe dans `D:\Git\usr\bin`, mais ce chemin ne fait pas partie de l'environnement de cette exécution. La procédure ne mentionne pas ces dépendances supplémentaires des tests.
- **Délais** : trois tests liés à l'épuisement des limites d'extensions dépassent 20 secondes (`extensions-code`, `extensions-schedule`, `extensions-writes`). Une nouvelle exécution ciblée serait nécessaire pour séparer effet de charge et défaut reproductible ; le dépassement ne doit pas être masqué en déclarant les tests réussis.
- **Fins de ligne** : deux comparaisons exactes de `formats-matrix.test.ts` échouent. Le clone utilise `core.autocrlf=true`, la matrice contient 437 fins de ligne CRLF et le fichier `texte/note.fodt` une CRLF, alors que la matrice produite utilise LF. La conversion du checkout est une explication étayée ; aucune régénération ou modification des fichiers suivis n'a été effectuée.
- **Simulation de Linux sur Windows** : `paths.test.ts:58` attend un refus sur une variante de casse avec `platform: 'linux'`, mais la résolution réelle du chemin s'effectue toujours sur Windows et renvoie le même dossier. L'assertion reçoit `true` au lieu de `false` ; le test ne simule pas un système de fichiers Linux.

La prochaine étape technique est de rendre ces tests portables, de vérifier les délais par des passages ciblés, puis de relancer le script complet. Les résultats présents ne justifient pas d'installer l'application pour commencer la recette. Aucun correctif applicatif ou de test n'a été fait dans cette demande.

Le diagnostic initial « npm manquant » est conservé dans `verification-windows-premiere-tentative.txt` ; `verification-windows.txt` contient désormais le résultat de la nouvelle exécution.

## Préservation des espaces et des données

Le dépôt a été cloné sous `work/project-os-desktop`, dans le dossier de cette conversation. Aucun changement de branche dans les dépôts existants, aucune installation ou ouverture de l'application Electron Project OS, aucune ouverture ou migration d'un espace utilisateur. Les tests ont créé leurs propres espaces temporaires sous `work/verification-runtime/temp`. Les profils par défaut, caches npm/Electron et dossiers d'espaces ont aussi été dirigés vers `work/verification-runtime`. Aucun fichier suivi du clone n'a été modifié (`git diff --exit-code` réussi après exécution). Le rapport, le journal et les copies documentaires sont dans `outputs`.

Les tests de bout en bout du dépôt prévoient des profils et espaces temporaires propres à chaque passage. Une exécution future complète installera cependant Project OS dans le profil Windows. Le lancement habituel de 0.7.0 peut rouvrir et migrer le dernier espace utilisé : préparer la section 0 de la procédure si une version ancienne a déjà été utilisée.

## Vérifications manuelles restantes

Toutes les étapes manuelles restent à effectuer. La procédure jointe fournit les actions et résultats attendus. Utiliser un espace neuf de recette ; pour la migration, uniquement une copie d'un espace 0.6.0.

| Section / étapes | Vérification attendue |
|---|---|
| 0 / P1–P3, si espace 0.6.0 existant | Sauvegarder avec l'ancienne version, revenir à l'accueil avant de fermer, copier l'espace ; préserver l'original. |
| 1 / 1–7 | Installation dans le profil, lancement depuis Démarrer, version, création d'un espace et d'un projet, action déplacée en Kanban, conservation après fermeture et relance. |
| 2–3 / 8–18 | Document réel et modèle de la bibliothèque ouverts dans Word sans réparation ; substitution des champs, modification extérieure, nouvelle version, écart explicite, consultation de l'ancienne version et métadonnées. |
| 4 / 19–20, facultatif | Export ICS ouvert dans Calendrier ou Outlook : échéance à la bonne date. |
| 5 / 21–23, facultatif | Synchronisation d'un classeur réel avec Excel : reconnaissance de l'action, statut mis à jour, formule et mise en forme conservées, ouverture sans réparation. |
| 6 / 24–25, facultatif | Espace de recette sur un lecteur réseau : avertissement d'usage par une seule personne, verrou après arrêt brutal, reprise confirmée depuis un second PC et trace dans le journal. |
| 7 / 26–30 | Coffre Windows : enregistrer une fausse clé, la retrouver après relance, vérifier qu'elle n'est pas en clair, puis l'effacer ; aucune connexion à un fournisseur réel requise. |
| 8 / 31–37 | Migration de la copie 0.6.0 : sauvegarde automatique avant migration, données/documents/historique conservés, vérification de sauvegarde, relance, restauration « Comme copie », original intact. |
| 9 / 38–49 | Micro réel : accord préalable, indicateur Windows, pause/reprise, arrêt, réécoute dans Edge, abandon, récupération après interruption et retrait de l'accord. Noter le comportement de l'icône en pause (44). |
| 10 / 50–63 | Formats réels dans Word/Excel, LibreOffice et PowerPoint si disponibles : ouverture sans réparation, champs, formules et styles, relecture après modification (57), exports XLSX/ODS/CSV, accents et colonnes, refus d'écraser un fichier existant (62). Noter les résultats 57–59 et 62. |
| 11 / 64–67 | Aperçu de Membres et rôles, Point de synchronisation, Fournisseurs et Packs d'éléments ; vérifier les états et limites annoncés. |

Les sections 7 à 10 restent nécessaires même si une prochaine exécution automatisée réussit : les parcours automatisés utilisent de l'audio simulé, ne vérifient pas le coffre Windows avec un secret conservé, n'ouvrent pas Word/Excel et utilisent un espace de migration simulé.

Un fournisseur IA ou de transcription externe avec un compte réel, WebDAV/CalDAV sur un serveur réel et les fonctionnalités annoncées comme indisponibles ne sont pas validés par cette recette. Les limites exactes figurent dans la procédure.

La procédure cite un ancien installateur Cloud construit au commit `95d065a`. Son empreinte ne constitue pas une preuve de construction de la révision `09cba6d` contrôlée ici ; aucun installateur n'a été produit pendant cette exécution.
