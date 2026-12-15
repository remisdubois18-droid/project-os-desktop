/** LibreOffice embarqué dans l'installateur Windows (D-341) : MSI officiel épinglé. */
export const LIBREOFFICE: Readonly<{ version: string; file: string; url: string; size: number; sha256: string; sources: string }>;
export const LIBREOFFICE_FILES: string[];
export function fileSha256(path: string): Promise<string>;
export function readme(): string;
