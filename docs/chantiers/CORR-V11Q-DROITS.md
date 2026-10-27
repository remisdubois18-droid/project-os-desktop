# CORR-V11Q-DROITS — Suite qualité : deux essais périmés après la décision RC-16 (indicateur anyAccount)

- **Branche** : `claude/corr-v11q-droits` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-36, UC-42
- **État** : lancé le 2026-10-27 par ORCH (vague 34, correction des défauts de la revue d'écrans V11c et de la passe qualité V11q)
- **Estimation** [H] : 0,8 à 1,5 $

## Mission

La passe V11q1 a trouvé deux échecs de la suite qualité, **sans défaut du produit établi** : le contrat d'accès a changé après l'écriture des tests (indicateur `anyAccount`, P1a, décision RC-16 « tout compte crée ses projets », fusion `3c8b0b6` du 2026-10-26) et deux essais n'ont pas suivi.

1. `tests/qualite/droits-balayage.spec.ts` (≈ l. 93), « compte sans attribution » : l'essai attend que **toutes** les capacités non « toujours permises » soient refusées ; `methods.list` et `projects.list` sont exécutées (`anyAccount`), `methods.get` renvoie NOT_FOUND et `projects.create` VALIDATION (« Aucune version publiée de cette méthode »), soit 4 méthodes qui passent le contrôle d'accès (`src/core/access/catalog.ts` l. 166, 167, 178, 181). Adapter l'essai : les méthodes `anyAccount` sont exclues du « refusé », mais **leur résultat doit être contrôlé** : un compte sans attribution ne reçoit jamais le contenu d'un projet qu'il n'a pas le droit de voir (`projects.list` ne rend que les projets permis, `methods.list` ce qu'un compte quelconque peut voir). Si tu trouves qu'un contenu interdit sort, c'est une anomalie **bloquante** : arrête, commit, pousse, écris-la en tête de la fiche.
2. `tests/qualite/droits-propagations.spec.ts` N3 (≈ l. 45) : après retrait de toutes les attributions et synchronisation, l'essai attend `FORBIDDEN` pour `projects.list` ; le produit rend `{ ok: true, data: [] }` (liste vide, plus aucun projet). Adapter l'attente, puis **rejouer N3 en entier** : les assertions suivantes (permissions effectives, réattribution) n'ont jamais tourné.

Lancement : `apt-get install -y -qq gnome-keyring libsecret-tools dbus`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`, puis `sh tests/qualite/avec-trousseau.sh droits-balayage` et `... droits-propagations` (dossier temporaire retiré par le script). Deux passes. Vérifie aussi par un essai d'intégration existant (cherche-le par `git grep projects.list tests/integration`) que le filtrage de `projects.list` est contrôlé ailleurs ; sinon écris-le dans « Demandes au coordinateur ».

**Hors mission** : le catalogue d'accès (`src/core/access/catalog.ts`) et tout fichier de `src/` : la décision RC-16 n'est pas rouverte.

## Fichiers attribués (seuls modifiables)

- `tests/qualite/droits-balayage.spec.ts`, `tests/qualite/droits-propagations.spec.ts` (uniquement les attentes liées à `anyAccount`)
- `docs/chantiers/CORR-V11Q-DROITS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/VERIFICATION_V11C_2026-10-27.md` et `VERIFICATION_V11Q1_2026-10-27.md`.
2026-10-27 — CORR-V11Q-DROITS : `droits-balayage` exclut les 4 méthodes `anyAccount` du « refusé » et contrôle leur résultat (aucun motif Alpha/Beta/élément dans les réponses ; `projects.list` = `{ok:true,data:[]}`) ; `droits-propagations` N3 attend la liste vide et, pour les droits effectifs, exactement les 4 méthodes `anyAccount` accordées. Aucune fuite constatée ; `src/` et catalogue intacts. Balayage 2/2 passes vertes, N3 en entier 2/2 passes vertes.

## Demandes au coordinateur

Aucune. Contrôle du filtrage de `projects.list` ailleurs : `tests/integration/acces-copies.test.ts` l. 81, 115, 156 (liste filtrée / vide sans portée) et `acces-resume-projet-partiel.test.ts` ; plus le balayage complet `acces-fuites-balayage-complet.test.ts` l. 458. Non rejoués ici.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
