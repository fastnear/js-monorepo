import path from "node:path";
import type { Options } from "tsup";
import pkg from "./package.json";
import { createFastNearTsupConfig } from "../../scripts/tsup-config";

type EsbuildPlugin = NonNullable<Options["esbuildPlugins"]>[number];

// zod 4 (via @x402/core >= 2.29) re-exports every error-message locale as
// `z.locales` / `core.locales`, and the bundler cannot drop them: they were
// ~380 KiB raw / ~42 KiB gzip of the browser bundle. x402 never switches
// locale, and zod registers English on its own (classic/schemas.js imports
// locales/en.js), so the IIFE keeps only `en`. CJS/ESM consumers get zod
// untouched. If zod moves these files the plugin stops matching and
// `yarn check:bundles` fails on the x402 budget.
const zodEnglishOnlyLocales: EsbuildPlugin = {
  name: "zod-english-only-locales",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/locales\/index\.js$/ }, (args) => {
      if (!/[\\/]zod[\\/]v4[\\/]/.test(args.importer)) return undefined;
      return {
        path: path.join(path.dirname(args.importer), "../locales/en.js"),
        namespace: "zod-english-only-locales",
      };
    });
    build.onLoad({ filter: /.*/, namespace: "zod-english-only-locales" }, (args) => ({
      contents: `export { default as en } from ${JSON.stringify(args.path)};`,
      resolveDir: path.dirname(args.path),
    }));
  },
};

export default createFastNearTsupConfig({
  manifest: pkg,
  bannerName: "x402",
  globalName: "nearX402",
  moduleEntries: {
    index: "src/index.ts",
    node: "src/node.ts",
    server: "src/server.ts",
    facilitator: "src/facilitator.ts",
  },
  iifeEsbuildPlugins: [zodEnglishOnlyLocales],
});
