# D231-PAQUET-WX — copie anonymisée d'un modèle en création exclusive

- **UC** : UC-23, UC-24 (copie anonymisée à l'import et à l'export d'un modèle)
- **Décision** : constat m6 de la revue de `D229-COPIES-SANS-LIEN` ; même règle que la décision du propriétaire, section D-226 point 8, option (a). Lancement : D-231 (ORCH).
- **Constat** : `src/backend/modules/documents/package.ts` (~l. 452) : un lien posé entre `removeQuietly(temp)` et `writeFileSync(out, …)` est suivi : l'écriture se fait sans `'wx'`.
- **Résultat attendu** : `out` écrit en création exclusive dans les deux branches d'`anonymizedCopy` (rien à retirer ; métadonnées retirées) ; `EEXIST` (lien, même sans cible, ou fichier) converti en refus clair, le fichier visé intact ; cas sains inchangés ; les deux appelants (`storeTemplateFile`, `exportTemplateFile`) vérifiés ; essais rouges d'abord, mutations.
- **Frontière avec `D231-MODELES-SANS-LIEN`** : cette tranche possède seule la création exclusive de `out` dans `anonymizedCopy` et la conversion d'`EEXIST` ; elle ne touche pas `service.ts`.
- **Partage accepté** avec la branche en pause `claude/chantier-sd-documents` (zone `documents/**`) : elle ne touche pas `package.ts` ; annonce P-6 dans sa fiche.
- **UC-23 et UC-24** : les fonctions restent à leurs titulaires (FORMATS, clos, puis COORD) ; cette tranche ne fait que durcir l'écriture des fichiers (constat `UC_PARTAGE` du contrôle, tranché par écrit, précision (d)).
- **Ordre d'intégration** : `D231-PAQUET-WX` avant `D231-MODELES-SANS-LIEN`, dont les essais sont rejoués après (précision (e)).

## Fichiers attribués

- `src/backend/modules/documents/package.ts` (seulement `anonymizedCopy` et son écriture de `out`)
- `tests/unit/d231-paquet-wx.test.ts`
