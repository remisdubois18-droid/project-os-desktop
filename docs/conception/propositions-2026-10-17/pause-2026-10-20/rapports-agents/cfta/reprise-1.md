# cf-CF-Ta — reprise 1 (2026-10-25), d'après `relecture-1.md`

Arbre `…/scratchpad/wt-cfta`, branche locale `cfta-build` (partie de `b7d2645b`), **non poussée** ; `git status` vide à la fin.
Dépôt principal non touché (`git status` vide ; `node_modules/.vite` du 2026-10-20 et `.vite-temp` du 2026-10-24 22 h 32, inchangés).
UC couvert : UC-39 (D-CF-12 = B2, S1 ; fonction proposée `UC39.valeurs-recues`, DT-4).

## Commits
- `cdd94f42` cf-CF-Ta : reprise 1 — identifiant de clé dans l'empreinte, refus linkKeyMismatch, essais T-1 c, T-2 b, T-4 e, T-5 e, T-5 f, W-1 b (UC-39)
- `bac3e17d` cf-CF-Ta : reprise 1 — fiche, défauts joués, livraison

## Fichiers modifiés par la reprise (`git diff --name-only 6879064f HEAD`)
Tous attribués à CF-Ta. Aucun n'est dans la table « ordre de passage ».
- `src/backend/modules/connectors/service.ts` (+23/−5) : `linkKeyId`, l'empreinte `hmac1:<kid>:<mac>`, et le contrôle e de
  `linkFingerprint` (une clé présente dont l'identifiant n'est pas celui des bases donne le refus `VALIDATION`, avec
  `details: { linkKeyMissing: true, linkKeyMismatch: true }`).
- `src/core/contracts/api/connectors.ts` (+9/−3) : commentaires seulement (`ConnectorFieldChange.base` et `valuesWithheld`). Le contrat
  reste additif.
- `tests/integration/connectors-valeurs-recues.test.ts` (+86/−3) : T-1 c, T-2 b, T-4 e, T-5 e et T-5 f, plus une ligne dans T-1 b.
  Le format attendu par T-2 devient `hmac1:<kid>:`.
- `tests/unit-web/connectors-valeurs-recues.test.ts` (+10/−1) : W-1 b.
- La fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md`, aux endroits suivants : l'en-tête, le §2.20 (point (4) et
  « Hors de la question », en [P]), le tableau du §3.1, la ligne CF-Ta du critère, le « Changement visible » (ligne ajoutée), le
  point 4 (contrôles e et f), le tableau des essais, le paragraphe « Reprise 1 », « Terminé », les limites (iv), (vi) et (vii), la
  note pour CF-Tb (point 6) et l'entrée `cf-CF-Ta` de « Livraisons à intégrer ».

Non touchés : `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`, `docs/DECISIONS.md`, les migrations, `src/core/access/**`,
`tests/unit/access.test.ts`, `package.json`, `tests/helpers/**` et `src/backend/modules/sync/**`. Vérifié par `git diff --stat b7d2645b
HEAD -- …`, qui est vide.

## Défauts de la relecture et ce qui est fait

1. **Majeur : clé présente qui n'est pas celle des liens.** Chaque empreinte porte maintenant l'identifiant de sa clé (`kid`, soit les
   8 premiers caractères base64url de `HMAC(clé, « project-os/link-key-id »)`). Une base `hmac1:` d'un autre `kid` est refusée comme une
   clé absente, avec `linkKeyMissing` et `linkKeyMismatch` ; la sortie est CF-Tb. Deux essais utilisent le `VaultManager` du produit,
   auquel le coffre de l'application délègue :
   - T-5 e : migration guidée ;
   - T-5 f : retrait de la déclaration (`forget`).

   Le défaut nommé est D-T5f, « identifiant de clé non vérifié ». La fiche reçoit une ligne au tableau « Changement visible » et au point
   (4) du §2.20. Elle reçoit aussi une note pour CF-Tb : sa règle « clé lisible → refus `linkKeyPresent` » doit laisser passer
   `linkKeyMismatch` [P, non sondé].
   - Chemin (c), deux copies locales d'un espace : couvert par la même règle, mais lu et non essayé (limite (vii)).
   - Variante « tirer la clé à la première application » : non retenue, car elle ne ferme pas (c).
2. **Mineur : trace d'une mise à jour.** Essai T-1 c (la valeur avant et la valeur après sont toutes deux absentes de la trace). Défaut
   D-T1e (I-S3).
3. **Mineur : clé tirée au hasard.** Essai T-4 e. Défaut D-T4h (I-S1).
4. **Mineur : cible dans le texte comparé.** Essai T-2 b. Défaut D-T2b (I-S4).
5. **Mineur : écran et trace d'échec.** Essai W-1 b (« choix : source »), défaut D-W1b (I-5). Ligne `valuesWithheld` ajoutée à T-1 b,
   défaut D-T1f (I-6).
6. **Mineur : libellés reçus des correspondances de valeurs.** Nouvelle limite (vi), qui couvre la configuration et le Journal. La
   phrase « Libellés lus dans le fichier » est ajoutée à la limite (iv). L'exclusion est proposée en [P] au « Hors de la question » du
   §2.20 ; la coordination doit la confirmer.
7. **Mineur : contrat.** Commentaire de `ConnectorFieldChange.base` ajouté : `null` signifie « non conservé » à l'analyse d'une source.
   Le commentaire de `valuesWithheld` est complété (`state` vide, avertissements retirés, note d'erreur remplacée, trace d'échec), et
   la ligne proposée du journal des contrats aussi.

Informations I1 à I7 : rien n'est changé. La limite (ii) reste écrite.

## Vérifications exécutées (résultats sous `…/scratchpad/cfta/reprise1/`)

| Vérification | Résultat | Fichier |
|---|---|---|
| Essais de la tranche sur le code | **38 sur 38** (T 25, U 5, W 8) | `sain.txt` |
| Essais de la reprise sur le code de la construction 1 (`8d2cc086`, copie de sonde avec `node_modules` en liens, sans `.vite`, retirée ensuite) | 35 verts, 3 rouges (T-2, T-5 e, T-5 f) | `construction1.txt` |
| Même chose, format d'empreinte relâché dans la sonde | T-5 e et T-5 f restent rouges : l'analyse est rendue `{ resolved: true, problems: [] }`, c'est la comparaison silencieuse | `construction1-format-relache.txt` |
| **36 défauts nommés** (les 30 de la construction et 6 nouveaux) | **chacun rouge sur exactement ses cas**, restaurés (`git checkout HEAD`, contrôle `git diff --quiet HEAD -- src`) ; aucune restauration manquée, aucune injection impossible | `defauts-brut.txt`, `defauts-tableau.md`, outils `outils/` ; synthèse ajoutée à `…/cfta/defauts-injectes.md` |
| `npm run typecheck`, `npm run lint:boundaries` | code 0, « Frontières d'architecture : conformes. » | `typecheck-boundaries.txt` |
| `npm run lint:overlaps` | code 0, « aucun chevauchement trouvé » | `overlaps.txt` |
| Essais voisins (liste de la relecture 1 : `connectors*`, `acces-fuites*`, `vault*`, `secret*`, etc.), `TMPDIR=…/cfta/tmp` | **61 fichiers, 807 verts** | `voisins.txt` |

Le défaut D-T4h a donné un écart de prévision. Il était prévu rouge sur T-4 e seul ; il est rouge aussi sur T-5 e et T-5 f. Ce résultat
est logique : une clé calculée depuis l'identifiant de la connexion est la même sous le trousseau et sous le coffre applicatif, donc
aucun refus n'a lieu. Les cas attendus sont corrigés ; les essais ne changent pas.

Non rejoués à la reprise :
- les e2e (aucun fichier d'écran changé ; ils étaient à 9 sur 9 à la construction) ;
- la suite complète.

## Limites
- Les limites (i) à (v) de la construction restent.
- (vi) Libellés reçus des correspondances de valeurs, en clair dans la configuration et le Journal : rangés par l'utilisateur lui-même.
- (vii) Deux copies locales d'un espace : chemin lu, non essayé.
- Une base au format du tour 3 (sans `kid`) serait refusée comme venant d'une autre clé. Aucune n'existe en dehors des essais.
- Aucune exécution Windows, aucun vrai trousseau du système.

## Décisions encore ouvertes
- Relecture 2 de la construction (tranche de sécurité).
- DT-4 (`UC39.valeurs-recues`).
- DT-1 (CF-Tb). CF-Tb doit aussi accepter `linkKeyMismatch` [P].
- Confirmation par la coordination de l'exclusion (vi).
- Journal des contrats et ligne STATUS UC-39 : à écrire par la coordination (textes proposés dans l'entrée `cf-CF-Ta`).

Rien n'est annoncé « terminé ». L'intégration sur le produit assemblé reste à faire par la coordination.
