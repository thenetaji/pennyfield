const fs = require("node:fs/promises");
const path = require("node:path");
const { withXcodeProject } = require("expo/config-plugins");

// Register before expo-share-intent so this mod runs after it creates the target.
module.exports = (config) =>
  withXcodeProject(config, async (mod) => {
    const target = path.join(mod.modRequest.platformProjectRoot, "ShareExtension");
    const source = await fs.readFile(path.join(__dirname, "BondReportShare.swift"), "utf8");
    await fs.access(path.join(target, "ShareViewController.swift"));
    await fs.writeFile(path.join(target, "ShareViewController.swift"), source);
    return mod;
  });
