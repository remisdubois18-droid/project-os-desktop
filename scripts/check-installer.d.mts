// Types de check-installer.mjs (utilisés par les tests TypeScript, RGL-06).
export interface InstallerProgram {
  sha256: string;
  size: number;
  /** Programme NSIS lui-même (désinstallateur) : son contenu est lu à son tour. */
  nested: boolean;
}
export declare function installerPrograms(exe: Buffer, depth?: number): InstallerProgram[];
export declare function inspectInstaller(exe: Buffer, declared?: readonly { file: string; sha256: string }[]): string[];
