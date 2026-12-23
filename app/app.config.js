const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
const googleServicesInfoPlist =
  process.env.GOOGLE_SERVICES_INFO_PLIST || "./GoogleService-Info.plist";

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
});
