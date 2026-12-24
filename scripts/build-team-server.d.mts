export const SERVER_NODE: { version: string; files: { name: string; url: string; sha256: string }[] };
export function buildTeamServer(out: string): Promise<string>;
export function buildForWindows(out: string): Promise<string>;
