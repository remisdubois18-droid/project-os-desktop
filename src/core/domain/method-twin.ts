/**
 * Deux méthodes de même nom court et de même version, au contenu différent (D-532) : la première publiée dans l'équipe garde le nom, l'autre prend
 * celui-ci, tiré de l'empreinte de son contenu, donc le même partout. « pret. » est réservé aux méthodes livrées.
 */
export const twinKey = (key: string, checksum: string): string => `${key.replace(/^pret\./, 'user.')}_${checksum.slice(0, 8)}`;
