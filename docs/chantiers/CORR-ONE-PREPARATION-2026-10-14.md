# Chantier #4 — ONE Windows : correctif candidat de préparation

Date : 14 octobre 2026. Branche : `reprise/2026-10-14-one`.
Base vérifiée : `132e18f3004fd6b19712db7f6cad5f50e7263595`.
**Statut : correction proposée sur branche, qualification Windows non réalisée ; issue #4 ouverte.**
Ce document ne réduit pas le périmètre de clôture de #4 au seul téléchargement.

## Constat et objectif

Le run historique 38410901162 s'est interrompu pendant `OFFICIAL_ARCHIVES`.
Le script regroupait téléchargement, contrôle, inventaire, extraction et copie
sous ce seul état. Les preuves disponibles ne permettent pas d'identifier
laquelle de ces opérations était réellement bloquée.

La documentation Microsoft précise que `TimeoutSec` est l'alias de
`ConnectionTimeoutSeconds` depuis PowerShell 7.4. `OperationTimeoutSeconds`
limite les pauses entre lectures, pas la durée totale d'un flux. Ce constat
justifie une échéance globale explicite ; il ne prouve pas la cause du run.

## Correction proposée

- `scripts/one/prepare-windows.ps1` délègue uniquement sa boucle d'archives
  à `scripts/one/prepare-archive.mjs`, sans modifier les autres contrôles.
- Sept étapes distinctes émettent START/PASS/FAIL dans le journal : PRECHECK,
  DOWNLOAD, VERIFY, LIST, PATHS, EXTRACT, COPY. Schéma fermé, durées et codes
  autorisés uniquement ; ni message d'exception brute, ni chemin, ni secret.
- Téléchargement HTTPS en flux, une seule tentative, certificat vérifié,
  redirections refusées, taille bornée avant écriture excessive et empreinte
  contrôlée avant extraction. Le manifeste d'origine est inchangé et épinglé
  par son SHA-256 exact ; les fins de ligne LF du workflow sont requises.
- Annulation par opération et échéance de 180 secondes par archive ; aucune
  hausse du délai de 12 minutes du workflow. Le tar système est lancé sans
  shell. Aucun PID numérique n'est recherché ou tué par le nouveau code.
  L'arrêt porte sur l'enfant détenu, avec garde d'état et retrait des rappels.
  Ce mécanisme ne prouve PAS le confinement ou l'arrêt de tous ses descendants.
- Chemins de sortie précréés, contrôles de liens, limites de listing/copie ;
  aucun fichier existant n'est écrasé par le téléchargement. Une collision
  de copie n'est acceptée que pour deux fichiers ordinaires identiques.
  Cette règle est plus restrictive que l'ancien Copy-Item -Force ; son effet
  sur les trois véritables archives reste à vérifier sous Windows.

L'ancien correctif local de Codex n'a pas été récupéré : cette proposition
est reconstruite depuis le code GitHub vérifié, et non présentée comme identique.
Le module commun `standard-recipe.psm1` du chantier #5 n'est pas modifié.

## Validation réellement exécutée

Commande Linux : `node --test tests/one-preparation/archive.node.mjs`.
**58 tests réussis, 0 échec, 0 ignoré**, avec Node **22.16.0** ; même résultat
sur une copie propre contenant seulement les quatre fichiers nécessaires.
Le workflow conserve sa version Node 24.19.0, non exécutée ici.

Les cas couvrent arguments, pins, flux tronqués/excessifs, refus HTTP,
intégrité, chemins, liens, collisions, délais, sortie excessive et arrêt
des sous-processus. Un scénario exécute un vrai tar Linux, une vraie
extraction `.tar.xz` synthétique et une copie disque ; le transport réseau
est simulé. Aucun exécutable Rust n'est contenu dans cette fixture.
Deux défauts de la première implémentation candidate ont été reproduits
puis corrigés : fichier vide créé après annulation préalable et attente
prolongée d'un tube hérité après la sortie du processus enfant.
Le premier échec antérieur, sur le nombre de champs attendu, était une erreur
d'assertion du test ; il n'est pas présenté comme un défaut du produit.
Les journaux bruts, y compris les échecs, sont conservés dans l'archive livrée.
Le résumé et les empreintes sont dans
`diagnostics/reprise-2026-10-14-one/validation.json`.

## Critères restant ouverts — ne pas fusionner ni clôturer

1. Revue indépendante et contrôle multi-branches A/B/C du projet : non réalisés.
2. Analyse/exécution PowerShell, téléchargement officiel et compilation Rust
   sous Windows : non réalisés. La cause historique précise reste inconnue.
3. Raccordement ONE au lanceur commun sous compte standard : non réalisé ;
   dépendance au chantier #5 conservée, aucune écriture concurrente.
4. Quotas natifs, scénario de refus du Job et attestation du compte standard :
   non exécutés. Les tests Linux ne les remplacent pas.
5. Non-régression de l'assemblage complet : non exécutée.

Aucun workflow, dépendance, licence, code produit `src/**` ou activation Windows
n'est modifié. Aucune fusion dans main, aucun nouveau job Actions et aucun
coût engagé. FONC-002 demeure partielle ; FONC-004 n'est pas clôturée.
Le connecteur disponible permet de relire les jobs ou relancer leurs anciennes
révisions, mais ne fournit pas d'action de dispatch d'une nouvelle révision.
Aucun déclencheur automatique n'a été ajouté pour contourner le lancement manuel.

## Références techniques

- Microsoft, Invoke-WebRequest : https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-webrequest?view=powershell-7.6
- Node.js, streams et annulation : https://nodejs.org/docs/latest-v22.x/api/stream.html
- Node.js, événements et limites de child_process : https://nodejs.org/api/child_process.html

Ces références expliquent les API ; elles ne constituent pas une qualification
Windows du correctif. L'auto-revue n'est pas une revue indépendante.
