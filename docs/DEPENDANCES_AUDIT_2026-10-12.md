# Dépendances — correction SEC-004

Trois alertes sont retirées du graphe verrouillé : http-cache-semantics 4.2.0 → 4.3.0 (BSD-2-Clause),
source-map-js 1.2.1 → 1.2.2 (BSD-3-Clause), et roarr 2 → 6.0.0 (BSD-3-Clause) sous global-agent 3.0.0.
Cette dernière substitution retire sprintf-js, qui n’a pas de version corrigée publiée ; roarr utilise fast-printf.
Les versions sont épinglées par overrides et leur intégrité npm figure dans package-lock.json.

La mise à jour initialement examinée de global-agent 4.1.3 échouait réellement en HTTPS derrière le proxy
(SNI absent dans son chemin utilisé par got). Elle n’est pas retenue. La substitution de @electron/get 3 par 5
est également écartée : ses options de timeout, agent et réponses HTTP ne sont pas transparentes pour
l’electron-builder utilisé. Le graphe final conserve @electron/get 3 et global-agent 3 ; seule leur bibliothèque
de journalisation change. Les exports default/child/trace de roarr 6 sont conservés ; roarr 7 n’offre plus ce contrat.
Aucune validation TLS ni somme de contrôle n’est désactivée.

Preuves locales dans /workspace/corrections-project-os-2026-10-12/preuves : npm-audit-lock-v3.json (zéro alerte
connue), deps-v3-install.json (installation exacte), deps-electron-get3-roarr6-proxy.json (téléchargement HTTPS
réel via le proxy avec certificat contrôlé). La contre-revue, les licences et la construction finale sont consignées
dans le rapport d’intégration. Les essais intermédiaires infructueux restent conservés.
