// M2R4-N-2 (T11) : une erreur dont le message est illisible termine l'exécution (« erreur illisible »), sans la bloquer.
throw { get message() { throw new Error('message'); }, toString() { throw new Error('texte'); } };
