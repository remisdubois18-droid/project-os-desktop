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

Forme SDDL vérifiée sur la machine de recette (Windows 11, NTFS) :

- dossier : `D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;S-1-5-21-…)` — `P` = héritage bloqué ;
- enfant : `D:AI(A;OICIID;FA;;;SY)(A;OICIID;FA;;;S-1-5-21-…)` — les deux ACE reçues en héritage ;
- fichier : `D:P(A;;FA;;;SY)(A;;FA;;;S-1-5-21-…)`.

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
- Le groupe **Administrateurs n'est pas accordé** : un autre compte administrateur du poste doit
  prendre possession des objets (action élevée, traçable au journal d'événements) pour les lire —
  c'est voulu ; voir « Limites ».
- **Pas de `/T`** : NTFS propage de lui-même les ACE héritables d'un dossier à toute la descendance
  quand sa DACL est réécrite (vérifié : un fichier présent avant le durcissement reçoit les deux ACE
  héritées). Les ACE **explicitement posées** par l'utilisateur sur un enfant et les sous-arbres à
  héritage désactivé sont préservés — choix assumé : ne pas écraser des droits qu'un utilisateur a
  posés à la main.
- **`F` (full control)** partout : une DACL plus étroite (RWXD) offrirait la même confidentialité mais
  interdirait au compte de réparer lui-même ses propres droits ; le propriétaire explicite garde la
  main.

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
    qu'une fois par processus et par cible ;
  - poste : `[securite]` sur la console du processus principal pour tout résultat autre que
    `applied`/`skipped` (volume sans ACL, `icacls` ou `whoami` indisponible, échec lisible avec la
    queue de la sortie de la commande), **et** bannière de l'interface « Droits du dossier des
    réglages non durcis » (`vault.status.storageWarnings`, masquable jusqu'au lancement suivant
    seulement — revue du 2026-10-14 zone 1 M-3 : la console seule était invisible dans l'application
    installée). Câblage prouvé par `tests/e2e/vault.spec.ts` (aiguillage de développement
    `PROJECT_OS_SIMULATE_ACL_FAILURE`, ignoré en empaqueté).
- **Marqueur `.project-os-acl`** à la racine d'un dossier durci (`{v, directory, sid, at}`) : lie le
  durcissement au chemin **et** au compte ; saute le rattrapage tant que ni l'un ni l'autre ne change.
  Propre au poste : jamais exporté — hors `files/` pour les `.posbackup` (les archives ne contiennent
  que le manifeste, la base et `files/`), exclu des archives de point à toute profondeur (comme le
  verrou). Un marqueur perdu ou périmé se re-crée ; c'est un témoin, pas une preuve — des ACL
  effacées sous un marqueur intact ne sont redétectées qu'au prochain changement de chemin ou de
  compte (limite consignée).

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
- Marqueur consultatif : une DACL réécrite sous un marqueur intact n'est rattrapée qu'au prochain
  changement de chemin ou de compte.
- Coffre `.posvault` déclaré hors des réglages **pendant** la session : protégé au prochain
  démarrage (dans les réglages, il hérite dès sa création).
- Espaces placés sous un dossier parent non protégé : seul l'espace est durci ; le nom de son
  dossier reste lisible dans la liste du parent.
- Non-NTFS : repli documenté, non refusé ; non testé sur support amovible réel (voir ci-dessus).

## Vérification (Windows réel de recette)

`tests/unit/acl-ntfs.test.ts` (14 essais) + `tests/integration/workspace-acl.test.ts` (4 essais) :
SDDL relue par `icacls /save` — deux ACE exactes, `D:P`, propagation `ID` sur `files/`,
`workspace.sqlite`, `files/backup/`, réglages et coffre externe ; marqueur ; rattrapage sans
marqueur ; copie redurcie ; échecs lisibles ; indice NTFS aux refus ; décisions pures hors NTFS.
Le non-NTFS est vérifié au niveau des décisions pures (`aclSupportedFileSystem`, message, action de
journal) — pas sur support réel.
