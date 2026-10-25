# cf-CF-Ta — reprise 2 (finitions, 2026-10-25), d'après `relecture-2.md`

Arbre `…/scratchpad/wt-cfta`, branche locale `cfta-build` (partie de `b7d2645b`). La branche n'est **pas poussée** et `git status`
est vide à la fin. Le dépôt principal n'a pas été touché : `git status` vide ; `node_modules/.vite` (2026-10-20 12:28:16) et
`.vite-temp` (2026-10-24 22:32:56) inchangés. Les `.vite` et `.vite-temp` de l'arbre sont locaux à son dossier `node_modules`.

UC couvert : UC-39 (D-CF-12 = B2, S1 ; fonction proposée `UC39.valeurs-recues`, DT-4).

## Commits
- `af83c68a` cf-CF-Ta : reprise 2 — genre source ↔ fichier d'une connexion synchronisée refusé, essais T-1 d, T-1 e, T-4 f, T-7 à T-7 c (UC-39)
- `c739dbd2` cf-CF-Ta : reprise 2 — fiche, défauts joués, livraison

## Fichiers modifiés (`git diff --stat bac3e17d HEAD`)
Les trois sont attribués à CF-Ta, et aucun n'est dans la table « ordre de passage ». Aucun fichier nouveau.
- `src/backend/modules/connectors/service.ts` (+7) : règle du genre dans `update` (l. 1038-1044).
- `tests/integration/connectors-valeurs-recues.test.ts` (+100 / −1, soit 101 lignes changées) : T-1 d, T-1 e, T-4 f, T-7, T-7 b, T-7 c, et l'en-tête.
- La fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md`, aux endroits suivants :
  - l'en-tête ;
  - le §2.20, point (8) ;
  - la ligne CF-Ta du §3.1 et celle du §3.5 ;
  - le « Changement visible » (paragraphe `connectors.update`) ;
  - le point 4 (`update`) ;
  - le tableau des essais (six lignes nouvelles, D-W3e à W-3 c, cas allongés) ;
  - le paragraphe « Reprise 2 », « Terminé » et la limite (viii) ;
  - l'entrée `cf-CF-Ta` de « Livraisons à intégrer » : état, commits, fichiers, ce qui change, ligne du journal des contrats,
    reprise 2 et limites.

Fichiers non touchés, vérifié par `git diff --stat b7d2645b HEAD -- …` (sortie vide) : `docs/CONTRACTS.md`, `docs/STATUS.md`,
`docs/chantiers/**`, `docs/DECISIONS.md`, `src/core/access/**`, `tests/unit/access.test.ts`, `src/backend/modules/sync/**`,
`package.json`, `tests/helpers/**` et `connectors/migrations.ts`. Le contrat `contracts/api/connectors.ts` n'est pas changé par la
reprise 2.

## Défauts de la relecture et ce qui est fait

1. **Genre changé par `connectors.update`.** Avant, une source synchronisée devenue fichier WebDAV comparait ses bases `hmac1:` à des
   valeurs.
   - Correction : `update` refuse maintenant le passage entre un genre de source et un genre de fichier, dans les deux sens, dès
     qu'une synchronisation est appliquée ou qu'un lien existe. C'est la même condition que la règle de l'agenda. Le refus est un
     `VALIDATION` : « Le genre d'une connexion déjà synchronisée ne change pas (source d'enregistrements ou fichier) : créez une
     nouvelle connexion. »
   - Essais :
     - T-7 (sonde R2-a, attendu : refus) : la connexion reste `rest`, rien n'est écrit, l'analyse suivante donne `unchanged` ;
     - T-7 b : un fichier WebDAV synchronisé ne devient pas une source ; sa base reste en clair et aucune clé n'est créée ;
     - T-7 c : une source jamais synchronisée change de genre, comme à la tête.
   - Défauts nommés : D-T7 (règle retirée) et D-T7b (condition retirée).
   - Seul effet hors des sources : un fichier WebDAV déjà synchronisé ne devient plus une source par l'API. Le changement est écrit
     dans le « Changement visible » et dans la ligne proposée du journal des contrats.
2. **`state` et valeurs d'un conflit retirés de la trace sans essai.**
   - T-1 d (sonde R2-b) : conflit tranché « source » ; la trace ne contient ni la valeur locale ni la valeur reçue. Défaut D-T1g
     (I2-S3).
   - T-1 e (sonde R2-c) : statut `opened` → `closed` ; la transition est vérifiée d'abord à l'analyse ; dans la trace, `state` est nul.
     Défaut D-T1h (I2-S1).
3. **Identifiant de clé.** T-4 f (sonde R2-d) : le `kid` vaut `HMAC(clé, « project-os/link-key-id »)` tronqué, et aucune base ne
   contient le début de la clé. Défaut D-T4i (I2-S2).
4. **W-3 c (tableur local) sans défaut nommé.** D-W3e (I2-6) est nommé dans le tableau des essais. Il est rouge sur W-3 c (tableur
   local, tableur WebDAV, agenda CalDAV) et sur eux seuls.

Informations de la relecture :
- I-2 (avertissements des lignes) : aucun essai n'est ajouté, car aucun avertissement de ligne ne cite une valeur reçue pour une
  source. C'est écrit en limite (viii).
- I-1 : l'intégration doit se faire par fusion depuis `b7d2645b`. C'est à la coordination.
- I-4 à I-7 : rien n'est changé.

## Vérifications exécutées (résultats sous `…/scratchpad/cfta/reprise2/`)

| Vérification | Résultat | Fichier |
|---|---|---|
| Essais de la tranche (trois fichiers), `TMPDIR=…/cfta/tmp` | **44 sur 44** (T 31, U 5, W 8) | `sain.txt` |
| **42 défauts nommés** (les 36 de la reprise 1 et D-T1g, D-T1h, D-T4i, D-T7, D-T7b, D-W3e), joués dans l'arbre puis restaurés (`git checkout HEAD`, contrôle `git diff --quiet HEAD -- src`) | **chacun rouge sur exactement ses cas** ; aucune restauration manquée, aucune injection impossible | `defauts-brut.txt`, `defauts-tableau.md`, outils `outils/` ; synthèse ajoutée à `…/cfta/defauts-injectes.md` |
| `npm run typecheck`, `npm run lint:boundaries` | code 0, « Frontières d'architecture : conformes. » | `typecheck-boundaries.txt` |
| `npm run lint:overlaps` (avec la fiche de la reprise 2) | code 0, « aucun chevauchement trouvé » | `overlaps.txt` |
| Voisins (liste de la relecture 2, `r2/voisins-liste.txt` : `connectors*`, `acces-fuites*`, `vault*`, `secret*`, etc.), `TMPDIR=…/cfta/tmp` | **61 fichiers, 813 verts** | `voisins.txt` |
| `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs` sur les sept spécifications des connecteurs, TMPDIR par défaut | build code 0 ; **9 sur 9** | `build.txt`, `e2e.txt` |

**Écart de prévision.** La prévision a été écrite avant le jeu (`defauts-tableau-prevision.md`). Trois défauts s'en écartent :
- D-T2a et D-T3a étaient prévus rouges sur T-7. Ils y sont verts : après le refus, les valeurs sont égales des deux côtés, et
  l'égalité reste une comparaison de valeurs.
- D-T2a et D-T3a sont rouges sur T-1 e, ce qui n'était pas prévu : le statut seul change, d'où un conflit au lieu d'une mise à jour.
- D-T6b était prévu rouge sur T-7 b. Il y est vert : pour un fichier, `reading` est nul (`service.ts:1203`), aucune clé n'est tirée
  et le coffre est en service.

Les cas attendus sont corrigés, et les essais n'ont pas changé. T-7 et T-7 b gardent chacun deux défauts : T-7 a D-T7, T-7 b a D-T7
et D-T6.

Non rejoués : la suite complète (celle de la construction est dans `suite-complete.txt`), Windows, un vrai trousseau du système.
Incident évité de justesse : un premier lancement du jeu de défauts contenait un « sain » parasite. Il a été arrêté par numéro de
processus, puis `src` a été restauré et contrôlé avant un nouveau lancement complet. Aucune autre session n'a été visée.

## Limites
- Les limites (i) à (vii) restent.
- (viii) Les avertissements des lignes sont retirés de la trace sans essai qui le prouve (lu, non essayé).
- T-7 b et T-7 c n'ont pas été joués sur le code de la tête (`b7d2645b`). Pour T-7, la relecture a constaté que la tête accepte le
  changement (R2-a).
- Aucune exécution Windows, aucun vrai trousseau du système.

## Décisions encore ouvertes
- Relecture des finitions, si la coordination la demande.
- DT-4 (`UC39.valeurs-recues`).
- DT-1 (CF-Tb). CF-Tb doit aussi accepter `linkKeyMismatch` [P].
- Confirmation de l'exclusion (vi).
- Journal des contrats (ligne proposée, complétée par le refus de `update`) et ligne STATUS UC-39 : à écrire par la coordination.

Rien n'est annoncé « terminé ». L'intégration sur le produit assemblé reste à faire par la coordination.
