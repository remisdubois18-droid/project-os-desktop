// Types de french-spaces.mjs (configuration de Vite et essais, D-903).
import type { Plugin } from 'vite';
export declare function tieText(text: string): string;
export declare function tieJsx(code: string, ast: unknown): string | null;
export declare function frenchSpaces(): Plugin;
