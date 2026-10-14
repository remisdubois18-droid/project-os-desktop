# Chantier #5 — candidat de diagnostic de démarrage Windows

**État : livré sur branche pour revue, chantier non clôturé.**
Date : 14 octobre 2026. Branche : `reprise/2026-10-14-windows-x4`.
Base : `848c76ff537f9cdf6d057f8c63d52bb28d4cd4ce` ; pas de fusion avec la base ONE divergente.

Le reste à faire de toute la reprise est conservé dans `SUIVI_REPRISE_PROJECTOS.md` à la racine. Ce rapport ne remplace pas les critères de clôture de #5.

## Changements du candidat

- Le lanceur de recette existant commence par un démarrage Node puis un démarrage Electron minimal, dans le même compte jetable et le même environnement fermé. Il ne crée pas un nouveau lanceur concurrent.
- Node est copié depuis l'installation déjà fournie par le workflow ; empreinte de copie et version sont contrôlées. Aucun téléchargement ni nouvelle dépendance.
- Chaque sonde a 20 secondes maximum dans le lanceur ; Electron a aussi un délai interne de 10 secondes pour `app.whenReady()`. Les limites de 15 minutes du harnais, de 19 minutes de l'étape et de 30 minutes du job ne sont pas augmentées. Les deux sondes consomment du temps dans le budget existant.
- Aucun rendu d'extension n'est lancé par les sondes. L'environnement autorisé garde les treize noms de variables ; aucune option permissive ni exception pour une variable ajoutée par le runtime.
- Les fichiers de marqueurs sont propres aux sondes. Ils n'écrasent ni le rapport du harnais, ni `identity.json`, ni un marqueur préexistant.
- Le collecteur relie le marqueur au PID et à la version attendus, au code de sortie et à la fermeture du Job. Il refuse preuves absentes, invalides ou contradictoires. Les marqueurs restent des diagnostics, pas une attestation native du token ou une preuve d'identité temporelle du processus.
- La sortie `WIN_X4_STARTUP` contient seulement un objet à champs fermés, borné, et son empreinte SHA-256. Aucun chemin, nom/valeur de variable inattendue, argument utilisateur ou exception brute n'y est recopié. Aucun artefact supplémentaire n'est ajouté au workflow ; les nouveaux reçus passent par les journaux.
- Si une sonde n'est pas concluante, le harnais complet n'est pas exécuté et la recette demeure en échec. Les protections et l'exigence de qualification complète ne sont pas allégées.

## Défaut de contrôle identifié dans le code du lanceur

La version de base regroupait toute réponse non nulle de `WaitForSingleObject` dans le nettoyage, sans traiter immédiatement `WAIT_FAILED`. Elle pouvait donc perdre le code d'erreur initial avant sa restitution. Le candidat ajoute l'appel immédiat à `Failure("CHILD_WAIT_FAILED")` pour cette valeur.

Cette correction repose sur l'inspection du code et le contrat Win32. **Elle n'établit pas la cause du run historique ni la réussite d'un appel Windows.** La compilation C# et l'exécution native restent à faire.

## Vérifications réellement exécutées

Commande : `node --test tests/windows-startup/startup.node.mjs`.
Environnement : Linux x64, Node 22.16.0.

**85 tests réussis, aucun échec et aucun ignoré.** Même suite rejouée avec succès depuis un répertoire neuf contenant seulement les quatre fichiers de code/tests livrés.

Les tests incluent des opérations de fichiers réelles (liens, FIFO, JSON, bornes et encodage), le vrai processus CLI Node, les contrats des reçus, et les transitions des sondes. Les transitions Windows/Electron sont simulées dans une VM JavaScript ; ce n'est pas une machine virtuelle Windows. Quatre tests vérifient textuellement le câblage PowerShell/C# : ils ne constituent ni une analyse syntaxique PowerShell ni une compilation C#.

La première campagne a conservé quatre tests rouges : trois gardes de câblage avant adaptation et un défaut réel de la première proposition de collecteur. Le décodeur UTF-8 supprimait le BOM avant le contrôle de canonicalité, acceptant un marqueur que le contrat devait refuser. Le décodeur a été corrigé, sans retirer ce test. Les journaux avant/après et leur contexte sont livrés.

L'essai réel du programme de sonde sous Linux retourne volontairement le code 3 avec `PLATFORM_REQUIRED`. Il confirme le refus hors Windows, pas une exécution Windows.

## Limites bloquant la clôture

Windows, PowerShell, C# natif, Electron réel, Node 24.19.0 du workflow, identité de compte standard, 27 parcours applicatifs, dix tentatives natives, non-régression applicative et revue indépendante : **non exécutés ou non conclus dans cette intervention**.

Le module continue de refuser les modes `One` et `Formats` non raccordés. Le collecteur historique #9 ne comprend pas automatiquement le nouveau schéma de startup ; son extension est consignée au suivi. Le candidat doit être revu avec les propriétaires des autres usages du module commun avant intégration. Les revues A/B/C et le contrôle multi-branches du projet ne sont pas déclarés satisfaits.

La cause historique du code 1 et de l'absence de marqueur JavaScript reste inconnue. Les sondes ont pour but de localiser le prochain échec, pas de le déclarer résolu sans essai.

Aucun fichier produit `src/**`, dépendance, licence, workflow, option de sandbox ou mécanisme d'activation n'est modifié. Aucun nouveau job Actions, coût ou service payant n'a été engagé. Aucune fusion dans `main`. FONC-002 reste partielle ; FONC-004 et l'issue #5 restent ouvertes.

## Sources techniques primaires consultées

- Microsoft : `WaitForSingleObject`, `https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-waitforsingleobject`.
- Microsoft : `GetLastError`, `https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-getlasterror`.
- Electron : `app.whenReady`, `app.setPath`, `app.exit`, `https://electronjs.org/docs/latest/api/app`.
- Node.js : système de fichiers, `https://nodejs.org/api/fs.html`.

Ces références expliquent les API ; seuls les journaux des essais réellement effectués étayent les résultats de cette livraison. Les empreintes de code et de journaux figurent dans `validation.json`.
