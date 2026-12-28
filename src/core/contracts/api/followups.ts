/** Suites du projet après la clôture (D-794). Lecture seule : une suite s'écrit par les méthodes `items.*`. */
import { z } from 'zod';
import type { ModuleApi } from './common';

export const followupsParams = {
  /** Projets clôturés ou archivés qui ont encore des suites à suivre, copies et projets rendus exclus : le centre « Rappels » les relit. */
  'followups.projects': z.strictObject({}).default({}),
};

export interface FollowupsResults {
  'followups.projects': { id: string; typeKey: string }[];
}

export type FollowupsApi = ModuleApi<typeof followupsParams, FollowupsResults>;
