const GITHUB_PAGES_BASE_URL = "/DCIT26-ReactNative-Project";

module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    // GitHub Pages serves this project beneath its repository path. Vercel
    // serves the same export at the domain root, so use a root asset path there.
    baseUrl: process.env.VERCEL === "1" ? "/" : GITHUB_PAGES_BASE_URL,
  },
});
