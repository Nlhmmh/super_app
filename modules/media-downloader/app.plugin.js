const { withGradleProperties } = require("@expo/config-plugins");

module.exports = function withMediaDownloader(config) {
  return withGradleProperties(config, (config) => {
    const key = "expo.useLegacyPackaging";
    const property = config.modResults.find(
      (item) => item.type === "property" && item.key === key,
    );

    if (property) {
      property.value = "true";
    } else {
      config.modResults.push({ type: "property", key, value: "true" });
    }

    return config;
  });
};
