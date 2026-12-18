# Audit du 18 décembre 2026 — consignes des chantiers de correction

Source : rapport « Audit design, utilisation et sécurité de Project OS Desktop (18 décembre 2026) », version 0.9.1, commit e1751fd7b. Un fichier par chantier (`S1.md` … `C9.md`) ; chaque fichier donne ce qu'il faut faire et les constats couverts, avec leur emplacement dans le code, leur preuve et la proposition de l'examinateur. Les deux fichiers `points-ajoutes-*.md` regroupent des points ajoutés à la contre-vérification (les chantiers S1, S3, S6 et le design en reprennent certains).

## Règles communes (valables pour chaque chantier)

1. **Un chantier = une session = une branche** : travaille sur la branche qui t'est donnée, sans toucher aux fichiers d'un autre chantier plus que nécessaire. Pas de pull request : ne la crée pas. Pousse ta branche à la fin.
2. **Pars de `main` à jour** (fusionne `origin/main` dans ta branche avant de pousser). Cherche dans le code avant d'affirmer qu'une fonction manque : un constat peut avoir été réglé depuis l'audit.
3. **Les constats sont des propositions d'examinateurs automatiques, vérifiées sur Linux.** Revérifie chacun sur le code actuel avant de corriger ; si un constat ne tient plus, dis-le dans ton compte rendu au lieu d'inventer un changement.
4. **Décisions du propriétaire à ne pas défaire** : un seul utilisateur (D-312, D-313) ; aucun serveur, nuage ni IA obligatoire ; look « clair et aéré » (D-374) ; cinq parties et huit espaces de projet (D-443) ; « Rechercher ou demander » (D-444) ; un seul bouton bleu par page (D-434) ; le mot de passe chiffre la base, pas les fichiers (D-368) ; installateur non signé et mise à jour éteinte tant qu'il n'y a ni certificat ni clé (D-338, D-389). Quand un constat touche une de ces décisions, applique la partie qui ne la remet pas en cause et signale le reste comme point ouvert. `Expression_Besoin` n'est pas réintroduit ; aucune règle Exempleville dans le noyau.
5. **Français simple à l'écran** : pas de jargon ni d'anglicisme dans les textes visibles (voir `docs/guide/LEXIQUE.md`). Tout changement visible ajoute une ligne en français simple à `docs/guide/NOUVEAUTES.md` sous la version en préparation (OPS-N01).
6. **Tests** : ajoute ou mets à jour les tests (Vitest, et Playwright dans `tests/e2e` quand l'écran change), lance-les réellement, lance la vérification de style du dépôt. Ne déclare jamais « terminé » avec un test en échec. Ne désactive pas un test pour obtenir du vert. Ne lance pas `npm audit fix`.
7. **Aucun secret** dans le code. Ne reproduis aucune adresse personnelle.
8. **Documentation** : mets à jour `docs/STATUS.md` (et `docs/DECISIONS.md` si tu prends une décision) quand l'état change.
9. **Compte rendu final**, en français simple : constats traités / non traités et pourquoi, fichiers modifiés, commandes de vérification lancées et résultats, limites, décisions encore ouvertes. Sépare : décision confirmée, hypothèse, proposition, résultat vérifié, point ouvert.
