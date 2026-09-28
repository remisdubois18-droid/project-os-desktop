// M2-N-4 : pendant que la personne choisit, le code calcule sans fin : le calcul reste borné (10 s), l'hôte arrête.
pos.call('files.choose', { title: 'Choisir' }).catch(() => undefined);
for (;;) { /* calcul pendant l'attente */ }
