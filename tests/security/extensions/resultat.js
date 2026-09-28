// Résultat final entre la limite des messages (64 Kio) et celle du résultat (256 Kio) : accepté ; au-delà : refusé.
// La taille visée est écrite en tête du code par le harnais (`input.bytes`).
return 'x'.repeat(input.bytes);
