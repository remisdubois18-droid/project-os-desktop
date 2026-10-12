# Dépendances — correction SEC-004

Trois vulnérabilités signalées par l’audit sont retirées du graphe verrouillé : http-cache-semantics 4.2.0 → 4.3.0 (BSD-2-Clause), source-map-js 1.2.1 → 1.2.2 (BSD-3-Clause), global-agent 3.0.0 → 4.1.3 (BSD-3-Clause). Cette dernière mise à jour retire roarr 2 et sprintf-js, qui n’a pas de version corrigée publiée.

Les overrides sont bornés à ces versions et leur intégrité npm est inscrite dans package-lock.json. La revue indépendante a comparé les archives et les interfaces effectivement consommées : @electron/get de l’outil d’empaquetage utilise bootstrap() CommonJS, conservé ; CachePolicy et les exports SourceMap restent compatibles. Aucun composant facultatif de conversion documentaire n’est rendu obligatoire ni distribué ici.

Vérifié dans le cloud : npm ci exact dans un dossier séparé, installation Electron, npm audit du lock = 0 alerte au 12 octobre 2026. Les résultats de construction, licences et tests de l’assemblage sont consignés dans le rapport final de corrections ; l’absence d’alerte connue ne vaut pas absence de vulnérabilité.
