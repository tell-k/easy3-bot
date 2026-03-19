const { GasPlugin } = require("esbuild-gas-plugin");
const esbuild = require("esbuild");

esbuild
  .build({
    entryPoints: ["src/main.ts"],
    bundle: true,
    outfile: "dist/Code.js",
    plugins: [GasPlugin],
  })
  .catch(() => process.exit(1));
