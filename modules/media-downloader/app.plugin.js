const fs = require("node:fs");
const path = require("node:path");
const {
  withDangerousMod,
  withGradleProperties,
} = require("@expo/config-plugins");

const PROGUARD_RULES = [
  "# youtubedl-android creates Jackson's ObjectMapper and relies on runtime inspection.",
  "-keep class com.fasterxml.jackson.** { *; }",
  "-dontwarn java.beans.ConstructorProperties",
  "-dontwarn java.beans.Transient",
  "-dontwarn org.w3c.dom.bootstrap.DOMImplementationRegistry",
  "# Commons Compress instantiates ZIP extra-field types by reflection.",
  "-keep class org.apache.commons.compress.archivers.zip.** { *; }",
  "# Chaquopy looks up the downloader's progress callback by name.",
  "-keep class expo.modules.mediadownloader.MediaDownloadProgressBridge { public void onProgress(long, java.lang.Long); public java.lang.String controlState(); public void onProcessing(); }",
  "# WorkManager/Room create WorkDatabase_Impl and Worker subclasses reflectively.",
  "# Without these keeps R8 strips the no-arg WorkDatabase_Impl constructor and",
  "# the release build crashes in androidx.startup before the app starts.",
  "-keep class androidx.work.impl.WorkDatabase_Impl { *; }",
  "-keep class * extends androidx.work.ListenableWorker { public <init>(android.content.Context, androidx.work.WorkerParameters); }",
];

module.exports = function withMediaDownloader(config) {
  config = withGradleProperties(config, (config) => {
    // The release APK bundles llama.rn's multi-variant native libraries for
    // every ABI; packaging it with the template's 2 GB daemon heap can fail
    // with "Java heap space" in :app:packageRelease (ApkFlinger). Raise the
    // heap for the Gradle daemon (and Kotlin compile) accordingly.
    const properties = {
      "expo.useLegacyPackaging": "true",
      "org.gradle.jvmargs":
        "-Xmx4096m -XX:MaxMetaspaceSize=1024m -XX:ReservedCodeCacheSize=320m",
    };

    for (const [key, value] of Object.entries(properties)) {
      const property = config.modResults.find(
        (item) => item.type === "property" && item.key === key,
      );

      if (property) {
        property.value = value;
      } else {
        config.modResults.push({ type: "property", key, value });
      }
    }

    return config;
  });

  return withDangerousMod(config, [
    "android",
    (config) => {
      const proguardPath = path.join(
        config.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro",
      );
      const contents = fs.readFileSync(proguardPath, "utf8");
      const existingRules = new Set(contents.split(/\r?\n/));
      const missingRules = PROGUARD_RULES.filter(
        (rule) => !existingRules.has(rule),
      );

      if (missingRules.length > 0) {
        const separator = contents.endsWith("\n") ? "\n" : "\n\n";
        fs.appendFileSync(
          proguardPath,
          `${separator}${missingRules.join("\n")}\n`,
        );
      }

      return config;
    },
  ]);
};
