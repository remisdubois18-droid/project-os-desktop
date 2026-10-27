# CONC-ONE-WIN — Conception et essai de faisabilité : lecteur OneNote sous Windows (lot W3a)

- **Branche** : `claude/conc-one-win` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-23, UC-25 (documents OneNote)
- **État** : **document rendu le 2026-10-27, poussé sur la branche, en attente de revue et de décision du propriétaire** (`docs/conception/ONE_WINDOWS_2026-10-27.md`). Lancé le 2026-10-27 par ORCH (vague 43). Décision **D-54** : le propriétaire veut OneNote sous Windows (« le construire maintenant ») ; on commence, comme le plan Windows le prévoit, par la conception et un essai de faisabilité (lot **W3a**) avant toute implémentation.
- **Nature** : conception et essai de faisabilité **exécutable en session Cloud (Linux)** ; **aucun code de produit n'est modifié**. **Estimation** [H] : 2 à 4 $.

## Mission

Lis `docs/conception/PLAN_WINDOWS_2026-10-27.md` (§1.4 OneNote sous Windows, §3 lot W3, §5 relecture) **en entier**, `docs/formats/LECTEUR_ONE.md`, `docs/formats/COMPOSANTS_FACULTATIFS.md`, `scripts/one/**` (construction épinglée, `build.mjs`, manifeste), `src/backend/modules/documents/one.ts`, `src/backend/util/one-isolation.ts`, `src/core/documents/one.ts`, `docs/EXTENSIONS_CODE.md` (piste « moteur sans API hôte »), le workflow `.github/workflows/qualification-one-windows.yml` et les décisions 11A. Établis, en séparant **[lu]**, **[déduit]**, **[proposé]**, **[V]** (vérifié par une exécution de cette session), **[ouvert]**, le document `docs/conception/ONE_WINDOWS_2026-10-27.md` :
1. **Option C (lecteur compilé en WebAssembly)** — la seule des options du plan qui se **teste ici** : essaie réellement de compiler le parseur `onenote_parser` (sources épinglées du dépôt) en `wasm32` (cible `wasm32-wasip1` ou `wasm32-unknown-unknown`, chaîne Rust 1.90.0 déjà épinglée : `rustup toolchain install 1.90.0 --profile minimal` puis `rustup target add …` ; si la cible ne s'installe pas dans le conteneur, dis-le avec le message), exécute le module sur les **sept fichiers `.one` fictifs** des essais existants avec un hôte minimal (Node, `WebAssembly` ou WASI, **sans** aucune API de fichier ni de réseau donnée au module), compare le résultat à celui du lecteur natif (mêmes sections, mêmes textes), mesure mémoire et temps, et dis ce qui bloque (dépendances qui exigent des API hôte, `std::fs`, allocation, horloge). Aucune dépendance ajoutée au dépôt : les essais restent dans le conteneur ; consigne les **commandes exactes** et leurs sorties.
2. **Option A (AppContainer + Job Object)** — non testable ici : décris le mécanisme précis (profil, capacités vides, ACL du dossier du binaire, création du processus avec `windows-sys` : fonctionnalités à épingler), le **lanceur partagé avec X4** et son **responsable unique** à inscrire au registre (CTRL-5), l'essai Windows qui le prouverait (refus de lecture hors dossier, refus réseau, refus par le Job parent, attestation du compte standard : les deux raisons de l'INCOMPLETE actuel), ses risques sous **Windows Famille**.
3. **Recommandation** chiffrée : A, C, ou C puis A, avec les décisions de sécurité à écrire (l'actuelle 11A, « Bubblewrap obligatoire sans repli », vaut pour Linux ; que devient-elle si C remplace Bubblewrap partout ? le dire, **ne rien décider**), licences (parseur MPL-2.0, `windows-sys`, chaîne WASM), effet sur l'installateur (`electron-builder.yml` : ressources `win`), sur `formats-matrix` (exceptions `OPTIONAL_COMPONENT_PROOFS`) et sur `PLATFORM_ACTIVATION`.
4. **Tranches W3b à W3e** reprises du plan, ajustées par ce que l'essai a montré : fichiers, essais rouges d'abord, coûts [H] révisés (le plan disait 25 à 60 $ au total), dépendances (W1 verte avant la levée de l'inactivité), décisions qui restent au propriétaire.
5. **Relecture adversariale** de ta propre conception et de ton essai (un parseur qui « marche » sur sept fichiers fictifs ne prouve pas la robustesse sur des fichiers hostiles ; dis comment les essais de fuzz et de plafonds existants seraient repris).

**Hors mission** : tout changement de `scripts/`, `src/`, `electron-builder.yml`, des tests ou des workflows ; tout lancement de workflow Windows ; toute dépense.

## Fichiers attribués (seuls modifiables)

- `docs/conception/ONE_WINDOWS_2026-10-27.md` (nouveau)
- `docs/chantiers/CONC-ONE-WIN.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-54 et le lot W3a du plan Windows.
2026-10-27 — Lecture de la fiche, du plan Windows (§1.4, §3, §5), de `LECTEUR_ONE.md`, `COMPOSANTS_FACULTATIFS.md`, `scripts/one/**`, `one.ts` (hôte et contrat), `EXTENSIONS_CODE.md`, du workflow de qualification ; tête vérifiée `11839fb60168c95d4b3b5037ebee85baa79ccfe6`.
2026-10-27 — Essai C dans le conteneur (hors dépôt) : Rust 1.90.0 + cibles `wasm32-wasip1` / `wasm32-unknown-unknown` installées ; le parseur épinglé compile ; le module sans import lit les 7 fichiers fictifs comme attendu ; plafond mémoire dans le module ; Node 22.22.0 plante avec WASI dès 8 Mio ; divergence 32/64 bits du parseur (15 / 2 000 mutants) reproduite en x86 32 bits natif.
2026-10-27 — Option A : seule compilation (`cargo check`, cible Windows) des API et fonctionnalités `windows-sys` ; rien exécuté.
2026-10-27 — Document `docs/conception/ONE_WINDOWS_2026-10-27.md` écrit ; relecture adversariale (§6) ; poussé sur `claude/conc-one-win`. Aucun autre fichier modifié.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
