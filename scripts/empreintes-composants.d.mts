/** Relevé des empreintes de Java et du moteur de transcription livrés (V-21 de l'audit du 21/12/2026). */
export type Pins = Record<string, string>;
export interface PinsFile {
  folders: { java: string[]; engine: string[] };
  targets: Record<string, { java: Pins | null; engine: Pins | null }>;
}
export const PINS_FILE: string;
export const PINNED_FOLDERS: Readonly<{ java: string[]; engine: string[] }>;
export function filesUnder(dir: string): string[];
export function deliveredPins(dir: string, folders: readonly string[]): Pins;
export function sourcePins(root: string): PinsFile;
export function pinsProblems(resources: string, pins: PinsFile | null, target: string): string[];
