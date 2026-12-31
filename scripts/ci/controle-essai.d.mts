// Types de controle-essai.mjs (utilisés par les tests TypeScript, D-1448).
export declare function controlerEssai(
  fx: { fetchJson: (url: string) => Promise<{ ok: boolean; status?: number; json?: unknown; erreur?: string }> },
  commit: string,
  quandMeme: boolean,
): Promise<{ code: 0 | 1; lignes: string[] }>;
