# CORR-QA13-14 — Carte de conflit : message en clair (QA-13) et comptes distinguables (QA-14)

- **Branche** : `claude/corr-qa13-14` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-09
- **État** : lancé le 2026-10-27 par ORCH (vague 41). Constats de COLLAB-S4-PREUVE (`docs/qualite/ANOMALIES.md` QA-13, `docs/chantiers/COLLAB-S4-PREUVE.md` « Demandes »).
- **Estimation** [H] : 1 à 3 $.

## Mission

Deux défauts d'affichage de la carte « Conflit » relevés par la preuve à deux instances, tous deux de la règle « message en français clair, sans jargon ni identifiant » :
1. **QA-13** — le paragraphe de message de la carte cite les clés brutes : « Conflit : agenda.<identifiant du point>.notes modifié(s) aussi sur un autre poste… », « generalNotes », « roles.chef.accountId ». Le tableau « Valeurs en conflit » est lisible (libellés de S1/S2). Le message est fabriqué par le point (`src/backend/sync-server/authority.ts` vers la ligne 2551) et repris tel quel par le poste. **Reproduis d'abord** (spec `tests/qualite/equipe-deux-instances.spec.ts`, essai « QA-13 …» ; `QA_PREUVE=1 sh tests/qualite/avec-trousseau.sh equipe-deux-instances -g QA-13`, après `apt-get install -y -qq gnome-keyring libsecret-tools dbus`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`). Corrige **côté poste**, dans l'affichage (`ConflictsSection.tsx` : libellé des clés par la fonction de libellé existante de S1/S2, jamais l'identifiant), **sans changer le protocole, `authority.ts` ni le texte du refus** (un poste ancien et le journal gardent le texte du point) : si tu constates qu'il faut changer le point, écris-le en « Demandes au coordinateur » et arrête-toi.
2. **QA-14** — un compte sans la permission « Lister les comptes » voit « un compte de l'espace » pour les **deux** valeurs du compte d'un rôle (capture `a6-role.png` de S4) : les deux comptes ne se distinguent pas, et la ligne de l'objet dit « attribué à Claire (au lieu de Claire) ». Propose et réalise le **moindre changement** qui les distingue sans révéler plus que ce que le compte a le droit de voir (par exemple « un compte de l'espace (le vôtre) » / « un autre compte de l'espace », ou le nom quand la valeur portée le contient déjà et que le droit de lecture le permet) ; **n'accorde aucun droit** et ne contourne pas `access.accounts` ; dis ton choix dans la fiche (choix réversible).

Preuve : essais web rouges puis verts (`tests/unit-web/conflits-libelles*.test.ts`, **sans importer `src/backend`**) ; `npm run typecheck` des deux projets ; lint des frontières ; e2e `sync-conflicts.spec.ts` (deux passes après `node scripts/build.mjs`) ; le parcours réel `equipe-deux-instances` rejoué **deux fois** et les captures **lues** (dis ce qu'elles montrent). Mets à jour `docs/qualite/ANOMALIES.md` (QA-13 et QA-14 closes **avec** la preuve exécutée). Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : protocole, `sync-server/*`, `src/core/sync/*`, droits, contrats.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/sync/ConflictsSection.tsx` (uniquement les libellés de clé et de compte ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit-web/conflits-libelles*.test.ts` (nouveaux), `tests/qualite/equipe-deux-instances.spec.ts` (uniquement l'essai QA-13 et l'ajout d'un essai QA-14)
- `docs/qualite/ANOMALIES.md` (uniquement QA-13 et QA-14)
- `docs/chantiers/CORR-QA13-14.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les constats de COLLAB-S4-PREUVE.

2026-10-27 — Session CORR : base réelle `650cceedce70d03950025e86f6438b2fc9854e79`. QA-13 reproduite (carte : « agenda.<id>.notes »). Essais web écrits rouges (9 échecs), puis verts ; essais QA-13 (renforcé : deux cartes, notes du point et notes générales) et QA-14 (nouveau) rouges sur l'ancien build, verts sur le nouveau ; `equipe-deux-instances` deux passes (4/4), `sync-conflicts` deux passes. Marques `anomalie()` retirées (elles attendaient l'échec). ANOMALIES QA-13 et QA-14 closes.

Choix QA-14 (réversible) : « un compte de l’espace (le vôtre) » si la valeur est le compte courant du poste, « un autre compte de l’espace » (puis « un troisième… ») sinon ; nom si la liste est lisible. Aucun droit accordé, `access.accounts` non contourné (seul `access.status`, déjà lu par d'autres écrans, donne le compte courant).

## Demandes au coordinateur

1. La carte QA-14 garde « Rôle « Chef de projet » attribué à Claire (au lieu de Claire) » : phrase fabriquée par `src/backend/modules/core/phases.ts:225` (`person` et `before.person` identiques quand seul le compte change) et reprise dans le message du point. Hors fichiers attribués : à confier au responsable de `core/phases.ts` (dire le compte changé, ou omettre « au lieu de » si le nom est identique).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
