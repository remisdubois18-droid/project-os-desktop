# cf-CF-Ta — défauts injectés (2026-10-25)

Arbre : `…/scratchpad/wt-cfta`, branche locale `cfta-build` (partie de `b7d2645b`), code de la tranche commité (`8d2cc086`).
Outils : `outils/defauts.py` (30 défauts nommés, remplacements exacts dans le code de la tranche, cas attendus), `outils/jouer.sh`
(pour chaque défaut : injection, `npx vitest run` des trois fichiers d'essais de la tranche, restauration par
`git checkout HEAD -- <fichiers>`, contrôle `git diff --quiet HEAD -- src`), `outils/comparer.py` (comparaison aux cas attendus).
Résultat brut : `defauts-brut.txt` ; aucune « RESTAURATION MANQUÉE », aucune « injection impossible ».
TMPDIR de vitest : `…/scratchpad/cfta/tmp`.

Essais : `tests/integration/connectors-valeurs-recues.test.ts` (T-1 à T-6 c, 20 cas), `tests/unit/connectors-empreintes.test.ts`
(U-1 a à U-3 b, 5 cas), `tests/unit-web/connectors-valeurs-recues.test.ts` (W-1 à W-3 c, 7 cas) : 32 cas.

## À la tête (essais commités `b0d718d2`, code de la tête `b7d2645b`)

`essais-tete.txt`, `essais-tete-resume.txt` : **25 rouges, 7 verts** (T-4 d, T-6, T-6 b, T-6 c ×3, U-3 b). Chaque essai vert à la tête
est rendu rouge par un défaut nommé ci-dessous (T-4 d : D-T4g, D-T6 ; T-6 : D-T6 ; T-6 b : D-T6, D-T6b ; T-6 c ×3 : D-U3b, D-T6,
D-T6b ; U-3 b : D-U3b). Écart à la fiche : T-4 c, vert à la tête dans la sonde, est rouge ici (contrôle ajouté : la clé existe avant
le retrait), d'où D-T4d rouge aussi sur T-4 c. Les W et U sont rouges à la tête par import manquant (`SyncRowsTable`, `syncPeer`,
`SyncDetailRows`, `comparisonText`) ou par comportement.

## Code de la tranche, sain

32 sur 32 verts (rejoué après chaque défaut : la restauration rend `src` identique à `HEAD`).

## Défauts (rouge constaté, puis restauré)

| Défaut | Cas attendus rouges | Cas rouges constatés | Verdict |
|---|---|---|---|
| D-T1a | T-1 | T-1 | exact |
| D-T1b-titre | T-1, T-1 b | T-1, T-1 b | exact |
| D-T1b-erreurs | T-1 | T-1 | exact |
| D-T1d | T-1 | T-1 | exact |
| D-T1c | T-1 b | T-1 b | exact |
| D-T2a | T-2, T-3, T-4, T-4 b, T-5 (bearer), T-5 (none) | T-2, T-3, T-4, T-4 b, T-5 (bearer), T-5 (none) | exact |
| D-U1 | T-2, T-3, U-1 a | T-2, T-3, U-1 a | exact |
| D-T3a | T-3, T-5 (bearer), T-5 (none), U-1 a, U-1 b, U-2 | T-3, T-5 (bearer), T-5 (none), U-1 a, U-1 b, U-2 | exact |
| D-T3e | T-3, U-1 a | T-3, U-1 a | exact |
| D-U2 | U-2 | U-2 | exact |
| D-U3 | U-3 | U-3 | exact |
| D-U3b | T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), U-3 b | T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), U-3 b | exact |
| D-T4a | T-4 | T-4 | exact |
| D-T4d | T-4, T-4 b, T-4 c | T-4, T-4 b, T-4 c | exact |
| D-T4e | T-4 c | T-4 c | exact |
| D-T4f | T-4 | T-4 | exact |
| D-T4g | T-4 d | T-4 d | exact |
| D-T5 | T-5 (bearer), T-5 (none), T-5 c, T-5 d | T-5 (bearer), T-5 (none), T-5 c, T-5 d | exact |
| D-T5b | T-5 b1, T-5 b2 | T-5 b1, T-5 b2 | exact |
| D-T5e | T-5 d | T-5 d | exact |
| D-T6 | T-4 d, T-6, T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | T-4 d, T-6, T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | exact |
| D-T6b | T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | exact |
| D-W1 | W-1 | W-1 | exact |
| D-W2a | W-2, W-3, W-3 b | W-2, W-3, W-3 b | exact |
| D-W2b | W-2, W-3 b | W-2, W-3 b | exact |
| D-W2c | W-3 c (agenda entrant) | W-3 c (agenda entrant) | exact |
| D-W3 | W-3, W-3 b | W-3, W-3 b | exact |
| D-W3b | W-3 b | W-3 b | exact |
| D-W3c | W-3 b | W-3 b | exact |
| D-W3d | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV) | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV) | exact |

Tous exacts : oui

Rejeu e2e de D-W3d (relecture 3 de la vague 3, défaut 1) : défaut injecté, `node scripts/build.mjs`, `node scripts/run-e2e.mjs
tests/e2e/connectors-webdav.spec.ts` → **rouge** (`locator.check` « Prendre la valeur du fichier » introuvable, 30 s ; `e2e-D-W3d.txt`) ;
restauré (`git diff --quiet HEAD -- src`), reconstruit, e2e des connecteurs verts (`e2e.txt`).

D-T5d (« code `INTERNAL` non vérifié ») n'est pas retenu, comme dans la fiche : aucune autre erreur du coffre ne porte `details.key` sur
ce chemin.

## Reprise 1 (2026-10-25, après la relecture 1 de la construction, `relecture-1.md`)

Code et essais commités `cdd94f42` (identifiant de clé dans l'empreinte, refus `linkKeyMismatch` ; essais T-1 c, T-2 b, T-4 e,
T-5 e, T-5 f, W-1 b et ligne `valuesWithheld` de T-1 b ; forme `hmac1:<kid>:<mac>` dans T-2). Outils : `reprise1/outils/defauts.py`
(les 30 défauts de la construction et six nouveaux), `reprise1/outils/jouer.sh`, `reprise1/outils/comparer.py` ; même méthode
(injection, trois fichiers d'essais, `git checkout HEAD -- <fichiers>`, contrôle `git diff --quiet HEAD -- src`). Résultat brut :
`reprise1/defauts-brut.txt` ; aucune « RESTAURATION MANQUÉE », aucune « injection impossible ». Code sain : **38 sur 38**
(`reprise1/sain.txt`). Code de la construction 1 (`8d2cc086`) avec les essais de la reprise, dans une copie de sonde retirée ensuite :
35 verts, 3 rouges (T-2 par la forme `hmac1:<kid>:` ; T-5 e et T-5 f, qui restent rouges avec la forme relâchée : analyse rendue sans
refus) (`reprise1/construction1.txt`, `reprise1/construction1-format-relache.txt`).

Défauts nouveaux :
- D-T1e « valeur côté Project OS gardée dans la trace » (I-S3 de la relecture) : `project: c.project` dans `withheldRows` ;
- D-T1f « trace d'échec sans `valuesWithheld` » (I-6) ;
- D-T2b « cible retirée du texte comparé » (I-S4) : `comparisonText` sans la cible ;
- D-T4h « clé calculée depuis l'identifiant de la connexion » (I-S1) : `HMAC('poste', id)` au lieu de `randomBytes(32)` ;
- D-T5f « identifiant de clé non vérifié » (défaut 1 de la relecture) : contrôle e retiré ;
- D-W1b « choix : fichier » pour une source (I-5).

Cas attendus allongés par les essais nouveaux : D-T1a (+ T-1 c), D-T1b-titre (+ T-1 c), D-T2a (+ T-1 c, T-2 b, T-5 e, T-5 f),
D-T3a (+ T-1 c), D-T4d (+ T-4 e), D-W1 (+ W-1 b). **Écart de prévision** : D-T4h, prévu rouge sur T-4 e seul, est rouge aussi sur
T-5 e et T-5 f (clé identique sous le trousseau et sous le coffre applicatif : aucun refus) ; attendus corrigés, essais inchangés.

| Défaut | Cas attendus rouges | Cas rouges constatés | Verdict |
|---|---|---|---|
| D-T1a | T-1, T-1 c | T-1, T-1 c | exact |
| D-T1b-titre | T-1, T-1 b, T-1 c | T-1, T-1 b, T-1 c | exact |
| D-T1b-erreurs | T-1 | T-1 | exact |
| D-T1d | T-1 | T-1 | exact |
| D-T1c | T-1 b | T-1 b | exact |
| D-T2a | T-1 c, T-2, T-2 b, T-3, T-4, T-4 b, T-5 (bearer), T-5 (none), T-5 e, T-5 f | T-1 c, T-2, T-2 b, T-3, T-4, T-4 b, T-5 (bearer), T-5 (none), T-5 e, T-5 f | exact |
| D-U1 | T-2, T-3, U-1 a | T-2, T-3, U-1 a | exact |
| D-T3a | T-1 c, T-3, T-5 (bearer), T-5 (none), U-1 a, U-1 b, U-2 | T-1 c, T-3, T-5 (bearer), T-5 (none), U-1 a, U-1 b, U-2 | exact |
| D-T3e | T-3, U-1 a | T-3, U-1 a | exact |
| D-U2 | U-2 | U-2 | exact |
| D-U3 | U-3 | U-3 | exact |
| D-U3b | T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), U-3 b | T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), U-3 b | exact |
| D-T4a | T-4 | T-4 | exact |
| D-T4d | T-4, T-4 b, T-4 c, T-4 e | T-4, T-4 b, T-4 c, T-4 e | exact |
| D-T4e | T-4 c | T-4 c | exact |
| D-T4f | T-4 | T-4 | exact |
| D-T4g | T-4 d | T-4 d | exact |
| D-T5 | T-5 (bearer), T-5 (none), T-5 c, T-5 d | T-5 (bearer), T-5 (none), T-5 c, T-5 d | exact |
| D-T5b | T-5 b1, T-5 b2 | T-5 b1, T-5 b2 | exact |
| D-T5e | T-5 d | T-5 d | exact |
| D-T6 | T-4 d, T-6, T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | T-4 d, T-6, T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | exact |
| D-T6b | T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | exact |
| D-W1 | W-1, W-1 b | W-1, W-1 b | exact |
| D-W2a | W-2, W-3, W-3 b | W-2, W-3, W-3 b | exact |
| D-W2b | W-2, W-3 b | W-2, W-3 b | exact |
| D-W2c | W-3 c (agenda entrant) | W-3 c (agenda entrant) | exact |
| D-W3 | W-3, W-3 b | W-3, W-3 b | exact |
| D-W3b | W-3 b | W-3 b | exact |
| D-W3c | W-3 b | W-3 b | exact |
| D-W3d | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV) | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV) | exact |
| D-T1e | T-1 c | T-1 c | exact |
| D-T1f | T-1 b | T-1 b | exact |
| D-T2b | T-2 b | T-2 b | exact |
| D-T4h | T-4 e, T-5 e, T-5 f | T-4 e, T-5 e, T-5 f | exact |
| D-T5f | T-5 e, T-5 f | T-5 e, T-5 f | exact |
| D-W1b | W-1 b | W-1 b | exact |

Tous exacts : oui

## Reprise 2 (2026-10-25, après la relecture 2 de la construction, `relecture-2.md`, approuvée avec quatre mineurs)

Code et essais commités `af83c68a` (règle du genre dans `connectors.update` ; essais T-1 d, T-1 e, T-4 f, T-7, T-7 b, T-7 c).
Outils : `reprise2/outils/defauts.py` (les 36 défauts de la reprise 1 et six nouveaux), `reprise2/outils/jouer.sh`,
`reprise2/outils/comparer.py`, `reprise2/outils/essais.py` (essais ajoutés), `reprise2/outils/fiche.py` (fiche) ; même méthode
(injection dans l'arbre `wt-cfta`, trois fichiers d'essais, `git checkout HEAD -- <fichiers>`, contrôle `git diff --quiet HEAD -- src`).
Résultat brut : `reprise2/defauts-brut.txt` ; aucune « RESTAURATION MANQUÉE », aucune « injection impossible ». Code sain : **44 sur
44** (T 31, U 5, W 8 ; `reprise2/sain.txt`).

Défauts nouveaux (cas attendus prévus avant le jeu) :
- D-T1g « valeurs d'un conflit gardées dans la trace » (I2-S3 de la relecture) : `project`, `file`, `result` gardés pour un changement `conflict` ;
- D-T1h « statut visé gardé dans la trace » (I2-S1) : `state: r.state` dans `withheldRows` ;
- D-T4i « identifiant de clé pris dans la clé » (I2-S2) : `linkKeyId = (key) => key.slice(0, 8)` ;
- D-T7 « genre changé accepté » (défaut 1 de la relecture) : règle du genre retirée de `update` ;
- D-T7b « genre figé même sans synchronisation » : condition (synchronisation appliquée ou lien) retirée de la règle ;
- D-W3e « un fichier ne propose que deux choix » (I2-6, défaut 4) : options d'un conflit réduites à `file` et `ignore` pour toute connexion.

Cas attendus allongés par les essais nouveaux : D-T1a (+ T-1 d, T-1 e), D-T1b-titre (+ T-1 d), D-T1e (+ T-1 d), D-T2a (+ T-1 e,
T-4 f), D-T3a (+ T-1 e), D-T4d (+ T-4 f), D-T6 (+ T-7 b). **Écart de prévision** (tableau de la prévision :
`reprise2/defauts-tableau-prevision.md`) : D-T2a et D-T3a, prévus rouges sur T-7, y sont verts (après le refus, les valeurs sont
égales des deux côtés et l'égalité reste une comparaison de valeurs) et sont rouges sur T-1 e (le statut seul change : conflit au lieu
d'une mise à jour) ; D-T6b, prévu rouge sur T-7 b, y est vert (pour un fichier WebDAV, `reading` est nul, `service.ts:1203` : aucune
clé tirée, aucune empreinte, et le coffre est en service). Attendus corrigés, essais inchangés.

| Défaut | Cas attendus rouges | Cas rouges constatés | Verdict |
|---|---|---|---|
| D-T1a | T-1, T-1 c, T-1 d, T-1 e | T-1, T-1 c, T-1 d, T-1 e | exact |
| D-T1b-titre | T-1, T-1 b, T-1 c, T-1 d | T-1, T-1 b, T-1 c, T-1 d | exact |
| D-T1b-erreurs | T-1 | T-1 | exact |
| D-T1d | T-1 | T-1 | exact |
| D-T1c | T-1 b | T-1 b | exact |
| D-T2a | T-1 c, T-1 e, T-2, T-2 b, T-3, T-4, T-4 b, T-4 f, T-5 (bearer), T-5 (none), T-5 e, T-5 f | T-1 c, T-1 e, T-2, T-2 b, T-3, T-4, T-4 b, T-4 f, T-5 (bearer), T-5 (none), T-5 e, T-5 f | exact |
| D-U1 | T-2, T-3, U-1 a | T-2, T-3, U-1 a | exact |
| D-T3a | T-1 c, T-1 e, T-3, T-5 (bearer), T-5 (none), U-1 a, U-1 b, U-2 | T-1 c, T-1 e, T-3, T-5 (bearer), T-5 (none), U-1 a, U-1 b, U-2 | exact |
| D-T3e | T-3, U-1 a | T-3, U-1 a | exact |
| D-U2 | U-2 | U-2 | exact |
| D-U3 | U-3 | U-3 | exact |
| D-U3b | T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), U-3 b | T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), U-3 b | exact |
| D-T4a | T-4 | T-4 | exact |
| D-T4d | T-4, T-4 b, T-4 c, T-4 e, T-4 f | T-4, T-4 b, T-4 c, T-4 e, T-4 f | exact |
| D-T4e | T-4 c | T-4 c | exact |
| D-T4f | T-4 | T-4 | exact |
| D-T4g | T-4 d | T-4 d | exact |
| D-T5 | T-5 (bearer), T-5 (none), T-5 c, T-5 d | T-5 (bearer), T-5 (none), T-5 c, T-5 d | exact |
| D-T5b | T-5 b1, T-5 b2 | T-5 b1, T-5 b2 | exact |
| D-T5e | T-5 d | T-5 d | exact |
| D-T6 | T-4 d, T-6, T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), T-7 b | T-4 d, T-6, T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local), T-7 b | exact |
| D-T6b | T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | T-6 b, T-6 c (agenda ICS entrant), T-6 c (fichier WebDAV), T-6 c (tableur local) | exact |
| D-W1 | W-1, W-1 b | W-1, W-1 b | exact |
| D-W2a | W-2, W-3, W-3 b | W-2, W-3, W-3 b | exact |
| D-W2b | W-2, W-3 b | W-2, W-3 b | exact |
| D-W2c | W-3 c (agenda entrant) | W-3 c (agenda entrant) | exact |
| D-W3 | W-3, W-3 b | W-3, W-3 b | exact |
| D-W3b | W-3 b | W-3 b | exact |
| D-W3c | W-3 b | W-3 b | exact |
| D-W3d | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV) | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV) | exact |
| D-T1e | T-1 c, T-1 d | T-1 c, T-1 d | exact |
| D-T1f | T-1 b | T-1 b | exact |
| D-T2b | T-2 b | T-2 b | exact |
| D-T4h | T-4 e, T-5 e, T-5 f | T-4 e, T-5 e, T-5 f | exact |
| D-T5f | T-5 e, T-5 f | T-5 e, T-5 f | exact |
| D-W1b | W-1 b | W-1 b | exact |
| D-T1g | T-1 d | T-1 d | exact |
| D-T1h | T-1 e | T-1 e | exact |
| D-T4i | T-4 f | T-4 f | exact |
| D-T7 | T-7, T-7 b | T-7, T-7 b | exact |
| D-T7b | T-7 c | T-7 c | exact |
| D-W3e | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV), W-3 c (tableur local) | W-3 c (agenda CalDAV), W-3 c (tableur WebDAV), W-3 c (tableur local) | exact |

Tous exacts : oui
