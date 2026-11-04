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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Sépare décision confirmée, résultat vérifié, hypothèse, point ouvert. Jamais « terminé » ni « vérifié » sans preuve citée.
