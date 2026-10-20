# Coédition : évaluation du serveur fourni avec le produit (tranche T12b, Q-SD-17)

Statut : **évaluation documentaire, à relire** (relecture adverse). Rédigée le 2026-10-20 par la session de domaine SD
(tranche `sd-T12b`), d'après la fiche `docs/conception/propositions-2026-10-17/sync-documents.md` v17 (T12b). **Reprise
le même jour (v2)** après une relecture adverse qui l'a refusée : verdict d'ONLYOFFICE passé à `non établi` (§10, avec
sa justification), faits du cas (ii) récrits sans constat tiré d'une source secondaire, sources séparées une par fichier.
**Reprise (v3)** après une seconde relecture adverse qui l'a refusée : verdict de Collabora passé lui aussi à
`non établi` (§10), par le même raisonnement que celui d'ONLYOFFICE ; une seule justification pour les deux verdicts ;
points (v) et (vi) du §10 récrits pour les deux serveurs ; exigence de Windows 11 ou Windows Server 2025 de Rancher
Desktop reportée au tableau du §2.1 et dans les deux lignes de verdict ; Redis réservé aux éditions commerciales au
moins depuis la 8.3.3 (§1.1). Aucun des deux verdicts n'est donc établi.
Aucun code. Cette note **ne décide rien** et **ne rédige aucun texte juridique**. Elle dit ce qui est établi, ce qui ne
l'est pas, et ce qu'il faut encore vérifier. Elle complète la note T12 (`docs/conception/COEDITION_LICENCES.md`), sans la
modifier. UC visé : UC-26 (coédition, D-SD-7, Q-SD-17).

## 0. Limites de l'évaluation et légende

**Légende** (reprise de la note T12) : **[V]** vérifié à une source publique ou au dépôt, relu par la session le
2026-10-20 ; **[S]** source secondaire (extrait de résultat de recherche, page non lue) ; **[N]** non vérifié ;
**[H]** hypothèse ; **[P]** proposition, non décidée ; **[C]** code du dépôt. **Règle de citation** (plus stricte que la
note T12) : après ce §0, chaque [V] est de la forme `[V, src-N]` (source définie à la section « Sources », avec son
adresse et sa date de lecture) ou est suivi d'un `fichier:ligne` du dépôt.

**Limites.**

- **Réseau.** Le conteneur ne joint que `raw.githubusercontent.com` (lu par `curl`), `github.com` (lu par WebFetch ; par
  `curl` seulement pour l'en-tête d'un fichier de version et `git ls-remote`) et `hub.docker.com` (API lue par `curl`).
  Le mandataire refuse (« CONNECT tunnel failed, response 403 », relevé le 2026-10-20) : `helpcenter.onlyoffice.com`,
  `download.onlyoffice.com`, `www.collaboraonline.com`, `learn.microsoft.com`, `nsis.sourceforge.io`, `aka.ms`. Tout fait
  de ces hôtes est [S] ou [N], jamais [V]. Les pages de documentation de Microsoft, Docker et Rancher sont lues dans
  leurs **dépôts de sources** sur GitHub (fichiers Markdown bruts), pas sur les sites publiés.
- **Aucun essai.** Aucun installateur n'a été lancé, aucun serveur démarré, aucune mémoire mesurée, aucun poste Windows
  utilisé. Les verdicts reposent sur des documents et du code lus. Seul un essai réel sur un PC Windows 10 ou 11
  ordinaire établirait qu'un serveur y fonctionne. C'est pourquoi les deux verdicts du §10 sont `non établi` : les
  documents lus établissent des conditions **nécessaires** (droits d'administrateur, WSL 2, virtualisation, version de
  Windows), pas qu'elles **suffisent**.
- **Versions.** Les fichiers de construction d'ONLYOFFICE sont lus à la branche `master` du dépôt
  `ONLYOFFICE/document-server-package` (tête `ff85db83`) **et** à l'étiquette de construction `v10.0.0.176`, la plus
  haute des étiquettes `v10.0.0.*` (`exe/common.iss` identique aux deux). Le code du serveur d'ONLYOFFICE est lu au
  commit `3e71b09` du sous-module `server`, celui que fixe l'étiquette `v10.0.0` du dépôt `ONLYOFFICE/DocumentServer`
  (tête de l'étiquette `16bac9f9`), et à `master` (`f037d2c4`). Rien ne prouve que le binaire publié a été construit
  exactement depuis ces révisions : c'est probable, non établi. Collabora est lu au miroir `CollaboraOnline/online.mirror`,
  branche `main` (`f4168b8c` ; la tête était `a8521584` aux reprises, où les fichiers relus pour la v2 et la v3 ont
  gardé leur nombre de lignes) ; la documentation de WSL à `MicrosoftDocs/WSL`, `main` (`50342fc5`).
- **Collecte reprise.** Un relevé de sources fait plus tôt le même jour par un autre agent
  (`…/scratchpad/sd/sources-t12b.md`) n'avait pas été relu par son auteur. Chaque fait marqué [V] ici a été relu par la
  session (fichier retéléchargé, ligne relue). Plusieurs numéros de ligne de ce relevé étaient décalés d'une ligne
  (`common.iss` plus long de 53 lignes à la relecture) ; ils sont corrigés ici. Les faits non relus restent [S] ou [N].
- **Point courant** (définition de la fiche, reprise telle quelle [P]) : un poste Windows 10 ou 11, 64 bits, qui fait
  tourner l'application Electron et y lance le point, installée par l'installateur **par utilisateur** ; sans Docker
  Desktop payant ; WSL 2 non activé au départ. Un point installé à part (conteneur, systemd, service Windows) est évalué
  aussi, mais ne tient pas lieu de point courant dans le verdict.
- **Rien de juridique.** Les questions au juriste sont formulées comme des questions. Les lectures de licence sont des
  lectures de la session, à faire confirmer.

## 1. Formes de diffusion

### 1.1 Ce que chaque serveur livre aujourd'hui

**ONLYOFFICE Docs, édition communautaire.**

- Version publiée : « ONLYOFFICE-DocumentServer-10.0.0 », marquée « Latest », datée « 12 Oct » (année non affichée)
  [V, src-8]. Actifs de cette version : `onlyoffice-documentserver.exe` (« 874 MB »), deux `.rpm`, deux `.deb`, les
  sources ; **aucun actif** dont le nom contient « prerequisites », « offline » ou « bundled » [V, src-9].
- Taille exacte de l'installateur Windows : **916 210 008 octets** (en-tête `Content-Length` après redirection)
  [V, src-10].
- L'installateur Windows (Inno Setup) exige les **droits d'administrateur** : `PrivilegesRequired=admin` (l. 164)
  [V, src-1]. Il accepte Windows 7 SP1 ou plus récent (`MinVersion=6.1sp1`, l. 168) en 64 bits seulement
  (`ArchitecturesAllowed=x64`, l. 143) [V, src-1]. Il installe dans `Program Files` (`{commonpf}`, l. 561), écrit des
  clés sous `HKLM` (l. 351-367) et installe **trois services Windows** par WinSW (`DsConverterSvc`, `DsDocServiceSvc`,
  `DsProxySvc`, l. 72, 79, 100 ; fichiers de service `Converter.xml`, `DocService.xml`, `Proxy.xml`, l. 77, 84, 99 ;
  `install` et `start` l. 455-462) [V, src-1]. Chacun de ces trois fichiers fixe le compte du service
  (`<serviceaccount><username>NT AUTHORITY\LocalService</username></serviceaccount>`, l. 9) et un **démarrage automatique
  avec Windows**, différé (`<startmode>Automatic</startmode>` l. 7, `<delayedAutoStart>true</delayedAutoStart>` l. 8)
  [V, src-51] [V, src-52] [V, src-53]. (Le `#define LOCAL_SERVICE` de `common.iss`, l. 70, ne sert qu'à la tâche
  planifiée de rotation des journaux, `schtasks /RU`, l. 472 [V, src-1].) Le service mandataire (nginx) écoute par
  défaut le **port 80** (`GetDefaultPort`, l. 778-781) [V, src-1].
- **Prérequis.** À l'étiquette `v10.0.0.176`, l'édition communautaire ne se voit plus proposer PostgreSQL, RabbitMQ,
  Redis ni Python : ces composants ne le sont que si l'édition est commerciale (`Check: IsCommercial`, l. 513-516)
  [V, src-2] ; `IsCommercial` ne vaut vrai que pour les éditions « developer » et « enterprise » (l. 1123-1129)
  [V, src-1]. Redis était déjà réservé aux éditions commerciales à la 9.3.1 (`Check: IsCommercial and not
  IsRedisInstalled and not UseLocalStorage`, l. 504) ; Python, PostgreSQL et RabbitMQ y étaient proposés sans cette
  condition (l. 501-503) [V, src-3] ; Redis l'était au moins depuis la 8.3.3 (même condition à l'étiquette `v8.3.3.23`,
  l. 488 ; `IsCommercial` y vaut vrai pour « developer » et « enterprise » seulement, l. 1017-1023) [V, src-54] ; la
  9.4.0 porte la condition pour les quatre (l. 508-511) [V, src-4]. Restent, pour l'édition communautaire :
  **OpenSSL** (composant fixe, s'il manque, l. 512) et WinAcme (facultatif, l. 511) [V, src-2], et les **deux runtimes
  Visual C++** (2013 et 2015-2022), ajoutés au démarrage de l'assistant (l. 714-718) [V, src-1]. La note T12 et la fiche
  (v16) listaient Erlang, RabbitMQ, PostgreSQL et Redis comme prérequis de Windows : c'est vrai des éditions payantes,
  plus de l'édition communautaire depuis la 9.4 (pour Redis, au moins depuis la 8.3.3).
- **Hors ligne.** L'installateur principal **télécharge** ses prérequis : variantes `Dependency_Add*` (OpenSSL depuis
  `download.onlyoffice.com`, `products.iss` l. 343-353) [V, src-5] ; il ne le fait qu'**hors mode silencieux** (l. 714,
  1488) [V, src-1]. En mode silencieux, rien n'est téléchargé : les prérequis doivent être déjà là. Le dépôt construit
  aussi un installateur « Prerequisites » qui **embarque** PostgreSQL, WinAcme, Redis, Erlang, RabbitMQ, OpenSSL, Python
  et les deux Visual C++ (`prerequisites.iss` l. 94-104, appels `Dependency_AddBundled*` l. 181-210), lui aussi en
  administrateur (l. 49) [V, src-6] ; cible `exe-pr` du `Makefile` (l. 51, 205, 339, 543-544) [V, src-7]. Cet installateur
  n'est **pas publié** parmi les actifs de la v10.0.0 [V, src-9] ; une publication sur le site de l'éditeur est citée par
  un extrait de recherche (« onlyoffice-documentserver-prerequisites.exe ») [S] ([guide Windows](https://helpcenter.onlyoffice.com/installation/docs-community-install-windows.aspx), page non lue) et reste [N].
  Pour l'édition communautaire, il embarque surtout des composants **qu'elle n'utilise plus** (PostgreSQL, RabbitMQ,
  Redis, Erlang, Python) [H, déduit des deux faits ci-dessus].
- **Composants tiers déclarés** (composants du serveur lui-même, à distinguer des prérequis). `3rd-Party.txt` du
  serveur (commit `3e71b09`) liste 16 composants (l. 3-111), surtout MIT, dont Hunspell sous « MPL 1.1/GPL 2.0/LGPL
  2.1 » (l. 59-63) [V, src-46] ; le paquet Windows y ajoute nginx et
  PostgreSQL (`exe/license/3rd-Party.txt`, entrées 20 et 21) [V, src-17]. Licences d'OpenSSL de FireDaemon et des
  runtimes Visual C++ de Microsoft, et leurs droits de redistribution : [N].

**Collabora Online, édition CODE.**

- Aucun serveur Online pour Windows n'a été trouvé [S] ([forum Collabora](https://forum.collaboraonline.com/t/how-to-setup-the-collabora-online-in-windows/2743), page non lue).
  Le dossier Windows du dépôt est « the Collabora Office Windows desktop app » (`windows/coda/README.md` l. 4)
  [V, src-21], l'application de bureau, pas le serveur. L'option de construction pour Windows de `configure.ac`,
  `--enable-windowsapp`, sert à construire cette application : « Use in Git Bash/MSYS2 (or WSL2) on a Windows PC where
  you will build the Windows app that works similarly to the iOS app » (l. 245-248) [V, src-39]. Qu'il faille donc
  WSL 2 ou un conteneur pour faire tourner le serveur sous Windows est [H, déduit de ces faits et de l'extrait du forum].
  Le serveur se construit sous Linux (`./autogen.sh
  --with-distro=CPLinux-LOKit-Dev`, README du miroir l. 117) [V, src-20].
- Forme publiée lisible d'ici : l'image `collabora/code`, étiquette `latest` mise à jour le 2026-10-09, **490 703 931
  octets** compressés pour `amd64` [V, src-47]. Paquets Linux de l'éditeur : non lus (hôte refusé) [N].
- Licence : en-tête MPL 2.0 (`COPYING`, l. 1-3) [V, src-22]. Parties tierces : les binaires « may be statically linked
  against » POCO (Boost), OpenSSL 3 (Apache 2.0), libpng, Zstandard, zlib et Expat (`THIRDPARTYLICENSES` l. 1, 12, 194,
  233, 266, 286 : liaison statique **possible**, pas affirmée) ; le même fichier porte aussi une police, Montserrat, sous
  SIL OFL 1.1 (l. 431-433) [V, src-23]. Paquets du système Linux contenus dans l'image ou dans une distribution WSL : [N].
- Marque « Collabora Online Development Edition (CODE) » : permission écrite requise pour l'usage dans un nom de produit,
  retrait des marques pour un binaire modifié [S] ([politique de marque](https://www.collaboraonline.com/trademark-policy/), page non lue).

### 1.2 Les quatre formes, rapportées à la lettre de Q-SD-17

Lettre de la décision : « je souhaite quelque chose intégré à l'outil dans l'installeur mais que cela reste gratuit »,
« Les deux, au choix de l'admin » [V, `docs/DECISIONS.md:177`].

| Forme | Rapport à la lettre | ONLYOFFICE | Collabora |
|---|---|---|---|
| **F2a**, paquet officiel non modifié **dans** l'installateur de Project OS, programme séparé (processus et port distincts, échanges HTTP seulement) | **applique la lettre** | l'installateur par utilisateur de Project OS lancerait un installateur qui exige l'élévation (UAC) et installe des services ; hors ligne : il faut embarquer aussi OpenSSL et les deux Visual C++ (§1.1) | il faudrait embarquer une distribution Linux (archive WSL) ou une image de conteneur, plus le paquet CODE ; WSL 2 doit être activé par un administrateur (§2.1) |
| **F2b**, installateur compagnon livré à côté (même page ou même support) | **s'écarte de la lettre** (fourni avec le produit, pas dans son installateur) | mêmes obligations que F2a ; un second fichier lancé en administrateur | mêmes obligations que F2a |
| **F1**, téléchargement à la source, à la demande de l'administrateur, vérifié par une empreinte publiée | **s'écarte de la lettre** (rien du serveur dans l'installateur ; Internet requis à l'installation) | le fichier publié existe (§1.1) ; empreinte publiée par l'éditeur : [N] | image publiée sur Docker Hub, empreintes des couches lisibles par l'API [H] |
| **F3**, version modifiée (marque, réglages compilés, correctifs) | à écarter ou non [P] | AGPL §13 et article 7 s'appliquent (ci-dessous) | MPL §3.2 et marque (ci-dessous) |

**Obligations lues dans les licences** (lectures de la session, à confirmer par le juriste) :

- AGPL v3 d'ONLYOFFICE, fichier `LICENSE` de `DocumentServer` : §5, « Inclusion of a covered work in an aggregate does
  not cause this License to apply to the other parts of the aggregate » (l. 229-231) [V, src-11] ; §6, transmettre le
  code objet à condition de transmettre aussi « the machine-readable Corresponding Source » (l. 233-237) [V, src-11] ;
  §13, l'offre de la source aux utilisateurs à distance vaut « if you modify the Program » (l. 540-546) [V, src-11].
- Conditions additionnelles d'ONLYOFFICE (article 7, l. 666-720) : conserver les mentions ; « Modified versions of the
  Program must carry prominent notices stating that they have been modified » (l. 685) ; mentions affichées dans une
  interface « accessible and prominently visible » (l. 693) ; aucun droit sur les marques, noms et logos (l. 703-706) ;
  contenus non logiciels sous CC BY-SA 4.0 (l. 716) [V, src-11].
- MPL 2.0 (texte lu dans un dépôt tiers, `COPYING` de Collabora n'en portant que l'en-tête) : §3.2(a), la forme
  exécutable distribuée « must also be made available in Source Code Form » (l. 178) ; §3.3, « You may create and
  distribute a Larger Work under terms of Your choice », sous réserve de respecter la licence pour les fichiers couverts
  (l. 191) [V, src-24].
- F1, précédent du dépôt : « WinSW n'est pas distribué par le projet : l'exploitant le télécharge lui-même »
  [V, `deploy/point/windows/project-os-point.xml:5-7`]. Question ouverte : en F1, qui « transmet » au sens de l'AGPL §6 et
  de la MPL §3.2, et quelles mentions (article 7) restent à afficher dans l'écran de coédition.
- Pour chaque forme livrée (F2a, F2b) : sources offertes (où, combien de temps), mentions dans un « À propos » de
  l'écran de coédition, nom et marques (« aucun droit » sur ONLYOFFICE ; nom « Collabora ») : questions au juriste
  (rangée n° 18).

### 1.3 Règle de licence du dépôt et son précédent

- Règle 2 : « Copyleft fort (GPL/AGPL) exclu des composants distribués sans décision explicite »
  [V, `docs/DEPENDENCIES.md:166-167`]. Règle 4 : revue consignée et liste `SHIPPED`
  [V, `docs/DEPENDENCIES.md:169-170`].
- Précédent : **R-FONC002-ONE** accorde l'exception MPL « exclusivement » au lecteur ONE, « sans extension globale aux
  composants MPL », avec « accès aux sources couvertes correspondantes obligatoires » [V, `docs/DECISIONS.md:79`].
- Ligne « Éditeur Office intégré (UC-26) » : revue par Q-SD-17, « Non adopté tant que l'avis juridique […] et
  l'évaluation technique […] ne sont pas faits » [V, `docs/DEPENDENCIES.md:182`].
- **Lecture [P], soumise au juriste et à la relecture** : Q-SD-17 (« Remplace, pour la coédition, la ligne « Éditeur
  Office intégré (UC-26) » de `DEPENDENCIES.md` […], sous réserve de cet avis ») tient lieu de la décision explicite
  qu'exige la règle 2, pour ONLYOFFICE (AGPL) comme pour Collabora (MPL 2.0), sous réserve de l'avis. L'exception ONE ne
  s'étend pas à eux. Il leur faut une exception propre, aussi bornée que `ONE_MPL_EXCEPTION` : version, empreinte du
  fichier livré, emplacement des sources, avis juridique.

### 1.4 Contrôles de construction du dépôt

- Constat : `PERMISSIVE` ne contient ni AGPL ni MPL [V, `scripts/licences-lib.mjs:6`] ; `SHIPPED` ne liste que des
  paquets npm [V, `scripts/licences-lib.mjs:13`] ; `ONE_MPL_EXCEPTION` borne le seul lecteur ONE (version, révision,
  archive, empreintes) [V, `scripts/licences-lib.mjs:17-22`] ; `bundle-net.mjs` refuse un paquet regroupé hors des
  composants distribués ou sans licence permissive [V, `scripts/bundle-net.mjs:26-27`] ; `check-licenses.mjs` inventorie
  les composants embarqués [V, `scripts/check-licenses.mjs:1-4`] ; `check-package.mjs` n'inspecte que `app.asar`, les
  fichiers d'essai et des dossiers nommés de `resources/` [V, `scripts/check-package.mjs:1-16`].
- Conséquence [H, déduite de ces lignes] : un serveur copié par `extraResources` ne serait ni refusé ni inventorié.
- Ce qu'il faudrait ajouter (COORD, dans T13s ; la note ne l'écrit pas) [P] : une entrée d'inventaire du serveur
  (nom, version, empreinte SHA-256 du fichier livré, licence, emplacement de la source correspondante) bornée comme
  `ONE_MPL_EXCEPTION` ; un contrôle du paquet qui exige ce fichier à l'endroit prévu avec cette empreinte, et ses avis
  de licence (`LICENSE`, `3rd-Party.txt` ou `THIRDPARTYLICENSES`) ; le même contrôle pour chaque prérequis embarqué
  (OpenSSL, Visual C++, distribution Linux) ; un refus de tout autre fichier exécutable inconnu sous ce dossier.
  `scripts/check-package.mjs` est modifié sans validation dans un arbre de la coordination selon le relecteur de la v16
  (fiche, §1.4) : à relever au moment A de T13s.

### 1.5 Rangée n° 18 du tableau juridique

La rangée n° 18 « Serveur de coédition fourni (Q-SD-17) » est ajoutée au tableau de
`docs/juridique/POINTS_A_VALIDER_LICENCE.md`. Elle pose, sous forme de questions : F2a, F2b, F1 et F3 pour ONLYOFFICE
(AGPL v3 et article 7) et pour Collabora (MPL 2.0 et parties tierces) ; les licences des prérequis embarqués et celles
des composants tiers du serveur lui-même ;
la compatibilité avec D-16 et D-29 ; le lien entre le connecteur de T13 et un serveur AGPL (note T12, §5) ; la portée de la
« décision explicite » de la règle 2 ; le renvoi aux rangées n° 10 (composants tiers) et n° 12 (mises à jour et
sécurité). **Signalé à la coordination, non corrigé** : deux rangées portent le numéro 17 (lignes 59 et 60 du
fichier) [V, `docs/juridique/POINTS_A_VALIDER_LICENCE.md:59-60`].

## 2. Plateformes et flux réseau, dans les deux sens

### 2.1 Où tourne chaque serveur

**Prérequis communs lus.**

- WSL : « You must be running Windows 10 version 2004 and higher (Build 19041 and higher) or Windows 11 » (l. 16) ;
  « Open PowerShell in **administrator** mode […] enter the wsl --install command, then restart your machine » (l. 20)
  [V, src-26]. Installation manuelle : activer « Virtual Machine Platform », « Your machine will require virtualization
  capabilities », PowerShell « as Administrator » (l. 44-46) [V, src-27]. Installation hors ligne : MSI de WSL puis
  `dism.exe` dans une fenêtre « with admin privileges » (l. 170) [V, src-26].
- Import d'une distribution depuis une archive : `wsl --import <Distro> <InstallLocation> <FileName>` (l. 84) ; on y
  est « root » par défaut (l. 98) [V, src-28]. La page ne parle pas de droits d'administrateur pour l'import ; qu'un
  utilisateur sans droits puisse importer une distribution **une fois WSL activé** est [H], à essayer.
- Docker Desktop : installation par utilisateur « does not require administrator privileges to install or update »
  (l. 35), fond WSL 2 (l. 55), Windows 10 ou 11 « Enterprise, Pro, or Education » (l. 62-63), « 8GB system RAM »
  (l. 70), virtualisation dans le BIOS (l. 71) [V, src-30] ; « Paid subscriptions are also required for government
  entities » (l. 5) [V, src-31]. Une structure est concernée [H].
- Rancher Desktop (Apache 2.0) [V, src-32] : Windows 11 ou Windows Server 2025 (l. 91-95), WSL « must be installed prior
  to running the Rancher Desktop installer » (l. 99-100), droits d'administrateur pour le service privilégié, sans lequel
  les services ne sont exposés que sur `127.0.0.1` (l. 114-116) ; la même liste d'exigences demande une « Persistent
  internet connection » (l. 97), ce qui gêne un poste ou un réseau sans accès à Internet [V, src-34]. Podman Desktop
  (Apache 2.0) [V, src-33] : WSL 2 ou Hyper-V et droits d'administrateur pour les activer [S] ([doc Red Hat](https://docs.redhat.com/en/documentation/red_hat_build_of_podman_desktop/0.9/html-single/install_on_windows/index), page non lue).
- **Non évalué** : un moteur de conteneur libre installé **dans** une distribution WSL 2 (Docker Engine ou Podman en
  ligne de commande, sans Docker Desktop ni Rancher Desktop) [N]. Il garde les conditions de WSL 2 (activation par un
  administrateur, virtualisation) et ajoute un moteur à installer et mettre à jour dans la distribution ; sa licence et
  son fonctionnement sur un point courant restent à lire et à essayer.
- **Ce qui reste une hypothèse dans les deux voies Linux** : qu'un serveur Linux (paquet `.deb` d'ONLYOFFICE, CODE)
  fonctionne dans une distribution WSL 2 sur un point courant [H, non essayé]. Pour CODE, l'essai porte au moins sur les
  cages des processus enfants (« chroot jails for the child processes », `coolwsd.xml.in` l. 87), les capacités qu'elles
  demandent (`capabilities`, l. 304) et le montage de leur arborescence (`mount_jail_tree`, l. 88) [V, src-18], et sur le
  démarrage du service dans la distribution (systemd sous WSL) ; pour ONLYOFFICE, sur ses services et sa base de données
  dans la distribution.

**Tableau, sur un point courant puis sur un point installé à part.**

| Cas | ONLYOFFICE | Collabora |
|---|---|---|
| Point courant, **natif** Windows | installateur Windows : **administrateur** à l'installation et à chaque mise à jour, trois services Windows à démarrage automatique (§1.1) ; l'installateur accepte Windows 7 SP1 ou plus en 64 bits (§1.1) ; un extrait de la documentation de l'éditeur cite « 64-bit Windows Server 2016 or higher » [S] ([exigences Windows](https://helpcenter.onlyoffice.com/installation/docs-community-sys-reqs-windows.aspx), page non lue) ; fonctionnement sur Windows 10 ou 11 : **ni établi ni exclu** [N] | aucun serveur natif [S] |
| Point courant, **WSL 2** | possible avec un paquet Linux (`.deb`, §1.1) [H, non essayé] ; WSL 2 activé par un administrateur, virtualisation, Windows 10 version 2004 ou plus, ou Windows 11 | même chose, avec CODE [H, non essayé] |
| Point courant, **conteneur** | Docker Desktop payant pour une administration ; Rancher ou Podman Desktop : WSL 2 ou Hyper-V activé par un administrateur ; Rancher : Windows 11 ou Windows Server 2025 seulement (donc pas sous Windows 10), connexion à Internet permanente ; moteur libre dans une distribution WSL 2 : non évalué [N] | idem |
| Point **installé à part** (Linux, conteneur) | paquets Linux et image publiés (§1.1) [H : fonctionnement non essayé] | image publiée [H : idem] |

### 2.2 Sens poste → serveur

- ONLYOFFICE : la page charge `https://documentserver/web-apps/apps/api/documents/api.js` « Where `documentserver` is
  the name of the server with ONLYOFFICE Docs installed » (l. 14, 17) ; le constructeur remplace l'élément par une
  `<iframe>` « that loads the editor from the ONLYOFFICE Docs server » (l. 40) [V, src-13] ; le « Document editor »,
  côté client, « communicates with the **document editing service** » (l. 16) [V, src-45]. Collabora : le processus
  parent de `coolwsd` est « the one keeping open the Websocket connections to the clients » (l. 1382-1383) ; session
  WebSocket par document « /cool/ws » (l. 1971) [V, src-19].
- Donc **chaque poste** qui coédite doit joindre le serveur, pas seulement le point [H, déduit de ces lignes].
- **Voie (a), relais par le point.** Le point écoute la boucle locale par défaut ; hors de la boucle locale, il exige un
  certificat et sa clé [V, `src/core/contracts/api/hosting.ts:32`] [V, `src/backend/modules/hosting/service.ts:348-351`].
  Un point qui sert une équipe est donc déjà en HTTPS sur le réseau. Il relaierait HTTP et WebSocket vers le serveur
  resté sur la boucle locale. Réglages lus côté Collabora : `server_name`, « May be specified when behind a
  reverse-proxy » (l. 90) ; `ssl.termination`, « Connection via proxy where coolwsd acts as working via https, but
  actually uses http » (l. 276) ; `proxy_prefix` « should not be used in a production environment » (l. 268-269)
  [V, src-18]. « If SSL is enabled in either Online or the integration, both must have SSL enabled » (README l. 75-77)
  [V, src-20]. Côté ONLYOFFICE : en-têtes `X-Forwarded-Proto` et `X-Forwarded-Host`, chemin virtuel [S]
  ([guide mandataire](https://helpcenter.onlyoffice.com/installation/docs-community-proxy.aspx), page non lue).
  Débit et mémoire du relais : [N].
- **Voie (b), écoute réseau du serveur en HTTPS.** Port ouvert sur le poste du point, règle du pare-feu Windows (droits
  d'administrateur [H]), second certificat. Le mandataire nginx d'ONLYOFFICE écoute le port 80 par défaut (§1.1) :
  sans réglage, il serait joignable en HTTP clair [H : adresse d'écoute de `ds.conf` non lue].
- **Fenêtre Electron.** L'épinglage du certificat du point n'existe que pour le transport du poste
  [V, `src/backend/modules/sync/service.ts:668-688`] [V, `src/backend/modules/sync/service.ts:334`]. Aucun code ne
  vérifie un certificat pour une fenêtre (`grep -rn "setCertificateVerifyProc\|certificate-error" src` : rien, relu le
  2026-10-20). Un certificat autosigné serait refusé par la fenêtre qui charge l'éditeur [H] : il faut un mécanisme
  d'épinglage pour la fenêtre (T13s, COORD).

### 2.3 Serveur sous WSL 2 ou dans un conteneur : qui joint quoi

Faits lus : mode NAT par défaut (l. 12) ; Windows joint un service de Linux par `localhost` (l. 60-62) ; Linux joint
Windows : « you need to use the IP address of your host machine » (l. 66) ; WSL 2 a « its own unique IP address » et l'accès depuis le
réseau passe par `netsh interface portproxy` (l. 90-95) ; mode « mirrored » « On machines running Windows 11 22H2 and
higher » (l. 125), boucle locale dans les deux sens (l. 54, 130) ; pare-feu Hyper-V réglé « with admin privileges »
(l. 136), actif par défaut sous Windows 11 22H2 avec WSL 2.0.9 ou plus (l. 160) [V, src-29]. Clé `networkingMode`,
`NAT` par défaut (`wsl-config.md` l. 250) [V, src-35].

| Mode | Point → serveur | Poste du réseau → serveur | Serveur → point | Droits |
|---|---|---|---|---|
| NAT (défaut) | `localhost` | voie (a) : par le point ; voie (b) : `netsh interface portproxy` | adresse IP de l'hôte (pas `localhost`) : le point doit écouter une adresse non locale, donc en HTTPS ; le serveur doit **accepter le certificat du point** (souvent autosigné) et ce certificat doit couvrir l'adresse de l'hôte vue de la machine virtuelle (interface vEthernet) ; pare-feu de l'interface virtuelle [H] | activation WSL : administrateur ; `portproxy` : administrateur [H] |
| mirrored | `127.0.0.1` | accès direct (pare-feu Hyper-V à régler) | `127.0.0.1` | Windows 11 22H2 ou plus ; règles Hyper-V : administrateur |
| conteneur (Rancher, Podman) | port publié sur `127.0.0.1` | sans service privilégié : non (`127.0.0.1` seulement, Rancher) | adresse de l'hôte vue du conteneur [N] | WSL 2 ou Hyper-V : administrateur ; service privilégié : administrateur |

### 2.4 Sens serveur → point

Voir la section 7.

## 3. Mémoire et disque

| Élément | Mémoire | Disque | Niveau |
|---|---|---|---|
| ONLYOFFICE, image Linux | « 4 GB or more » de RAM, « at least 2 GB » d'échange | « at least 2 GB of free space » | [V, src-36] |
| ONLYOFFICE, Windows | 2 Go au minimum, 4 Go dans le tableau de dimensionnement | 40 Go | [S] (page d'exigences Windows, non lue) |
| Collabora | environ 1 Go plus 30 à 100 Mo par utilisateur | [N] | [S] ([fil Nextcloud](https://help.nextcloud.com/t/system-requirements-for-collabora-online/30694/3), non lu) |
| Machine virtuelle WSL 2 | au plus « 50% of total memory on Windows » par défaut ; échange : 25 % (l. 237, 242) | archive de la distribution [N] | [V, src-35] |
| Docker Desktop | « 8GB system RAM » | — | [V, src-30] |
| Relais du point (voie (a)) | [N] | — | — |
| Application Project OS | mémoire en marche : [N] | moteur de transcription ≈ 0,4 Gio dans l'installateur | [V, `scripts/check-package.mjs:47`] |

Conséquence [H] : sur un poste de 8 Go, un serveur qui demande 4 Go à côté de l'application et du point laisse peu de
marge ; le serveur fourni vise plutôt un poste de point de 16 Go. À mesurer sur un poste réel (T13s).

## 4. Taille de l'installateur

- Limite de NSIS : environ 2 Go [S] ([wiki NSIS](https://nsis.sourceforge.io/I_get_an_error_when_compiling_large_installers), page non lue).
- Moteur de transcription déjà livré : « ~400 Mo dans l'installateur » [V, `docs/DEPENDENCIES.md:183`].
- **Diffusion en morceaux** : l'installateur Windows est découpé en morceaux de moins de 30 Mo pour une « limite de
  transfert de fichiers vers l'utilisateur » [V, `scripts/split-installer.mjs:1-2`], de 28 Mio chacun
  [V, `scripts/split-installer.mjs:10`].

| Fichier livré en F2a ou F2b | Taille | Morceaux de 28 Mio ajoutés | Niveau |
|---|---|---|---|
| `onlyoffice-documentserver.exe` 10.0.0 | 916 210 008 octets (≈ 873,8 Mio) | 31,2, soit 32 à lui seul | [V, src-10] (calcul de la session) |
| OpenSSL (FireDaemon 3.3.0) et deux runtimes Visual C++ | [N] (hôtes refusés) | [N] | — |
| installateur « Prerequisites » (`exe-pr`) | [N] : non publié, non construit (Inno Setup sous Windows) | [N] | — |
| image `collabora/code` (`amd64`, compressée) | 490 703 931 octets | 16,7, soit 17 | [V, src-47] (calcul) |
| image `onlyoffice/documentserver` 10.0.0 (`amd64`, compressée ; voie WSL 2 ou conteneur) | 943 360 187 octets | 32,1, soit 33 | [V, src-48] (calcul) |
| archive d'une distribution WSL avec CODE | [N] | [N] | — |

**Taille d'une F2a hors ligne.** ONLYOFFICE : 916 210 008 octets plus OpenSSL et les deux Visual C++ (non mesurés) ;
ajoutés au moteur de transcription (~0,4 Go), le total resterait sous 2 Go si ces trois fichiers font moins de quelques
centaines de Mo [H]. Collabora : non établie (archive WSL non construite). Pour la personne qui installe, F2a ajouterait
au moins 32 morceaux pour ONLYOFFICE, au moins 17 pour Collabora [H : une image n'est pas une archive WSL], à
télécharger et réassembler.

Conséquence : un seul installateur pour tous qui embarque les deux serveurs approcherait la limite [H] ; F2b et F1
s'écartent de la lettre de Q-SD-17 (**cas (iv)**, §10).

## 5. Mises à jour de sécurité du serveur fourni

- **Rythme lu.** ONLYOFFICE : 10.0.0 « 12 Oct », 9.4.0 « 19 May », 9.3.1 « 03 Mar », 9.3.0 « 24 Feb », 9.2.1
  « 17 Dec », 9.2.0 « 01 Dec », 9.1.0 « 14 Oct » [V, src-8] : rythme irrégulier, de quelques jours à près de cinq mois entre deux versions (9.4.0 en
  mai, 10.0.0 en octobre ; calcul de la session). CODE : étiquettes `26.04.2.4.1` (2026-07-23), `26.04.3.1.1`,
  `26.04.3.2.1`, `26.04.4.1.1`, `26.04.4.2.1` et `26.04.5.1.1` (2026-10-09), soit une toutes les une à trois semaines
  [V, src-25].
- **Avis de sécurité.** ONLYOFFICE : « This project has not set up a SECURITY.md file yet », « There aren't any
  published security advisories » sur GitHub [V, src-43] ; page de l'éditeur : [N]. Collabora : avis publiés sur
  GitHub, dont, page 1, une injection de commande sans authentification dans le mandataire `richdocumentscode`
  (« Critical », 14 octobre 2026), une conversion sans authentification qui pouvait lancer des macros (CVE-2026-77276,
  « High », 3 septembre 2026) et une écriture de fichier par un serveur WOPI malveillant (CVE-2025-27791, « High »)
  [V, src-37]. **Ce que vise chacun** : l'avis « Critical » porte sur le paquet `richdocumentscode` (le serveur CODE
  intégré de Nextcloud, par son `proxy.php`), versions « < 26.4.303 », et dit « Standalone Collabora Online servers are
  not affected » [V, src-49] : il ne vise pas `coolwsd` tel que Project OS le fournirait. CVE-2026-77276 vise le
  serveur lui-même (paquet « CollaboraOnline/online », point d'entrée `/cool/convert-to` « unauthenticated »), versions
  « < 25.04.12.3 » et « < 26.04.2.2 », corrigé en 25.04.12.3 et 26.04.2.2 [V, src-50] ; l'image `latest` lue au §1.1
  a la même empreinte (`sha256:bb8f3c9c…`) que l'étiquette `26.04.5.1.1` [V, src-47] [V, src-25].
- **Comment un correctif arrive.** Le produit n'a pas de mise à jour automatique
  [V, `docs/DECISIONS.md:65`] [V, `electron-builder.yml:74-76`] ; ADR-0009 vise une installation « dans le profil
  utilisateur sans droits administrateur » [V, `docs/ARCHITECTURE_DECISIONS.md:101-103`].

| | (α) nouvel installateur de Project OS | (β) paquet de l'éditeur, installé par l'administrateur |
|---|---|---|
| Version qui tourne | celle livrée par Project OS | celle de l'éditeur, qui diverge de celle livrée |
| Délai | rythme du produit : une faille reste ouverte jusqu'au prochain installateur | rythme de l'éditeur |
| Politique | conforme à H-05 et R-05 (mises à jour manuelles par un nouvel installateur) | change la politique confirmée : **cas (v)** |
| Avis et sources | ceux de la version livrée | ceux de la version installée, à tenir par l'administrateur |
| Élévation | ONLYOFFICE natif : administrateur à chaque mise à jour (§1.1) ; WSL : mise à jour dans la distribution [H] | idem |

- **Qui tranche** [P] : (α) est la voie par défaut ; retenir (β) revient au propriétaire (**cas (v)**). La rangée n° 12
  doit dire si (α) suffit au regard du règlement (UE) 2024/2847 pour un composant livré dans l'installateur
  [V, `docs/juridique/POINTS_A_VALIDER_LICENCE.md:54`].
- Qui met à jour : l'administrateur du point [P]. Avertissement **sans appel réseau d'office** : vérification lancée par
  l'administrateur, facultative [P]. Si le produit n'est plus mis à jour, le serveur ne l'est plus non plus en (α) [H].
- Mesure de base [P] : en voie (a), le serveur n'écoute que la boucle locale. Elle ne remplace pas les mises à jour.

## 6. Limites des éditions gratuites

**ONLYOFFICE.**

- Qualification de l'éditeur : tableau des éditions, édition communautaire « up to 20 recommended » (ligne « Number of
  users »), au `Readme.md` de l'étiquette `v10.0.0`, l. 79 [V, src-44], et sur la page du dépôt [V, src-12]. C'est une
  **limite recommandée**, lue au fichier de la version publiée.
- Code de la version publiée : au commit `3e71b09` (sous-module `server` de l'étiquette `v10.0.0`), la licence libre
  prend `connections: constants.LICENSE_CONNECTIONS_OS` (l. 54) [V, src-14], fixé à `0x7fffffff` (l. 96)
  [V, src-15]. Aucune limite dure dans le code source de la version publiée. Le binaire publié n'a pas été inspecté [N].
  La levée de la limite de 20 connexions à la 9.4 est rapportée par la presse [S] ([linuxiac](https://linuxiac.com/onlyoffice-docs-9-4-removes-community-connection-limit/), page non lue).
- WOPI dans l'édition communautaire : la clé `wopi.enable` (`false`) est dans la configuration par défaut du code de la
  version publiée (l. 253-254) [V, src-16]. Sa présence dans le binaire : [N].

**Collabora CODE.**

- Qualification de l'éditeur sur la version publiée : « Collabora Online Development Edition – an awesome, Online Office
  suite image suitable for home use », « This Docker image is aimed at home users » [V, src-38].
- « not recommended for production », « 10 documents, and 20 connections » : [S] ([fil Nextcloud](https://help.nextcloud.com/t/collabora-document-limitation-by-purpose-10docs-20connections/4425), page non lue).
- Code : l'aide de `--with-max-connections` dit « Def: 20 » et celle de `--with-max-documents` « Def: 10 » (l. 523-529),
  mais le code fixe `MAX_CONNECTIONS=9999` et `MAX_DOCUMENTS=9999` sauf option à la compilation (l. 1397-1411)
  [V, src-39]. Les options de compilation de l'image publiée : [N].

Effet sur la ligne « Limites gratuites » (§10) : pour les deux serveurs, une qualification restrictive est lue sur la
version publiée (« up to 20 recommended » ; « suitable for home use »). C'est l'exemple même que la fiche range sous
« restreignent le choix ».

## 7. Sens serveur → point : lecture et rappel d'enregistrement

- Rappel de la note T12 : le service d'édition **télécharge lui-même** le fichier et rappelle une adresse de
  l'intégrateur ; le poste de bureau n'est pas joignable ; le point est la seule brique joignable
  [V, `docs/conception/COEDITION_LICENCES.md:99-103`].
- **ONLYOFFICE, adresses privées.** Dans le code de la version publiée (commit `3e71b09`) : `externalRequest.directIfIn`
  `{ "allowList": [], "jwtToken": true }` (l. 304-307) et `action.blockPrivateIP: true` (l. 310) ;
  `request-filtering-agent` `allowPrivateIPAddress: false`, `allowMetaIPAddress: false` (l. 463-466) [V, src-16].
  `isAllowDirectRequest` laisse passer une adresse portée par le jeton JWT (l. 268-284) ; sinon, le filtre d'adresses
  privées s'applique (l. 288-298) [V, src-40]. Les adresses de lecture et de rappel doivent donc figurer dans la
  configuration **signée par le point** (T13) [H, déduit].
- **ONLYOFFICE, filtre d'hôtes WOPI.** La documentation dit : « Starting from version 10.0, […] ONLYOFFICE Docs sends
  requests only to a WOPI host that is explicitly allowed » (l. 71) [V, src-41]. Or la clé `wopi.requireIpFilterRule`
  est dans la configuration de `master` (l. 286) [V, src-42] et **absente** de celle du commit `3e71b09` de la v10.0.0
  (`grep requireIpFilterRule` : rien) [V, src-16]. Écart non résolu : ce filtre viendrait après la 10.0.0 [H].
- **Collabora.** Les requêtes POST ne sont admises par défaut que depuis les réseaux privés et la boucle locale
  (`post_allow`, l. 232-241) ; hôtes de stockage WOPI dans le bloc `<wopi>` (l. 344) [V, src-18]. Clés de preuve WOPI : [N].
- **Serveur fourni sur la machine du point.** Natif (ONLYOFFICE) : le serveur joint le point par la boucle locale [H].
  **Sous WSL 2 en NAT** : le serveur joint le point par l'adresse de l'hôte, pas par `localhost` (§2.3) ; le point doit
  donc écouter une adresse joignable de la machine virtuelle, ce qui exige HTTPS et un certificat
  [V, `src/backend/modules/hosting/service.ts:348-351`] ; le pare-feu de l'interface vEthernet ou Hyper-V entre en jeu.
  Le serveur appelle alors le point **en HTTPS** : il doit **accepter le certificat du point**, souvent autosigné, et ce
  certificat doit couvrir l'adresse par laquelle la machine virtuelle joint l'hôte (interface vEthernet), pas seulement
  le nom ou l'adresse du point sur le réseau [H, déduit de §2.3] ; réglage de chaque serveur pour accepter un certificat
  autosigné : [N]. C'est la même exigence que pour un serveur existant ailleurs (ci-dessous).
  En mode mirrored (Windows 11 22H2 ou plus), la boucle locale marche dans les deux sens (§2.3).
- **Serveur existant ailleurs (réseau).** Le point doit être joignable par ce serveur ; un point à certificat autosigné
  doit être accepté par le serveur (réglage du serveur : [N]).
- **Jeton** [P] : le secret JWT n'est connu que du point (fiche §2.14) ; chaque appel de lecture ou de rappel refait la
  décision d'accès.
- **Fichier rendu** [P] : le point ne télécharge le fichier enregistré que depuis l'origine du serveur configuré
  (adresse et port), pour éviter une requête forgée vers une autre adresse (SSRF).

## 8. Microsoft 365

- À lire à la source pour T13m (note T12, §6 point 4) : éligibilité au programme de partenaires de stockage, licence
  d'édition, Office Online Server, voie Graph, tarifs [V, `docs/conception/COEDITION_LICENCES.md:168-171`]. La lecture du
  2026-10-19 a échoué (hôte injoignable) ; celle du 2026-10-20 aussi (`learn.microsoft.com` : 403 du mandataire).
- **SharePoint Server sur site** comme serveur existant possible : coédition dans Word, PowerPoint, OneNote et Visio
  « the default state for documents stored in SharePoint Server » [S] ([co-authoring overview](https://learn.microsoft.com/en-us/sharepoint/governance/co-authoring-overview), page non lue).
- Office Online Server : fin de support annoncée au 31 décembre 2026 [S] ([blog de Stefan Gossner](https://blog.stefan-gossner.com/2025/10/21/retirement-date-for-office-online-server-has-been-announced/), page non lue).

## 9. Ce qui reste vrai de la présence et de la coédition dans Word de bureau

- La présence en direct (T11) ne dépend d'aucun serveur de coédition (fiche, T11) : inchangée.
- La coédition dans Word de bureau suppose un document enregistré dans OneDrive ou SharePoint [S] ; **SharePoint
  Server sur site compris** [S] (§8).
- **Signalé à la coordination, sans rien décider** : l'information donnée au propriétaire avant Q-SD-17, que la
  coédition dans Word de bureau « passe par le nuage de Microsoft » [V, `docs/DECISIONS.md:177`], était en partie
  inexacte : un SharePoint Server installé dans l'organisation la permet aussi [S].

## 10. Conclusion par serveur, par forme et par voie réseau (provisoire)

Point courant — ONLYOFFICE : non établi — aucune voie n'est établie comme fonctionnant sur un PC Windows 10 ou 11 ordinaire ; voie native (installateur Windows de l'éditeur) : condition nécessaire établie, droits d'administrateur sur le PC à l'installation et à chaque mise à jour (`PrivilegesRequired=admin`, trois services Windows, `HKLM`, `common.iss` l. 164, 455-462 [V, src-1] ; trois services à démarrage automatique avec Windows, `Converter.xml`, `DocService.xml` et `Proxy.xml` l. 7-8 [V, src-51] [V, src-52] [V, src-53]), contraire à l'installation sans droits de l'ADR-0009 (`docs/ARCHITECTURE_DECISIONS.md:101-103`) ; l'installateur accepte Windows 7 SP1 ou plus en 64 bits (l. 143, 168 [V, src-1]), mais un extrait de la documentation de l'éditeur, page non lue, cite « Windows Server 2016 or higher » [S] : fonctionnement sur Windows 10 ou 11 ni établi ni exclu [N] ; voie WSL 2 (paquet `.deb` ou image) : conditions nécessaires établies, WSL 2 activé une fois par un administrateur, Windows 10 version 2004 ou plus, ou Windows 11 (`install.md` l. 16, 20 [V, src-26]), virtualisation (`install-manual.md` l. 44 [V, src-27]), fonctionnement du serveur dans WSL 2 [H, non essayé] ; voies conteneur : Docker Desktop payant pour une administration (l. 5 [V, src-31]), Rancher Desktop réservé à Windows 11 ou Windows Server 2025 et à une connexion à Internet permanente (l. 91-97 [V, src-34]), Podman Desktop [S], moteur libre dans WSL 2 [N] ; pour l'établir : essai des deux voies sur un PC Windows 10 et un PC Windows 11 ordinaires, et lecture de la page d'exigences de l'éditeur depuis un environnement qui la joint (point (vi)) ; cas (ii).

Point courant — Collabora : non établi — aucune voie n'est établie comme fonctionnant sur un PC Windows 10 ou 11 ordinaire ; aucun serveur natif pour Windows [S] (le dossier Windows du dépôt est l'application de bureau, `windows/coda/README.md` l. 4 [V, src-21] ; l'option `--enable-windowsapp` construit cette application, `configure.ac` l. 245-248 [V, src-39]) ; voie WSL 2 : conditions nécessaires établies, WSL 2 activé une fois par un administrateur, Windows 10 version 2004 ou plus, ou Windows 11 (`install.md` l. 16, 20 [V, src-26]), virtualisation (`install-manual.md` l. 44 [V, src-27]) ; fonctionnement de CODE dans une distribution WSL 2 [H, non essayé], paquets Linux de l'éditeur non lus [N] ; voies conteneur : Docker Desktop payant pour une administration (l. 5 [V, src-31]), Rancher Desktop réservé à Windows 11 ou Windows Server 2025 et à une connexion à Internet permanente (l. 91-97 [V, src-34]), Podman Desktop [S], moteur libre dans WSL 2 [N] ; pour joindre le serveur depuis le réseau : renvoi de port ou pare-feu Hyper-V réglés par un administrateur (§2.3) ; pour l'établir : essai de CODE sous WSL 2 sur un PC Windows 10 et un PC Windows 11 ordinaires, et lecture de la page des paquets CODE de l'éditeur depuis un environnement qui la joint (point (vi)) ; cas (ii).

Limites gratuites — ONLYOFFICE : restreignent le choix — « up to 20 recommended » (utilisateurs) au `Readme.md` de l'étiquette `v10.0.0`, l. 79 [V, src-44] ; aucune limite dure dans le code de la version 10.0.0 (`0x7fffffff`) [V, src-15] ; binaire publié non inspecté [N] ; cas (ii).

Limites gratuites — Collabora : restreignent le choix — « suitable for home use », « aimed at home users » sur l'image publiée [V, src-38] ; « not recommended for production » et 10 documents / 20 connexions [S] ; code par défaut 9999 (`configure.ac` l. 1397-1411) [V, src-39] ; options de l'image publiée [N] ; cas (ii).

**Pourquoi ces deux verdicts** [P, lecture de la session soumise à la relecture]. La fiche définit `sous condition` comme
« il tourne gratuitement si une condition nommée est remplie » : c'est dire que la condition **suffit**. Le même
raisonnement vaut pour les deux serveurs (la v1 de cette note écrivait `sous condition` pour les deux, la v2 encore pour
Collabora).

- **Une condition nécessaire lue n'établit pas le fonctionnement.** Les sources lues établissent ce qu'il faut au moins :
  pour ONLYOFFICE natif, des droits d'administrateur à l'installation et à chaque mise à jour [V, src-1] ; pour la voie
  WSL 2 (ONLYOFFICE ou Collabora), l'activation de WSL 2 par un administrateur, la virtualisation et Windows 10 version
  2004 ou plus, ou Windows 11 [V, src-26] [V, src-27]. Rien n'établit que ces conditions **suffisent** : aucun essai n'a été fait ;
  pour ONLYOFFICE, le seul texte de l'éditeur sur les systèmes pris en charge, lu par extrait, cite Windows Server [S] ;
  pour Collabora, le fonctionnement de CODE dans une distribution WSL 2 est [H, non essayé] et les paquets Linux de
  l'éditeur, qu'il faudrait pour une telle distribution, ne sont pas lus [N].
- **La condition à nommer dépend de la voie qui marche.** ONLYOFFICE : si la voie native fonctionne sur Windows 10 ou 11,
  la condition est « un administrateur à l'installation et à chaque mise à jour », sans WSL 2 ; sinon, c'est WSL 2, ou
  Windows Server. Collabora : la seule forme publiée lue est l'image de conteneur [V, src-47] ; sur un Windows 10, aucune
  voie gratuite n'est documentée de bout en bout (Docker Desktop payant pour une administration [V, src-31], Rancher
  Desktop réservé à Windows 11 ou Windows Server 2025 et à une connexion à Internet permanente [V, src-34], Podman
  Desktop [S], moteur libre dans WSL 2 [N], distribution WSL 2 avec CODE [H, non essayé]) ; la condition varie donc aussi
  selon la voie (Windows 10 ou 11 en distribution WSL 2, Windows 11 et Internet permanent avec Rancher).
- **L'issue de l'essai change la recommandation du §4.4 de la fiche.** Pour une condition remplie une fois, la
  recommandation préparée est (a) ; si l'essai échoue, le verdict devient `non` et la recommandation passe à (b) ou (c),
  ou à (d) si aucun des deux serveurs ne fonctionne sur un PC ordinaire. Écrire `sous condition` en choisissant une voie
  reviendrait à trancher cette incertitude à la place de l'essai. L'exemple du cas (ii) dans la fiche (« Collabora ne
  s'installe pas directement sous Windows : il lui faut […] WSL 2 ») est une illustration [P] de la question, écrite
  avant T12b, pas une source.

**(i) F2a est-elle faisable ?** Techniquement, pas sans condition :

- installateur **par utilisateur** : non pour ONLYOFFICE natif (élévation exigée à l'installation et à chaque mise à
  jour, §1.1) ; non pour Collabora (activation de WSL 2 par un administrateur, §2.1). F2a reste possible si
  l'installateur de Project OS demande une élévation **à l'installation et à chaque mise à jour** (ONLYOFFICE natif),
  ou **une fois** pour activer WSL 2 (Collabora, ou ONLYOFFICE sous WSL 2), ou si WSL 2 est déjà activé ; cela s'écarte
  d'ADR-0009 et de H-05 : c'est la condition du cas (ii). Pour chaque serveur, F2a suppose en outre qu'une voie soit
  établie sur un point courant (deux verdicts `non établi`) ;
- **hors ligne** : ONLYOFFICE oui en principe, en embarquant le serveur (916 210 008 octets) et OpenSSL et les deux
  Visual C++ (tailles et droits de redistribution [N]) ; l'installateur « Prerequisites » n'est pas publié parmi les
  actifs et embarque surtout des composants inutiles à l'édition communautaire (§1.1). Collabora : il faut construire une
  archive de distribution WSL avec CODE (taille [N]) ;
- **taille** : sous 2 Go pour un serveur à la fois [H] ; +32 morceaux (ONLYOFFICE natif), +33 pour son image Linux,
  au moins +17 (Collabora) ;
- **contrôles de construction** : à étendre (§1.4), sans quoi le serveur passerait sans inventaire.

**(ii) F1 et F2b s'écartent de la lettre** de Q-SD-17 (« dans l'installeur »). Si seule l'une d'elles est retenue, pour
un serveur ou pour les deux, la coordination revient vers le propriétaire (**cas (iv)** du §4.4 de la fiche) avant
toute construction de T13s dans cette forme.

**(iii) Voie réseau recommandée** [P] : **(a), relais par le point**, pour les deux serveurs : le point est déjà en
HTTPS sur le réseau, le serveur reste sur la boucle locale, un seul certificat. Sous WSL 2 en NAT : le point joint le
serveur par `localhost`, mais le serveur joint le point par l'adresse de l'hôte, en HTTPS, et doit accepter le
certificat du point (§2.3, §7) ; en mirrored (Windows 11 22H2 ou plus) : boucle locale dans les deux sens, règles
Hyper-V à régler par un administrateur. La voie (b) n'est à garder que si T13s établit le relais impossible (adresses
absolues derrière un mandataire, WebSocket).

**(iv) Ce que l'avis juridique doit trancher avant T13 et T13s** (rangée n° 18) : F2a, F2b, F1, F3 pour chaque serveur ;
sources à offrir et durée ; mentions de l'article 7 d'ONLYOFFICE dans l'interface ; marques ; licences des prérequis
embarqués (OpenSSL, Visual C++, distribution Linux) et des composants tiers du serveur lui-même (dont Hunspell, en
tri-licence) ; compatibilité avec D-16 et D-29 ; lien entre le connecteur de T13 et un serveur AGPL ; portée de la
« décision explicite » ; obligations de sécurité pour un composant livré (rangée n° 12).

**(v) Faits pour les questions préparées** (sans choisir à la place du propriétaire ; un fait [S] est donné comme tel) :

- cas (ii), ONLYOFFICE (variante « on n'a pas pu vérifier que… » du §4.4, verdict `non établi`) : on n'a pas pu
  vérifier qu'il fonctionne sur un PC Windows 10 ou 11 ordinaire ; un extrait de la documentation de l'éditeur, page non
  lue, cite Windows Server 2016 ou plus [S], alors que son installateur Windows accepte Windows 7 SP1 ou plus [V, src-1] ;
  s'il fonctionne directement sous Windows, il faut un compte administrateur du PC pour l'installer et pour chaque mise
  à jour [V, src-1], et ses trois services démarrent avec Windows [V, src-51] [V, src-52] [V, src-53] ; autre voie
  possible, non essayée : le « Linux intégré à
  Windows » (WSL 2), aux mêmes conditions que Collabora (activé une fois par un administrateur, virtualisation,
  Windows 10 version 2004 ou plus, ou Windows 11) [H] ; ce qui reste à vérifier : point (vi) ; la version gratuite est
  « recommandée jusqu'à 20 » utilisateurs [V, src-44], sans limite dure dans le code [V, src-15] ;
- cas (ii), Collabora (variante « on n'a pas pu vérifier que… » du §4.4, verdict `non établi`) : on n'a pas pu
  vérifier qu'il fonctionne sur un PC Windows 10 ou 11 ordinaire ; à notre connaissance, il n'existe pas de version de
  ce serveur pour Windows [S] ; sous Windows, l'option de construction du dépôt vise l'application de bureau
  [V, src-39] ; il devrait tourner dans le « Linux intégré à Windows » (WSL 2) [H, non essayé], qu'un compte
  administrateur du PC doit activer une fois, avec la virtualisation activée, sur Windows 10 version 2004 ou plus, ou
  Windows 11 [V, src-26] [V, src-27] ; parmi les voies conteneur lues, Docker Desktop est payant pour une administration
  [V, src-31] et Rancher Desktop exige Windows 11 et une connexion à Internet permanente [V, src-34] (Podman Desktop
  [S], moteur libre dans WSL 2 [N]) ; ce qui reste à vérifier : point (vi) ; la version gratuite est présentée « pour un usage domestique » [V, src-38] ; une
  ancienne limite de 10 documents et 20 connexions est rapportée, non vérifiée [S] ;
- cas (iv) : F2a dépend d'une élévation à l'installation (et, pour ONLYOFFICE natif, à chaque mise à jour) ; F2b serait
  un second fichier, lancé lui aussi en administrateur ; F1 exige Internet à l'installation ;
- cas (v) : ONLYOFFICE publie à un rythme irrégulier (près de cinq mois entre la 9.4.0 et la 10.0.0), CODE une
  version toutes les une à trois semaines ; Collabora a publié le 3 septembre 2026 un avis « High » qui touche le
  serveur lui-même (CVE-2026-77276, conversion sans authentification, corrigée en 26.04.2.2) ; l'avis « Critical » du
  14 octobre 2026 vise le serveur CODE intégré de Nextcloud (`richdocumentscode`), pas un serveur Collabora autonome ;
  ONLYOFFICE ne publie aucun avis de sécurité sur GitHub et n'y a pas de `SECURITY.md` (page de l'éditeur non lue) ;
  (α) laisse une faille ouverte jusqu'au prochain installateur de Project OS.

**(vi) Ce qui reste à vérifier.** Deux verdicts sont `non établi` (ONLYOFFICE et Collabora) ; les effets des limites
gratuites peuvent aussi changer avec ces points.

- **Pour établir le verdict d'ONLYOFFICE** : essai sur un PC Windows 10 et un PC Windows 11 ordinaires (64 bits, sans
  Docker Desktop) de la voie native (installation par un administrateur, démarrage des trois services, ouverture d'un
  document servi par le point, mise à jour) et de la voie WSL 2 (paquet `.deb` ou image dans une distribution) ;
  lecture, depuis un environnement qui joint l'éditeur, de la page d'exigences
  (`helpcenter.onlyoffice.com/installation/docs-community-sys-reqs-windows.aspx`, source à joindre). Le verdict
  deviendra alors `sous condition` (avec la condition de la voie qui marche) ou `non` ;
- **Pour établir celui de Collabora** : essai de CODE dans une distribution WSL 2 sur un PC Windows 10 et un PC
  Windows 11 ordinaires (64 bits, sans Docker Desktop ; cages des processus enfants, capacités, démarrage du service,
  §2.1 ; ouverture d'un document servi par le point, mise à jour) ; lecture, depuis un environnement qui joint l'éditeur,
  de sa page des paquets CODE pour Linux (`www.collaboraonline.com`, source à joindre). Le verdict deviendra alors
  `sous condition` (avec la condition de la voie qui marche) ou `non` ;
- tailles et licences d'OpenSSL de FireDaemon et des runtimes Visual C++ (`download.onlyoffice.com`, site de Microsoft) ;
  installateur « Prerequisites » publié ou non (site de l'éditeur) ;
- limites compilées dans le binaire ONLYOFFICE publié et dans l'image CODE (inspection des binaires, essai à plus de
  20 connexions) ; page CODE de l'éditeur (`collaboraonline.com`) ;
- import d'une distribution WSL sans droits d'administrateur une fois WSL activé (essai) ; taille d'une archive WSL
  avec CODE (construction) ; moteur de conteneur libre dans une distribution WSL 2 (licence, essai) ;
- comportement de chaque serveur derrière le relais du point (adresses absolues, WebSocket) ; acceptation du certificat
  du point par chaque serveur sous WSL 2 en NAT ; mémoire réelle sur un poste de point ;
- pages de Microsoft (`learn.microsoft.com`) pour T13m et SharePoint Server.

Selon le §4.4 de la fiche, la règle du verdict `non établi` vaut pour les deux serveurs : la coordination complète
d'abord ces points, en premier les deux verdicts, si un environnement qui joint les éditeurs et des postes Windows 10 et
11 le permettent ; sinon, elle pose les deux questions du cas (ii) ensemble, dans un seul message, serveur par serveur,
avec la variante « on n'a pas pu vérifier que… », en exposant l'incertitude ci-dessus ; l'option (d) du §4.4 (aucun des
deux serveurs sur un PC ordinaire) devient alors une issue possible, à préparer. Ce choix revient à la coordination, pas
à cette note.

## Sources

Toutes lues par la session le 2026-10-20 ; fichiers bruts par `curl`, pages GitHub par WebFetch, API Docker Hub par
`curl`.

- src-1 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/exe/common.iss — 2026-10-20, branche `master` à `ff85db83` (1554 lignes)
- src-2 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v10.0.0.176/exe/common.iss — 2026-10-20, étiquette `v10.0.0.176` (identique à src-1)
- src-3 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v9.3.1.11/exe/common.iss — 2026-10-20, étiquette `v9.3.1.11`
- src-4 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v9.4.0.131/exe/common.iss — 2026-10-20, étiquette `v9.4.0.131`
- src-5 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/exe/products.iss — 2026-10-20, `master` à `ff85db83`
- src-6 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/exe/prerequisites.iss — 2026-10-20, `master` à `ff85db83`
- src-7 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/Makefile — 2026-10-20, `master` à `ff85db83`
- src-8 : https://github.com/ONLYOFFICE/DocumentServer/releases — 2026-10-20, WebFetch (liste des versions)
- src-9 : https://github.com/ONLYOFFICE/DocumentServer/releases/expanded_assets/v10.0.0 — 2026-10-20, WebFetch (actifs de la v10.0.0)
- src-10 : https://github.com/ONLYOFFICE/DocumentServer/releases/download/v10.0.0/onlyoffice-documentserver.exe — 2026-10-20, `curl -I -L` (`Content-Length: 916210008`)
- src-11 : https://raw.githubusercontent.com/ONLYOFFICE/DocumentServer/master/LICENSE — 2026-10-20 (728 lignes)
- src-12 : https://github.com/ONLYOFFICE/DocumentServer — 2026-10-20, WebFetch (tableau des éditions, licence ; relu pour la v2)
- src-13 : https://raw.githubusercontent.com/ONLYOFFICE/api.onlyoffice.com/master/site/docs/docs-api/usage-api/doceditor.md — 2026-10-20
- src-14 : https://raw.githubusercontent.com/ONLYOFFICE/server/3e71b09/Common/sources/license.js — 2026-10-20, commit `3e71b09` (sous-module `server` de l'étiquette `v10.0.0`, lu par WebFetch de https://github.com/ONLYOFFICE/DocumentServer/tree/v10.0.0)
- src-15 : https://raw.githubusercontent.com/ONLYOFFICE/server/3e71b09/Common/sources/constants.js — 2026-10-20, commit `3e71b09`
- src-16 : https://raw.githubusercontent.com/ONLYOFFICE/server/3e71b09/Common/config/default.json — 2026-10-20, commit `3e71b09` (636 lignes)
- src-17 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v10.0.0.176/exe/license/3rd-Party.txt — 2026-10-20
- src-18 : https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/coolwsd.xml.in — 2026-10-20, `main` à `f4168b8c` (497 lignes) ; l. 87, 88 et 304 relues pour la v2 à `a8521584` (497 lignes)
- src-19 : https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/wsd/protocol.txt — 2026-10-20, `main` à `f4168b8c`
- src-20 : https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/README.md — 2026-10-20, `main` à `f4168b8c` (173 lignes)
- src-21 : https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/windows/coda/README.md — 2026-10-20, `main` à `f4168b8c`
- src-22 : https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/COPYING — 2026-10-20 (3 lignes)
- src-23 : https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/THIRDPARTYLICENSES — 2026-10-20 (524 lignes ; relu pour la v2 à `a8521584`)
- src-24 : https://raw.githubusercontent.com/hashicorp/consul-template/main/LICENSE — 2026-10-20 (texte de la MPL 2.0)
- src-25 : https://hub.docker.com/v2/repositories/collabora/code/tags/?page_size=100&name=26.04 — 2026-10-20, API Docker Hub (étiquettes `26.04.*`, date de dernière mise à jour, empreintes)
- src-26 : https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/install.md — 2026-10-20, `main` à `50342fc5` (175 lignes)
- src-27 : https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/install-manual.md — 2026-10-20 (259 lignes)
- src-28 : https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/use-custom-distro.md — 2026-10-20 (134 lignes)
- src-29 : https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/networking.md — 2026-10-20 (163 lignes)
- src-30 : https://raw.githubusercontent.com/docker/docs/main/content/manuals/desktop/setup/install/windows-install.md — 2026-10-20 (384 lignes)
- src-31 : https://raw.githubusercontent.com/docker/docs/main/content/includes/desktop-license-update.md — 2026-10-20 (6 lignes)
- src-32 : https://raw.githubusercontent.com/rancher-sandbox/rancher-desktop/main/LICENSE — 2026-10-20 (Apache 2.0)
- src-33 : https://raw.githubusercontent.com/podman-desktop/podman-desktop/main/LICENSE — 2026-10-20 (Apache 2.0)
- src-34 : https://raw.githubusercontent.com/rancher-sandbox/docs.rancherdesktop.io/main/docs/getting-started/installation.md — 2026-10-20 (352 lignes ; l. 91-97 relues pour la v3, `main` à `0a32ddb2`)
- src-35 : https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/wsl-config.md — 2026-10-20 (356 lignes)
- src-36 : https://hub.docker.com/v2/repositories/onlyoffice/documentserver/ — 2026-10-20, API Docker Hub (description complète : « Recommended System Requirements »)
- src-37 : https://github.com/CollaboraOnline/online/security/advisories — 2026-10-20, WebFetch (page 1, dix avis)
- src-38 : https://hub.docker.com/v2/repositories/collabora/code/ — 2026-10-20, API Docker Hub (description courte et complète)
- src-39 : https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/configure.ac — 2026-10-20, `main` à `f4168b8c` (3118 lignes) ; l. 245-248 relues pour la v3 à `a8521584` (3118 lignes)
- src-40 : https://raw.githubusercontent.com/ONLYOFFICE/server/3e71b09/Common/sources/utils.js — 2026-10-20, commit `3e71b09` (1541 lignes)
- src-41 : https://raw.githubusercontent.com/ONLYOFFICE/api.onlyoffice.com/master/site/docs/docs-api/using-wopi/overview.md — 2026-10-20 (126 lignes)
- src-42 : https://raw.githubusercontent.com/ONLYOFFICE/server/master/Common/config/default.json — 2026-10-20, `master` à `f037d2c4` (645 lignes)
- src-43 : https://github.com/ONLYOFFICE/DocumentServer/security — 2026-10-20, WebFetch (« not set up a SECURITY.md », aucun avis publié)
- src-44 : https://raw.githubusercontent.com/ONLYOFFICE/DocumentServer/v10.0.0/Readme.md — 2026-10-20, étiquette `v10.0.0` à `16bac9f9` (188 lignes)
- src-45 : https://raw.githubusercontent.com/ONLYOFFICE/api.onlyoffice.com/master/site/docs/docs-api/get-started/how-it-works/how-it-works.md — 2026-10-20 (28 lignes)
- src-46 : https://raw.githubusercontent.com/ONLYOFFICE/server/3e71b09/3rd-Party.txt — 2026-10-20, commit `3e71b09` (111 lignes)
- src-47 : https://hub.docker.com/v2/repositories/collabora/code/tags/?page_size=12 — 2026-10-20, API Docker Hub (étiquette `latest` : 2026-10-09, `full_size` par architecture, empreinte)
- src-48 : https://hub.docker.com/v2/repositories/onlyoffice/documentserver/tags/?page_size=8 — 2026-10-20, API Docker Hub (étiquette `10.0.0`, 943 360 187 octets compressés pour `amd64`)
- src-49 : https://github.com/CollaboraOnline/online/security/advisories/GHSA-g3vx-3m76-fghh — 2026-10-20, WebFetch (avis « Critical » du 14 octobre 2026, paquet `richdocumentscode`)
- src-50 : https://github.com/CollaboraOnline/online/security/advisories/GHSA-cf9v-hrj7-8p4v — 2026-10-20, WebFetch (CVE-2026-77276, « High », 3 septembre 2026)
- src-51 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v10.0.0.176/exe/winsw/Converter.xml — 2026-10-20, étiquette `v10.0.0.176` (23 lignes, identique à `master`)
- src-52 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v10.0.0.176/exe/winsw/DocService.xml — 2026-10-20, étiquette `v10.0.0.176` (23 lignes, identique à `master`)
- src-53 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v10.0.0.176/exe/winsw/Proxy.xml — 2026-10-20, étiquette `v10.0.0.176` (23 lignes, identique à `master`)
- src-54 : https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/v8.3.3.23/exe/common.iss — 2026-10-20, étiquette `v8.3.3.23` à `59f1ce86` (1435 lignes)
