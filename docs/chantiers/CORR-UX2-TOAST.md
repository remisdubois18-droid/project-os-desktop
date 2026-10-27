# CORR-UX2-TOAST — Une notification de succès ne doit jamais bloquer le clic sur une commande

- **Branche** : `claude/corr-ux2-toast` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : transverse (ergonomie), suite de CORR-UX-NOTIFS-STATUT. Décision D-50 (« Disparition automatique »).
- **État** : lancé le 2026-10-27 par ORCH (vague 46). Estimation [H] : 1 à 2 $.

## Mission

Constat d'ORCH (exécuté, 3 passes sur 3) : `tests/e2e/scr-seance-compte-rendu.spec.ts:79` échoue à `:213` (délai de 30 s) : « `<div role="status" class="toast toast-success">` … intercepts pointer events ». Après un clic sur « Enregistrer sous… » en bas à droite, la notification de succès apparaît **sous le pointeur resté en place** ; la pause au survol (`onMouseEnter` de `ToastCard`, `src/renderer/components/toast.tsx`) gèle sa minuterie ; et la règle `.toasts > * { pointer-events: auto; }` (`src/renderer/styles.css:141`) fait que la carte reçoit les clics. Résultat : la notification **ne disparaît jamais** tant que le pointeur reste dessus et **recouvre la commande**. C'est exactement le défaut que D-50 voulait supprimer. (Hypothèse d'ORCH sur la cause ; **établis-la par un essai rouge** avant de corriger.)

À faire (rouge d'abord, puis vert) :
1. Reproduis le défaut en essai `tests/unit-web` (pas de `.tsx` : vitest ne les inclut pas) sur la logique pure si possible, et par l'e2e existant `scr-seance-compte-rendu.spec.ts` (rouge avant, vert après ; **ne modifie pas ce spec**).
2. Correction proposée par ORCH (moindre changement sûr ; propose mieux si tu en as un, et dis pourquoi) : les notifications **de succès et d'information** sont traversées par le pointeur (`pointer-events: none` sur la carte) ; seuls leur bouton « Fermer la notification » et « Tout fermer » restent cliquables ; la pause reste au **focus clavier** et au survol du bouton « Fermer » (le temps de lecture reste réglable au clavier) ; les **erreurs** ne changent pas (elles restent jusqu'à fermeture, cliquables, R-51). Les trois notifications au plus, la durée de base et la durée allongée par la longueur du texte (D-50) ne changent pas.
3. Vérifie à la main sur l'application assemblée (`node scripts/build.mjs`, e2e) qu'une notification de succès ne retient plus un clic sur un bouton placé dessous, et qu'elle disparaît seule même si le pointeur reste en place. Joins une capture relue.
4. Rejoue en deux passes `scr-seance-compte-rendu`, `ux-gains-rapides`, `ux-garde-sortie`, `ux-six-familles`, `connectors-sources` et tout e2e qui lit `.toast` (cherche `toast` dans `tests/e2e`), plus `tests/unit-web/toast-fermeture.test.ts`.

**Hors mission** : la durée d'affichage (D-50), l'emplacement des notifications, tout autre composant d'avertissement (bandeaux).

## Fichiers attribués (seuls modifiables)

- `src/renderer/components/toast.tsx`, `src/renderer/styles.css` (uniquement les règles `.toast*` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit-web/toast-fermeture.test.ts`, `tests/unit-web/toast-traversee.test.ts` (nouveau)
- `docs/chantiers/CORR-UX2-TOAST.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après l'échec stable de `scr-seance-compte-rendu.spec.ts:79` (V13b2, puis rejeu ORCH sur la tête `05beb832`).

2026-10-27 — Départ vérifié : `claude/corr-ux2-toast` = `origin/claude/scr-integration` = 91100fb90970df5041a2bdcf7c15cc4048a16c3d (la branche locale `claude/scr-integration` est restée en retard, 77a8c329).
2026-10-27 — Essais rouges (3/6) `tests/unit-web/toast-traversee.test.ts`, puis verts après correctif CSS : `.toast-success` et `.toast-info` en `pointer-events: none`, leur `.toast-close` en `auto` ; erreurs inchangées ; `toast.tsx` inchangé (mouseenter se déclenche sur la carte quand le pointeur entre dans le bouton enfant : pause au survol du bouton et au focus conservée). Rouge e2e sans correctif : `scr-seance-compte-rendu.spec.ts:79` échoue ; vert avec correctif (2 passes).
2026-10-27 — Rejeu e2e deux passes après `node scripts/build.mjs` : scr-seance-compte-rendu, ux-gains-rapides, ux-garde-sortie, ux-six-familles, connectors-sources, extensions-applied : tout vert ; team-setup : 1 échec en passe 1 (`toBeVisible`, cause non relevée), vert en passe 2 puis 3 fois sur 3 au rejeu. Aucune capture relue (non faite).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.

