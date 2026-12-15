// babel-preset-expo adds the React Compiler (from `experiments.reactCompiler`), the worklets plugin and Uniwind.
module.exports = function babelConfig(api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    // Lets drizzle migration .sql files be imported as strings.
    plugins: [["inline-import", { extensions: [".sql"] }]],
  };
};
