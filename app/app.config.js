const { execSync } = require("child_process");

const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
const googleServicesInfoPlist =
  process.env.GOOGLE_SERVICES_INFO_PLIST || "./GoogleService-Info.plist";

// Sentry DSN is public by design (client key only). It's injected at build
// time via EAS environment variables so it's never committed to git.
// When unset (e.g. local dev), it's empty.
const sentryDsn = process.env.SENTRY_DSN || "";
const sentryEnvironment =
  process.env.SENTRY_ENVIRONMENT ||
  process.env.EAS_BUILD_PROFILE ||
  "development";
const sentryRelease =
  process.env.SENTRY_RELEASE ||
  (() => {
    try {
      const sha = execSync("git rev-parse --short HEAD", {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      return sha ? `nnpu@${sha}` : "1.0.0";
    } catch {
      return "1.0.0";
    }
  })();

export default ({ config }) => {
  // With `useNativeInit: true` the native SDK starts before JS using
  // `sentry.options.json`, which the Expo plugin generates from its own
  // options. Passing the runtime DSN/environment/release here ensures that
  // file contains a DSN (previously it only had `environment`, and release
  // builds then skipped the JS native init because `__SENTRY_OPTIONS__` was
  // present, leaving the native SDK without a DSN).
  const sentryPluginOptions = {
    dsn: sentryDsn,
    environment: sentryEnvironment,
    release: sentryRelease,
  };
  const plugins = (config.plugins ?? []).map((plugin) => {
    if (plugin === "@sentry/react-native") {
      return [plugin, { options: sentryPluginOptions }];
    }
    if (Array.isArray(plugin) && plugin[0] === "@sentry/react-native") {
      const pluginConfig = plugin[1] ?? {};
      const existingOptions = pluginConfig.options ?? {};
      return [
        plugin[0],
        {
          ...pluginConfig,
          options: { ...existingOptions, ...sentryPluginOptions },
        },
      ];
    }
    return plugin;
  });

  return {
    ...config,
    plugins,
    android: {
      ...config.android,
      googleServicesFile,
    },
    ios: {
      ...config.ios,
      googleServicesFile: googleServicesInfoPlist,
    },
    // Runtime-only values. `fingerprint.config.js` skips `extra` so the
    // per-commit SENTRY_RELEASE and per-environment Sentry config do not change
    // the native runtime version.
    extra: {
      ...config.extra,
      SENTRY_DSN: sentryDsn,
      SENTRY_ENVIRONMENT: sentryEnvironment,
      SENTRY_RELEASE: sentryRelease,
    },
  };
};