/** Shared test-only evidence; parsing a synthetic value never qualifies an operating system. */
import { z } from 'zod';

export const tokenSchema = z.object({
  pid: z.number().int().positive(), created: z.string().regex(/^\d{1,20}$/), token: z.string().regex(/^[0-9a-f:]{1,128}$/),
  integrity: z.number().int().nonnegative(), restricted: z.boolean(), elevated: z.boolean(), admin: z.boolean(),
  inJob: z.boolean(), appContainer: z.boolean(), restrictedSids: z.number().int().nonnegative(),
  dynamicCode: z.number().int().nonnegative(), signaturePolicy: z.number().int().nonnegative(),
  childPolicy: z.number().int().nonnegative(), cfg: z.number().int().nonnegative(),
}).strict();
export type NativeToken = z.infer<typeof tokenSchema>;

const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const standardRecipeSchema = z.object({
  protocol: z.literal('project-os-standard-recipe/1'), qualificationOnly: z.literal(true),
  recipe: z.enum(['Extensions', 'Formats', 'One']), sourceSha: z.string().regex(/^[a-f0-9]{40}$/), lockSha256: sha256, runtimeSha256: sha256,
  observedPreparerAdmin: z.literal(true), provisionedAccountAdministrator: z.literal(false),
  launchedPid: z.number().int().positive(), observedChildToken: tokenSchema.nullable(),
  identity: z.object({ pidMatchesLaunched: z.boolean(), parentCreationTimeCompared: z.literal(false) }).strict(),
  childExitCode: z.number().int().min(0).max(4294967295), timedOut: z.boolean(), jobClosed: z.boolean(),
  cleanupSucceeded: z.boolean(), recipeRootRemoved: z.boolean(), accountRemoved: z.boolean(),
  status: z.enum(['OBSERVED', 'INCOMPLETE']),
}).strict().superRefine((r, ctx) => {
  const equal = r.observedChildToken !== null && r.observedChildToken.pid === r.launchedPid;
  const standard = equal && r.observedChildToken!.admin === false && r.observedChildToken!.elevated === false &&
    r.observedChildToken!.integrity === 8192 && r.observedChildToken!.inJob;
  if (r.identity.pidMatchesLaunched !== equal || (r.status === 'OBSERVED' && !standard))
    ctx.addIssue({ code: 'custom', message: 'The child identity must match the launched PID and real standard-account observation.' });
});
export type StandardRecipeEvidence = z.infer<typeof standardRecipeSchema>;
