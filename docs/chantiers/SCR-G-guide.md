# SCR-G — Guide utilisateur : séance et compte rendu

- **Branche** : `claude/scr-g-guide` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32 (guide)
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 5, en parallèle)
- **Source** : décisions du propriétaire du 2026-10-25 ; plan v1 point 7 (guide)
- **Estimation** [H] : 1-1,5 h

## Mission

Mettre à jour le guide utilisateur pour tout ce que le lot séance + compte rendu a ajouté, en français clair, sans jargon, pour un chef de projet : (1) contrôle de clôture d'une réunion (présences à qualifier, dérogation motivée) ; (2) conditions « objets liés » dans le Studio (exemple : pas de clôture tant qu'il reste une réserve bloquante) ; (3) sections de compte rendu qui listent les objets d'un type (+ affichage de champs) ; (4) saisie rapide d'un objet en séance et panneau console (point courant/suivant, minuteur) ; (5) brouillon généré à la clôture puis validation humaine, refus de publier si les données ont changé et régénération, conservation des versions validées ; (6) export du compte rendu publié en HTML ou Word : pièce jointe de la réunion ou chemin choisi ; (7) diapositives : ouvrir le .pptx joint depuis la réunion. N'écris rien qui ne soit pas vérifiable dans le code ; signale en `CAPTURES_A_RELIRE.md` les écrans à recapturer. Lance `node docs/guide/verifier-guide.mjs`.

## Fichiers attribués (seuls modifiables)

- `docs/guide/09-reunions-enregistrements.md`
- `docs/guide/03-methodes-studio.md`
- `docs/guide/CAPTURES_A_RELIRE.md`
- `docs/chantiers/SCR-G-guide.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A).
2026-10-25 — Code relu (MinutesPanel, SessionPanel, SessionConsole, QuickObjectDialog, WorkflowsEditor, ModulesEditor, service réunions) ; chapitres 03 et 09 mis à jour ; 7 écrans listés dans CAPTURES_A_RELIRE.md ; `verifier-guide.mjs` : sortie en échec (code 1) avant et après mes changements, sortie identique (écarts etats.md/STATUS.md et commit afef7f9 inconnu, hors fichiers attribués).

## Demandes au coordinateur

(aucune)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
