# Recette à deux PC — synchronisation réelle par le point

Objectif : prouver sur **deux postes physiques reliés par un vrai réseau** ce que la boucle locale ne
peut pas prouver. Chaque étape est donnée sans interprétation : `PC A :` fait ceci, `PC B :` fait
cela, `Attendu :` ce qui doit être observé. Cochez PASS ou FAIL ; un FAIL est consigné à la
coordination avec le numéro d'étape, le message exact affiché et une capture.

## a) Déjà prouvé sans deux PC

Le test d'intégration `tests/integration/collaboration-l7-preuve.test.ts` (lot L7 de la mission 4 de
K, intégré par MC115) exécute le parcours complet **sur la chaîne réelle mais en boucle locale** :
cinq applications backend réelles (postes A, B, C, D, E), un vrai point de synchronisation
(`PointAuthority` + serveur HTTP sur `127.0.0.1`, port éphémère), et les **requêtes HTTP brutes sont
relevées au serveur**. Y sont prouvés :

- l'état initial réduit à la portée du compte (requête réelle `GET /v1/snapshot?reduced=1` ; le
  lecteur ne reçoit que ses projets, jamais les autres) ;
- la jonction d'un poste sous le jeton de son compte et l'inscription au point ;
- la réunion et sa pièce jointe transportées par de vraies requêtes (`PUT` puis `GET /v1/contents/<sha>`,
  octets identiques relus dans le fichier matérialisé chez le lecteur) ;
- la copie de réunion d'une invitée non lectrice (copie remise, lecture seule, `FORBIDDEN` à
  l'écriture), son retrait (contenu `404`, jamais `410`) ;
- le tiers sans accès : rien servi, `404` sans identifiant ni nom de projet (existence masquée) ;
- la fusion à trois voies de deux écritures concurrentes du brouillon de compte rendu sur des
  sections distinctes, et le `CONFLICT` lisible au journal pour une collision sur la même section —
  rien n'est écrasé ;
- la convergence finale : empreintes bornées à la portée servie identiques poste ↔ point.

De plus, le parcours e2e `team-setup.spec.ts` (jonction HTTPS avec épinglage, poste inscrit dans le
coffre DPAPI réel) a été **exercé sous Windows** le 2026-10-07, et `npm run verify` complet passe
sous Windows sur cette branche (3 207 tests réussis / 72 ignorés / 0 échec ; 115 parcours e2e
réussis / 1 ignoré ; installateur `dist:win` construit et inspecté, moteur de transcription local
empaqueté vérifié en inférence réelle).

## b) Pourquoi deux PC restent nécessaires

La boucle locale fait tourner les cinq postes **dans le même système** : même pile réseau (Node/HTTP
sur `127.0.0.1`, sans TLS), même horloge, même disque. Elle ne peut pas prouver :

- la **pile réseau réelle** : adresse IP ou nom d'hôte, pare-feu Windows, résolution de nom, MTU,
  latence et pertes ;
- le **HTTPS réel** : le point n'écoute hors de la boucle locale qu'en HTTPS (refus par construction
  — « la liaison n'est jamais en clair ») ; le certificat est **autosigné** (décision R-24 : aucun
  achat de certificat) et chaque poste **épingle l'empreinte SHA-256** du certificat avant tout envoi
  du jeton (décision O-3 ; avec empreinte, ni l'autorité ni le nom ni les dates ne sont contrôlés —
  `docs/exploitation/POINT_SYNCHRONISATION.md`, §6) ;
- des **systèmes de fichiers distincts** : téléchargement réel de l'état initial, écritures SQLite et
  fichiers matérialisés sur un autre disque ;
- les horloges de deux machines différentes (l'écart est affiché dès ±1 min ; au-delà de +5 min
  d'avance, les écritures saisies sont gardées « à envoyer » tant que l'horloge n'est pas corrigée).

`STATUS.md` (UC-42) le dit : « restent non prouvés : deux postes physiques entre eux ».

## c) Préparation

1. **Deux PC Windows** sur le même réseau local (câble ou Wi-Fi), chacun avec Project OS
   (installateur NSIS, ou `npm run dev` / `DEVIN-LANCER.cmd` sur un poste de développement — noter
   lequel). La même version sur les deux.
2. **Le point sera hébergé par l'application sur PC A** (« Point sur ce poste », choix « les autres
   postes du réseau ») : c'est le seul chemin sans installer un serveur. HTTP entre les deux postes
   n'existe pas : le point refuse toute écoute hors boucle locale sans certificat (§6 de
   `docs/exploitation/POINT_SYNCHRONISATION.md` ; `src/backend/sync-server/server.ts`). Il faut donc
   un certificat et sa clé au format PEM :
   - sur une machine avec OpenSSL (Git Bash livré avec Git for Windows convient) :
     `deploy/point/generer-certificat.sh <nom ou adresse IP du PC A> <dossier de sortie>` — produit
     `point.crt` et `point.key` et affiche l'empreinte ;
   - le nom mis dans le certificat doit être celui par lequel PC B joindra PC A (par exemple
     `192.168.1.20` ou `pc-a.local`). L'empreinte n'a pas besoin d'être relevée ici : elle s'affiche
     ensuite dans « Point sur ce poste ».
   - variante serveur : un point empaqueté (`node scripts/build-point.mjs`, variables `POS_SYNC_*`,
     `deploy/point/`) ou la composition `deploy/point/compose.example.yaml` — **non vérifiés**, hors
     de cette recette.
3. **Pare-feu Windows sur PC A** : autoriser le trafic entrant sur le port choisi (8443 conseillé) à
   la demande de Windows, ou créer la règle à l'avance.
4. **Trois comptes** : `Camille` (administratrice, compte de PC A), `Dora` (rôle « Contributeur » sur
   tout l'espace, compte de PC B), `Léa` (aucun rôle : invitée seulement). Le poste de Léa est un
   **second espace rejoint sur PC B** (ou un troisième PC s'il y en a un : les étapes sont les
   mêmes).
5. **Transporter les jetons à la main** (papier, clé USB) : un jeton est un secret, jamais envoyé par
   un canal public.

## d) Étapes

### 1. Installation et lancement

- PC A : lancer Project OS (installateur `Project-OS-Setup-<version>.exe` — « Exécuter quand même »
  si Windows SmartScreen intervient, installateur non signé — ou `npm run dev`). Menu **Aide → À
  propos de Project OS** : noter la version.
- PC B : même chose ; même version.
- Attendu : les deux applications affichent l'écran d'accueil (création ou choix d'un espace) ; la
  version est identique des deux côtés.
- ☐ PASS ☐ FAIL

### 2. Espace d'équipe et point HTTPS sur PC A

- PC A : créer l'espace « Recette équipe » ; **Membres et rôles → Passer en espace d'équipe…** (compte
  de ce poste : `Camille`). Onglet **Comptes** : créer `Dora` et `Léa`. Onglet **Attributions** :
  compte `Dora`, rôle « Contributeur », portée « tout l'espace » → **Attribuer**. `Léa` : aucune
  attribution.
- PC A : **Point sur ce poste** → « Dossier du point » = dossier vide hors de l'espace → « Joignable
  depuis » = **les autres postes du réseau** → « Certificat (PEM) » = `point.crt`, « Clé du
  certificat (PEM) » = `point.key` → « Port » = `8443` → cocher « Je confirme que ce poste hébergera
  les données de l'équipe sous ma responsabilité. » → **Créer et
  démarrer le point** → noter le **jeton d'amorçage** (affiché une seule fois) → **J'ai noté le
  jeton**.
- PC A : relever « Adresse à configurer sur les postes » (`https://<nom ou IP>:8443`) et
  « Empreinte SHA-256 du certificat ».
- Attendu : « État du point : en marche » ; adresse en `https` affichée ; empreinte affichée (64
  caractères hexadécimaux).
- ☐ PASS ☐ FAIL

### 3. Adresse du point et inscription de PC A

- PC A : **Point de synchronisation** → « Adresse » = `https://127.0.0.1:8443` (le point écoute sur
  toutes les interfaces, boucle comprise) → « Profil d'hébergement » = « Sur un poste de l'équipe » →
  « Empreinte du certificat du point (facultatif) » = **l'empreinte relevée à l'étape 2** (PC A
  épingle aussi : le certificat est autosigné) → **Enregistrer l'adresse** → **Essayer la connexion**
  : « Point joint ».
- PC A : **Mise en place de l'équipe** → suivre l'assistant : étape 1, sauvegarde de l'espace ;
  étape 3, l'adresse du point est déjà enregistrée ; étape 4 « Jetons des comptes » : saisir le
  **jeton d'amorçage** (noté à l'étape 2) puis **Émettre le jeton…** pour `Camille`, `Dora` et `Léa`
  — noter chaque jeton (affiché une seule fois ; « Copier le jeton » le vide du presse-papiers après
  60 s). Étape 5 « Jeton et inscription de ce poste » : « Jeton du compte de ce poste » = jeton de
  `Camille` → **Enregistrer le jeton sur ce poste** → **Inscrire ce poste au point**.
- PC B : rien.
- Attendu : dans **Point de synchronisation**, « Inscription : poste inscrit » ; « Essayer la
  connexion » répond « Point joint ».
- ☐ PASS ☐ FAIL

### 4. PC B rejoint l'équipe — épinglage réel

- PC B : écran d'accueil → **Rejoindre une équipe…** → Adresse `https://<nom ou IP de PC A>:8443` →
  Profil « Sur un poste de l'équipe » → Jeton de `Dora` → dossier vide (par exemple
  `Documents\Project OS\Espace équipe`) → **Rejoindre l'équipe** SANS remplir l'empreinte.
- Attendu : refus « Certificat du point non reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) : … Rien n'a été
  envoyé. … » — aucun espace téléchargé.
- PC B : recommencer avec une empreinte volontairement fausse (la vraie, un caractère changé).
- Attendu : refus « Le certificat présenté par le point n'a pas l'empreinte épinglée sur ce poste…
  Rien n'a été envoyé. »
- PC B : recommencer avec la **vraie empreinte** relevée à l'étape 2.
- Attendu : espace téléchargé par le réseau puis ouvert ; **Point de synchronisation** : « poste
  inscrit » ; **Membres et rôles → Choisir mon compte → `Dora` → Utiliser ce compte** : le compte est
  affiché. (Seule cette troisième tentative prouve l'épinglage : les deux refus montrent que rien
  n'est envoyé à un point non reconnu.)
- ☐ PASS ☐ FAIL

### 5. Projet créé sur A visible sur B

- PC A : **Nouveau projet** → « Méthode simple » → nom « Recette deux PC » → **Créer le projet** ;
  **Point de synchronisation → Synchroniser maintenant**.
- PC B : **Point de synchronisation → Synchroniser maintenant**, puis **Projets**.
- Attendu : « Recette deux PC » figure dans la liste des projets de PC B (reçu par le réseau, jamais
  saisi sur B).
- ☐ PASS ☐ FAIL

### 6. Écriture de A vers B

- PC A : dans « Recette deux PC », **+ Action** → titre « Action de A » → Créer ; **Synchroniser
  maintenant**.
- PC B : **Synchroniser maintenant** ; ouvrir le projet.
- Attendu : « Action de A » (A-1) est visible sur PC B.
- ☐ PASS ☐ FAIL

### 7. Écriture de B vers A (sens inverse)

- PC B : **+ Action** → titre « Action de B » → Créer ; **Synchroniser maintenant**.
- PC A : **Synchroniser maintenant** ; ouvrir le projet.
- Attendu : « Action de B » (A-2) est visible sur PC A ; le journal de PC B montre l'opération
  « synchronisée » — l'écriture de B a traversé le réseau et été acceptée par le point.
- ☐ PASS ☐ FAIL

### 8. Réunion, invitée : sa réunion et rien d'autre

- PC A : projet « Recette deux PC » → onglet **Réunions** → **Planifier une réunion** → Objet
  « Réunion réseau » → **Planifier**. Ouvrir la réunion → section **Participants** (étape
  « Préparation » ou « Tenue ») → **Inviter un membre de l’équipe** → choisir `Léa` → **Inviter le
  membre**. Attendu : la ligne `Léa` porte le badge « Membre ». Puis **Synchroniser maintenant**.
  (Écran ajouté par CH-53 — avant, la liaison n'avait pas d'écran dédié et passait par la console ;
  si le sélecteur est absent, vérifier que l'espace est en équipe et que le compte courant peut
  lister les comptes, sinon classer FAIL « blocage produit ».)
- PC B : **Changer d'espace** (accueil) → **Rejoindre une équipe…** → même adresse, profil et
  empreinte → jeton de `Léa` → autre dossier vide (`Espace invité`) → **Rejoindre l'équipe** →
  **Membres et rôles → Choisir mon compte → `Léa` → Utiliser ce compte** → **Synchroniser
  maintenant** si la réunion n'apparaît pas.
- Attendu : « Membres et rôles » onglet **Mes permissions**, bloc « Réunions où ce compte est
  invité » : « Réunion réseau » avec « lecture seule » et projet « Recette deux PC » ; **Projets** :
  **aucun** projet affiché ; aucune autre donnée de l'espace (pas d'actions, pas d'onglet projet) —
  la copie est remise par le réseau et la portée vide est respectée.
- ☐ PASS ☐ FAIL

### 9. Pièce jointe transmise par le réseau

- PC A : réunion « Réunion réseau » → onglet **Tenue** → « Pièces jointes » : créer d'abord un fichier
  `ordre-du-jour.txt` (Bloc-notes, quelques lignes repérables) → « Chemin du fichier à joindre » →
  **Joindre** → **Synchroniser maintenant**.
- PC B (espace de `Dora`, « Changer d'espace » pour y revenir) : **Synchroniser maintenant** → projet
  « Recette deux PC » → réunion « Réunion réseau » → onglet **Tenue** → « Pièces jointes » →
  **Ouvrir** sur `ordre-du-jour.txt`.
- Attendu : la pièce jointe est listée (nom, taille, auteur Camille) et s'ouvre **avec le contenu
  identique** — les octets sont passés par `/v1/contents` sur le réseau (le bilan de synchronisation
  peut dire « 1 fichier joint reçu / posé dans l'espace »).
- ☐ PASS ☐ FAIL

### 10. Brouillon de compte rendu : fusion de deux écritures

- PC A : réunion « Réunion réseau » → onglet **Compte rendu** → **Générer le brouillon** →
  **Synchroniser maintenant**.
- PC B (espace `Dora`) : **Synchroniser maintenant** → même réunion → onglet **Compte rendu** : le
  brouillon généré est là.
- PC A : section « Faits et échanges » = `Faits écrits par A` → **Enregistrer les corrections** →
  **Synchroniser maintenant**.
- PC B : **sans resynchroniser**, section « Propositions en attente » = `Attente écrite par B` →
  **Enregistrer les corrections** → **Synchroniser maintenant**.
- PC A : **Synchroniser maintenant** → rouvrir le compte rendu.
- Attendu : le brouillon d'A contient **les deux textes** (« Faits écrits par A » **et** « Attente
  écrite par B ») ; aucune opération refusée au journal de B — la fusion à trois voies a fonctionné
  sur le réseau réel.
- ☐ PASS ☐ FAIL

### 11. Brouillon de compte rendu : collision lisible (CONFLICT)

- PC A : section « Faits et échanges » = `Faits corrigés par A` → **Enregistrer les corrections** →
  **Synchroniser maintenant**.
- PC B : **sans resynchroniser**, **même section** « Faits et échanges » = `Faits écrits par B en
  concurrence` → **Enregistrer les corrections** (accepté localement) → **Synchroniser maintenant**.
- Attendu sur PC B : le bilan signale une opération refusée ; **Journal de ce poste** :
  `meetings.saveMinutesDraft` à l'état « refusée » avec le motif `CONFLICT` lisible, et une entrée
  « reçue du point, non appliquée ici » au même motif ; le brouillon de B garde `Faits écrits par B
  en concurrence` (rien n'est écrasé localement).
- PC A : **Synchroniser maintenant** → le compte rendu montre `Faits corrigés par A`.
- Attendu : le conflit est **expliqué, pas silencieux**, des deux côtés ; aucune écriture n'a été
  écrasée au point ni sur les postes.
- ☐ PASS ☐ FAIL

### 12. Coupure réseau pendant la synchronisation, puis reprise

- PC B : **+ Action** « Action hors ligne » → Créer ; **couper le réseau** de PC B (désactiver la
  carte/Wi-Fi ou débrancher) → **Synchroniser maintenant**.
- Attendu : message lisible du genre « Point injoignable : erreur de connexion. » (jamais un gel ni
  un crash) ; le journal garde l'opération « à envoyer ».
- PC B : **rétablir le réseau** → **Synchroniser maintenant**.
- PC A : **Synchroniser maintenant**.
- Attendu : « Action hors ligne » apparaît sur PC A ; aucune opération perdue ni dupliquée au journal
  de B.
- ☐ PASS ☐ FAIL

### 13. Point arrêté puis relancé (réseau réel, reprise d'écoute)

- PC A : **Point sur ce poste → Arrêter le point**. PC B : **Synchroniser maintenant**.
- Attendu : message lisible « Point injoignable… » chez B, opérations gardées.
- PC A : **Démarrer le point** (confirmation) : même adresse qu'à l'étape 2.
- PC B : **Synchroniser maintenant**.
- Attendu : synchronisation ok à la **même adresse**, sans rien reconfigurer sur B.
- ☐ PASS ☐ FAIL

### 14. Moteur de transcription local : auto-test et transcription hors ligne (R-34)

Critère de CH-T : depuis une installation propre, l'application transcrit un enregistrement **sans connexion ni
service externe**.

- PC A : menu **Fournisseurs** → ligne « Transcription locale — embarquée » → **Configurer…** : le dialogue n'a
  ni adresse ni clé ; cliquer **Tester le moteur embarqué**.
- Attendu : « Test réussi » avec les versions du moteur (sherpa-onnx, ONNX Runtime) — aucun réseau sollicité.
- PC A : **Fermer**, puis **Activer…** sur la connexion « Transcription locale » : l'accord affiche « sur ce
  poste / aucune donnée ne quitte le poste » ; cocher l'acceptation, **Activer**.
- PC A : **couper le réseau** de PC A (Wi-Fi/carte désactivée — la preuve doit être hors ligne).
- PC A : **Enregistrements** → projet et réunion de l'étape 8 → **Importer un fichier audio…** (un WAV/MP3
  réel, en français si possible) → sur la carte : **Voir le traitement local** → l'aperçu indique
  « ce poste (moteur embarqué, aucune donnée envoyée) » → cocher l'accord → **Transcrire sur ce poste**.
- Attendu : la transcription s'affiche (texte et segments horodatés) **réseau coupé** ; la carte indique le
  modèle « whisper-small-int8 » et la destination « ce poste ».
- Noter : durée de l'audio et durée de la transcription (mesure de vitesse R-34 sur poste réel), qualité du
  texte français obtenu, mémoire/consommation observables (Gestionnaire des tâches).
- PC A : **rétablir le réseau**.
- ☐ PASS ☐ FAIL — pièces : capture du résultat + mesures notées.

### 15. Partage de la transcription entre postes (R-35)

- PC A (compte responsable) : **Enregistrements** → section « Partage entre postes » : cocher **Autoriser le
  partage des enregistrements à venir** → **Enregistrer l'autorisation** → **Synchroniser maintenant**.
- PC A : sur la carte de l'enregistrement transcrit à l'étape 14 : **Demander l'autorisation de partager cet
  enregistrement** ; dans « Demandes » : **Accepter** (le responsable décide) ; puis **Partager la
  transcription.** → aperçu (portée, conservation éventuelle) → **Partager avec l'équipe** → **Synchroniser
  maintenant**.
- PC B : **Synchroniser maintenant** → **Enregistrements** : la copie reçue apparaît dans « Copies reçues »
  (transcription v1, réunion d'origine) ; **Lire** affiche le texte reçu.
- Attendu : le texte lu sur B est identique à celui transcrit sur A ; B n'a jamais eu le fichier audio ; le
  journal de A trace la publication, celui de B la réception.
- ☐ PASS ☐ FAIL

### 16. Partage de l'audio entre postes (R-35, sorte audio)

- PC A : sur la même carte : **Partager l'audio.** → aperçu « Audio — …(limite 96 Mo) » → **Partager avec
  l'équipe** → **Synchroniser maintenant**.
- PC B : **Synchroniser maintenant** → « Copies reçues » : la ligne **audio** est présente ; **Ouvrir** ouvre
  le fichier matérialisé dans le lecteur du poste (le fichier reçu est identique à l'original).
- Attendu : écoute possible sur B ; l'audio n'a transité que par le point (jamais en clair : HTTPS épinglé) ;
  la copie reçue vit dans `files/recordings/share-copies/`.
- ☐ PASS ☐ FAIL

### 17. Conservation portée par le partage et arrêts

- PC A : republier une transcription avec **une durée de conservation** (1 jour) + justification ; si le
  responsable a activé « Application automatique de la conservation », cocher le retrait automatique.
- PC B : synchroniser → la copie reçue indique sa date de fin de conservation.
- Attendu : à l'échéance (le lendemain si la recette dure), la copie passe « copies retirées (conservation) »
  sans action ; avant l'échéance, « Retirer la copie échue » refuse avec « L'échéance de conservation n'est
  pas atteinte. »
- PC A : **Arrêter le partage** sur l'un des partages → **Synchroniser maintenant** ; PC B : synchroniser →
  la copie affiche « arrêté (copies gardées) » ; **purger** ensuite si souhaité : la copie disparaît de B à la
  synchronisation suivante.
- ☐ PASS ☐ FAIL — noter les états affichés des deux côtés.

### 18. Propositions extraites d'une transcription en équipe (EC-54)

- PC A : sur la transcription de l'étape 14, lancer l'assistant « Réunion — actions » si un fournisseur
  assistant est activé (sinon étape non jouable : noter « non exécutée — aucun assistant activé »).
- Attendu : les actions extraites apparaissent comme **brouillons à publier** (pas de proposition directe en
  équipe) ; bouton « Publier les propositions ».
- PC A : **Publier les propositions** → **Synchroniser maintenant**.
- PC B : **Synchroniser maintenant** → onglet **Propositions** du projet : les propositions publiées sont
  visibles, attribuées à l'auteur d'A.
- ☐ PASS ☐ FAIL ou ☐ NON EXÉCUTÉE (assistant indisponible)

## Consignes de fin

Un FAIL bloque la conclusion « deux PC vérifiés » : consigner l'étape, le message exact, une capture
et la configuration (adresses, port, HTTPS) ; la coordination arbitre la suite. À la fin : sur PC A
« Point sur ce poste → Arrêter le point », et si la recette ne doit rien laisser, désinstaller
l'application et supprimer les espaces créés sur chaque PC.

Critère de réussite : toutes les étapes PASS
