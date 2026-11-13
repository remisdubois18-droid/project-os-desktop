# Recette à deux postes — synchronisation réelle par le point (UC-42)

Relu le 2026-11-13 contre la tête `e827d538` (ajouts D8b, D8c, D20 et D21 ; la sortie de l’équipe devient D22, jouée en dernier) : rien n’y a encore été joué par une personne.

Mis à jour le 2026-10-17 (chantier CH-V, décision 12B) ; libellés relevés sur `b50cb240`, inchangés à `c1ceb05e`
et à `cbc6e4e1` (aucun changement de `src/` entre ces deux révisions) ; version `0.9.0`. Objectif : prouver
sur **deux postes Windows reliés par un vrai réseau** ce que la boucle locale ne peut pas prouver. Chaque étape :
`PC A :` fait ceci, `PC B :` fait cela, `Attendu :` ce qui doit être observé (libellés vérifiés dans le code, fichiers
cités), `Noter :` ce qu'il faut relever. Cochez PASS ou FAIL. Écart : règle « G » de `docs/VERIFICATION_WINDOWS.md` §3
(capture, message exact, numéro d'étape, configuration : adresses, port, HTTPS) ; la coordination arbitre la suite.

Préalable : la recette sur un poste (`docs/VERIFICATION_WINDOWS.md`, H1 à H8) est faite sur PC B, ou au moins H1, H2 et
H7. La grille de verdict est dans `docs/VERIFICATION_WINDOWS_CHECKLIST.md`.

## a) Déjà prouvé sans deux postes (ne pas refaire)

- `tests/integration/collaboration-l7-preuve.test.ts` (Vitest, joué aussi par la recette hébergée Windows, job `tests`)
  exécute le parcours complet **sur la chaîne réelle en boucle locale** : cinq applications backend, un vrai point
  (`PointAuthority` + serveur HTTP sur `127.0.0.1`), requêtes HTTP relevées au serveur. Y sont prouvés : l'état initial
  réduit à la portée du compte (`GET /v1/snapshot?reduced=1`) ; la jonction et l'inscription ; la réunion et sa pièce
  jointe (`PUT` puis `GET /v1/contents/<sha>`, octets identiques) ; la copie d'une invitée (lecture seule, `FORBIDDEN` à
  l'écriture) et son retrait (`404`) ; le tiers sans accès (`404`, existence masquée) ; la fusion à trois voies du
  brouillon de compte rendu et le `CONFLICT` lisible pour une même section ; la convergence finale. La fusion à trois
  voies n'est prouvée que par des essais automatisés : L7 pour la chaîne complète poste ↔ point ↔ poste,
  `tests/integration/meetings-merge.test.ts` (port de rejeu réel) et `tests/unit/meetings-merge.test.ts` (fonction de
  fusion) ; le parcours d'écran de D11 ne la déclenche pas (voir D11).
- Parcours e2e joués sous Windows Server par la recette hébergée (runs 38948936384 sur `1ddaf658`, 38973630195 sur
  `b50cb240` et 38980506888 sur `644fd500`, jobs `e2e-sources` et `installateur` réussis, sources et application
  installée, **deux instances d'un même poste**) : `team-setup.spec.ts`, `sync.spec.ts`, `sync-conflicts.spec.ts`,
  `sync-move-leave.spec.ts`, `meetings-invite.spec.ts`, `copie-partielle.spec.ts`, `recordings-shares.spec.ts`
  (`docs/VERIFICATION_WINDOWS.md` §2).

## b) Pourquoi deux postes restent nécessaires

La boucle locale et les deux instances d'un même poste partagent pile réseau, horloge et disque. Elles ne prouvent pas :

- la **pile réseau réelle** : adresse IP ou nom, pare-feu Windows, résolution de nom, pertes et coupures ;
- le **HTTPS entre machines** : hors de la boucle locale, le point n'écoute qu'en HTTPS (`src/backend/sync-server/server.ts`) ;
  le certificat est **autosigné** (R-24, aucun achat) et chaque poste **épingle son empreinte SHA-256** avant tout envoi
  du jeton (O-3 ; avec empreinte, ni l'autorité, ni le nom, ni les dates ne sont contrôlés —
  `docs/exploitation/POINT_SYNCHRONISATION.md` §6) ;
- des **systèmes de fichiers distincts** (état initial téléchargé, SQLite et fichiers posés sur un autre disque) ;
- deux **horloges** distinctes (écart affiché dès 1 min ; au-delà de 5 min d'avance, écritures gardées « à envoyer ») ;
- un **compte standard Windows 11** qui rejoint une équipe (coffre DPAPI du compte, droits NTFS de l'espace rejoint).

`STATUS.md` (UC-42) le dit : « deux PC réels et Windows non vérifiés » ; reste « recette à deux postes réels sous
Windows ».

## c) Préparation

1. **PC A** : poste qui héberge le point (Windows 10 ou 11, installateur de la même révision). **PC B** : la machine
   virtuelle Windows 11, compte standard « recette » (`docs/VERIFICATION_WINDOWS.md` §3). **Point ouvert** : si PC A est
   l'hôte de la machine virtuelle, réseau et horloge passent par l'hyperviseur ; le noter (mode réseau : pont ou NAT),
   la décision de tenir cette configuration pour « deux postes » revient au propriétaire.
   **Avant d'installer 0.9.0 sur PC A** : appliquer `docs/VERIFICATION_WINDOWS.md` §3, point 4. Si PC A a déjà porté
   Project OS (par exemple le poste des recettes 0.7.0 du 2026-09-30 ou 0.8.0 des 4 et 5 octobre), 0.9.0 rouvrirait
   seule, au démarrage, le dernier espace utilisé et le mettrait à jour sans retour possible vers l'ancienne version :
   sauvegarde et copie des espaces à garder, puis « Changer d’espace » et fermeture avec l'ancienne version, d'abord.
   Aucun espace réel du propriétaire ne sert à cette recette.
2. **Même version** sur les deux postes (menu « Aide » → « À propos de Project OS » : « Project OS 0.9.0 »).
3. **Certificat du point** (PEM) : sur une machine dotée d'OpenSSL ≥ 1.1.1 (Git Bash de Git for Windows, ou une session
   Linux), `deploy/point/generer-certificat.sh <adresse IP ou nom de PC A> <dossier>` → `point.crt`, `point.key` et
   l'empreinte. Le nom n'est pas contrôlé quand l'empreinte est épinglée ; il sert de repère. Copier les deux fichiers sur
   PC A, hors de tout espace. L'outil n'est pas livré avec le produit.
4. **Pare-feu de PC A** : le point écoute sur le port choisi (8443 conseillé). Autoriser le trafic entrant sur ce port
   pour le réseau privé, à l'invite de Windows ou par une règle créée à l'avance (droits d'administrateur nécessaires,
   Windows). **Noter** qui a dû intervenir.
5. **Trois comptes fictifs** : `Camille` (administratrice, compte de PC A), `Dora` (rôle « Contributeur », compte de
   PC B), `Léa` (aucun rôle : invitée seulement, **second espace rejoint sur PC B**).
6. **Jetons** transportés à la main (papier) : un jeton est un secret ; jamais par messagerie.

## d) Étapes

### D1. Installation et version

- PC A et PC B : installer et lancer (`docs/VERIFICATION_WINDOWS.md` H1) ; « Aide » → « À propos de Project OS ».
- Attendu : écran d'accueil sur les deux postes ; « Project OS 0.9.0 » des deux côtés.
- ☐ PASS ☐ FAIL

### D2. Espace d'équipe, comptes, rôle et attribution sur PC A

Libellés : `src/renderer/features/access/MembersPage.tsx`, `RoleEditor.tsx`, `src/core/access/presets.ts` (seul le
rôle « Administrateur » est créé au passage en équipe ; « Contributeur » est un préréglage à copier).

- PC A : créer l'espace `Recette équipe` ; « Choisir « Complet » » ; « Membres et rôles » → « Passer en espace
  d’équipe… » → « Nom de votre compte » = `Camille` → « Passer en équipe ».
- PC A : onglet « Comptes » → « Nouveau compte » = `Dora` → « Créer le compte » ; de même `Léa`.
- PC A : onglet « Rôles » → « Nouveau rôle… » → « Nom du rôle » = `Contributeur`, « Partir de » = « Contributeur —
  Lectures ; création, modification … » → « Créer le rôle » → fenêtre « Rôle « Contributeur » » → « Enregistrer le rôle ».
- PC A : onglet « Attributions » → « Compte » = Dora, « Rôle » = Contributeur, « Portée » = « Tout l’espace » →
  « Attribuer ». Léa : aucune attribution.
- Attendu : « Espace d’équipe », « Compte courant sur ce poste : Camille » ; tableau « Attributions » : Dora.
- ☐ PASS ☐ FAIL

### D3. Point HTTPS sur PC A

Libellés : `src/renderer/features/hosting/HostingPage.tsx`, `src/backend/modules/hosting/service.ts`.

- PC A : « Point sur ce poste » → « Dossier du point » (« Choisir… », dossier vide hors de l'espace) → « Joignable
  depuis » = « les autres postes du réseau (HTTPS : certificat et clé exigés) » → « Port » = `8443` → « Certificat
  (PEM) » = chemin de `point.crt`, « Clé du certificat (PEM) » = chemin de `point.key` → cocher « Je confirme que ce
  poste hébergera les données de l’équipe sous ma responsabilité. » → « Créer et démarrer le point ».
- PC A : cadre « Jeton d’amorçage du point » : recopier le jeton (affiché une seule fois ; « Effacé de l’écran au bout
  de 60 s, même sans « J’ai noté le jeton » … » ; 43 caractères : lettres, chiffres, « - » et « _ ») → « J’ai noté le
  jeton ». Délai trop court : noter le fait, puis, dans « Point sur ce poste » : « Arrêter le point » (sans
  confirmation) → « Renouveler le jeton d’amorçage » → confirmer « Remplacer le jeton d’amorçage ? … » → recopier le
  nouveau jeton → « Démarrer le point » → confirmer « Démarrer le point sur ce poste ? … ». Le renouvellement n'est
  proposé que point arrêté (`HostingPage.tsx` ; refus « Le point est en marche : arrêtez-le d’abord. » de
  `src/backend/modules/hosting/service.ts`).
- PC A : relever, dans « Point de ce poste », « Adresse à configurer sur les postes » et « Empreinte SHA-256 du
  certificat ».
- Attendu : « État du point : en marche » ; badge « Non vérifié sous Windows » (état déclaré du point hébergé) ;
  « Chiffrement » = « HTTPS » ; empreinte de 64 caractères hexadécimaux, identique à celle du script.
- Noter : invite du pare-feu de Windows (texte, réseaux proposés, demande d'identifiants d'administrateur) et le choix fait.
- ☐ PASS ☐ FAIL

### D4. Adresse, empreinte et inscription de PC A

Libellés : `src/renderer/features/sync/SyncPage.tsx`, `CertificateField.tsx`,
`src/renderer/features/team-setup/PromoteWizard.tsx`, `src/backend/modules/sync/service.ts` (profil « Sur un poste
de l’équipe » ; une empreinte déjà épinglée est gardée pour la même adresse).

- PC A : « Point de synchronisation » → « Adresse » = `https://127.0.0.1:8443` → « Profil d’hébergement » = « Sur un
  poste de l’équipe » → « Empreinte du certificat du point (facultatif) » = empreinte de D3 → « Enregistrer l’adresse ».
  Attendu : « Empreinte épinglée pour cette adresse : … ».
- PC A : « Mise en place de l’équipe » (onglet « Faire de cet espace un espace d’équipe ») : étape 1, rien à faire
  (l'espace est en équipe depuis D2 : « Continuer sans sauvegarde » n'est plus affiché ; « Sauvegarder l’espace
  maintenant… » reste possible, mot de passe de 8 caractères au moins) ; étape 3 : « Adresse enregistrée :
  https://127.0.0.1:8443 … » ; étape 4 : « Jeton d’amorçage du point » = jeton de D3 → « Émettre le jeton… » sur
  Camille, Dora et Léa, un par un → pour chacun, fenêtre « Jeton du compte … » : recopier → « J’ai remis le jeton » ;
  étape 5 : « Jeton du compte de ce poste » = jeton de Camille → « Enregistrer le jeton sur ce poste » → « Inscrire ce
  poste au point ».
- **Délai** : chaque fenêtre « Jeton du compte … » se ferme d'elle-même 60 s après l'émission (« Effacé de l’écran au
  bout de 60 s, même sans « J’ai remis le jeton » … », `src/renderer/components/token-forget.ts`), et un jeton fait 43
  caractères (32 octets en base64url, `src/backend/sync-server/authority.ts`). Recopier sur papier sans tarder ; si le
  délai ne suffit pas, « Émettre le jeton… » de nouveau : le point ne garde qu'un jeton actif par compte, le précédent
  est révoqué. Pour Camille, dont le jeton sert sur PC A même, il peut être sélectionné et copié au clavier (Ctrl+C)
  puis collé à l'étape 5 : l'application ne l'efface alors pas (texte de la fenêtre) ; copier ensuite un autre texte.
  « Copier le jeton » ne convient pas à ce collage : la fermeture de la fenêtre vide le presse-papiers.
- PC A : « Point de synchronisation » → « Essayer la connexion ».
- Attendu : étape 5 « Jeton : jeton enregistré sur ce poste. Inscription : poste inscrit. » ; message « Point joint ».
- ☐ PASS ☐ FAIL

### D5. PC B rejoint l'équipe — épinglage réel

Libellés : `src/renderer/features/team-setup/JoinWizard.tsx`, `src/backend/modules/sync/service.ts` (messages de refus).

- PC B (compte standard) : accueil → cadre « Rejoindre une équipe depuis ce poste » → « Rejoindre une équipe… » →
  « Adresse du point à rejoindre » = `https://<adresse de PC A>:8443` → « Profil d’hébergement du point à rejoindre » =
  « Sur un poste de l’équipe » → « Jeton de votre compte » = jeton de Dora → « Dossier où placer l’espace rejoint » :
  « Choisir… » → `Documents` (le champ devient `…\Documents\Espace d’équipe`) → **sans** empreinte → « Rejoindre
  l’équipe ».
- Attendu : refus « Certificat du point non reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) : certificat autosigné, d’une
  autorité interne, expiré ou à un autre nom. Rien n’a été envoyé. … » ; aucun espace ouvert.
- PC B : recommencer avec une empreinte volontairement fausse (un caractère changé).
- Attendu : refus « Le certificat présenté par le point n’a pas l’empreinte épinglée sur ce poste : certificat du point
  changé, ou point usurpé. Rien n’a été envoyé (ni jeton ni donnée). … ».
- PC B : recommencer avec la **vraie** empreinte.
- Attendu : « Téléchargement de l’espace… » puis l'espace « Recette équipe » s'ouvre ; « Membres et rôles » → « Choisir
  mon compte » = Dora → « Utiliser ce compte » → « Compte courant : Dora » ; « Point de synchronisation » : « poste
  inscrit ».
- Noter : chemin complet affiché dans « Dossier où placer l’espace rejoint » (il suit le dossier Documents de Windows,
  redirection OneDrive comprise : `docs/VERIFICATION_WINDOWS.md` §3, point 6) ; durée du téléchargement ; un dossier
  a-t-il été laissé après les deux refus ? ; sortie de `icacls "<chemin relevé>"` (attendu : compte « recette » et
  SYSTEM seulement).
- ☐ PASS ☐ FAIL

### D6. Projet créé sur A, visible sur B

- PC A : « Nouveau projet » → « Méthode simple » → « Continuer » → `Recette deux PC` → « Créer le projet » ; « Point de
  synchronisation » → « Synchroniser maintenant ».
- PC B : « Synchroniser maintenant », puis « Projets ».
- Attendu : bandeau du type « N opérations envoyées, 0 refusée par le point, N reçues et appliquées » (accordé au nombre : « 1 opération envoyée », « 1 reçue et appliquée ») ;
  « Recette deux PC » dans la liste de PC B (reçu par le réseau).
- ☐ PASS ☐ FAIL

### D7. Écritures dans les deux sens

- PC A : projet « Recette deux PC » → onglet « Actions » → « + Action » → « Titre » = `Action de A` → « Créer » ;
  « Synchroniser maintenant ». PC B : « Synchroniser maintenant » ; ouvrir le projet.
- PC B : « + Action » → `Action de B` → « Créer » ; « Point de synchronisation » : regarder « Journal de ce poste »,
  puis « Synchroniser maintenant ». PC A : « Synchroniser maintenant ».
- Attendu : chaque action visible sur l'autre poste. « Journal de ce poste » de PC B : avant la synchronisation, une
  ligne `items.create`, compte Dora, état « à envoyer au point » ; après, la ligne quitte le tableau et le décompte
  « … synchronisées, 0 à envoyer, 0 refusées … » (« 1 synchronisée » à 1) compte une synchronisée de plus. Le tableau ne montre plus une
  opération synchronisée, sauf si elle a été redatée (« heure d’origine : … ») : `src/backend/modules/sync/service.ts`,
  `journal` ; constaté par essai le 2026-10-17.
- ☐ PASS ☐ FAIL

### D8. Conflit sur un même champ, arbitré à l'écran

Libellés : `src/renderer/features/sync/ConflictsSection.tsx`, `src/core/sync/conflicts.ts`, e2e `sync-conflicts.spec.ts`.

- PC A et PC B synchronisés. PC A : ouvrir « Action de A » → « Description » = `Version du poste A` → « Enregistrer ».
  PC B, **sans synchroniser** : même action → « Description » = `Version du poste B` → « Enregistrer ».
- PC A : « Synchroniser maintenant ». PC B : « Synchroniser maintenant ».
- Attendu sur PC B : bandeau avec « 1 refusée par le point » ; section « Conflits de synchronisation » : « 1 conflit à arbitrer … », « même champ modifié sur deux postes », tableau « Valeurs en conflit » avec les trois
  valeurs ; boutons « Garder la mienne », « Garder celle du point », « Saisir… ».
- PC B : « Garder la mienne » → « Aucun conflit à arbitrer pour le compte choisi sur ce poste. » ; « Synchroniser
  maintenant ». PC A : « Synchroniser maintenant ».
- Attendu : la description de PC B (`Version du poste B`) sur les deux postes ; rien n'est écrasé sans arbitrage.
  « Journal de ce poste » de B : la ligne `items.update` refusée reste (« refusée par le point (conservée ici, non
  synchronisée) », motif « Conflit : fields.description modifié aussi sur un autre poste depuis votre lecture … ») ;
  l'arbitrage envoie une **nouvelle** opération et l'ancienne reste présentée (`journalResolution`,
  `src/backend/modules/sync/service.ts` ; constaté par essai le 2026-10-17). Ce n'est pas un FAIL.
- ☐ PASS ☐ FAIL

### D8b. Notes générales d'une réunion modifiées sur les deux postes (UC-42)

Libellés : `src/renderer/features/sync/ConflictsSection.tsx`, `src/renderer/features/meetings/SessionPanel.tsx`.

- PC A et PC B synchronisés, avec une réunion de « Recette deux PC ». PC A : réunion → « Tenue » → notes générales →
  `Notes du poste A` → « Enregistrer les notes générales ». PC B, **sans synchroniser** : mêmes notes générales →
  `Notes du poste B` → « Enregistrer les notes générales ».
- PC A : « Synchroniser maintenant ». PC B : « Synchroniser maintenant ».
- Attendu sur PC B : section « Conflits de synchronisation » avec une carte « notes de la réunion », sans clé brute ni
  identifiant technique ; boutons « Garder la mienne », « Garder celle du point », « Saisir… ».
- PC B : « Saisir… » → écrire une valeur → « Enregistrer et envoyer la valeur choisie » ; « Synchroniser maintenant ».
  PC A : « Synchroniser maintenant ». Attendu : la valeur choisie sur les deux postes (convergence).
- Variante : si une carte propose « Prendre acte (reste sur ce poste, non synchronisée) », le choisir sur PC B ; noter ce
  que l'écran dit ensuite.
- ☐ PASS ☐ FAIL

### D8c. Dossier de récupération après un travail non retenu (UC-42)

Libellés : `src/renderer/features/sync/RecoveryFolder.tsx`.

- Après un retrait d'attribution, sur le poste concerné : cadre « Travail non retenu par l’équipe ».
- Attendu : le cadre est affiché ; effacer un travail gardé demande une confirmation qui commence par « Effacer … du
  dossier de récupération ? C’est définitif : le travail gardé ici ne pourra plus être consulté ni exporté. » ; les autres
  données de l'espace restent.
- ☐ PASS ☐ FAIL

### D9. Réunion et invitée : sa réunion et rien d'autre

Libellés : `src/renderer/features/meetings/MeetingsTab.tsx`, `Participants.tsx`, `AllMeetingsPage.tsx`,
`src/renderer/features/access/PermissionsTable.tsx`.

- PC A : projet « Recette deux PC » → onglet « Réunions » → « Planifier une réunion » → « Objet » = `Réunion réseau` →
  « Planifier » ; ouvrir R-1 (liste « Réunions du projet ») → onglet « Préparation (0) » → « Inviter un membre de
  l’équipe » = Léa → « Inviter le membre ». Attendu : « Membre invité — sa copie lui sera remise à la prochaine
  synchronisation » ; ligne Léa avec le badge « Membre ». « Synchroniser maintenant ».
- PC B : « Changer d’espace » → accueil → « Rejoindre une équipe… » → même adresse, profil et **vraie** empreinte →
  jeton de Léa → « Choisir… » → un **autre** dossier vide (par exemple `Documents\Espace invité`) → « Rejoindre
  l’équipe » ; « Membres et rôles » → « Choisir mon compte » = Léa → « Utiliser ce compte » ; « Synchroniser
  maintenant » si besoin.
- Attendu : « Membres et rôles » → « Mes permissions » : bloc « Réunions où ce compte est invité » : « Réunion réseau —
  …, projet « Recette deux PC » » et « Copies remises à ce poste à la synchronisation, en lecture seule. » ; menu
  « Réunions » : cadre « Réunions où je suis invité » ; « Projets » : **aucun** projet.
- ☐ PASS ☐ FAIL

### D10. Pièce jointe transmise par le réseau

Libellés : `src/renderer/features/meetings/SessionPanel.tsx`, `src/backend/modules/meetings/index.ts`
(`meeting_attachments` déclarée en fichiers gérés), `src/backend/modules/sync/service.ts` (bilan des fichiers).

- PC A : créer `ordre-du-jour.txt` (Bloc-notes, quelques lignes fictives) ; R-1 → onglet « Tenue » → « Pièces jointes » →
  « Parcourir… » → le fichier → « Joindre » → « Synchroniser maintenant ».
- PC B (espace de Dora : « Changer d’espace » → « Espaces récents ») : « Synchroniser maintenant » → projet → R-1 →
  « Tenue » → « Pièces jointes » → « Ouvrir » sur `ordre-du-jour.txt`.
- Attendu : bilan avec « … fichiers joints reçus » et/ou « … pièces jointes posées dans l’espace » (« 1 fichier joint reçu », « 1 pièce jointe posée » à 1) ; la pièce
  jointe s'ouvre avec un **contenu identique**.
- Noter : la copie invitée de Léa montre-t-elle la pièce jointe (cadre « Pièces jointes (n) » de la copie) ?
- **Point ouvert** : le texte de l'application « Limite de cette version : … les fichiers (documents, pièces jointes,
  enregistrements) ne le sont pas encore » (« Mise en place de l’équipe », étape 6) et la note « Limites » de « Point
  de synchronisation » contredisent ce transport, prouvé par les essais ; noter ce que voit la personne.
- ☐ PASS ☐ FAIL

### D11. Brouillon de compte rendu : deux sections écrites l'une après l'autre

Libellés : `src/renderer/features/meetings/MinutesPanel.tsx`, `src/core/meetings/config.ts` (type « Réunion » par
défaut : « Participants », « Faits et échanges », « Décisions et actions validées », « Propositions en attente »,
« Points incertains »). Résultats ci-dessous constatés par un essai temporaire sur la chaîne réelle (copie de
`tests/integration/collaboration-l7-preuve.test.ts`, appels faits comme l'écran, 2026-10-17, essai retiré ensuite).

- PC A : R-1 → onglet « Compte rendu » → « Générer le brouillon » → « Synchroniser maintenant ».
- PC B (Dora) : « Synchroniser maintenant » → R-1 → « Compte rendu » : le brouillon est là.
- PC A : section « Faits et échanges » = `Faits écrits par A` → « Enregistrer les corrections » → « Synchroniser
  maintenant ».
- PC B : **d'abord** « Synchroniser maintenant ». Attendu : bilan avec « 0 refusée par le point, 1 reçue et appliquée ».
- PC B : R-1 → « Compte rendu ». Attendu : « Faits et échanges » montre `Faits écrits par A` ; « dernière
  modification par Camille le … ».
- PC B : section « Propositions en attente » (texte généré : « Aucun élément. ») = `Attente écrite par B` →
  « Enregistrer les corrections » → « Synchroniser maintenant ». PC A : « Synchroniser maintenant ».
- Attendu : bilan de B « 1 opération envoyée, 0 refusée par le point … » ; bilan de A avec « 1 reçue et appliquée ». Sur A, R-1 → « Compte rendu » : `Faits écrits par A` **et** `Attente écrite par B` ; « dernière
  modification par Dora le … ». « Journal de ce poste » de B : aucune ligne refusée nouvelle ; le décompte garde
  « 1 refusée », celle de D8.
- Pourquoi B synchronise d'abord (code et essai) : l'écran enregistre sur la révision affichée (`rev: draft.rev`,
  `MinutesPanel.tsx`). Si B écrit sans avoir reçu la révision de A, le point rejoue l'opération sans jamais fusionner
  et la refuse, **même pour une autre section** (`saveMinutesDraft`, `src/backend/modules/meetings/service.ts`).
  Essai : bilan de B « 0 opération envoyée, 1 refusée par le point, 0 reçue et appliquée, 1 reçue non appliquée ici. », motif « Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez. » ; le texte de B
  n'atteint pas A. Ce refus est l'objet de D12, pas de D11.
- Limite : ce parcours ne passe **pas** par la fusion à trois voies. B enregistre sur la révision qu'il vient de
  recevoir : pose directe (essai : historique « Brouillon du compte rendu corrigé », sans « éditions simultanées
  fusionnées »). La fusion ne joue que si un poste enregistre sur une révision plus ancienne que la sienne. Or l'écran
  recharge la réunion à chaque ouverture et « Synchroniser maintenant » est sur une autre page : aucun parcours d'écran
  simple ne l'atteint (lecture du code ; **hypothèse** pour les parcours non essayés). Elle reste prouvée par des essais
  automatisés seulement, dont L7 pour la chaîne complète (§a).
- ☐ PASS ☐ FAIL

### D12. Brouillon de compte rendu : écritures concurrentes, refus lisible

Départ : l'état laissé par D11 (même brouillon sur les deux postes ; au journal de B, la seule ligne refusée est
celle de D8). Résultats constatés par le même essai que D11, refait avec D7 et D8 avant.

- PC A : « Faits et échanges » = `Faits corrigés par A` → « Enregistrer les corrections » → « Synchroniser maintenant ».
- PC B, **sans synchroniser** : **même** section (elle montre encore `Faits écrits par A`) = `Faits écrits par B en
  concurrence` → « Enregistrer les corrections » (accepté sur B : « Corrections enregistrées ») → « Synchroniser
  maintenant ».
- Attendu sur PC B (Dora) : bilan « 0 opération envoyée, 1 refusée par le point, 0 reçue et appliquée, 1 reçue non appliquée ici. » (`src/backend/modules/sync/service.ts`). « Journal de ce poste » :
  décompte « … 2 refusées … » et **une** ligne refusée de plus, en tête : `meetings.saveMinutesDraft`, compte Dora,
  état « refusée par le point (conservée ici, non synchronisée) », motif « Le brouillon a été modifié entre-temps.
  Rechargez-le puis recommencez. » (refus `CONFLICT` du rejeu, `src/backend/modules/meetings/service.ts`). La ligne
  `items.update` de D8 reste en dessous. Le
  brouillon de B garde `Faits écrits par B en concurrence` et `Attente écrite par B`. « Conflits de synchronisation » :
  aucun conflit nouveau (ce refus n'y est pas présenté).
- **Aucune** ligne « reçue du point, non appliquée ici » n'est attendue pour l'opération reçue : rédigée par Camille,
  elle appartient à un autre compte, et le journal ne montre que les opérations du compte choisi (CH-80, constat
  B-17 : `src/backend/modules/sync/service.ts`). Son seul signe sur B est le compteur du bilan.
- PC A (Camille) : « Synchroniser maintenant ».
- Attendu sur PC A : bilan « 0 opération envoyée, 0 refusée par le point, 0 reçue et appliquée. » ;
  brouillon : `Faits corrigés par A` et `Attente écrite par B` ; aucune opération refusée au journal de A. Rien ne
  signale la collision sur PC A : l'opération de Camille a été acceptée par le point ; celle de Dora, refusée, ne lui
  parvient pas. Rien n'est écrasé, d'un côté ni de l'autre.
- PC B : « Synchroniser maintenant » une seconde fois. Attendu (essai) : bilan « 0 opération envoyée, 0 refusée par le point, 0 reçue et appliquée. » ; le brouillon de B ne change pas et les deux lignes
  refusées restent.
  L'opération de A n'est pas rejouée : les deux postes gardent chacun leur texte.
- Noter : le texte de la section sur chaque poste après ces synchronisations, et ce que l'écran de B propose pour
  reprendre le texte du point (constat, sans verdict).
- ☐ PASS ☐ FAIL

### D13. Travail hors ligne, puis reprise

- PC B : couper le réseau (machine virtuelle : carte déconnectée) ; « + Action » `Action hors ligne` → « Créer » ;
  modifier « Action de B » ; « Synchroniser maintenant ».
- Attendu : bandeau « Point injoignable : … » (jamais de gel) ; « Journal de ce poste » : opérations « à envoyer au
  point ».
- PC B : rétablir le réseau → « Synchroniser maintenant ». PC A : « Synchroniser maintenant ».
- Attendu : les deux écritures sur PC A ; aucune opération perdue ni dupliquée au journal de B.
- ☐ PASS ☐ FAIL

### D14. Point arrêté puis relancé

- PC A : « Point sur ce poste » → « Arrêter le point ». PC B : « Synchroniser maintenant ».
- Attendu : « Point injoignable : … » ; opérations gardées.
- PC A : « Démarrer le point » → confirmer (boîte « Démarrer le point sur ce poste ? … »). PC B : « Synchroniser
  maintenant ».
- Attendu : synchronisation réussie à la **même adresse**, rien à reconfigurer sur B.
- ☐ PASS ☐ FAIL

### D15. Horloge décalée (facultatif)

- Seulement si le propriétaire l'accepte : avancer l'horloge de PC B de 6 minutes (réglage de Windows réservé à un
  administrateur ; l'hyperviseur peut la resynchroniser) ; saisir une action ; « Synchroniser maintenant ».
- Attendu : « Horloge de ce poste en avance de 6 min sur le point : les opérations saisies sont gardées « à envoyer »
  tant que l’horloge n’est pas corrigée. » ; après correction et synchronisation, l'action arrive sur PC A.
- ☐ PASS ☐ FAIL ☐ NON FAIT

### D16. Partage d'une transcription (R-35)

Libellés : `src/renderer/features/recordings/RecordingShares.tsx`, `RecordingsPage.tsx`.

- PC A (Camille) : « Enregistrements » → section « Partage entre postes (R-35) » → cadre « Autorisation de partage
  (responsable) » : cocher « Autoriser le partage des enregistrements à venir » → « Enregistrer l’autorisation » ;
  « Synchroniser maintenant ».
- PC A : notice et accord (`docs/VERIFICATION_WINDOWS.md` H6.3–H6.5, avec « Projet » = « Recette deux PC » et
  « Réunion » = « R-1 — Réunion réseau »), « Importer un fichier audio… » (fichier fictif), transcription locale
  (H7.1–H7.6 ; ici le réseau peut rester actif).
- PC A : fiche de l'enregistrement → cadre « Partage avec l’équipe (R-35) » → « Partager la transcription… » → aperçu
  « Transcription v1 — … » → « Partager avec l’équipe » → « Synchroniser maintenant ». Si l'aperçu répond « Aucune
  autorisation ne couvre cet enregistrement … » : « Demander l’autorisation de partager cet enregistrement », puis cadre
  « Demandes d’autorisation » → « Accepter », et recommencer.
- PC B (Dora) : « Synchroniser maintenant » → « Enregistrements » → « Copies reçues sur ce poste » : ligne
  « transcription partagée le … » → « Lire ».
- Attendu : texte identique à celui de A ; B n'a pas l'audio ; bilan de A avec « … contenus partagés déposés au point » (« 1 contenu partagé déposé » à 1), de B avec « … contenus partagés reçus ».
- ☐ PASS ☐ FAIL

### D17. Partage de l'audio

- PC A : même fiche → « Partager l’audio… » → aperçu « Audio — … (limite 96 Mo) » → « Partager avec l’équipe » →
  « Synchroniser maintenant ».
- PC B : « Synchroniser maintenant » → « Copies reçues sur ce poste » : ligne « audio » → « Ouvrir ».
- Attendu : l'audio s'ouvre dans le lecteur du poste et s'écoute ; fichier sous `files\recordings\share-copies\` de
  l'espace de B.
- ☐ PASS ☐ FAIL

### D18. Conservation portée par le partage, puis arrêt

- PC A : republier une transcription avec « Conservation du partage (jours) — vide : aucune règle » = `1` et
  « Justification (visible de toute l’équipe) » = texte fictif ; si « Application automatique de la conservation
  (responsable) » est activée, cocher « Retirer ce partage automatiquement à l’échéance (réglage du responsable) ».
- PC B : synchroniser → la copie indique « conservation jusqu’au … ».
- Attendu : avant l'échéance, aucun bouton « Retirer la copie échue » ; après l'échéance (lendemain), badge « échue » et,
  pour un compte responsable, « Retirer la copie échue » (ou retrait automatique si coché).
- PC A : « Arrêter le partage » sur l'un des partages → « Synchroniser maintenant » ; PC B : synchroniser.
- Attendu : état « arrêté (copies gardées) » côté partage ; noter l'état affiché de la copie sur B.
- ☐ PASS ☐ FAIL — noter les états affichés des deux côtés

### D19. Propositions extraites publiées en équipe (EC-54)

- Exige un fournisseur d'assistant activé (aucun n'est requis par cette recette ; aucun compte réel n'est demandé).
  Sans assistant, le cadre « Extraire des actions (propositions à valider) » affiche « Aucun assistant activé (section
  « Fournisseurs ») » : ☐ NON EXÉCUTÉE.
- Sinon : sur la transcription de D16, cadre « Extraire des actions (propositions à valider) » ; attendu : cadre
  « Propositions à publier dans l’équipe » → « Publier dans l’équipe » ; PC B : onglet « Propositions » du projet après
  synchronisation (libellés : `src/renderer/features/recordings/RecordingsPage.tsx`).
- ☐ PASS ☐ FAIL ☐ NON EXÉCUTÉE

### D20. Proposition de réunion décidée sur les deux postes (UC-33)

Libellés : `src/renderer/features/meetings/ReviewPanel.tsx`.

- Une réunion de « Recette deux PC » avec une proposition en attente (« Proposer une action ou une décision »), visible
  sur PC A et PC B après synchronisation.
- PC A : couper le réseau ; onglet « Propositions » → « Accepter ». PC B : même proposition → « Rejeter » → « Motif du
  rejet » → « Confirmer le rejet » ; « Synchroniser maintenant ».
- PC A : rétablir le réseau → « Synchroniser maintenant ». PC B : « Synchroniser maintenant ».
- Attendu : un seul résultat sur les deux postes, aucun élément en double, aucun message technique.
- ☐ PASS ☐ FAIL

### D21. Partage de projet entre comptes (UC-36)

Libellés : `src/renderer/features/access/SharingTab.tsx`, `MembersPage.tsx`.

- PC A (Camille, propriétaire du projet) : onglet « Partage » → « Donner accès » : « Personne » = Dora, « Accès » =
  Lecture ; « Synchroniser maintenant ». PC B (Dora) : « Synchroniser maintenant ». Dora a déjà le rôle « Contributeur » sur « Tout l’espace » (D2) : noter si le projet lui était visible **avant** « Donner accès ». Si oui, la visibilité ne prouve pas le partage : ☐ NON CONCLUANT pour cette ligne ; le niveau d’accès (étape suivante) reste à constater.
- PC A : « Accès de Dora » = Modification ; « Synchroniser maintenant ». PC B : « Synchroniser maintenant » : la
  modification est possible.
- PC A : « Membres et rôles » → « Comptes » → « Désactiver » sur Dora ; « Synchroniser maintenant ». PC B :
  « Synchroniser maintenant ».
- Attendu : Dora perd l'accès au projet sur PC B.
- ☐ PASS ☐ FAIL

### D22. Sortie de l'équipe (PC B)

À jouer en dernier : PC B quitte l’équipe et ne se synchronise plus ensuite. Pour rejouer D20 ou D21, reprendre D5 (rejoindre l’équipe).

Libellés : `src/renderer/features/sync/PointMoveLeave.tsx`, `src/core/access/catalog.ts` (capacité « Faire quitter
l’équipe à ce poste », absente du préréglage « Contributeur »).

- PC B (Dora) : « Point de synchronisation » → cadre « Sortie de ce poste de l’équipe ».
- Attendu : « Réservé aux comptes qui ont la permission « Faire quitter l’équipe à ce poste » : le compte utilisé ici ne
  l’a pas. … ».
- PC A : « Membres et rôles » → « Rôles » → « Nouveau rôle… » → « Nom du rôle » = `Sortie de poste`, « Partir de » =
  « Rôle vide (aucune permission) » → « Créer le rôle » ; « Ajouter une permission » : « Ce qui est accordé » = « Une
  capacité », « Capacité » = « Faire quitter l’équipe à ce poste (sync.leave) », « Portée » = « Tout l’espace (ou le
  projet de l’attribution) » → « Ajouter la permission » → « Enregistrer le rôle » ; « Attributions » : Dora, « Sortie
  de poste », « Tout l’espace » → « Attribuer » ; « Synchroniser maintenant ».
- PC B : « Synchroniser maintenant » → « Faire quitter l’équipe à ce poste… » → fenêtre « Faire quitter l’équipe à ce
  poste ? » (conséquences listées) → « Quitter l’équipe ».
- Attendu : message de résultat ; « État de ce poste : … ; aucune adresse de point » ; les opérations non envoyées
  restent au journal ; « Enregistrements » → « Copies reçues sur ce poste » : copies retirées (décision R-46 C) ; les
  autres données de l'espace restent.
- ☐ PASS ☐ FAIL

## Consignes de fin

Un FAIL bloque la conclusion « deux postes vérifiés ». À la fin : PC A « Point sur ce poste » → « Arrêter le point » ;
révoquer les jetons (« Mise en place de l’équipe », étape 4, « Révoquer… ») ; retirer la règle de pare-feu créée en c)4 ;
si rien ne doit rester, désinstaller et supprimer les espaces et le dossier du point sur chaque poste (ou restaurer
l'instantané de la machine virtuelle).

Critère de réussite : D1 à D14 (D8b et D8c compris) et D16 à D18, D20 à D22 PASS ; D15 et D19 facultatifs, jamais comptés comme PASS s'ils ne sont
pas faits.
