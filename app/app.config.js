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
  // The Expo plugin generates `sentry.options.json` from its `options` prop
  // (at prebuild) and Gradle packages it as an asset. Inlining the runtime
  // DSN/environment/release here keeps that file complete even when the env
  // vars were unavailable at prebuild time; it is also bundled into JS as
  // `__SENTRY_OPTIONS__`. Native SDK initialisation itself is done from JS
  // (see `src/sentry/sentry.ts`), so a missing options asset cannot crash the
  // app in `Application.onCreate`.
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