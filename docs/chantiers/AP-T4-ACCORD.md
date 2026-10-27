# AP-T4-ACCORD — Assistant Projet, tranche T4 : écran de l'accord, une case par assistant

- **Branche** : `claude/ap-t4-accord` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-41 (partiel)
- **État** : lancé le 2026-10-27 par ORCH (vague 40, après T3 et T1b). Décisions D-47 à D-49, D-51.
- **Estimation** [H] : 8 à 16 $ (2 points).

## Mission

Exécute **T4** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.3 ; relecture §6 A2 : « le renouvellement garde par défaut les assistants déjà accordés et décocher « Réunion — actions » demande une confirmation ») et de la fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (v14.2, T4 l. ≈ 1018-1036, D6, §2.4). Lis le contrat et le service de l'accord par assistant fusionnés (T3) : `src/core/providers/consent.ts`, `src/core/contracts/api/providers.ts` (`enable({ assistants })`, `consentGaps`), `docs/chantiers/AP-P0-T3.md`, ainsi que `docs/chantiers/CORR-UC34-ALERTES.md` (restes : `reads.ts` élargie et e2e « alerte → J'ai vérifié », à porter ici ou en T5 — dis où).

À faire (rouge d'abord, puis vert) :
1. **`AssistantConsentChoices.tsx` (nouveau)** : une case par assistant **dont le moteur est intégré** (Projet seulement : « Administration » sera ajoutée par T7), plus « Réunion — actions » (genre `meeting-actions`) ; **aucune case cochée d'avance** ; activer sans case refusé avec un message en français clair ; « Projet » seul → accord sans `meeting-actions` ; « Renouveler l'accord » visible **seulement** si un genre manque (après l'ajout d'un genre), absent sinon ; le renouvellement **garde par défaut** les assistants déjà accordés, décocher « Réunion — actions » demande une confirmation ; connexion de transcription : **aucune** case d'assistant.
2. Montage dans `ProvidersPage.tsx` (point de montage) et `AssistantsTab.tsx` ; le champ de clé d'aujourd'hui (`ProviderDialog.tsx`, coffre du PC) **ne change pas** (T19 non engagée : réglages et clés par poste, la limite est écrite à l'écran et au guide, D-48).
3. e2e : `tests/e2e/providers-assistants-accord.spec.ts` (nouveau) et adaptation de `tests/e2e/providers.spec.ts`, `tests/e2e/providers-meeting-source.spec.ts`, `tests/qualite/parcours3-reunion-assistee.spec.ts` (cocher « Réunion — actions » ; modification annoncée) ; essais web ciblés (`tests/unit-web`, **sans importer `src/backend`**). Rejoue `local-stt`, `recordings`, `recordings-micro` : verts **sans modification**.
4. **Preuve visuelle** : lance l'application assemblée, ouvre l'écran, **lis les captures** (outil de lecture d'images) et dis ce qui est affiché ; aucun libellé « vérifié » ; accessibilité clavier des cases (étiquettes, `aria-describedby`). Ne committe pas de nouvelles captures sauf si le dépôt en tient déjà pour cet écran.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `providers*` ciblés ; e2e rejoués deux fois après `node scripts/build.mjs` ; `sh tests/qualite/avec-trousseau.sh parcours3-reunion-assistee` (`apt-get install -y -qq gnome-keyring libsecret-tools dbus`). Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : la case « Administration » (T7), le panneau de l'assistant Projet (T5), les réponses gardées (T6), le choix du mode de clé et « Ma clé » (T19), le moteur serveur.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/providers/AssistantConsentChoices.tsx` (nouveau), `src/renderer/features/providers/ProvidersPage.tsx` (uniquement le point de montage), `src/renderer/features/providers/AssistantsTab.tsx`, `src/renderer/features/providers/providers.css`, `src/renderer/features/providers/reads.ts` (uniquement l'élargissement des lectures de l'alerte, si tu le portes ici) (passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/e2e/providers-assistants-accord.spec.ts` (nouveau), `tests/e2e/providers.spec.ts`, `tests/e2e/providers-meeting-source.spec.ts`, `tests/qualite/parcours3-reunion-assistee.spec.ts` (uniquement l'accord par assistant ; passage accordé le 2026-10-27 par ORCH, P-6), essais `tests/unit-web/assistant-accord*.test.ts` (nouveaux)
- `docs/chantiers/AP-T4-ACCORD.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après AP-0-PLAN et le retour de T1b.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
