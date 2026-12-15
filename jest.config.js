const { transformIgnorePatterns } = require("jest-expo/jest-preset");

module.exports = {
  preset: "jest-expo",
  // uniwind ships untranspiled source.
  transformIgnorePatterns: transformIgnorePatterns.map((p) => p.replace("(.pnpm|", "(.pnpm|uniwind|")),
  testPathIgnorePatterns: ["/node_modules/", "/.reference/", "/dist/"],
  moduleNameMapper: {
    "^@pennyfield/(.*)$": "<rootDir>/src/kit/$1",
    "^@/(.*)$": "<rootDir>/src/$1",
    // Ships as ES modules; its bundled build needs no transform.
    "^d3-hierarchy$": "<rootDir>/node_modules/d3-hierarchy/dist/d3-hierarchy.js",
  },
};
