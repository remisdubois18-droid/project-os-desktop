# cf-CF-V2 — compte rendu (essais seuls, UC-39)

- **Arbre** : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cfv2`, branche `cfv2-build` partie de `7830032e`.
- **Commit** [V] : `2e1d228c` « cf-CF-V2 : bornes de la tête et de la date essayées ; fiche à jour » (non poussé) ; `git status` vide.
- **Fichiers** [V, `git diff --stat 7830032e HEAD`] : `tests/unit/connectors-verification.test.ts` (+26/−2), `docs/conception/propositions-2026-10-17/connecteurs-familles.md` (+67/−5).
  Code inchangé (`src/core/connectors/catalog.ts` juste). Interdits non touchés (`git diff --quiet` sur CONTRACTS, STATUS, chantiers, DECISIONS, contracts, access/catalog.ts : code 0 ; aucune migration). Aucun `.vite` créé dans le dépôt principal.
- **Source de M2** [V] : le chemin indiqué `docs/…/rapports-agents/cfv/relecture-2.md` n'existe pas dans l'arbre ; texte lu dans `…/scratchpad/cfv/relecture-2.md` (§2, §2 bis, M2).

## Essais ajoutés
- V-2 (b) tête de 7, V-2 (c) tête de 40 : `verificationComplete` vrai, libellé qualifié exact.
- V-3 (y) tête de 6 ; (z) `2026-1-02` ; (aa) `2026-11-2` ; (ab) `20260-11-02` ; recette humaine hors fichier Office : (ac) `2026-1-05`, (ad) `2026-11-5`, (ae) `20260-11-05`.
- Tête de 41 : sous-cas existant (m), non dupliqué (défaut G2b rouge par (m)).
- HEAD_7, HEAD_40 ajoutées à V-5 (c).

## Défauts (`defauts.md`)
- Avant (essai de `7830032e`) : G1, G2, G3, G4, G5 et les variantes verts (13/14 ; G2b rouge par (m)) — constat de la relecture 2 reproduit.
- Après : **14 rouges sur 14**, chacun exactement sur ses cas prévus (G1→V-2 (b) ; G2→V-2 (c) ; G2b→(m) ; G3→(y) ; G4→(z),(aa),(ac),(ad) ; G4b→(aa),(ad) ; G4c→(z),(ac) ; G5→(ab),(ae) ; G4v→(z),(aa) ; G5v→(ab) ; H4→(ac),(ad) ; H4b→(ad) ; H4c→(ac) ; H5→(ae)) ; typecheck 0 pour chacun ; rétabli octet pour octet (empreintes identiques).

## Vérifications [V]
- `npm run typecheck` : code 0.
- `npm run lint:boundaries` : « conformes », code 0.
- `npm run lint:overlaps` : « aucun chevauchement trouvé », code 0 (avant et après le commit).
- Essai ciblé : 45/45.
- `connectors*` (39 fichiers d'essai) : 587/587.

## Fiche
- (a) Entrée « Livraisons à intégrer » `cf-CF-V2` (commit par son titre, fichier, aucun contrat, ligne STATUS : aucune — statut inchangé, commandes et résultats, limites) ; paragraphe d'état de la section complété.
- (b) Entrée `cf-CF-V` : limite M2 remplacée par « couverte par cf-CF-V2 » (et mention dans l'en-tête de l'entrée).
- (c) §3.5 : bloc « État à `7830032e` » avant « État de départ » : CF1a, CF-V intégrées (`89194cf6`) ; CF-Ta livrée à intégrer (et cf-CF-V2) ; aucune tranche prête ; attentes : CF-Tb après `sd-FUITE-PC` sur `recovery-fields.ts` (DT-1 accordée, REP-20261025-POINT-0158 §3 ; registre l. 595 et 599 de `73a39f98` ; sur `access/catalog.ts` son tour est venu), CF-G (contrat de la grille, non écrit ; DT-6 sans réponse), CF-R (DT-2), DT-4 et DT-5 (sans réponse ; DT-3 de même).
- Registre relu sur `origin/claude/cool-curie-c6snmd` = `73a39f98` (ref locale égale à `git ls-remote`) ; `sd-FUITE-PC` : aucun commit de code dans aucune branche (deux commits de fiche SD).

## Limites et points ouverts
- Tranche non relue ; suite complète, `npm run verify`, e2e non joués (aucun code changé).
- Gardes hors du type (I2 : G6–G9, G13) et `connectors.catalog` (I1, G11) toujours sans cas, comme accepté par la relecture 2.
- Le commit est cité par son titre dans la fiche (une empreinte ne peut pas figurer dans le commit qui la porte).
