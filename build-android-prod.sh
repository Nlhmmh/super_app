#!/usr/bin/env bash

set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

APP_CONFIG_BACKUP="$(mktemp "${TMPDIR:-/tmp}/super-app-app-json.XXXXXX")"
if ! cp "$PROJECT_DIR/app.json" "$APP_CONFIG_BACKUP"; then
  rm -f "$APP_CONFIG_BACKUP"
  echo "Failed to back up app.json before production build" >&2
  exit 1
fi

restore_config_and_prebuild() {
  local exit_status=$?
  trap - EXIT

  if cp "$APP_CONFIG_BACKUP" "$PROJECT_DIR/app.json"; then
    echo "Restored app.json after production build"
  else
    local restore_status=$?
    echo "Failed to restore app.json" >&2
    rm -f "$APP_CONFIG_BACKUP"
    exit "$restore_status"
  fi

  if npx expo prebuild --clean --platform android; then
    echo "Rebuilt Android project with the restored app configuration"
  else
    local prebuild_status=$?
    echo "Failed to prebuild Android with the restored app configuration" >&2
    if [ "$exit_status" -eq 0 ]; then
      exit_status=$prebuild_status
    fi
  fi

  rm -f "$APP_CONFIG_BACKUP"
  exit "$exit_status"
}
trap restore_config_and_prebuild EXIT

node <<'NODE'
const fs = require("node:fs");

const configPath = "app.json";
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));

if (!config.expo || !config.expo.android) {
  throw new Error("app.json must define expo.android");
}

config.expo.name = "Super App Prod";
config.expo.android.package = "com.naylinhtet.super_app_prod";

fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
console.log(
  "Updated app.json for Super App Prod (com.naylinhtet.super_app_prod)",
);
NODE

npx expo prebuild --clean --platform android
APK_OUTPUT_NAME=super_app_prod.apk bash "$PROJECT_DIR/build-android.sh"
