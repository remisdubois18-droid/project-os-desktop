# Contrôles visuels Windows du 2026-10-06 (application 0.8.0 `eef4ffcf`) : tri et suites de la coordination

- **Source** : rapport de l'agent de recette sur le poste du propriétaire, publié sur `claude/recette-windows`, commit
  `c3df404` (2026-10-06 08:16, heure de Paris). Fichiers : `rapports/2026-10-06-cfcafd63-controles-visuels.md`
  (395 lignes), `rapports/2026-10-06-cfcafd63-controles-visuels-preuves/` (30 fichiers JSON),
  `rapports/2026-10-06-cfcafd63-controles-visuels-captures/` (18 images de Project OS seul), `DERNIER.txt` (une ligne
  ajoutée).
- **Versions** : contrôles faits du 2026-10-06 00:33 au 01:56 (heure de Paris) sur l'application **installée** 0.8.0,
  révision `eef4ffcf` (empreinte du paquet `420737C0…3010D4C`). Le dépôt du poste était à jour sur `cfcafd63`, mais
  non reconstruit ni installé. La nuit de 02:00 sur `cfcafd63` (`f5cb7bd`) est déjà triée dans
  `recette-windows-2026-10-05-eef4ffcf-suites.md` ; le rapport la rappelle sans élément nouveau.
- **Tri** : fait par la coordination le 2026-10-06 entre 06:20Z et 06:40Z. Les constats viennent du rapport ;
  l'interprétation de la coordination est marquée [H], ce qu'elle a vérifié elle-même [V], ses propositions [P].
- **Confidentialité** [V] : le nom du compte ne figure dans aucun fichier ajouté par `c3df404`. La seule
  correspondance sur la branche est plus ancienne (`733be7a`) : c'est un chemin **fictif** d'un jeu d'essai du dépôt
  (`tests/integration/access-review-r2.test.ts`), pas une fuite. Ni installateur, ni audio, ni fichier Office publiés.
- **Aucun verdict global** : l'agent n'en attribue pas, la coordination non plus. Le jugement d'usage revient au
  propriétaire.
- **Limite de l'outil** : les captures natives (Office, Outlook, dialogues Windows, installateur) sont restées
  bloquées (« FrameArrived timed out », « coordinate input geometry is unavailable »). Les images publiées montrent
  seulement Project OS.

## Ce qui passe (rapport, non rejoué)

| Contrôle | Constat |
|---|---|
| Version | Aide → À propos : « Project OS 0.8.0 » (réponse du propriétaire). |
| F8 (RTF dans Word) | Ouvert en mode de compatibilité ; « Oui, affichage correct » (propriétaire). |
| F9 (export XLSX dans Excel) | Six en-têtes puis A-1, aucune formule ; « Oui, affichage correct » (propriétaire). Export fait par l'API, pas par le dialogue. |
| F10-ODS, F10-CSV | Ouverts dans Excel ; ODS correct, CSV une colonne par champ et accents corrects (propriétaire). |
| A1 (installateur sans `/S`) | Page « Juste pour moi » et dossier `AppData\Local\Programs\Project OS` lus ; annulé sans installer, application inchangée. Page du dossier confirmée par le propriétaire ; à la première page, il a répondu par une question (« pour tous les utilisateurs ou juste pour toi »), donc cette page est **observée par l'agent seulement**. |
| E5, E6, E8 (micro réel) | Accord après la notice ; capture réelle sur le micro physique (casque Bluetooth par défaut) ; reprise puis arrêt : fichier local conservé (849 125 octets). |
| E9 (écoute) | « Oui, la voix est correcte avant et après » (propriétaire). Le silence pendant la pause n'est pas confirmé séparément. |
| E10 (abandon) | Rien de conservé ; l'état passe à « abandonné », fichier partiel retiré. [H] L'état « interrompu » lu juste avant est transitoire ; pas un défaut établi. |
| E11 (arrêt brutal) | Capture interrompue proposée à la relance (« 12 Ko déjà écrits ») et conservée ; le micro ne redémarre pas seul. [H] La durée de 0 seconde du fragment est cohérente avec un seul morceau reçu ; pas un défaut établi. |

## Écart

| N° | Constat | Responsable | Tri |
|---|---|---|---|
| RW3-M-1 (E12) | Historique de trois décisions (deux « accordé » à 44 s d'intervalle, puis « retiré ») au lieu de deux. | M | **Défaut confirmé** [V]. Le module accepte un nouvel « accordé » alors qu'un accord est déjà en vigueur (`recordConsent`, `service.ts:949` : seul le retrait sans accord est refusé). Le bouton « Accorder l'enregistrement » reste actif quand un accord est en vigueur (`RecordingsPage.tsx:419`). Conséquence plus grave, vérifiée par un essai de la coordination sur l'assemblage `7a525bf` (essai jetable, non versé) : accord, capture démarrée, **nouvel accord**, arrêt → arrêt refusé avec « L'accord d'enregistrement de cette réunion a été retiré : rien n'est conservé », capture « abandonnée », aucun enregistrement. Personne n'a pourtant retiré l'accord. La règle R-31 reste tenue (rien sans accord), mais l'audio est perdu et la trace est fausse. La cause : la capture compare l'identifiant de l'accord en vigueur à celui de son démarrage (`consentStillHolds`, `service.ts:658`). L'ajout d'un morceau, la pause, la reprise et la récupération après un arrêt brutal (`service.ts:723`, `774`, `884`, `917`) sont touchés de la même façon. Pendant la recette, le second accord est arrivé **avant** la première capture : rien n'a été perdu. L'auteur du second geste n'est pas établi (interactions concurrentes notées par l'agent). |

**Choix réversible de la coordination (R-42)**, confié à M (LIV-20261006-0630-M) :
- refuser un « accordé » quand un accord est déjà en vigueur, avec un message qui dit quand et par qui il a été donné et qu'il faut le retirer avant d'en consigner un nouveau ;
- dans l'écran, ne plus proposer « Accorder l'enregistrement » quand un accord est en vigueur ;
- ajouter des essais : un nouvel accord refusé pendant une capture, puis arrêt avec enregistrement conservé ; même chose pendant la copie d'un import.

Autre voie possible, laissée à M s'il la juge meilleure : tolérer les accords successifs, la capture ne tombant que sur un retrait ou un refus postérieur à son accord de départ, comme pour les envois (`withdrawnSince`).

## Bloqué ou non fait (rapport)

| N° | Raison |
|---|---|
| C2 (agenda ICS) | Outlook est resté sur « Chargement du profil » ; aucun compte créé. |
| F11 (remplacer un fichier exporté) | Le dialogue natif « Enregistrer sous » a été lu, mais la confirmation de remplacement est restée inaccessible ; export annulé, fichier inchangé. |
| §0.5 (W2-ouvrir-238, W2-migration-210, `workspace-chemin-long`) | Condition non remplie : l'application installée est toujours `eef4ffcf`. La nuit sur `cfcafd63` s'est arrêtée sur les échecs unitaires, sans installateur. |
| H1, W8, W10, W12 | Non faits : propriétaire absent pour juger (veille, échelle 150 %), aucune invite réelle (pare-feu, SmartScreen). Aucun réglage changé. |
| Message Word initial | Absent au début ; aucun clic revendiqué. |

## Ce qui reste au propriétaire (HUMAIN — non fait)

Questions restées sans réponse, à reprendre par le propriétaire seul quand il le souhaite (liste exacte du rapport,
section « Ce qui reste à faire ») :
- **Word** : B6 (DOC-1 : marqueur surligné, aucune réparation), B12 (DOC-2 : Fichier → Informations, Auteur et Société), F2 (DOC-3 issu du DOTX), F6 (DOC-5 ODT).
- **Excel** : C5 (`suivi-essai.xlsx` : ligne 1 en gras, `=1+1` en D2), F4 (DOC-4 : colonne A en gras, B2 sans surlignage), M6 (`journal.csv` : colonnes, « Code de l'action » en dernier, accents).
- **PowerPoint** : F7 (DOC-6 : disposition, aucune réparation).
- **Agenda** : C2 (A-1 le 5 octobre 2026 en journée entière, sans créer de compte).
- **Export** : F11 (capturer la confirmation Windows de remplacement, puis le message de Project OS).
- **Micro** : E7 et E9 (silence pendant la pause dans le fichier terminé par `23-41-16.webm` ; indicateur micro de Windows).
- **Presse-papiers** : J11 (Win+V ouvert par le propriétaire seul : la valeur fictive `RECETTE-FAUX-J11-20261006` est-elle encore là ?).
- **Réglages, avec accord explicite** : W8 (veille d'une minute), W10 (150 %).

## Suites de la coordination

- RW3-M-1 confié à M (LIV-20261006-0630-M), corrigé par M (`1456833`, poussé à 06:42Z), relu par un relecteur indépendant (**levée**, mineurs MC81-M-1 à M-3) et intégré (moment C MC81, `docs/chantiers/controle/revues/2026-10-06-moment-C-MC81.md`). Un second « accordé » est refusé tant qu'un accord est en vigueur ; le bouton n'est plus proposé dans ce cas. À revérifier sous Windows avec le prochain installateur (contrôles E5 à E12).
- La nuit du 2026-10-07 prendra l'assemblage le plus récent (`7a525bf` ou suivant, avec la correction `e957c32` des
  deux essais MC79). Si les unitaires passent, la nuit construira et installera l'application. Les essais du §0.5
  deviendront alors faisables.
- Les trois délais dépassés de la nuit (`recordings-shares` MC43-M-3, MC44-M-2, `extensions-schedule`) restent
  en attente d'une reprise de jour ou de la nuit suivante ; aucune livraison à M ni à N à ce sujet pour l'instant.
