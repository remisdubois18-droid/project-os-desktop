/**
 * Choix du constructeur de contexte par assistant (fiche `assistants-projet-admin` v8, tranche T0). Un assistant
 * inconnu est refusé (`VALIDATION`) : jamais de contexte par défaut.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { AskAssistantKind } from '../../../../core/providers';
import { adminContext } from './admin';
import { meetingContext } from './meeting';
import { portfolioContext } from './portfolio';
import { projectContext } from './project';
import type { ContextBuilder } from './types';

const BUILDERS: Readonly<Record<AskAssistantKind, ContextBuilder>> = {
  project: projectContext,
  administration: adminContext,
  'meeting-summary': meetingContext,
  portfolio: portfolioContext,
};

export function contextBuilder(assistant: string): ContextBuilder {
  if (!Object.prototype.hasOwnProperty.call(BUILDERS, assistant)) throw new PosError('VALIDATION', `Assistant inconnu : ${assistant}`);
  return BUILDERS[assistant as AskAssistantKind];
}

export type { AskContext, ContextBuilder, ContextCall, ContextEntry, ContextRead } from './types';
