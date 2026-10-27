# COLLAB-S4-PREUVE — Conflits à deux postes, tranche S4 : preuve à deux instances réelles

- **Branche** : `claude/collab-s4-preuve` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-09, UC-19
- **État** : lancé le 2026-10-27 par ORCH (vague 40, après S1, S2 et S3 fusionnées). Décisions D-47, D-48.
- **Estimation** [H] : 2 à 3 $.

## Mission

Exécute la **tranche S4** de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (§6 « S4 », §7 F1, F2, F8, F12) : prouver **sur l'application assemblée, avec deux instances Electron réelles et un point séparé**, que les cinq conflits sont présentés et arbitrés. Les cinq `it.fails` de `sync-capacites-equipe.test.ts` ont été retirés (A6, RV1 par S1 ; A2, A3 par S2 ; A5 par S3) : il reste le seul `it.fails` volontaire **L2** (heure et auteur de « modifié le / par », port au retour de `sd`).

À faire :
1. Étends `tests/qualite/equipe-deux-instances.spec.ts` (ou un spec voisin ; modèles : `roles-projet-equipe.spec.ts` pour A6/RV1, `propositions-deux-postes.spec.ts` pour le style) : A et B éditent la **même note de réunion** (A3), un **même point d'ordre du jour** (A2, champs différents puis même champ), A5 avec **jalon modifié sur B** pendant que A capture une référence de base, rôle (**compte** associé au rôle) sur les deux (A6) ; l'écran « Conflits » montre la carte lisible (libellés de S1/S2, jamais d'identifiant), l'arbitrage (« Prendre acte », « Saisir » pour A3) **converge** vers le même état sur les deux postes. Cas à trois postes et hors ligne long : par l'API (essais d'intégration existants de S1 à S3), l'écran seulement pour le parcours principal.
2. Lancement : `apt-get install -y -qq gnome-keyring libsecret-tools dbus`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`, puis `sh tests/qualite/avec-trousseau.sh equipe-deux-instances` **deux fois** ; compare `snapshot`, `number`, `label` — **pas** `captured_at` (conception L4). Si un conflit ne converge pas ou si l'écran montre un identifiant brut, ce n'est pas à toi de corriger le code : consigne-le (fichier:ligne, capture lue) en « Demandes au coordinateur » et arrête-toi après avoir tout écrit.
3. Documentation : `docs/STATUS.md` (une phrase datée **seulement avec la preuve exécutée** ; ne change pas les compteurs de lignes d'UC), `docs/qualite/ANOMALIES.md` (inscrire les anomalies QA clôturées avec leur preuve, si les cinq conflits y figurent), `docs/guide/` (une phrase : « deux personnes modifient la même note ») ; mets à jour l'état de la conception `COLLAB_CONFLITS_2026-10-27.md`.

Preuve : sortie réelle des deux passes citée ; captures **lues** (dis ce qu'elles montrent) ; jamais « terminé » sans le parcours réel passé (CLAUDE.md). Limite à écrire : Linux, deux instances d'une même machine, pas deux PC Windows (REV-EQ-5 (b) reste reporté).

**Hors mission** : tout code applicatif.

## Fichiers attribués (seuls modifiables)

- `tests/qualite/equipe-deux-instances.spec.ts`, `tests/qualite/roles-projet-equipe.spec.ts`, `tests/qualite/propositions-deux-postes.spec.ts` (uniquement l'ajout des parcours de conflits), `tests/qualite/aides.ts` (uniquement une aide ajoutée) (passage accordé le 2026-10-27 par ORCH, P-6)
- `docs/STATUS.md` (une phrase datée), `docs/qualite/ANOMALIES.md`, `docs/guide/13-comptes-equipe.md` ou le chapitre voisin (une phrase), `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (état seulement)
- `docs/chantiers/COLLAB-S4-PREUVE.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception COLLAB-0-CONFLITS.

2026-10-27 — Session S4 : spec étendu (3 essais), deux passes réelles réussies (base `0b72e92`), STATUS, ANOMALIES (QA-13), guide et conception à jour ; écarts consignés ci-dessous.

## Demandes au coordinateur

1. **QA-13 (K, `sync-server/authority.ts:2551`)** : le message de refus « Conflit : ${keys} modifié(s)… » cite la clé brute (`agenda.<identifiant>.notes`, `generalNotes`, `roles.chef.accountId`) dans le paragraphe de la carte (capture `a2-point.png`, relue). Le tableau est lisible. Libellés à reprendre dans le message (ou masquer les clés) ; aucun code modifié ici.
2. **QA-14 (U, `ConflictsSection.tsx` / droits)** : un compte sans « Lister les comptes » voit « un compte de l'espace » pour les deux valeurs du compte d'un rôle (`a6-role.png`) ; proposer de présenter le nom depuis la valeur portée, ou d'accepter la liste des comptes en lecture pour ce cas.
3. **Registre des responsabilités** : ajouter QA-13/QA-14 si retenues ; S4 n'est pas listée comme terminée tant que ces deux points ne sont pas arbitrés par ORCH.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
