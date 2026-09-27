# Message au coordinateur — contrôle des chevauchements (2026-09-27)

> Contrôle des chevauchements (branche `claude/youthful-brown-6f5hvz`) — état du 2026-09-27 à 00:15 UTC,
> coordination `63c344c`. Détail et preuves : `docs/chantiers/controle/audit-2026-09-27.md`.
>
> **À résoudre maintenant**
> 1. **G** (inactif, sortie non lue) : sa branche `c28c9ca` casse 5 tests sur `63c344c` (méthodes fournies retirées,
>    CH-03). À la relance : « fusionne `origin/claude/cool-curie-c6snmd` avant tout ; rebâtis tes tests sur
>    `tests/fixtures/example-methods.ts` ; ne recrée aucun éditeur de formules (CH-01) ; aucune fonction publique ne
>    doit produire une section vide, corrige `studio-form-layout.test.ts` (CH-02) ».
> 2. **F** : conflit de fusion sur `tests/e2e/portfolio.spec.ts`, fichier de F que tu as modifié dans `63c344c`
>    (CH-04) : à résoudre à l'intégration. Transmets aussi E-7 à F (libellé « charge restante », CH-10).
> 3. **H** (attend ta réponse) : décide **H-5** — la règle 5 de `CONTRACTS.md` impose les propositions pour un
>    import, la fiche H « aperçu puis exécution confirmée » (CH-19) ; demande à H de neutraliser les formules du
>    compte rendu CSV comme `src/core/backup/csv.ts` (CH-05) ; désigne la fonction de référence « texte → valeur »
>    avant d'intégrer `src/core/imports/convert.ts` (CH-06).
> 4. **Ordre d'intégration proposé** : D (aucun chevauchement), E (CH-08 non touché : revue faite), A, C, puis G
>    (l'exemple « Réunions » de C doit précéder G, CH-09), H après H-5 et CH-05, F avec résolution du conflit.
> 5. **Décisions** : ZIP en double (A-7, CH-07) ; capacité de référence (F-4 / E-8, CH-08 : E et F ont rédigé la
>    même proposition en parallèle).
>
> **À intégrer depuis ma branche** (fichiers nouveaux, aucun des tiens modifié) : `docs/chantiers/controle/**`
> (registre, procédure, audit, alertes, fiche), `scripts/controle/**` (contrôle sans dépendance), tests
> `tests/unit/controle-chevauchements.test.ts` et `tests/integration/controle-chevauchements.test.ts`. Puis applique
> les demandes C-1 à C-9 ci-dessous (fichiers qui t'appartiennent). Aucun chevauchement n'est marqué « résolu » :
> passe chaque entrée CH à « résolu » seulement après attribution reçue et intégration vérifiée.

## Demandes précises (fichiers de la coordination)

- **C-1 — `docs/chantiers/README.md`, tableau des chantiers.** États : A « intégré (`5a22350`) ; durcissement à
  intégrer (`dada806`) » ; C « intégré (`b1b3361`) ; reprise à intégrer (`d339477`) » ; D, E « intégré ; relance à
  intégrer (`a08bbba`, `9b3c804`) » ; F « intégré ; relance à intégrer (`27ee8a4`), conflit » ; G et H « à intégrer
  (`c28c9ca`, `ab510bf`) ». Ligne Coordination : retirer « Studio (B-3, UC-08, UC-11) » (faits) ou le suffixer
  « (faits) ». Ajouter la ligne `CTRL — Contrôle des chevauchements | controle/FICHE.md | claude/youthful-brown-6f5hvz`.
  Suites données : E-3 « confiée au chantier G (fiche G, résultat 3) » (demande E-9).
- **C-2 — `docs/chantiers/README.md`, règles communes**, ajouter :
  « 9. Contrôle des chevauchements : avant de lancer ou relancer un chantier, d'élargir un périmètre ou d'intégrer
  une branche, la coordination applique `docs/chantiers/controle/PROCEDURE.md` (contrôle automatique et revue
  indépendante en lecture seule). Un chevauchement non résolu bloque la partie concernée, pas le reste. »
  « 10. Un chantier n'élargit jamais seul son périmètre ni ne reprend une fonction d'un autre chantier : il le
  demande. La coordination annonce dans la fiche d'un chantier actif toute modification de ses fichiers. »
- **C-3 — `docs/ANALYSE.md` §4**, sous le tableau des modules : « Les lettres A à H de ce tableau désignent des
  modules de planification de la vague 0, **pas** les chantiers réels (`docs/chantiers/`) : G (extensions,
  fournisseurs, IA, transcription) et H (droits, portefeuille, import, connecteurs, collaboration) ne sont pas les
  chantiers G (Studio 2) et H (import). Responsables actuels : `docs/chantiers/controle/REGISTRE.md`. »
- **C-4 — `docs/STATUS.md`.** UC-11 : remplacer « Coordination / B » (B clos) ; préciser que la colonne
  « Responsable » désigne qui a réalisé et renvoyer au registre pour le responsable actuel ; mettre à jour les
  tranches G et H **après** `git fetch` (G et H ont rendu leur compte rendu final) ; pousser le registre de
  décisions R-03 à R-07 cité par le suivi (introuvable aujourd'hui), sous un nom distinct de ce registre.
- **C-5 — `CLAUDE.md`, « Construction »**, ajouter : « Avant de lancer, d'élargir ou d'intégrer un chantier,
  applique la procédure de contrôle des chevauchements (`docs/chantiers/controle/PROCEDURE.md`) ; chaque fonction a
  un seul responsable, inscrit au registre (`docs/chantiers/controle/REGISTRE.md`). Cherche aussi dans les branches
  non intégrées avant d'affirmer qu'une fonction manque. »
- **C-6 — fiches G et E, ligne « UC ».** G : ajouter « maintenance du Studio v1 (UC-07, UC-09, UC-10, UC-12) ;
  blocs de modules (UC-17, UC-18, demande E-3) ». E : ajouter « UC-15 (encarts « Risques principaux » et « Budget »
  du tableau de bord) ».
- **C-7 — `docs/CONTRACTS.md` §2 règle 5** : trancher H-5 et aligner règle 5 et fiche H (CH-19).
- **C-8 — `package.json`** : `"lint:overlaps": "node scripts/controle/check-overlaps.mjs --statique"`, inséré dans
  `check` après `lint:boundaries` (vérifié : code 0 sur l'état actuel) ; `"overlaps": "node
  scripts/controle/check-overlaps.mjs"` pour le contrôle complet des moments A, B, C.
- **C-9 — `docs/DEVELOPMENT.md`**, tableau des commandes : ajouter `npm run lint:overlaps` (registre et fiches,
  sans git, dans `check`) et `npm run overlaps` (contrôle complet avec branches, après `git fetch`).
