const { defineConfig } = require("eslint/config");
const expo = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expo,
  { ignores: ["dist/*", "drizzle/*", ".screenshots/*", ".shots-*/*", ".export-*/*", "tooling/*", "scripts/*"] },
]);
