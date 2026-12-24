// Keep runtime-only Expo config out of the fingerprint runtime version.
//
// `expo-updates` resolves `runtimeVersion.policy: "fingerprint"` from the
// fingerprint of this project. The balanced default hashes app.json's `extra`,
// so changing SENTRY_RELEASE (`nnpu@<short sha>`, synced per commit) or the
// per-environment SENTRY_DSN/SENTRY_ENVIRONMENT would mint a new runtime version
// on every JS-only deploy, forcing a native rebuild instead of an EAS Update.
//
// `sourceSkips` replaces the preset bitmask, so repeat the balanced preset's
// skips and add ExpoConfigExtraSection.
module.exports = {
  preset: 'balanced',
  sourceSkips: [
    'PackageJsonAndroidAndIosScriptsIfNotContainRun',
    'ExpoConfigVersions',
    'ExpoConfigRuntimeVersionIfString',
    'EasJson',
    'Easignore',
    'AutolinkingConfigPaths',
    'ExpoConfigExtraSection',
  ],
};
