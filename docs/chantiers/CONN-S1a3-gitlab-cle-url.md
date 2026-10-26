# CONN-S1a3 — Profil d'import GitLab : l'adresse du ticket (URL) comme clé externe

- **Branche** : `claude/conn-s1a3-gitlab-cle-url` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06
- **État** : lancé le 2026-10-26 par ORCH (vague 22)
- **Source** : point ouvert de `docs/chantiers/CONN-S1a2-profils-sur-site.md` (demandes au coordinateur) ; décision D-41 (clé de ticket, comparée aux seuls objets du même profil) ; décision d'ORCH du 2026-10-26 (voir mission)
- **Estimation** [H] : 0,5 à 1,5 $.

## Mission

Dans le profil `gitlab` de `src/core/imports/profiles.ts`, la colonne « Issue ID » est le numéro du ticket **dans son projet** (`iid`, lu par CONN-S1a2 dans `gitlabhq/gitlabhq` `app/services/issues/export_csv_service.rb`), pas un numéro unique de l'instance. Deux projets GitLab importés dans un même projet ProjectOS (les deux avec un « ticket 31 ») se confondraient au rapprochement : une mise à jour **d'un mauvais élément**. **Décision d'ORCH (sécurité du rapprochement, sans effet sur les fichiers déjà importés)** : la clé externe du profil GitLab est la colonne **« URL »** (adresse du ticket, unique sur l'instance) ; « Issue ID » n'est plus rapprochée de `externalKey` (elle reste lisible comme colonne non reconnue ou, si le profil sait déjà la placer, comme champ d'information ; ne crée aucun nouveau champ). Si l'URL est absente d'un export (colonne retirée par la personne), le rapprochement retombe sur le titre comme pour tout import sans clé. Limite à consigner au guide : si un projet GitLab change d'adresse (renommé, déplacé), les tickets déjà importés ne sont plus retrouvés par la clé et le rapprochement se fait par titre.

**Hors mission** : les autres profils, `mapping.ts`, `plan.ts`, contrats, connecteur GitLab par API (CONN-S3a : sa colonne d'identifiant relève de son étape 0).

**Preuve exigée** : essai unitaire écrit d'abord et constaté **rouge** (la fixture GitLab à deux projets : même « Issue ID » 31, URL différentes → deux clés distinctes, jamais appariés) puis vert ; `tests/unit/imports-profils.test.ts` et les essais d'import existants verts ; fixture `tests/fixtures/imports/gitlab/` complétée si nécessaire (un second export portant le même numéro dans un autre projet) ; mise à jour de l'en-tête de `profiles.ts` (colonne retenue et pourquoi) et de la phrase du guide `10-import.md` ; `typecheck`, `lint:boundaries`. Pas d'e2e, pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/imports/profiles.ts` (uniquement le profil `gitlab` et son commentaire ; passage accordé le 2026-10-26 par ORCH, P-6 ; CONN-S1a2 clos)
- `tests/unit/imports-profils.test.ts` (uniquement les cas du profil `gitlab`), `tests/fixtures/imports/gitlab/` (uniquement ce sous-dossier)
- `docs/guide/10-import.md` (uniquement la phrase sur GitLab ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S1a3-gitlab-cle-url.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de CONN-S1a2 (`4f4caf18`).
2026-10-26 — Essais écrits d'abord (3 cas GitLab + fixture `export-autre-projet.csv`, même « Issue ID » 31) : constatés rouges.
2026-10-26 — Profil `gitlab` : clé externe = « URL » ; en-tête de `profiles.ts` et phrase du guide `10-import.md` mis à jour.
2026-10-26 — Vérifié : `imports-profils` 28/28 verts (3 cas rouges → verts), `imports` + `imports-saved-mappings` 44/44, `typecheck` et `lint:boundaries` OK. Poussé.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
