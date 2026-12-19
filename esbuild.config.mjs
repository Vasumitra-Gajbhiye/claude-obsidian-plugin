import esbuild from "esbuild";
import { builtinModules } from "node:module";

const options = {
  entryPoints: ["src/main.ts"],
  outfile: "main.js",
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2022",
  // Node modules are only required at call time, so the bundle still loads on mobile.
  external: ["obsidian", "electron", ...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
  logLevel: "info",
};

if (process.argv.includes("--watch")) {
  const ctx = await esbuild.context({ ...options, sourcemap: "inline" });
  await ctx.watch();
} else {
  await esbuild.build({ ...options, minify: false });
}
