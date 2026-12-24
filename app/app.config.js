const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
const googleServicesInfoPlist =
  process.env.GOOGLE_SERVICES_INFO_PLIST || "./GoogleService-Info.plist";

// Sentry DSN is public by design (client key only). It's injected at build
// time via EAS environment variables (synced from GitHub secrets) so it's
// never committed to git. Falls back to app.json extra (placeholder) for
// local dev where Sentry is intentionally a no-op.
const sentryDsn = process.env.SENTRY_DSN || "";
const sentryEnvironment =
  process.env.SENTRY_ENVIRONMENT || (process.env.EAS_ENVIRONMENT || "development");
const sentryRelease = process.env.SENTRY_RELEASE || "1.0.0";

export default ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile,
  },
  ios: {
    ...config.ios,
    googleServicesFile: googleServicesInfoPlist,
  },
  extra: {
    ...config.extra,
    SENTRY_DSN: sentryDsn,
    SENTRY_ENVIRONMENT: sentryEnvironment,
    SENTRY_RELEASE: sentryRelease,
  },
});
