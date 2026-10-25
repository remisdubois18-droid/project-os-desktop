# DOC-V6 — Mise à jour de STATUS.md et du guide d'après la vérification V6

- **Branche** : `claude/doc-v6-statut-guide` (depuis `claude/scr-integration`, rapports V6 inclus)
- **UC** : UC-02, UC-03, UC-06, UC-08, UC-10, UC-18, UC-23, UC-24, UC-25, UC-27, UC-30, UC-31, UC-32, UC-33, UC-36, UC-42
- **État** : lancé le 2026-10-25 par ORCH (vague 17)
- **Source** : `docs/revue/VERIFICATION_V6A_2026-10-25.md`, `VERIFICATION_V6B1_…`, `VERIFICATION_V6B2_…` (preuves), `docs/chantiers/TABLEAU_DE_BORD.md` et les fiches des chantiers du lot (SCR-*, P0-INT, P1a, P1a-fix, P1b, COM-1a, COM-1b, P3a, P3b, P4a, P4B, P8a, P8b, P8c, F6, F7a à F7d)
- **Estimation** [H] : 2-3 h d'agent.

## Mission

CLAUDE.md : « Mets à jour la documentation si l'architecture ou le statut change. N'annonce jamais “terminé” sans preuve d'intégration sur le produit assemblé. » Le lot du plan v1 (séance et compte rendu, partage simple et N+1, Communications, rappels, liste à cocher, budget par fichier, sauvegarde programmée et ses messages, dossier partagé) est intégré dans `claude/scr-integration` et vérifié par V6 ; `docs/STATUS.md` et le guide ne le disent pas encore.

1. **`docs/STATUS.md`** : pour chaque UC de la liste ci-dessus dont l'état ou les limites ont réellement changé, mettre à jour la ligne (état, tranche, responsable, preuve, limites) **d'après les preuves, pas d'après les intentions** : « vérifié (Linux) » = parcours e2e réussi dans l'application assemblée (définition de `STATUS.md` et `DELIVERY_PLAN.md`) ; une fonction seulement prouvée en intégration vitest reste « intégré » ; une fonction sans e2e est écrite comme telle. Cite pour chaque preuve la commande ou le fichier d'essai et le rapport V6 (tête `9ba37885`). Garde les limites existantes (Windows, micro réel, composants facultatifs, etc.) et ajoute celles du lot : écrans jamais vus à la main par un humain ; dialogue natif « Enregistrer sous » non exercé ; Outlook, Teams, Word réels non vérifiés pour la copie des communications ; essai sur deux postes réels jamais fait ; sauvegarde programmée non qualifiée sous Windows (clé USB, FAT32/exFAT, antivirus, OneDrive, partages SMB) ; dossier partagé de l'entreprise : chemins UNC, casse et chemins longs Windows non vérifiés, poste neuf sans fichier local en impasse (O1), restauration en copie refusée (O2), réalignement non essayé (O3) ; liste à cocher : une personne désignée sur une action ne peut pas cocher (décision du propriétaire en attente) ; 16 modèles de communications standard à valider par le propriétaire ; pack de méthode SCR-P non validé. Mets à jour la phrase « Mis à jour le … » en tête et la « Lecture du tableau » (comptes d'états) **seulement par recomptage réel du tableau**.
2. **`docs/guide/etats.md`** : aligner chaque état recopié sur la ligne correspondante de `docs/STATUS.md` (c'est STATUS.md qui fait foi), y compris les 8 écarts déjà présents avant ce lot (UC-01, 06, 08, 22, 23, 28, 30, 31).
3. **Références du guide** : faire passer `node docs/guide/verifier-guide.mjs` au vert si c'est possible sans rien inventer : les 13 lignes d'écart actuelles sont 8 états de `etats.md`, 2 citations (`09-reunions-enregistrements.md` UC-30, `10-import.md` « formats du lot R6 intégrés (Linux) »), le « commit de référence de STATUS.md absent » de `03-methodes-studio.md` et `15-communications.md`, et le commit `afef7f9` inconnu de ce dépôt. Le commit de référence cité par README.md, etats.md et chaque chapitre doit être un commit **connu de git** dont `docs/STATUS.md` a le même tableau que l'actuel : commite d'abord `STATUS.md`, puis cite ce commit dans le commit suivant. Si une ligne ne peut pas être corrigée sans inventer, laisse-la et dis laquelle et pourquoi.
4. Ne modifie aucune ligne UC que le lot n'a pas touchée, sauf l'alignement de `etats.md` sur `STATUS.md`.

## Fichiers attribués (seuls modifiables)

- `docs/STATUS.md` (uniquement les lignes UC citées, la phrase de mise à jour et le recomptage ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/guide/etats.md` (uniquement l'alignement sur `docs/STATUS.md` et la référence ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/guide/README.md` (uniquement la référence de commit et sa date ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/guide/03-methodes-studio.md`, `docs/guide/09-reunions-enregistrements.md`, `docs/guide/10-import.md`, `docs/guide/15-communications.md` (uniquement les citations de STATUS.md et la référence de commit ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/DOC-V6-statut-et-guide.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). Preuves : V6a (vitest complet, 7 échecs OneNote connus, 0 nouveau) ; V6b1 et V6b2 (e2e complets).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; aucune suite de tests à lancer (documentation) sauf `node docs/guide/verifier-guide.mjs` et `node scripts/controle/check-overlaps.mjs --statique`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Ne décide aucune règle métier à la place du propriétaire ; sépare dans ton compte rendu : décision confirmée, hypothèse, proposition, résultat vérifié, point ouvert (CLAUDE.md).
- Pas de pull request. Pousse sur ta branche. Rends : UC mis à jour, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
