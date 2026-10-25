# SCR-A4 — Empreinte de la source du compte rendu et conservation de la version validée

- **Branche** : `claude/scr-a4-empreinte-source` (depuis `claude/scr-integration` = orchestration-base + SCR-A1 + SCR-A3)
- **UC** : UC-32
- **État** : actif — lancé le 2026-10-25 par ORCH
- **Source** : `docs/revue/ESSAI_SEANCE_CR_2026-10-25.md` point 3 et A4 ; première version FPD (`COMPARAISON_FPD_V19600`) : brouillon 0.x, validée 1.0, refus si les données ont changé.
- **Estimation** [H] : 100-150 lignes + migration, 2-3 h.

## Mission

Décisions du propriétaire (2026-10-25) : si les données de la réunion ont changé depuis la génération du brouillon, la publication est **refusée** avec un message clair qui demande de **régénérer** ; si une version avait déjà été **validée** (publiée), **on garde une trace de cette version** : régénérer puis publier ne l'écrase jamais, la nouvelle est une version suivante (motif obligatoire dès la 2e, déjà en place) et l'historique des versions reste consultable.

À faire :
1. Fonction pure `fingerprintMinutesSource(...)` (nouveau fichier `src/core/meetings/fingerprint.ts`, déterministe, indépendante de l'ordre d'insertion non significatif) sur : participants et présences, ordre du jour, notes, propositions, objets des sections `items` (SCR-A3, déjà fusionné).
2. Stockage à la génération dans `meeting_minutes_drafts` (migration numérotée du module réunions, additive, rétro-compatible : un brouillon ancien sans empreinte se publie comme avant, avec avertissement) ; recalcul à la publication ; refus avec code d'erreur et message français précis si différent.
3. Vérifier par essai que les versions publiées sont conservées (contenu, version, auteur, date, motif) après régénération et nouvelle publication ; corriger si ce n'est pas le cas ; afficher dans `MinutesPanel.tsx` « données modifiées depuis la génération : régénérer » avec le bouton existant.
4. Essais : unitaires de l'empreinte ; intégration : générer, modifier une note, publier → refusé ; régénérer, publier → accepté ; v1 publiée puis régénérée puis v2 publiée → v1 intacte.

Hors périmètre : génération à la clôture et contrôles de clôture (SCR-A2), export fichier (SCR-A5).

## Fichiers attribués (seuls modifiables)

- `src/core/meetings/fingerprint.ts`
- `src/core/meetings/minutes.ts`
- `src/backend/modules/meetings/service.ts` (fonctions de brouillon et de publication du compte rendu : `generateMinutes`, `saveMinutesDraft`, `publishMinutes`, et leurs aides)
- `src/backend/modules/meetings/migrations.ts`
- `src/core/contracts/api/meetings.ts`
- `src/renderer/features/meetings/MinutesPanel.tsx`
- `tests/unit/minutes-fingerprint.test.ts`
- `tests/integration/scr-a4-fingerprint.test.ts`
- `docs/chantiers/SCR-A4-empreinte-source.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A : l'« empreinte de la source » n'existe sur aucune branche ; `checksumOf` de `service.ts` est la somme de contrôle du texte publié, à ne pas confondre).

2026-10-25 — SCR-A4 réalisé : `fingerprint.ts` (empreinte pure, hachage injecté), migration `meetings.0004` (colonne `source_fingerprint` nullable), `generateMinutes` stocke l'empreinte, `publishMinutes` refuse (code `CONFLICT`, détail `minutes_source_changed`) si la source a changé, `MinutesDraft.sourceChanged` + bandeau et bouton Publier bloqué dans `MinutesPanel`. Essais : unitaires + intégration (refus, régénération, v1 intacte) verts ; typecheck et lint:boundaries conformes. Limites : brouillon ancien (sans empreinte) non couvert par un essai dédié ; l'indicateur d'écran est calculé avec les droits de lecture de l'utilisateur courant.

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
