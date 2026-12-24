# POSENC — enveloppe chiffrée des fichiers de données (v1)

> Chantier CH-85 (SEC-01, constats SEC-D-4 et SEC-E-6). Implémentation : `src/backend/modules/backup/crypto.ts`.
> S'applique à tout fichier de données qui **quitte l'espace** : sauvegardes `.posbackup` manuelles, export JSON
> (`backup.exportData`), export CSV du journal (`backup.auditExportCsv`) et sauvegardes automatiques avant
> migration. Règle produit : aucun `.posbackup` n'est jamais écrit en clair sur disque, même temporaire —
> le ZIP est chiffré **au fil de l'écriture**, et `backup.create` refuse une destination `*.posbackup`
> sans mot de passe (`VALIDATION`). Les archives ZIP en clair des versions antérieures restent lisibles
> (inspection et restauration inchangées).
>
> CH-87 : l'enveloppe sert aussi au **coffre applicatif** `.posvault` (`kind: 'vault'`, `docs/formats/POSVAULT.md`) —
> un fichier du poste, jamais de l'espace : il ne quitte rien, mais réutilise la même trame prouvée.
>
> Relecture des exports (`kind: 'export'` et `'audit-csv'`) : `backup.openEncryptedExport` contrôle le mot de passe, dit le contenu et, sur
> demande confirmée, écrit une copie en clair hors de tout espace (« Ouvrir un export chiffré », avec ou sans espace ouvert).
>
> Instantanés internes en clair, hors périmètre SEC-01 : l'état initial servi par un point de
> synchronisation et l'archive initiale d'un point local restent des ZIP **en clair** — le point les
> restaure sans connaître de mot de passe. Ils ne prennent jamais le nom `.posbackup` (convention
> `.zip` : `etat-initial-*.zip`, `.etat-*.zip`), ce qui rend la règle vérifiable mécaniquement.

## Principe

- Première ligne (terminée par `\n`) : **en-tête JSON en clair** qui déclare le format, la version, le genre
  de contenu, les paramètres de dérivation de clé et de chiffrement. Lisible par un outil tiers pour
  déchiffrer hors de l'application.
- Corps : blocs chiffrés indépendants — la lecture positionnelle (répertoire central d'un ZIP) ne demande
  que le déchiffrement des blocs concernés, et chaque bloc est **authentifié séparément** : une troncature,
  une permutation ou une falsification est détectée à la première lecture du bloc touché.

## En-tête (ligne 1, JSON)

```json
{
  "format": "project-os/encrypted",
  "v": 1,
  "kind": "posbackup",
  "kdf": { "algo": "scrypt", "N": 131072, "r": 8, "p": 1, "salt": "<base64>" },
  "cipher": { "algo": "aes-256-gcm", "chunkBytes": 4194304, "noncePrefix": "<base64 4 octets>" },
  "keyId": "auto-<id d'espace>",
  "recovery": {
    "publicKey": "clé publique de la feuille",
    "createdAt": "date ISO de la feuille",
    "workspaceId": "<id d'espace>",
    "envelope": { "kind": "x25519-hkdf-sha256-aes-256-gcm", "…": "voir WORKSPACE_KEY.md" }
  },
  "documentation": "…"
}
```

| Champ | Rôle |
|---|---|
| `format` | toujours `project-os/encrypted` (toute autre valeur → le fichier n'est pas POSENC) |
| `v` | `1` seulement |
| `kind` | `posbackup`, `export`, `audit-csv`, `vault` (coffre applicatif, CH-87) ou `dossier` (dossier complet d'un projet `.posdossier`, mandat D-288 s36a1, D-302 : contenu = archive ZIP `project-os/project-dossier`, `docs/formats/DOSSIER.md`) |
| `kdf` | paramètres scrypt : `N` puissance de 2, `r`, `p`, `salt` base64 — dérive une clé de 32 octets. Émis : `N = 131072` (2^17), `r = 8`, `p = 1` depuis le 2026-10-15 (décision 4C, niveau OWASP) ; les fichiers écrits avant en `N = 32768` (2^15) restent lisibles |
| `cipher` | `aes-256-gcm`, taille en clair d'un bloc (`chunkBytes`), préfixe de nonce base64 (4 octets) |
| `keyId` | *optionnel* — référence d'une clé gardée dans le coffre du poste (`backup/<keyId>`), jamais la clé ; utilisé par les sauvegardes automatiques |
| `recovery` | *optionnel*, `posbackup` seulement (D-501) — la clé de 32 octets de ce fichier, fermée pour la clé de secours imprimée de l'espace ; absent si l'espace n'en a pas |
| `documentation` | rappel de la spécification pour un déchiffrement tiers |

**Bornes à l'ouverture** (refus avant toute dérivation, anti en-tête hostile) : `N ≤ 2^20`, `r ≤ 8`, `p ≤ 8`,
mémoire KDF ≤ 512 Mio, `chunkBytes ≤ 64 Mio`, sel de 16 à 64 octets, en-tête ≤ 64 Kio. Les champs
supplémentaires sont tolérés mais liés par l'AAD. Une ouverture **synchrone** (coffre `.posvault`, relectures de
contrôle) refuse en plus un coût `N·r·p > 2^17·8` (revue du 2026-10-14, zone 1 m-2).

**Coût mesuré de N = 2^17** (2026-10-15, cette machine Linux) : environ 0,5 s sous Node 24 (OpenSSL) et environ
1 s sous Electron 44 (BoringSSL), 128 Mio. Les dérivations synchrones figent le processus principal pendant ce temps.
En conséquence, le coffre `.posvault` garde son contenu déchiffré tant qu'il est déverrouillé : il ne redérive qu'à
l'écriture et relit seulement un fichier qui a changé. La temporisation du déverrouillage compte sa fenêtre depuis
l'échec (commit `c00c0f10`). Limite connue : chaque dérivation synchrone fige encore l'interface environ 1 s sous Electron — **une** pour une
sauvegarde chiffrée (la relecture de contrôle réutilise la clé dérivée à l'écriture, sans seconde dérivation), une de
plus à la première sauvegarde automatique avec le coffre applicatif (écriture de la clé d'espace dans le coffre), une
pour un export chiffré, une pour une écriture du coffre ou son déverrouillage. Pour les sauvegardes automatiques, la
« clé » est un aléa de 32 octets : N = 2^17 n'y ajoute aucune sécurité (le format impose scrypt). Un sel neuf par
écriture est nécessaire : aucune clé n'est réutilisée entre deux fichiers.

## Corps

Répétition de : `[uint32 petit-boutien : longueur][chiffré][étiquette GCM 16 octets]`.

- `longueur` = octets chiffrés + 16 (étiquette). Chaque bloc non terminal contient exactement `chunkBytes`
  octets en clair ; le dernier en contient de 0 à `chunkBytes` (un fichier vide produit un bloc final vide).
- **Nonce** du bloc `i` : `noncePrefix (4 o) || index 8 octets gros-boutien`.
- **AAD** du bloc `i` : `ligne d'en-tête exacte (avec son \n) || index 8 octets gros-boutien || 1 octet
  valant 1 si dernier bloc, sinon 0`.

La trame est contrôlée avant tout déchiffrement : longueurs dans les bornes, blocs intermédiaires complets,
fin de fichier pile sur un bloc. Deux messages, jamais l'erreur brute de la bibliothèque (FSE-04, audit du 21/12/2026) :

- « Ce fichier est abîmé ou incomplet […]. Le mot de passe n'est pas en cause […] » : trame incohérente (constatée sans la
  clé), ou bloc qui ne s'authentifie pas alors que la même clé ouvre un autre bloc ;
- « Mot de passe incorrect ou fichier modifié/endommagé. » : aucun bloc essayé ne s'ouvre. C'est toujours le cas d'un fichier
  d'un seul bloc (contenu de 4 Mio au plus) altéré : les deux causes ne se distinguent pas.

Le premier message n'aide pas à deviner un mot de passe : qui a le fichier peut déjà en essayer un sur le premier bloc.

## Clés

- **Mot de passe** : saisi par la personne, avec confirmation dans l'interface ; un nouveau fichier exige 12 caractères au moins et
  refuse les mots de passe courants (règle de l'espace, `secretPasswordProblem`, audit du 21/12/2026, FDP-02) — avant,
  8 caractères : ces fichiers s'ouvrent toujours, la règle ne vaut qu'à l'écriture ; jamais
  stocké, jamais journalé, jamais dans le fichier. Sans lui ni clé de secours imprimée (sauvegardes seulement, voir plus bas), le
  contenu est irrécupérable. Le mot de passe saisi est normalisé en Unicode NFC à l'écriture ; à la lecture, le programme
  essaie la forme normalisée, puis la saisie d'origine (sauvegardes écrites avant cette normalisation, 2026-11-13,
  V2-4) : les deux formes Unicode d'un même mot de passe (« é » en un ou en deux signes) ouvrent la même sauvegarde.
- **Sauvegardes automatiques** : clé d'espace de 32 octets tirée au sort, conservée dans le coffre du poste
  sous `backup/auto-<id d'espace>` ; l'en-tête porte seulement `keyId`. Sur un poste sans coffre chiffré
  **utilisable** (CH-87) : jamais de repli en clair (D-325, le mode « sans coffre » est retiré) ; l'ouverture
  échoue (`details.vaultRequired`) ; coffre
  applicatif verrouillé : erreur dédiée (`details.vaultLocked`), jamais le repli. Sur un
  autre poste, ou si le coffre a été recréé, une archive automatique chiffrée rend `details.keyMissing` ; la clé de secours l'ouvre si elle en
  porte l'enveloppe.
- **Clé de secours imprimée** (D-485 question 6, D-501 ; `src/backend/modules/backup/sheet.ts`) : si la base sauvegardée note une clé de
  secours, l'en-tête porte une enveloppe de plus (`recovery`). Elle ferme la clé que scrypt tire du mot de passe : la feuille ouvre donc
  le fichier sans dérivation, et le mot de passe l'ouvre comme avant. Toute sauvegarde chiffrée est concernée : à la main, programmée,
  automatique.
  - La feuille est lue dans l'instantané de la base, jamais dans le fichier de clé de l'espace, qui se modifie (D-489).
  - Contexte de l'enveloppe : format `project-os/encrypted:posbackup`, `workspaceId`, et le sel du fichier comme identifiant de clé. Une
    enveloppe d'un autre fichier, du fichier de clé ou d'un dossier de projet ne s'ouvre pas à sa place.
  - La preuve de la feuille n'est pas dans l'en-tête. Sans elle, personne ne peut fabriquer une enveloppe que la feuille ouvrirait. Un
    fichier non chiffré, lui, est refusé dès que des mots sont donnés (`sheetRefused: 'plain'`).
  - L'enveloppe est liée à chaque bloc par l'AAD, comme toute l'en-tête : la retirer ou la changer rend le fichier illisible. Elle ne
    s'ajoute donc jamais à une sauvegarde déjà faite, et une feuille refaite n'ouvre pas les sauvegardes d'avant.
  - Refus (`VALIDATION`) : `details.sheetRefused` vaut `none` (pas d'enveloppe) ou `wrong` (autre feuille ; `details.sheet` dit laquelle) ;
    `details.damaged` si la feuille est la bonne et le fichier non. Sans mot de passe ni mots, `details.sheet` dit quelle feuille l'ouvre.
  - Si la note de la base n'est pas lisible par cette version, la sauvegarde se fait quand même, sans enveloppe.
  - En clair dans l'en-tête : la clé publique, la date de la feuille et l'identifiant de l'espace. Deux sauvegardes se reconnaissent donc
    comme venant du même espace, sans rien dire de leur contenu.
- **Instantanés internes** (état initial d'un point de synchronisation, transport hébergement) : produits en
  clair par des appels internes sans mot de passe — transport lisible par le point, qui ne connaît ni mot de
  passe ni coffre. Jamais proposés comme sauvegarde à la personne.

## Compatibilité

Un `.posbackup` ZIP en clair (versions ≤ 0.8) s'ouvre sans mot de passe ; un fichier POSENC exige le mot de
passe (ou la clé référencée par `keyId` présente dans le coffre, ou la clé de secours s'il en porte l'enveloppe). La distinction se fait à la première ligne
(JSON `{"format":"project-os/encrypted"`).

Le bloc `recovery` ne change pas la version : une application qui ne le connaît pas l'ignore et ouvre le fichier avec son mot de passe
(vérifié avec le lecteur de la 0.9.0, qui refuse ensuite, comme toute sauvegarde plus récente que lui, les données de l'espace). Un bloc non reconnu, écrit par une version suivante, est ignoré de même.
