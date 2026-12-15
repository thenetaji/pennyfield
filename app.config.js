// Browser previews can skip server rendering, which the local SQLite store does not need.
module.exports = ({ config }) => ({
  ...config,
  web: {
    ...config.web,
    output: process.env.PENNYFIELD_WEB_OUTPUT ?? config.web.output,
  },
});
