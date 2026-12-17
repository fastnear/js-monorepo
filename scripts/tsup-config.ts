import { defineConfig, type Options } from "tsup";

type PackageManifest = {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
};

export interface FastNearTsupOptions {
  manifest: PackageManifest;
  bannerName: string;
  globalName: string;
  footer?: string;
  moduleEntries?: Record<string, string>;
  sourceEntries?: string[];
  iifePlatform?: Options["platform"];
  // esbuild plugins for the browser (IIFE) build only; CJS/ESM leave
  // dependencies external, so there is nothing for them to rewrite.
  iifeEsbuildPlugins?: Options["esbuildPlugins"];
  // Bundle external dependency types into the emitted .d.ts. Defaults to true.
  // Set false for packages whose public API exposes no third-party types but
  // whose dependency type graph (e.g. the @scure/bip39 wordlist) stalls the
  // DTS bundler.
  dtsResolve?: boolean;
}

export function lockedGlobalFooter(globalName: string): string {
  return `
Object.defineProperty(globalThis, '${globalName}', {
  value: ${globalName},
  enumerable: true,
  configurable: false,
});
`;
}

// FastNEAR is a SVRN company (NASDAQ: SVRN); every build artifact carries the
// attribution. See "Brand wording" in CLAUDE.md.
function banner(manifest: PackageManifest, bannerName: string, format: string): string {
  return `/* ⋈ 🏃🏻💨 FastNEAR ${bannerName} - ${format} (${manifest.name} version ${manifest.version}) */\n` +
    `/* FastNEAR, a SVRN company - https://svrn.net */\n` +
    `/* https://www.npmjs.com/package/${manifest.name}/v/${manifest.version} */`;
}

/**
 * Standard FastNEAR package build:
 * - CJS bundles each public module entry into a resolvable entry while
 *   retaining workspace/third-party dependencies as external requires.
 * - ESM remains unbundled and tree-shakeable.
 * - IIFE bundles every dependency reachable from the root entry into one
 *   browser-ready global: a readable browser.global.js (with a source map)
 *   and a minified browser.global.min.js (same code, names kept, no source
 *   map: its map alone would add ~40-95% to each npm tarball).
 */
export function createFastNearTsupConfig({
  manifest,
  bannerName,
  globalName,
  footer = lockedGlobalFooter(globalName),
  moduleEntries = { index: "src/index.ts" },
  sourceEntries = ["src/**/*.ts", "!src/**/*.test.ts"],
  iifePlatform,
  iifeEsbuildPlugins,
  dtsResolve = true,
}: FastNearTsupOptions) {
  const iife: Options = {
    entry: { browser: "src/index.ts" },
    outDir: "dist/umd",
    format: ["iife"],
    globalName,
    bundle: true,
    splitting: false,
    keepNames: true,
    dts: false,
    sourcemap: true,
    platform: iifePlatform,
    esbuildPlugins: iifeEsbuildPlugins,
    footer: { js: footer },
  };

  return defineConfig([
    {
      entry: moduleEntries,
      outDir: "dist/cjs",
      format: ["cjs"],
      bundle: true,
      external: Object.keys(manifest.dependencies ?? {}),
      splitting: false,
      clean: true,
      keepNames: true,
      dts: { resolve: dtsResolve, entry: moduleEntries },
      sourcemap: true,
      minify: false,
      banner: { js: banner(manifest, bannerName, "CJS") },
    },
    {
      entry: sourceEntries,
      outDir: "dist/esm",
      format: ["esm"],
      bundle: false,
      splitting: false,
      clean: true,
      keepNames: true,
      shims: true,
      dts: { resolve: dtsResolve, entry: moduleEntries },
      sourcemap: true,
      minify: false,
      banner: { js: banner(manifest, bannerName, "ESM") },
    },
    // The two IIFE builds share dist/umd and run concurrently; each one's
    // clean spares the other's files (tsup appends these to its "**/*").
    {
      ...iife,
      clean: ["!browser.global.min.js*"],
      minify: false,
      banner: { js: banner(manifest, bannerName, "IIFE/UMD") },
    },
    {
      ...iife,
      clean: ["!browser.global.js*"],
      minify: true,
      sourcemap: false,
      outExtension: () => ({ js: ".global.min.js" }),
      banner: { js: banner(manifest, bannerName, "IIFE/UMD, minified") },
    },
  ]);
}
