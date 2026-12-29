/** Ce que `scan-text-page.ts` emploie de tesseract-wasm : le paquet a ses types, mais son `exports` ne les donne pas. */
declare module 'tesseract-wasm' {
  export interface TextItem {
    text: string;
    /** De 0 à 1. */
    confidence: number;
    flags: number;
  }
  export interface OCREngine {
    loadModel(model: Uint8Array): void;
    loadImage(image: ImageData): void;
    clearImage(): void;
    /** Quart de tour, en degrés, qui séparait l'image de sa position droite. */
    getOrientation(): { rotation: number; confidence: number };
    getTextBoxes(unit: 'line' | 'word'): TextItem[];
  }
  export const layoutFlags: { StartOfLine: number; EndOfLine: number };
  export function createOCREngine(options: { wasmBinary: Uint8Array }): Promise<OCREngine>;
}
