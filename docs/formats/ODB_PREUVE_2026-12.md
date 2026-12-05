# Preuve réelle de l'import `.odb` sur Debian 13 amd64 figé (5 décembre 2026)

Tranche **T-D** du chantier ODB-FINALISATION (décision **D-284** du propriétaire, P1 (a) : preuve en session cloud). UC-06.
Repères : **[V]** vérifié par exécution ou lecture dans cette session, **[D]** déduit du code ou de l'archive sans exécution,
**[P]** proposition. Aucun fichier de `src/`, de `resources/odb/`, de la passerelle Python, des bornes de sécurité, de `.github/`
ni du registre n'a été modifié.

## 1. Résumé

- **La preuve passe sur le profil qualifié** [V] : dans une racine Debian 13.8 amd64 fabriquée depuis `snapshot.debian.org`,
  avec LibreOffice Base 25.2.3, HSQLDB 1.8.0, Firebird 4.0.5, Python 3.13.5, OpenJDK 21.0.13 et Bubblewrap **0.12.0** (vérifiée
  dans la racine), sous un compte non root : intégration réelle **25/25 deux fois**, matrice avec preuve exigée où
  `formats:odb:import` est **prouvée**, e2e Electron réel **2/2 deux fois**.
- **Constat majeur** [V archive, D produit] : depuis le **30 novembre 2026**, l'archive de sécurité `trixie-security` porte
  LibreOffice **26.8.3.1** (`4:26.8.3.1-0+deb13u1`). Un Debian 13 tenu à jour reçoit donc LibreOffice 26.8, que le produit
  refuse (la passerelle et le schéma du témoin n'admettent que `25.2.x`). La preuve vaut pour Debian 13.8 **sans** les mises à
  jour de sécurité de LibreOffice ; voir § 6, point 1.
- Trois autres constats (§ 6) : l'inventaire du produit exige quatre bibliothèques qu'aucun paquet du profil n'amène ; un essai
  unitaire de la tranche 2 échoue sous un compte non root ; l'entrée prescrite `--proc /proc` empêche l'imbrication de Bubblewrap.

## 2. Hôte et outils

| Élément | Valeur |
|---|---|
| Hôte | session Claude Code cloud, Ubuntu 24.04.5 LTS, noyau `6.18.44-fc-v1252`, root, 4 processeurs, 15 Gio |
| Réseau | relais HTTPS de la session ; `snapshot.debian.org` autorisé (HTTP 200 vérifié avant tout) ; registres de paquets Ubuntu |
| Outil de fabrication | `mmdebstrap 1.4.3-6` (dépôts Ubuntu noble/universe, licence Expat, `/usr/share/doc/mmdebstrap/copyright`), installé avec `--no-install-recommends` ; seule installation sur l'hôte |
| Bubblewrap de l'hôte | 0.9.0 (sert seulement à entrer dans la racine) |
| Node | `v22.23.5` de l'hôte (`/opt/node22`), monté en lecture seule dans la racine ; jamais celui de Debian |
| Dépôt essayé | commit `4bff5b1c225535abb6e97b36906f80bda0b3a835` (copie par `git archive` + `node_modules` de l'hôte) |
| Dossier de travail | `/home/user/odb-td-work` (hors du dépôt) : racine 1,2 Gio, 371 archives `.deb` 279 Mo, journaux |

## 3. Fabrication reproductible

Script : `scripts/odb/preuve-debian13.sh` ; versions figées : `scripts/odb/debian13-versions.txt` (SHA-256
`e4b2de37076af9ffa3abac754c6a576893b658a260c225bc7b85fe5e4748cf67` à la livraison).

```sh
S=scripts/odb/preuve-debian13.sh; W=/home/user/odb-td-work
$S $W confiance   # chaîne de signatures
$S $W racine      # mmdebstrap, environ 1 min
$S $W verifier    # racine == fichier figé, Debian 13, bwrap 0.12.0
$S $W preparer    # compte odbessai (uid 1000), copie du dépôt
$S $W bornes      # mesure des bornes de l'empreinte
$S $W essais      # journaux dans $W/journaux
```

**Instantanés** [V] : `debian` `20261130T210532Z` (InRelease de trixie **13.8** daté du 2026-11-21) ; `debian-security`
`20261130T220659Z` (vérifié et consigné, **non employé** dans les sources de la racine, voir § 6.1). Les URL demandées sont
`https://snapshot.debian.org/archive/{debian,debian-security}/<date>/…` ; snapshot redirige vers `/file/<sha1>/…` du **même hôte**.
Le script refuse toute redirection hors de `snapshot.debian.org` ; le journal de mmdebstrap (mode `--verbose`) compte **374**
adresses, toutes `https://snapshot.debian.org`.

**Chaîne de signatures** [V] (aucun `--no-check-gpg`, `trusted=yes` ni `--allow-insecure-repositories` ; seul
`Acquire::Check-Valid-Until "false"`, normal pour un instantané) :
1. `debian-archive-keyring_2023.4ubuntu1_all.deb` téléchargé par `apt-get download` (vérifié par l'apt de l'hôte, SHA-256
   `569ff79d…efa0` égal à l'index Ubuntu), extrait, **jamais installé** ; il porte les clés jusqu'à bookworm.
2. InRelease de trixie : signature valide de `4CB50190207B4758A3F73A796ED0E7B82643E131` « Debian Archive Automatic Signing Key
   (12/bookworm) » ; les deux autres signatures (clés trixie) sont alors inconnues, tolérées comme apt le fait.
3. `main/binary-amd64/Packages.xz` : SHA-256 `be3d7d96…7412` égal à celui de l'InRelease signé.
4. `debian-archive-keyring_2025.1_all.deb` de trixie : SHA-256 `9ea7778e…7fac` égal à l'index vérifié **et** au fichier figé.
5. Avec ce trousseau, l'InRelease porte **trois** signatures valides : bookworm automatique, `B8E5F13176D2A7A75220028078DBA3BC47EF2265`
   « (13/trixie) » et `41587F7DB8C774BCCF131416762F67A0B2C39DE4` « Debian Stable Release Key (13/trixie) ». mmdebstrap reçoit
   ce trousseau par `--keyring`.
6. `trixie-security` : signature valide de `B0CAB9266E8C3929798B3EEEBDE6D2B9216EC7A8` (sécurité, 12/bookworm) ; Packages contrôlé.

**Bubblewrap 0.12.0 sur l'archive elle-même** [V] (API `snapshot.debian.org/mr/`) : `bubblewrap_0.12.0-1~deb13u1_amd64.deb`
(SHA-1 `bc858614…4f9c`, 56 876 octets) apparaît dans `debian-security` le **2026-08-27** (`20260827T092349Z`) et dans `debian`
le **2026-08-31** (`20260831T145707Z`, version intermédiaire de trixie) : c'est le même fichier. Versions connues de l'archive :
0.13.1-1, 0.13.0-1, 0.12.0+git20260914~bef077c-1, 0.12.0-1 (hors trixie), 0.12.0-1~deb13u1, 0.11.0-2+deb13u1… Version figée :
`bubblewrap=0.12.0-1~deb13u1`, SHA-256 `70aca4fa8daeacb677ec00e8063eb586f08ae3d94b1f11e684370b5524c43431`. La racine répond
`bubblewrap 0.12.0` (contrôle d'entrée de `verifier` et d'`essais`).

**Contenu figé** [V] : 33 paquets demandés (`demande` du fichier), 371 installés (`paquet nom=version sha256`), sans
recommandations (`APT::Install-Recommends "false"`). `verifier` compare la racine au fichier (noms, versions, SHA-256 des
`.deb`) **et** chaque SHA-256 à l'index signé ; mutations essayées : une empreinte altérée et une version altérée arrêtent le
script. **Reproductibilité** [V] : une seconde fabrication indépendante (`confiance`, `racine`, `verifier` dans un autre dossier)
est conforme au fichier figé.

| Profil | Paquet | Version |
|---|---|---|
| LibreOffice Base | `libreoffice-base`, `-core`, `-sdbc-hsqldb`, `-sdbc-firebird`, `-java-common`, `ure-java`, `python3-uno` | `4:25.2.3-2+deb13u9` (Base `25.2.3.2`) |
| HSQLDB | `libhsqldb1.8.0-java` | `1.8.0.10+dfsg-12.1+deb13u1` |
| Firebird | `firebird4.0-server-core` | `4.0.5.3140.ds6-17+deb13u1` |
| Python | `python3.13` | `3.13.5-2+deb13u5` |
| Java | `openjdk-21-jre-headless` | `21.0.13+9-1~deb13u2` |
| Bubblewrap | `bubblewrap` | `0.12.0-1~deb13u1` |
| Inventaire (hors dépendances, § 6.2) | `libpaper2`, `libtcl8.6`, `libtk8.6`, `libxft2` | voir le fichier figé |
| Essais seulement (correction 7) | `xvfb`, `xauth`, `util-linux` (setpriv), bibliothèques d'Electron | voir le fichier figé |

## 4. Entrée dans la racine

Jamais par chroot pour les essais : `bwrap` **de l'hôte**, lancé en root sans `--unshare-user`, avec
`--bind <racine> / --bind /proc /proc --dev /dev --perms 1777 --tmpfs /dev/shm --ro-bind /opt/node22 /opt/node22
--unshare-ipc --die-with-parent --clearenv`, puis `/usr/bin/setpriv --reuid=1000 --regid=1000 --clear-groups --inh-caps=-all`
vers le compte **`odbessai`** (uid 1000) inscrit au `passwd` de la racine, `HOME=/home/odbessai`, `TMPDIR=/tmp` (1777). Le compte
n'a aucune capacité effective, permise ni héritable (`CapEff/CapPrm/CapInh = 0`) [V]. mmdebstrap, lui, emploie chroot (mode
`root`) pour les scripts des paquets pendant la fabrication.

Deux écarts à la correction 8, constatés et justifiés [V] :
- **`/proc` de l'hôte lié au lieu de `--proc /proc`** : avec `--proc /proc` (avec ou sans `--unshare-pid`), le Bubblewrap
  intérieur du lecteur échoue : `bwrap: Can't mount proc on /proc: Operation not permitted`. bwrap pose sur un proc neuf des
  montages en lecture seule (`/proc/sys`…), ce qui le rend « non entièrement visible » pour le noyau, qui refuse alors un nouveau
  proc dans un espace utilisateur imbriqué. Avec `--bind /proc /proc`, le témoin d'imbrication (`--unshare-user/net/pid/ipc/uts
  --disable-userns --cap-drop ALL`) réussit.
- **`/dev/shm` en 1777** : sans `--perms 1777`, le tmpfs est en 0755 root et Electron s'arrête (`Creating shared memory in
  /dev/shm … Permission denied`) dans le lanceur d'installation de l'e2e.

## 5. Résultats, essai par essai (passe propre du 5 décembre, `$W/journaux`)

| Étape | Commande (dans la racine, compte `odbessai`) | Résultat |
|---|---|---|
| 00 identité | `id`, `/etc/debian_version`, `bwrap --version`, versions | uid 1000 ; Debian **13.8** ; `bubblewrap 0.12.0` ; Node 22.23.5 ; Python 3.13.5 ; OpenJDK 21.0.13 |
| 01 imbrication | `bwrap --unshare-user --unshare-net --unshare-pid --unshare-ipc --unshare-uts --disable-userns --cap-drop ALL … /bin/true` | code 0 |
| 10 rouge d'abord | `PROJECT_OS_REQUIRE_ODB=1 vitest run tests/unit/formats-matrix.test.ts` (sans runtime) | 1 échec, 16 réussis, 1 ignoré ; manquantes : `formats:one:import`, `formats:one:preview`, **`formats:odb:import`** (attendu) |
| 20 fixtures | `vitest run tests/unit/odb-fixtures.test.ts` | **31/32** : 1 échec, défaut d'essai sous compte non root (§ 6.3) ; 32/32 en root dans la même racine |
| 30 intégration (1) | `PROJECT_OS_ODB_TEST_RUNTIME=/ vitest run tests/integration/imports-odb.test.ts` | **25/25** (253 s) |
| 31 intégration (2) | idem | **25/25** (249 s) |
| 40 matrice | `PROJECT_OS_ODB_TEST_RUNTIME=/ PROJECT_OS_REQUIRE_ODB=1 vitest run tests/unit/formats-matrix.test.ts` | 1 échec, 16 réussis, 1 ignoré ; manquantes : `formats:one:import`, `formats:one:preview` seulement ; **`formats:odb:import` prouvée** |
| 50 construction | `node scripts/build.mjs` | code 0 |
| 51 e2e (1) | `PROJECT_OS_ODB_TEST_RUNTIME=/ xvfb-run -a node scripts/run-e2e.mjs tests/e2e/imports-odb.spec.ts` | **2/2** (parcours nominal 2,2 min ; refus sans bwrap intérieur 3,1 s) |
| 52 e2e (2) | idem | **2/2** |

Décompte de l'intégration (×2, identique) : lecteur réel 3/3 (`status(true)` disponible, témoins HSQLDB et Firebird relus ;
valeurs typées exactes `formats:odb:preview` ×2) ; confinement du système 8/8 (chemins de l'hôte immuables, aucune connexion
à un écouteur vivant de l'hôte, AS et FSIZE posés avant UNO, quotas `/tmp`, `/work`, `/dev/shm`, limite CPU, délai mural avec descendant détaché) ; corpus
hostile 6/6 (table externe Firebird, table TEXT HSQLDB refusées ; pertes et exclusions HSQLDB et Firebird) ; contrôles positifs
2/2 (Java et macro exécutés quand permis, refusés par la politique du lecteur) ; API d'import 6/6 (`formats:odb:import` ×2,
texte vide bloquant, changement de compte, source changée, retour arrière complet).

Identité qualifiée écrite par l'essai (`test-results/odb-qualified-component.json`), identique aux deux passes : protocole 1,
profil `linux-base-v1`, passerelle `8176b96f…ac68` (égale au manifeste), LibreOffice **25.2.3.2**, HSQLDB **1.8.0**, Firebird
**4.0.5**, empreinte du runtime `e31be47f5ddf248b2d658c863fe60d4bf35c13eec4551d6d632a5845591790cf`.

Une première passe complète avait donné les mêmes verdicts, sauf l'e2e (échec au lancement d'Electron, `/dev/shm`, § 4) et
l'imbrication avant la correction de `/proc` ; elle est conservée hors du dépôt (`$W/passe-1`).

**Bornes de l'empreinte** (`bornes`, même parcours que `fingerprintOdbRuntime` : chemins réels des 198 emplacements non
synthétiques et `/usr/bin/bwrap`, sans suivre les liens internes) [V] : **4 203 entrées** et **591 870 913 octets** (564 Mio)
pour des bornes de 30 000 entrées et 2 Gio. La racine n'a que `fonts-dejavu-core` (9 fichiers de polices).

**Lecture du seul verdict `odb/import`** : les cases `one:import` et `one:preview` restent « manquantes » dans la racine parce
que le lecteur OneNote n'y est pas construit (`build/one/linux-x64` absent de la copie) : limite d'environnement, sans rapport
avec ODB. `formats:accdb:import` y est « non éprouvée sur ce poste » (Access non préparé). `FORMATS_PROOF_STRICT` n'est pas posé.

## 6. Constats et propositions (aucune correction faite ici)

1. **LibreOffice 26.8 dans `trixie-security` depuis le 2026-11-30** [V archive] : `libreoffice 4:26.8.3.1-0+deb13u1` est vu pour
   la première fois dans `debian-security` à `20261130T220659Z` (dans l'archive `debian`, seules les archives amont
   `orig*.tar.xz`, communes avec unstable, sont présentes depuis le 2026-11-10 ; le paquet `-0+deb13u1` n'est que dans
   `debian-security`, depuis le 2026-11-30 ; relecture C, archive relue). Avec les sources de sécurité, `apt` installerait 26.8 à la place de 25.2.3. Le produit refuserait alors le lecteur
   [D] : la passerelle (`scripts/odb/project_os_odb.py` l. 280) répond `ENGINE_INCOMPLETE` « Cette version de LibreOffice Base
   n'est pas qualifiée. » et `probeSchema` (`src/backend/modules/imports/odb.ts`) exige `^25\.2\.`. Autrement dit, **sur un
   Debian 13 tenu à jour, l'import `.odb` serait indisponible aujourd'hui (déduit du code, non exécuté)** (état « incomplet », sans danger). Non exécuté : aucune
   racine 26.8 fabriquée. [P] Une tranche suivante (type « T-E ») : qualifier LibreOffice 26.8 (racine du même script avec
   `debian-security`, essais réels, revue du profil `debian13-amd64-base25.2-v1`, de la passerelle et du manifeste, relecture de
   sécurité de niveau 3), ou décider de ne pas suivre la sécurité de LibreOffice (déconseillé). **Question pour le propriétaire.**
2. **Inventaire plus large que les dépendances** [V] : `ODB_RUNTIME_SLOTS` exige `libXft.so.2`, `libpaper.so.2`, `libtcl8.6.so`
   et `libtk8.6.so`, qu'aucune dépendance des paquets du profil n'amène (`libpaper2` vient de la recommandation `libpaper-utils`
   de `libreoffice-core` ; `libtcl8.6`, `libtk8.6` et `libxft2` de `python3.13-tk`, que rien n'amène). Sans eux, l'étape
   `bornes` les dit absents et le produit répondrait `ENGINE_MISSING` [D]. Ajoutés ici comme demandes à part. [P] Retirer de
   l'inventaire les bibliothèques que le lecteur ne charge pas (à mesurer), ou nommer ces paquets dans la conduite
   d'installation (`ODB.md`).
3. **Essai `tests/unit/odb-fixtures.test.ts` non hermétique** [V] : « tous les montages autres que les polices sont identiques dans
   les deux profils » appelle `runtimeForTest` deux fois avec le même dossier de configuration ; le premier appel réécrit
   `firebird/plugins.conf` en mode 0400, le second (doublure de `writeOdbPrivateConfiguration`) ne peut plus l'écrire :
   `EACCES` sous un compte non root, invisible en root (32/32 en root, 31/32 sous `odbessai`, même racine). Défaut d'essai, pas du
   produit. [P] Un dossier de configuration par appel, ou supprimer le fichier avant de l'écrire dans la doublure (fichier de la
   tranche 2, hors des fichiers de T-D).
4. **Entrée `--proc /proc` incompatible avec l'imbrication** (§ 4) [V] : à reporter dans toute consigne future de preuve.
5. **Bubblewrap 0.12.0 exacte** [V] : confirmée par l'archive ; d'autres versions existent déjà (0.13.x hors trixie). Le risque
   d'indisponibilité silencieuse à la prochaine mise à jour de sécurité (bilan ODB § 3.6) demeure.

## 7. Limites

- **Pas un vrai bureau** : racine minimale sans environnement graphique ni polices de bureau (9 fichiers), affichage `xvfb` ;
  la borne 2 Gio/30 000 entrées n'est pas mesurée sur un bureau Debian garni (point 3 du bilan ODB, voie P1 (b)).
- **Noyau de l'hôte** (`6.18.44-fc-v1252`), pas celui de Debian 13 ; Node de l'hôte ; `/proc` de l'hôte.
- **Debian 13.8 sans les mises à jour de sécurité de LibreOffice** (§ 6.1) : la preuve ne couvre pas un Debian 13 à jour.
- L'e2e emploie la recette d'installation simulée de `tests/fixtures/imports/odb/e2e-installation.ts` (espace de noms
  extérieur), qui n'est pas une installation native testée ni une validation Windows ; `status(true)` sur l'installation
  native (`installedRuntime`) n'a pas été appelé hors du harnais.
- Témoin Fontconfig de `f0567502d` **non porté** (correction 12) : la couverture visuelle des polices n'est pas démontrée.
- Lecteur OneNote non construit dans la racine : la matrice y reste rouge pour `one:*` (limite d'environnement).
- Aucune exécution sous Windows ni macOS.

## 8. Ce qui reste à la coordination (correction 13)

- Ligne `limits` d'ODB de `src/core/imports/formats.ts` et `docs/formats/MATRICE.md` (« dernière preuve réelle ») : au moment C.
- PR #12 et issue #7 : non touchées ; la coordination décide au moment C.
