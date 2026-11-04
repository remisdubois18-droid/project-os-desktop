# DOC-STATUS-2026-11 — `docs/STATUS.md` à jour des intégrations du 2026-11-02 au 2026-11-04

- **Branche** : `claude/doc-status-2026-11` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `DOC-STATUS-2026-11`.
- **UC** : aucun UC construit ; suivi de réalisation (CLAUDE.md « Restitution » : mettre à jour la documentation si l'architecture ou le statut change).
- **Décisions à refléter** : `docs/DECISIONS.md` de **D-104 à D-152** (intégrations et clôtures : T5 à T12, F3C, F3D, CORR-*, AIDE-T6-T10, CAL-a, CAL-b, SM-*, MAJ-DEPENDANCES-SECURITE si intégrée ; réponses du propriétaire).
- **Estimation** : 6 à 12 $ [H]. Documents seulement.

## Mission

**Étape 0** : SHA ; lis l'en-tête de `docs/STATUS.md` (définitions : « intégré », « vérifié » = parcours e2e réussi dans l'application assemblée ; Windows à part, `VERIFICATION_WINDOWS.md`), ses sections « Tranches », « Cas d'usage », « Points bloquants », puis `docs/DECISIONS.md` de D-104 à la fin, le tableau de bord `docs/chantiers/TABLEAU_DE_BORD.md` et le registre. Écris au journal la liste des lignes à changer.

**Étape 1** : mets à jour `docs/STATUS.md` : une entrée datée en tête (« Mis à jour le 2026-11-04 ») ; une ligne par tranche intégrée depuis la dernière mise à jour, avec son état exact (« intégré, vérifié sous Linux » seulement si un e2e de son parcours a passé sur le produit assemblé, cité ; sinon « intégré (Linux) ») et sa preuve (décision D-xxx, nombre d'e2e) ; la colonne des UC concernés, sans jamais déclarer « couvert » un UC sans essai qui le prouve ; les points ouverts et ce qui reste (CAL-c à CAL-j, lots du Studio, essai Windows en installation neuve, D-145) ; **rien n'est « vérifié sous Windows »** (aucun essai Windows depuis la recette d'octobre : dis-le). Garde le document lisible : pas de recopie des journaux ; renvoie aux décisions.

**Étape 2 — guide** : lance `node docs/guide/verifier-guide.mjs` et écris le résultat au journal (sans corriger le guide : s'il signale un défaut, écris une Demande).

**Étape 3 — relecture** : une relecture indépendante (outil Agent) cherche à réfuter chaque ligne changée contre `DECISIONS.md` et les essais (un état « vérifié » sans e2e cité, un UC « couvert » sans preuve, une promesse Windows) ; corrige ; écris le verdict au journal.

## Fichiers attribués (seuls modifiables)

- `docs/STATUS.md` (COORD ; passage accordé le 2026-11-04 par ORCH).
- `docs/chantiers/DOC-STATUS-2026-11.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-04 — **Lancement par ORCH en autonomie** (D-147, D-152). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée. Pousse souvent.

2026-11-04 — **Étape 0 faite** (tête de départ `9fe859322ba413296bd9f8d9f1108f2aa36f082f`, `claude/scr-integration`). Constat : `docs/STATUS.md` n'a plus été touché depuis le 2026-10-27 (dernier paragraphe de l'en-tête) ; il ne cite aucune décision au-delà de D-37 et aucune tranche Kanban. **Lignes à changer** : (1) en-tête : entrée « Mis à jour le 2026-11-04 » ; (2) nouvelle sous-section sous « Tranches » : une ligne par tranche intégrée de D-104 à D-152 (T5b, T6a-c, T7a-c et rappels des cases, T8, T9a-c, T10a-c, T11a-c, T12a-c, F3C, F3D, CORR-UI-PORTEE, CORR-COURSE-COMPTE, CORR-PROJETFILE-LISTES, CORR-T12-REPRISE, CORR-MIGRATIONS-FIGEES, AIDE-T6-T10, CAL-a, CAL-b, SM-01, SM-01B, SM-02, SM-03, SM-03B, SM-05, V15) et un renvoi compact pour D-60 à D-103 (Kanban T1-T5a, F1 à F3B, TL1 à TL3C, M1, A5) ; (3) lots lancés non intégrés sur cette tête : MAJ-DEPENDANCES-SECURITE (D-144), SM-04 (D-148), CAL-c (D-150), SM-08 (D-152) — aucune décision ne les dit intégrés ; (4) liste « Reste » ; (5) aucune ligne UC-xx n'est modifiée : les décisions D-104 à D-152 ne rattachent aucun résultat à un UC précis (rattachement proposé écrit comme hypothèse). Hors périmètre de la fiche, signalé en Demande : D-38 à D-59 (connecteurs, collaboration, code par défaut, Windows) non relus ligne à ligne.

2026-11-04 — **Étape 1 faite** : `docs/STATUS.md` : entrée « Mis à jour le 2026-11-04 » en tête de l'en-tête ; sous-section « Intégrations du 2026-10-28 au 2026-11-04 » (22 lignes + 1 ligne « lancés, non intégrés ») et liste « Reste » ; aucune ligne UC modifiée ; aucun « vérifié sous Windows ».
2026-11-04 — **Étape 2 faite** : `node docs/guide/verifier-guide.mjs` : exit 0, « 120 images citées, 2.76 Mio ; 42 états identiques à STATUS.md ; 46 citations retrouvées ; 25 extraits du produit retrouvés ; référence dfb816a9 ». Premier essai en échec (« commit inconnu de git ») uniquement parce que le clone de la session était tronqué ; réglé par `git fetch --unshallow`, guide non modifié, aucune Demande à écrire. `npm run -s lint:overlaps` : « aucun chevauchement trouvé ».

2026-11-04 — **Étape 3 faite** : relecture indépendante (sous-agent, lecture seule, contre `DECISIONS.md` D-60 à D-152 et `tests/e2e/`) : 29 fichiers e2e cités existent, nombres et limites conformes, aucune promesse Windows, aucun UC « couvert », aucune intégration inventée, aucune omission. **3 défauts mineurs, corrigés** : (1) CORR-VERSION-PROJET séparée de M1 et passée « intégré (Linux) » (aucun e2e propre, D-82) ; (2) limite « aucune annulation d'une règle » déplacée de T9 vers T12, limite propre de T9c ajoutée (D-130) ; (3) réserves ajoutées sur D-102 (1 échec non reproduit), D-99 et D-104 (échec rare de `d3-kanban-terminee`). Le tableau compte désormais 23 lignes de tranches plus la ligne « lancés ».

2026-11-05 — **Intégration et clôture par ORCH (D-157)** : la relecture adverse du groupe a relevé que `docs/STATUS.md`, écrit depuis `9fe85932`, disait encore MAJ-DEPENDANCES-SECURITE non intégré (D-155) ; ORCH a complété le tableau à l'intégration (MAJ-DEPENDANCES, SM-04, SM-06, SM-08, CAL-c, SM-37 ; « Reste » au 2026-11-05). Chantier clos.

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Sépare décision confirmée, résultat vérifié, hypothèse, point ouvert. Jamais « terminé » ni « vérifié » sans preuve citée.
