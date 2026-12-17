module.exports = {
  async constraints({ Yarn }) {
    const root = Yarn.workspace();

    // Every workspace carries the root version (see "Publishing" in CLAUDE.md).
    for (const workspace of Yarn.workspaces()) {
      workspace.set('version', root.manifest.version);
    }

    // Workspaces declare shared third-party dependencies as "*" and the root
    // manifest owns the real range; prepare-package-for-publish.mjs swaps the
    // root range in at pack time. Yarn resolves "*" on its own, though: a
    // freshly generated lockfile locks it to the newest release, so a
    // workspace can quietly build and test against a different version (or
    // major) than the one it publishes with. Hold every "*" to the root's
    // resolution, and require the root to declare it.
    for (const dependency of Yarn.dependencies()) {
      if (dependency.workspace.cwd === root.cwd || dependency.range !== '*') {
        continue;
      }

      const rootDependency = Yarn.dependencies({ workspace: root, ident: dependency.ident })[0];
      if (!rootDependency) {
        dependency.error(
          `${dependency.ident} is "*" in ${dependency.workspace.ident}, but the root package.json does not declare it`,
        );
        continue;
      }

      const expected = rootDependency.resolution?.version;
      const actual = dependency.resolution?.version;
      if (expected && actual && expected !== actual) {
        dependency.error(
          `${dependency.ident}@* resolves to ${actual} in ${dependency.workspace.ident}, but the root pins ${rootDependency.range} (${expected}). ` +
            `Merge the "${dependency.ident}@npm:*" entry into the root's entry in yarn.lock`,
        );
      }
    }
  },
};
