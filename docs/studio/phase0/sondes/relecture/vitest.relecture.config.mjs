const dir = '/tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/studio-phase0/relecture';
export default {
  root: '/home/user/project-os-desktop',
  cacheDir: `${dir}/vite-cache`,
  test: {
    dir,
    include: ['**/*.relecture.test.ts'],
    globals: true,
    setupFiles: ['/home/user/project-os-desktop/tests/setup-tmpdir.ts'],
    environment: 'node',
    pool: 'forks',
    testTimeout: 60000,
  },
};
