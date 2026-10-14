// Test-only import isolation. No application function is replaced: only the entrypoint
// predicate from the heavy package inspector returns false. The real distWin body runs.
// The inspector itself, electron-builder and native Windows are NOT tested here.
let orchestrator;
export function initialize(data) { orchestrator = data.orchestrator; }
export async function resolve(specifier, context, nextResolve) {
  if (context.parentURL === orchestrator && specifier === './check-package.mjs') {
    return { url: 'data:text/javascript,export function isEntryPoint(){return false}', shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
