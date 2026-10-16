# CH-102 — Durcissement des ACL NTFS sous Windows (SEC-D-5)

> Constat d'origine : « aujourd'hui modes POSIX seulement sur le magasin de contenus ; sous Windows,
> la seule protection = le profil utilisateur » (SEC-D-5, pan POSIX livré par CH-79). Sous POSIX, les
> modes `0700`/`0600` protègent l'espace et les réglages ; sous Windows, `mode` est ignoré et un autre
> compte local lisait tout ce que l'Explorateur montre. CH-102 livre la protection Windows réelle.

## Décision

ACL NTFS « **compte courant + SYSTEM, seulement** », posée par `icacls` sur le **dossier** durci
(héritage **retiré** : `/inheritance:r`, les ACE héritées disparaissent) puis deux attributions
explicites héritables (`/grant:r`) :

```text
icacls <dossier> /inheritance:r /grant:r "*<SID du compte>:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F"
icacls <fichier>  /inheritance:r /grant:r "*<SID du compte>:F"        "*S-1-5-18:F"
```

Forme SDDL relevée par la recette CH-102 (commit `e2ac2e16` du 2026-10-12 : « 18 essais nouveaux verts sous
Windows réel » ; machine alors consignée comme « Windows 11, NTFS ») sur un compte **autre que l'administrateur
intégré** — le SID y est écrit en toutes lettres, pas avec l'alias `LA` du RID 500. **Non consignés** : le poste
lui-même et le type exact du compte (standard, ou membre des Administrateurs : la forme relevée serait la même).
La mention antérieure « machine du propriétaire, compte standard » n'a pas de source et est retirée :

- dossier : `D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;S-1-5-21-…)` — `P` = héritage bloqué ;
- enfant : `D:AI(A;OICIID;FA;;;SY)(A;OICIID;FA;;;S-1-5-21-…)` — les deux ACE reçues en héritage ;
- fichier : `D:P(A;;FA;;;SY)(A;;FA;;;S-1-5-21-…)`.

Cette forme **ne vaut pas** pour tout poste. Constaté sur le poste hébergé de recette (GitHub Actions
`windows-2022`, compte administrateur intégré `runneradmin`, RID 500, 2026-10-15) :
`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;LA)`. Deux écarts :

- le compte de RID 500 est écrit avec l'alias **`LA`**, pas avec son SID : toute comparaison de chaînes
  sur le SID échoue (les essais comparent désormais des SID résolus par Windows) ;
- le groupe **Administrateurs (`BA`) restait attribué**, en ACE explicite, contre la décision.
  `/inheritance:r` ne retire que les ACE héritées et `/grant:r` ne remplace que les principaux nommés :
  une attribution explicite à un autre principal survit à la pose. **Origine non établie** (attribution
  explicite dès la création, ou héritage converti) : la sonde des essais Windows (« Vérification »)
  doit la trancher. La correction (« Relecture et retrait », plus bas) ne dépend pas de cette origine.

**Constat de la recette hébergée du 2026-10-16** (run 38888241556, même poste `windows-2022`, sonde
`[acl-ntfs:sonde]` ; relevé consigné dans le commit `98c1fc3b`) : un dossier **créé par Node** porte d'emblée des
ACE **explicites** SY, BA et compte courant, sans aucune ACE héritée — lignes « parent » et « neuf » de la sonde
(deux dossiers créés par `mkdtempSync`) toutes deux `D:(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;LA)` ; même forme
relevée par le diagnostic de l'essai « dossier voisin » pour un dossier créé par `mkdirSync` (run 38888241556). Le parent
sondé est lui-même un dossier temporaire créé par Node pour la recette.

- **Vérifié** (relevé du poste hébergé) : la forme ci-dessus, avant toute pose du produit.
- **Déduit, non observé étape par étape** : `/inheritance:r` n'a alors rien à retirer et `/grant:r` ne remplace que
  SY et le compte courant, d'où `BA` explicite après la pose — compatible avec la première hypothèse (attribution
  explicite dès la création). Les lignes « après /inheritance:r » et « après /grant:r » de la sonde ne sont pas
  consignées ici.
- **Non établi** : le mécanisme qui donne ces ACE explicites à un dossier neuf. libuv crée le dossier par
  `CreateDirectoryW(path, NULL)` (descripteur par défaut) ; ni la DACL par défaut du jeton du compte, ni la DACL
  du profil de `runneradmin`, ni l'effet d'un autre outil du poste n'ont été relevés. Rien ne dit qu'un poste
  ordinaire se comporte ainsi.

Principes retenus :

- **Le compte est accordé par SID** (`whoami /user`), jamais par nom : un compte renommé, de domaine
  ou Microsoft garde son accès ; les SID sont stables, les noms non. Le SID est la **dernière colonne**
  de la ligne du compte, toute autorité bien formée acceptée : compte local ou de domaine
  (`S-1-5-21-…`) **et compte Entra ID / Azure AD (`S-1-12-1-…`)** — correctif du 2026-10-14 (revue
  zone 1 M-3) : l'ancienne lecture `S-1-5-…` seule laissait ces postes sans aucun durcissement.
  Vérifié sur sorties reconstituées (`tests/unit/acl-ntfs.test.ts`) ; **non vérifié sur un vrai
  poste Entra ID** (point ouvert : machine de recette du propriétaire).
- **SYSTEM (`S-1-5-18`)** est accordé : il couvre les outils légitimes qui tournent en service —
  antivirus, indexation Windows Search, clichés VSS. Ils **ne sont pas exclus** et restent
  fonctionnels : pas d'exclusion à déclarer.
- Le groupe **Administrateurs n'est pas accordé** (et une attribution qui lui resterait sur la racine
  est retirée, voir « Relecture et retrait ») : un autre compte administrateur du poste doit
  prendre possession des objets (action élevée, traçable au journal d'événements) pour les lire —
  c'est voulu ; voir « Limites ».
- **Pas de `/T`** : NTFS propage de lui-même les ACE héritables d'un dossier à toute la descendance
  quand sa DACL est réécrite (vérifié : un fichier présent avant le durcissement reçoit les deux ACE
  héritées). Les ACE **explicitement posées** par l'utilisateur sur un **enfant** et les sous-arbres à
  héritage désactivé sont préservés — choix assumé : ne pas écraser des droits qu'un utilisateur a
  posés à la main. Sur la **racine** durcie, en revanche, seuls le compte courant et SYSTEM restent.
- **`F` (full control)** partout : une DACL plus étroite (RWXD) offrirait la même confidentialité mais
  interdirait au compte de réparer lui-même ses propres droits ; le propriétaire explicite garde la
  main.

### Relecture et retrait (correctif du 2026-10-15, complété le 2026-10-16)

Après la pose, le produit **relit la DACL réelle** (`icacls <chemin> /save <temporaire>` : SDDL, ligne 2
d'un fichier UTF-16LE, indépendante de la langue du poste). Tout principal autre que le compte courant
et SYSTEM est **retiré** :

```text
icacls <chemin> /remove "*<SID du principal étranger>"
```

puis, si au moins un `/remove` a été lancé, la DACL est relue une seconde fois ; cette relecture fait foi.
Sans `/remove` (tous les étrangers sont non désignables), la DACL n'a pas changé : la première relecture
vaut et aucune seconde relecture n'est faite (correctif du 2026-10-16, relecture « acl-suite »).

- **Changement de comportement assumé** : une attribution explicite posée à la main sur la **racine**
  d'un dossier durci (un collègue, un groupe) est retirée. Les attributions explicites posées sur un
  **enfant** restent préservées (voir « Pas de `/T` »).
- **Retraits tracés** : les principaux retirés sont rendus dans le statut (`removed`) et cités en clair dans
  le résumé (« Droits NTFS durcis (…). Accès retiré à : Administrateurs (BA). »). Où ce résumé est vu :
  - espace et dossier de point : `data.summary` de `security.acl.hardened` (ou de `security.acl.failed`) ; un
    échec déjà dit dans le processus est de nouveau journalisé quand ce passage a retiré un accès (attribution
    rajoutée entre deux ouvertures) — `aclJournalAction` ;
  - réglages du poste (`hardenStationStorage`, pas de journal d'espace) : ligne `[securite] « <chemin> » : …`
    sur la console du processus principal (`stationAclNotices`, `main.ts`), pas de bannière (la pose est
    conforme).
  - **Pas de trace** (limite) : retrait fait lors d'une ouverture d'espace qui échoue ensuite (base
    illisible…), ou sur un dossier de point dont l'espace s'est fermé avant l'écriture de l'événement. La
    console du poste est invisible dans l'application installée.
- **Désignation** : un SID littéral, ou un alias SDDL **universel** traduit par une table (norme SDDL :
  `BA`, `BU`, `WD`, `AU`, `RM`, `IS`, `ER`, `HA`, `AA`, `CY`, `LU`, `CD`, `WR`…). Les alias **relatifs**
  au poste ou au domaine (`LA`, `LG`, `DA`, `DU`, `EA`…) n'ont pas de SID connu ici : jamais retirés à
  l'aveugle.
- **Tout ce qui est désignable est retiré d'abord** ; s'il reste un principal (alias relatif, refus
  d'`icacls`), le statut est **`failed`** : journal `security.acl.failed`, message en clair (« l'accès
  reste ouvert à Admins du domaine (DA), en plus du compte courant et de SYSTEM — à retirer à la main dans
  l'onglet Sécurité des propriétés »), aucun marqueur posé.
- **Garde-fou** : le compte courant et SYSTEM ne sont jamais retirés, même par une table erronée.
- **Relecture impossible** : la pose reste rendue `applied` (aucun échec inventé), mais avec `unverified` :
  le résumé dit « Droits NTFS posés (…), mais la DACL n'a pas pu être relue pour le confirmer : nouvelle
  relecture au prochain passage. » au lieu de « durcis », et le marqueur posé est `v: 1` (« pose faite, DACL
  non relue »), jamais `v: 2` — la relecture est reprise au passage suivant (correctif du 2026-10-16 : un
  `v: 2` posé sans relecture consommait la revérification unique d'un dossier `v: 1` et laissait, par exemple,
  Administrateurs attribué sous un marqueur qui affirme le contraire). Réglages du poste : dit sur la console.
- **Messages lisibles** : les alias connus sont traduits (Administrateurs, Utilisateurs, Tout le monde,
  Utilisateurs authentifiés, Admins du domaine…), l'alias ou le SID suivant entre parenthèses pour le support.
- **Cause `icacls` lisible** : un outil Windows dont la sortie est redirigée écrit dans la page de codes de sa
  console (page OEM du poste : 850 sur un poste français), pas en UTF-8 ; l'ancien décodage UTF-8 aurait affiché
  « Acc?s refus? », chaque lettre accentuée remplacée par le caractère de remplacement U+FFFD. La sortie est
  lue en octets : UTF-8 valide → telle quelle ; sinon
  décodée dans la page relevée par `chcp` (une fois par processus, seulement à ce moment-là) — tables 437, 850 et
  858 embarquées, autres pages par le décodeur WHATWG de Node (866, 874, 932, 936, 949, 950, 1250 à 1258) ; page
  inconnue ou octets invalides → seul le code de retour est cité (« icacls a retourné le code 5 »). **Hypothèse
  non vérifiée sous Windows** : `icacls` écrit dans la page de la console (et non dans la page ANSI, 1252) quand
  sa sortie est redirigée, et `chcp` lancé caché voit la même page que lui. Décodage vérifié sous Linux sur des
  octets 850 et UTF-8 (`decodeToolOutput`, flux simulé).
- **Coût** : un appel `icacls /save` de plus par pose sur un poste déjà conforme ; un `/remove` par principal
  désignable et une seconde relecture seulement quand au moins un `/remove` a été lancé.
- **Hypothèse non vérifiée sous Windows** : `/remove` sur une ACE explicite héritable `(OI)(CI)` de la racine
  est propagé par NTFS à la descendance (documentation d'`icacls`). L'essai Windows « attribution explicite
  préexistante » l'éprouve (fichier présent, attendu en héritage strict après le retrait).

## Zones couvertes

| Zone | Moment | Mécanisme |
|---|---|---|
| Racine de l'espace (`project-os-workspace.json`, `workspace.sqlite`, `files/`) | création (`WorkspaceManager.create`) ; **rattrapage à chaque `open`** pour les espaces d'avant CH-102, restaurés ou recopiés | `hardenDirectory` ; la descendance hérite |
| `files/backup/` (sauvegardes automatiques et manuelles) | dès son existence | héritage de la racine — vérifié dans la recette (ACE `ID`) |
| Réglages du poste (`settingsDir`/`userData` : `secrets.json`, `secrets.plaintext.json`, `*.posvault`, `vault.json`, `settings.json`, `hosting/etat-initial-*.zip`, jetons) | démarrage du poste, **avant** la construction du backend (`main.ts`) | `hardenStationStorage` ; héritage pour tout fichier présent et à venir |
| Coffre applicatif `.posvault` **déclaré hors** du dossier des réglages | démarrage | `hardenFile` sur le chemin lu dans `vault.json` ; son dossier parent (choisi par l'utilisateur) **n'est jamais touché** |
| Dossier d'un point de synchronisation (copie de l'espace, réglages, `jetons-des-comptes.json`) | `hosting.createLocal` (dossier neuf **et** dossier repris), `startLocal`, `restorePoint` | `hardenDirectory` + trace au journal |
| `sauvegardes-du-point/` (voisine du dossier du point) | tick de sauvegarde planifiée, à la création | `hardenDirectory` + trace au journal |
| L'`espace/` interne du point | ouverture par le processus du point (`workspace.open`) | même rattrapage qu'un espace |

## Timing, erreurs, journal

- Jamais d'exception : le durcissement est un confort de confidentialité ; il ne casse ni la création
  ni l'ouverture (un partage réseau où la DACL ne peut être réécrite doit rester utilisable).
- **Jamais silencieux** : chaque résultat non trivial est tracé —
  - journal de l'espace : `security.acl.hardened` | `security.acl.unsupported` | `security.acl.failed`
    (libellés en français, même convention que `security.vault.*` de CH-87) ; une anomalie n'est dite
    qu'une fois par processus et par cible, sauf un échec redit quand un nouveau retrait a lieu ;
  - poste : `[securite]` sur la console du processus principal pour tout résultat autre que
    `applied`/`skipped` (volume sans ACL, `icacls` ou `whoami` indisponible, échec lisible avec la
    queue de la sortie de la commande), **et** bannière de l'interface « Réglages de sécurité du poste
    à vérifier » (`vault.status.storageWarnings`, masquable jusqu'au lancement suivant
    seulement — revue du 2026-10-14 zone 1 M-3 : la console seule était invisible dans l'application
    installée). Câblage prouvé par `tests/e2e/vault.spec.ts` (aiguillage de développement
    `PROJECT_OS_SIMULATE_ACL_FAILURE`, ignoré en empaqueté). Une pose `applied` qui a retiré un accès, ou
    dont la DACL n'a pas pu être relue, est dite sur la console seulement (`stationAclNotices`, essai unitaire ;
    l'affichage réel sous Windows n'est pas éprouvé).
- **Marqueur `.project-os-acl`** à la racine d'un dossier durci (`{v, directory, sid, at}`) : lie le
  durcissement au chemin **et** au compte ; saute le rattrapage tant que ni l'un ni l'autre ne change.
  Propre au poste : jamais exporté — hors `files/` pour les `.posbackup` (les archives ne contiennent
  que le manifeste, la base et `files/`), exclu des archives de point à toute profondeur (comme le
  verrou). Un marqueur perdu ou périmé se re-crée ; c'est un témoin, pas une preuve — des ACL
  effacées sous un marqueur intact ne sont redétectées qu'au prochain changement de chemin ou de
  compte (limite consignée).
- **Version du marqueur** : `v: 2` = pose, relecture, retrait, et DACL finale **relue et conforme**
  (héritage bloqué, compte courant et SYSTEM autorisés, aucun autre principal — `isHardenedDacl`) ; jamais
  posé sans cette preuve. `v: 1` = pose faite, DACL non relue : posé par une version qui ne relisait pas la
  DACL (et qui a donc pu garder Administrateurs), ou aujourd'hui quand la relecture a été impossible. Un
  dossier au marqueur `v: 1` est **relu une fois** à son prochain accès (un `icacls /save`, sans
  propagation) : DACL conforme → marqueur réécrit en `v: 2`, statut `skipped`, rien au journal ; non conforme
  ou illisible → durcissement complet, retraits cités au journal. DACL relue sans principal étranger mais non
  conforme (héritage non bloqué, compte ou SYSTEM sans attribution — cas non observé) : statut `applied`,
  aucun marqueur écrit. Une version inconnue (`v: 3`…) est ignorée : durcissement complet.

## Repli hors NTFS (FAT32, exFAT, USB, UDF)

Le type du volume est lu par CIM (`Win32_LogicalDisk`, une fois par lettre) : `NTFS`/`ReFS` →
`icacls` ; tout autre type **identifié** (`FAT32`, `EXFAT`, `UDF`…) → statut `unsupported`, dit au
journal / à la console, et l'application **continue** : la confidentialité du dossier retombe à son
emplacement — c'est le repli documenté, pas un refus (un espace sur clé USB exFAT reste utilisable).
Type indéterminable (chemin UNC, lecteur réseau mappé, PowerShell absent) → `icacls` **tenté** : un
partage Windows accepte les DACL ; un volume sans ACL échouera alors avec un message lisible.
**Non vérifié sur support réel** : la machine de recette n'a que des volumes NTFS — le comportement
sur FAT/exFAT physique reste à confirmer au prochain essai sur support amovible.

## Espaces partagés et déplacés

- **Partage réseau / espace multi-comptes** : la DACL résultante n'accorde que le compte qui durcit
  et SYSTEM — un autre compte Windows (même légitime) ne peut plus ouvrir l'espace en local. Sur un
  partage, c'est voulu : l'accès d'équipe passe par le point de synchronisation, pas par la lecture
  directe des fichiers de l'espace (cf. L6-b : poste réservé). Si la DACL ne peut être réécrite,
  l'échec est dit et l'ouverture continue.
- **Copié** (Explorer, `cp`, synchronisation de fichiers) : la copie reçoit les ACL du dossier cible ;
  le marqueur copié désignant l'ancien chemin, l'ouverture redurcit — vérifié par recette.
- **Déplacé sur le même volume** : mêmes objets, mêmes ACL — tout suit.
- **Copié ou déplacé sur un autre poste** : les SID ne désignent plus de compte local → l'ouverture
  échoue en « accès refusé », expliqué (`fs-failure.ts` : l'indice « droits NTFS d'un autre poste,
  reprise de possession via Propriétés → Sécurité » est joint sous Windows à `EACCES`/`EPERM`/
  `SQLITE_CANTOPEN`). Voulu : la réparation appartient à l'utilisateur, pas au logiciel.

## Archives

Les ACL ne sont **jamais exportées** : une `.posbackup` ne contient que manifeste, base et fichiers,
sans marqueur ni descripteur de sécurité. À la restauration, les fichiers héritent les ACL du dossier
choisi — durci s'il est dans une zone déjà protégée — puis l'espace restauré est redurci à la
première ouverture. Même règle pour un dossier de point restauré (`restorePoint` redurcit
explicitement, le dossier parent pouvant être quelconque).

## Limites restantes (dites honnêtement)

- **Un autre compte administrateur local** peut prendre possession puis relire (les ACL n'arrêtent
  pas un administrateur déterminé — c'est la borne de tout durcissement NTFS ; seul le chiffrement
  dépasse ce modèle, cf. le point ouvert « chiffrement au repos » de SEC-D).
- Marqueur consultatif : une DACL réécrite sous un marqueur `v: 2` intact n'est rattrapée qu'au
  prochain changement de chemin ou de compte (le marqueur `v: 1` n'est relu qu'une fois quand la relecture réussit ;
  relecture durablement impossible : relu à chaque accès, voir plus haut).
- **Principal étranger non désignable** (alias relatif au poste ou au domaine : `DA`, `DU`, `EA`…, ou
  `LA` quand ce n'est pas le compte courant) : jamais retiré à l'aveugle ; statut `failed`, retrait à
  faire à la main. Faute de marqueur, **chaque ouverture refait la pose complète**, propagation comprise
  (coût proportionnel à la taille de l'espace, sensible sur un partage réseau) et redit l'échec au journal
  une fois par processus — ou de nouveau quand un passage a retiré un accès. Voulu : l'état n'est pas
  conforme, il ne doit pas être présenté comme tel. Sans `/remove` possible, une seule relecture par passage.
- **Relecture durablement impossible** (`icacls /save` refusé, temporaire inscriptible absent) : le marqueur
  reste `v: 1`, donc chaque accès relit, échoue à relire et refait la pose complète, propagation comprise,
  avec un événement `security.acl.hardened` (« posés …, mais la DACL n'a pas pu être relue ») à chaque fois.
  Voulu : la conformité n'est pas établie ; cas non observé.
- **`LA` et compte de domaine de RID 500.** `LA` désigne l'administrateur local du poste (RID 500 du
  poste). Constaté : un compte **local** de RID 500 est écrit `LA` dans la SDDL — il est alors le compte
  courant. Pour un compte **de domaine** de RID 500, le produit considère `LA` comme un autre compte
  (étranger, donc `failed`) dès que le SID du compte figure en toutes lettres dans la DACL, ce qui est le
  cas après la pose. **Hypothèse non vérifiée** (aucun tel compte sur les machines de recette) : Windows
  écrit ce compte de domaine en SID littéral sur un poste membre. Reste ambigu le seul cas d'une DACL où le
  compte de domaine n'a aucune attribution (relecture d'un marqueur `v: 1` modifié à la main) : `LA` y
  serait pris pour lui.
- **Réglages du poste** (`hardenStationStorage`, `main.ts`) : le poste n'a pas de journal d'espace. Depuis le
  2026-10-16, un retrait fait sur `userData` (ou sur le coffre externe) et une DACL non relue sont dits par une
  ligne `[securite]` sur la console du processus principal — invisible dans l'application installée ; la
  bannière ne porte que les anomalies. Ajouter les retraits à la bannière (une seule fois, puisque le marqueur
  `v: 2` saute ensuite le dossier) reste une décision ouverte.
- Coffre `.posvault` déclaré hors des réglages **pendant** la session : protégé au prochain
  démarrage (dans les réglages, il hérite dès sa création).
- Espaces placés sous un dossier parent non protégé : seul l'espace est durci ; le nom de son
  dossier reste lisible dans la liste du parent.
- Non-NTFS : repli documenté, non refusé ; non testé sur support amovible réel (voir ci-dessus).

## Vérification

**Windows réel** (essais ignorés hors Windows ; à rejouer par la recette Windows) —
`tests/unit/acl-ntfs.test.ts` (13 essais) + `tests/integration/workspace-acl.test.ts` (5 essais) :
SDDL relue par `icacls /save`, principaux **comparés en SID résolus** (alias relatifs comme `LA` résolus
par Windows lui-même, `RawSecurityDescriptor`) — exactement le compte courant et SYSTEM, `D:P`,
propagation `ID` sur `files/`, `workspace.sqlite`, `files/backup/`, réglages et coffre externe ;
attribution explicite préexistante (Administrateurs, Utilisateurs) retirée, citée, et perdue par la
descendance ; marqueur `v: 2` ; marqueur `v: 1` relu (conforme : mis à jour ; Administrateurs ajouté :
redurci et journalisé) ; rattrapage sans marqueur ; copie redurcie ; échecs lisibles ; indice NTFS aux
refus. Diagnostic : une **sonde** (SDDL du parent, d'un dossier neuf, après `/inheritance:r`, après
`/grant:r`, propriétaire) est imprimée par un essai dédié (`[acl-ntfs:sonde]` ; visible avec le rapporteur par défaut
de Vitest, masquée pour un essai réussi par le rapporteur « minimal ») et jointe au message de tout
statut autre que `applied` ; les retraits faits par le produit sont imprimés (`[acl-ntfs:retraits]`,
`[workspace-acl:retraits]`) ; un refus de suppression au nettoyage est imprimé avec son code et son chemin
(`[acl-ntfs:nettoyage]`, `[workspace-acl:nettoyage]`) avant réinitialisation et reprise.

**Toute plateforme** — `tests/unit/acl-ntfs.test.ts` : 21 essais de décisions pures (lecture de
`whoami`, SID, SDDL réelles du poste hébergé, principaux étrangers, `LA` et compte de domaine de RID 500,
conformité d'une DACL, table des alias, libellés, messages — dont la pose non relue —, action de journal d'un
échec répété avec retrait, décodage des sorties d'outil en page 850/858/437/1252 et UTF-8 sans caractère de
remplacement, lignes `[securite]` et bannière du poste, marqueur) et 22 essais « flux simulé » qui
rejouent sous POSIX la séquence d'appels d'`icacls` contre un faux poste (pose, relecture, retraits,
retrait partiel puis échec, refus d'`icacls` en UTF-8 et en page OEM 850 ou inconnue, seconde relecture
sautée sans `/remove`, échec répété avec nouveau retrait, relecture impossible — avant ou après les
retraits — et marqueur `v: 1` laissé, marqueurs `v: 1`/`v: 2`). Ces derniers prouvent la **logique**, pas le
comportement de Windows : ni la page de codes réellement écrite par `icacls`, ni la réponse de `chcp`.

Le non-NTFS est vérifié au niveau des décisions pures (`aclSupportedFileSystem`, message, action de
journal) — pas sur support réel.
