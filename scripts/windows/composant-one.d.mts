export class Refus extends Error {}
export function verifierComposantOne(dossier: string, manifesteAttendu: string, moduleAttendu: string): { manifestSha256: string; wasmSha256: string; files: number };
