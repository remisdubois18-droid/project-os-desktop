# SCR-E6 — Écran public : validation stricte de l'image `diapo` (JPEG et base64 canonique)

- **Branche** : `claude/scr-e6-diapo-stricte` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-30
- **État** : lancé le 2026-10-26 par ORCH (vague 29)
- **Source** : limite écrite au tableau de bord et à STATUS.md (UC-30) : « validation légère du champ `diapo` (ni vrai contrôle base64 ni vérification de signature JPEG ; seul `image/jpeg` en minuscules ; plafond de 8 Mio sur la chaîne entière ; un refus de `diapo` refuse tout l'état) » ; fiches SCR-E4, SCR-E5c
- **Estimation** [H] : 1 à 2,5 $; arrêt à 4 $.

## Mission

`parsePublicState` (`src/main/public-screen.ts`, ~l.39-47) accepte aujourd'hui pour `diapo` toute chaîne qui commence par `data:image/jpeg;base64,`, dont le reste est écrit avec l'alphabet base64 (`SLIDE_BASE64`, avec `=` en fin) et qui ne dépasse pas 8 Mio. Ce n'est ni un base64 canonique (longueur multiple de 4, bourrage) ni une signature JPEG : `data:image/jpeg;base64,AAAA` passe. **Mission** : durcir **sans décoder tout le contenu** (coût borné) :
1. La partie après le préfixe doit avoir une **longueur multiple de 4**, un bourrage `=` correct en fin (0, 1 ou 2, jamais au milieu) et **commencer par la signature JPEG** : les trois premiers octets `FF D8 FF` s'écrivent en base64 par `/9j/` (vérifie-le en décodant les 4 premiers caractères). Rien de plus coûteux (pas de décodage complet, pas de contrôle du marqueur de fin).
2. Les essais de `tests/unit/public-screen.test.ts` (groupe « champ diapo ») qui utilisent `AAAA` ou un remplissage à la taille exacte du plafond sont **réécrits avec une charge qui passe la nouvelle règle** (par exemple `/9j/` suivi de `A` et d'un bourrage valable), et on ajoute des cas rouges d'abord : longueur non multiple de 4, `=` au milieu, signature absente (`AAAA`), PNG/GIF en `data:image/jpeg`, `image/JPEG` en majuscules (refusé comme avant), plafond exact accepté et un octet de plus refusé.
3. Preuve que les vraies images de pdf.js passent : rejoue `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings-slide-page.spec.ts` (deux passes chacun si possible) : verts ; si l'un échoue à cause de la nouvelle règle (une image réelle ne commence pas par `/9j/`), **arrête**, consigne l'octet réel et ne durcis pas au-delà.
4. Le comportement `diapo` refusé ⇒ état entier refusé reste inchangé (à garder tel quel : décision de SCR-E4).

## Fichiers attribués (seuls modifiables)

- `src/main/public-screen.ts` (uniquement la validation du champ `diapo` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/unit/public-screen.test.ts` (uniquement le groupe « champ diapo »)
- `docs/chantiers/SCR-E6-diapo-stricte.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B). Parallèle à SEC-D1 et E2E-ELEC. Preuve exigée : voir la mission ; `typecheck`, `lint:boundaries`, `npx vitest run tests/unit/public-screen.test.ts tests/integration/meetings-slide-deck.test.ts`.

2026-10-26 — Essais rouges ajoutés (base64 non canonique, signature, PNG/GIF, `image/JPEG`, plafond) : 2 échecs constatés avant le code.
2026-10-26 — Validation `diapo` durcie dans `parsePublicState` : longueur multiple de 4, `=` seulement en fin (0 à 2), signature `/9j/` (décodée = FF D8 FF, vérifié en test). Une première regex à groupe répété provoquait `RangeError: Maximum call stack size exceeded` sur une image valide de ~8 Mio ; remplacée par des contrôles linéaires (longueur, préfixe, alphabet).
2026-10-26 — Plafond : le préfixe fait 23 caractères, donc une chaîne de exactement 8 Mio n'a jamais un reste multiple de 4 ; le plus grand état valide fait 8 Mio − 1, et +4 est refusé (essai réécrit en ce sens).
2026-10-26 — Vérifié : vitest public-screen + meetings-slide-deck (23 verts), typecheck, lint:boundaries ; build puis e2e meetings-public-screen (2), meetings-slides (2), meetings-slide-page (1), deux passes chacun, verts avec les images réelles de pdf.js (aucun octet de signature divergent).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
