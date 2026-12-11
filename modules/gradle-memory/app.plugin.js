const {
  withGradleProperties,
} = require("@expo/config-plugins");

// Default 2048m OOMs in :app:packageRelease (ZipFlinger deflate) when
// packaging ~1.5GB of native libs across all ABIs into a universal APK.
const KEY = "org.gradle.jvmargs";
const VALUE = "-Xmx4096m -XX:MaxMetaspaceSize=1024m";

module.exports = function withGradleMemory(config) {
  return withGradleProperties(config, (config) => {
    const property = config.modResults.find(
      (item) => item.type === "property" && item.key === KEY,
    );

    if (property) {
      property.value = VALUE;
    } else {
      config.modResults.push({ type: "property", key: KEY, value: VALUE });
    }

    return config;
  });
};
