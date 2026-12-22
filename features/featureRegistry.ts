import type { Ionicons } from "@expo/vector-icons";

export type FeatureCategory =
  | "radio"
  | "music"
  | "calendar"
  | "sensors"
  | "utilities"
  | "weather"
  | "everyday-tools"
  | "media-tools"
  | "health-lifestyle"
  | "ai-assistant"
  | "navigation";

export type FeatureRoute =
  | string
  | { pathname: string; params?: Record<string, string> };

export type FeatureDefinition = {
  id: string;
  nameKey: string;
  descriptionKey: string;
  category: FeatureCategory;
  parentId?: string;
  route: FeatureRoute;
  icon: keyof typeof Ionicons.glyphMap;
  keywords: { en: string[]; my: string[] };
  defaultOrder: number;
  favouriteEligible: boolean;
  recentEligible: boolean;
  hardware?: "accelerometer" | "magnetometer" | "gyroscope" | "barometer" | "light" | "location" | "microphone" | "pedometer";
};

export const FEATURE_REGISTRY: FeatureDefinition[] = [
  { id: "radio", nameKey: "home.radio", descriptionKey: "radio.collection-description", category: "radio", route: "/radio", icon: "radio", keywords: { en: ["radio", "stations", "stream", "audio"], my: ["ရေဒီယို", "လိုင်း"] }, defaultOrder: 10, favouriteEligible: true, recentEligible: true },
  { id: "radio-burmese", nameKey: "radio.burmese-only", descriptionKey: "radio.burmese-description", category: "radio", parentId: "radio", route: "/radio/stations?mode=burmese", icon: "radio-outline", keywords: { en: ["burmese", "myanmar", "radio"], my: ["မြန်မာ", "ရေဒီယို"] }, defaultOrder: 11, favouriteEligible: true, recentEligible: true },
  { id: "radio-international", nameKey: "radio.international", descriptionKey: "radio.international-description", category: "radio", parentId: "radio", route: "/radio/stations?mode=international", icon: "globe-outline", keywords: { en: ["international", "world", "radio"], my: ["နိုင်ငံတကာ", "ရေဒီယို"] }, defaultOrder: 12, favouriteEligible: true, recentEligible: true },
  { id: "music", nameKey: "home.music-player", descriptionKey: "featurePreferences.descriptions.music", category: "music", route: "/music", icon: "musical-notes", keywords: { en: ["music", "songs", "player", "audio", "tracks"], my: ["တေးဂီတ", "သီချင်း", "ဖွင့်"] }, defaultOrder: 20, favouriteEligible: true, recentEligible: true },
  { id: "music-playlists", nameKey: "music.playlists", descriptionKey: "featurePreferences.descriptions.musicPlaylists", category: "music", parentId: "music", route: "/music/playlists", icon: "list", keywords: { en: ["music", "playlists", "songs"], my: ["တေးဂီတ", "သီချင်းစာရင်း"] }, defaultOrder: 21, favouriteEligible: true, recentEligible: true },
  { id: "music-insights", nameKey: "music.insights", descriptionKey: "featurePreferences.descriptions.musicInsights", category: "music", parentId: "music", route: "/music/insights", icon: "analytics", keywords: { en: ["music", "insights", "history", "statistics"], my: ["တေးဂီတ", "စာရင်း"] }, defaultOrder: 22, favouriteEligible: true, recentEligible: true },
  { id: "media-tools", nameKey: "home.media-tools", descriptionKey: "mediaTools.description", category: "media-tools", route: "/media-tools", icon: "film", keywords: { en: ["media", "video", "download", "offline"], my: ["မီဒီယာ", "ဗီဒီယို", "ဒေါင်းလုဒ်"] }, defaultOrder: 25, favouriteEligible: true, recentEligible: true },
  { id: "media-tools-downloader", nameKey: "mediaTools.downloader", descriptionKey: "mediaTools.downloaderDescription", category: "media-tools", parentId: "media-tools", route: "/media-tools/downloader", icon: "download", keywords: { en: ["video downloader", "direct media", "video", "audio"], my: ["ဗီဒီယိုဒေါင်းလုဒ်", "အသံ"] }, defaultOrder: 26, favouriteEligible: true, recentEligible: true },
  { id: "media-tools-downloads", nameKey: "mediaTools.downloads", descriptionKey: "mediaTools.downloadsDescription", category: "media-tools", parentId: "media-tools", route: "/media-tools/downloads", icon: "cloud-download", keywords: { en: ["downloads", "download manager", "queue", "progress", "history", "downloaded media"], my: ["ဒေါင်းလုဒ်များ", "ဒေါင်းလုဒ်စီမံ", "တန်းစီ", "မှတ်တမ်း"] }, defaultOrder: 27, favouriteEligible: true, recentEligible: true },
  { id: "media-tools-library", nameKey: "mediaTools.library", descriptionKey: "mediaTools.libraryDescription", category: "media-tools", parentId: "media-tools", route: "/media-tools/library", icon: "albums", keywords: { en: ["downloaded media", "offline library", "video files"], my: ["မီဒီယာစာကြည့်တိုက်", "ဗီဒီယိုဖိုင်"] }, defaultOrder: 28, favouriteEligible: true, recentEligible: true },
  { id: "media-tools-player", nameKey: "mediaTools.player", descriptionKey: "mediaTools.playerDescription", category: "media-tools", parentId: "media-tools", route: "/media-tools/player", icon: "play-circle", keywords: { en: ["offline video player", "video playback"], my: ["အော့ဖ်လိုင်းဗီဒီယို", "ဗီဒီယိုဖွင့်စက်"] }, defaultOrder: 29, favouriteEligible: true, recentEligible: true },
  { id: "media-tools-settings", nameKey: "mediaTools.settings", descriptionKey: "mediaTools.settingsDescription", category: "media-tools", parentId: "media-tools", route: "/media-tools/settings", icon: "settings", keywords: { en: ["download settings", "wifi only", "storage"], my: ["ဒေါင်းလုဒ်ဆက်တင်", "သိုလှောင်မှု"] }, defaultOrder: 32, favouriteEligible: true, recentEligible: true },
  { id: "health-lifestyle", nameKey: "healthLifestyle.title", descriptionKey: "healthLifestyle.description", category: "health-lifestyle", route: "/health-lifestyle", icon: "heart", keywords: { en: ["health", "lifestyle", "wellness", "fitness"], my: ["ကျန်းမာရေး", "လူနေမှုပုံစံ", "ကျန်းမာကြံ့ခိုင်"] }, defaultOrder: 35, favouriteEligible: true, recentEligible: true },
  { id: "ai-assistant", nameKey: "aiAssistant.title", descriptionKey: "aiAssistant.description", category: "ai-assistant", route: "/ai-assistant", icon: "sparkles", keywords: { en: ["AI", "assistant", "offline", "chat", "LLM", "local"], my: ["AI", "အကူ", "အော့ဖ်လိုင်း", "စကားပြော"] }, defaultOrder: 34, favouriteEligible: true, recentEligible: true },
  { id: "bmi-calculator", nameKey: "healthLifestyle.bmi.title", descriptionKey: "healthLifestyle.bmi.description", category: "health-lifestyle", parentId: "health-lifestyle", route: "/health-lifestyle/bmi-calculator", icon: "body", keywords: { en: ["BMI", "body mass index", "weight range"], my: ["BMI", "ကိုယ်အလေးချိန်ညွှန်းကိန်း"] }, defaultOrder: 36, favouriteEligible: true, recentEligible: true },
  { id: "calories-calculator", nameKey: "healthLifestyle.calories.title", descriptionKey: "healthLifestyle.calories.description", category: "health-lifestyle", parentId: "health-lifestyle", route: "/health-lifestyle/calories-calculator", icon: "flame", keywords: { en: ["calories", "BMR", "TDEE", "macros", "energy"], my: ["ကယ်လိုရီ", "စွမ်းအင်", "BMR", "TDEE"] }, defaultOrder: 37, favouriteEligible: true, recentEligible: true },
  { id: "calendar", nameKey: "home.myanmar-calendar", descriptionKey: "featurePreferences.descriptions.calendar", category: "calendar", route: "/myanmar-calendar", icon: "calendar", keywords: { en: ["calendar", "myanmar", "holidays", "date"], my: ["ပြက္ခဒိန်", "မြန်မာ", "ရက်"] }, defaultOrder: 30, favouriteEligible: true, recentEligible: true },
  { id: "sensor", nameKey: "home.sensor", descriptionKey: "sensor.toolkit-description", category: "sensors", route: "/sensor", icon: "compass", keywords: { en: ["sensor", "compass", "gps", "measurement"], my: ["ဆင်ဆာ", "တိုင်း"] }, defaultOrder: 40, favouriteEligible: true, recentEligible: true },
  { id: "utilities", nameKey: "home.system-utilities", descriptionKey: "utilities.description", category: "utilities", route: "/utilities", icon: "phone-portrait", keywords: { en: ["device", "system", "utilities", "phone"], my: ["စက်", "စနစ်", "ဖုန်း"] }, defaultOrder: 50, favouriteEligible: true, recentEligible: true },
  { id: "weather-astronomy", nameKey: "weatherAstronomy.title", descriptionKey: "weatherAstronomy.description", category: "weather", route: "/weather-astronomy", icon: "partly-sunny", keywords: { en: ["weather", "astronomy", "sun", "moon", "forecast", "rain", "temperature"], my: ["မိုးလေဝသ", "နေ", "လ", "ရာသီ"] }, defaultOrder: 55, favouriteEligible: true, recentEligible: true },
  { id: "weather-dashboard", nameKey: "weatherAstronomy.weatherTitle", descriptionKey: "weatherAstronomy.weatherDescription", category: "weather", parentId: "weather-astronomy", route: "/weather-astronomy/weather", icon: "cloudy", keywords: { en: ["weather", "forecast", "temperature", "rain", "wind", "humidity"], my: ["မိုးလေဝသ", "အပူချိန်", "မိုး", "လေ"] }, defaultOrder: 56, favouriteEligible: true, recentEligible: true },
  { id: "sunrise-sunset", nameKey: "weatherAstronomy.sunTitle", descriptionKey: "weatherAstronomy.sunDescription", category: "weather", parentId: "weather-astronomy", route: "/weather-astronomy/sun", icon: "sunny", keywords: { en: ["sunrise", "sunset", "daylight", "solar", "golden hour", "dawn"], my: ["နေထွက်", "နေဝင်", "အလင်း"] }, defaultOrder: 57, favouriteEligible: true, recentEligible: true },
  { id: "moon-phase", nameKey: "weatherAstronomy.moonTitle", descriptionKey: "weatherAstronomy.moonDescription", category: "weather", parentId: "weather-astronomy", route: "/weather-astronomy/moon", icon: "moon", keywords: { en: ["moon", "lunar", "phase", "illumination", "full moon", "new moon"], my: ["လ", "လပြည့်", "လကွယ်"] }, defaultOrder: 58, favouriteEligible: true, recentEligible: true },
  { id: "everyday-tools", nameKey: "everydayTools.title", descriptionKey: "everydayTools.description", category: "everyday-tools", route: "/everyday-tools", icon: "time", keywords: { en: ["everyday tools", "currency converter", "world clock", "time zones"], my: ["နေ့စဉ်သုံးကိရိယာ", "ငွေလဲ", "ကမ္ဘာ့နာရီ", "အချိန်ဇုန်"] }, defaultOrder: 60, favouriteEligible: true, recentEligible: true },
  { id: "currency-converter", nameKey: "everydayTools.currency.title", descriptionKey: "everydayTools.currency.description", category: "everyday-tools", parentId: "everyday-tools", route: "/everyday-tools/currency-converter", icon: "cash-outline", keywords: { en: ["currency", "convert", "exchange", "rates", "money", "kyat", "MMK", "USD"], my: ["ငွေကြေး", "ငွေလဲ", "နှုန်း", "ကျပ်", "ဒေါ်လာ"] }, defaultOrder: 61, favouriteEligible: true, recentEligible: true },
  { id: "world-clock", nameKey: "everydayTools.worldClock.title", descriptionKey: "everydayTools.worldClock.description", category: "everyday-tools", parentId: "everyday-tools", route: "/everyday-tools/world-clock", icon: "earth-outline", keywords: { en: ["world clock", "cities", "local time", "timezone", "time zone"], my: ["ကမ္ဘာ့နာရီ", "မြို့", "ဒေသစံတော်ချိန်", "အချိန်ဇုန်"] }, defaultOrder: 62, favouriteEligible: true, recentEligible: true },
  { id: "timezone-converter", nameKey: "everydayTools.timezone.title", descriptionKey: "everydayTools.timezone.description", category: "everyday-tools", parentId: "everyday-tools", route: "/everyday-tools/timezone-converter", icon: "swap-horizontal-outline", keywords: { en: ["timezone converter", "time conversion", "local time", "DST", "daylight saving"], my: ["အချိန်ဇုန်ပြောင်း", "အချိန်ပြောင်း", "နွေရာသီအချိန်"] }, defaultOrder: 63, favouriteEligible: true, recentEligible: true },
];

const sensorTools: { id: string; nameKey: string; routeId: string; icon: FeatureDefinition["icon"]; hardware?: FeatureDefinition["hardware"]; en: string[]; my: string[] }[] = [
  { id: "compass", nameKey: "sensor.tool.compass.title", routeId: "compass", icon: "compass", hardware: "magnetometer", en: ["compass", "heading", "north", "gps"], my: ["သံလိုက်အိမ်မြောင်", "ဦးတည်ရာ"] },
  { id: "level", nameKey: "sensor.tool.level.title", routeId: "level", icon: "git-compare", hardware: "accelerometer", en: ["spirit level", "level", "bubble"], my: ["ရေချိန်", "ညီ"] },
  { id: "inclinometer", nameKey: "sensor.tool.inclinometer.title", routeId: "inclinometer", icon: "speedometer", hardware: "accelerometer", en: ["inclinometer", "incline", "tilt", "angle"], my: ["ထောင့်", "စောင်း"] },
  { id: "rotation", nameKey: "sensor.tool.rotation.title", routeId: "rotation", icon: "sync", hardware: "gyroscope", en: ["rotation", "gyroscope", "orientation"], my: ["လှည့်", "ဦးတည်မှု"] },
  { id: "motion", nameKey: "sensor.tool.motion.title", routeId: "motion", icon: "walk", hardware: "accelerometer", en: ["motion", "movement", "detector"], my: ["လှုပ်ရှားမှု"] },
  { id: "steps", nameKey: "sensor.tool.steps.title", routeId: "steps", icon: "walk", hardware: "pedometer", en: ["steps", "pedometer", "activity", "walking"], my: ["ခြေလှမ်း"] },
  { id: "vibration", nameKey: "sensor.tool.vibration.title", routeId: "vibration", icon: "pulse", hardware: "accelerometer", en: ["vibration", "motion", "meter"], my: ["တုန်ခါမှု"] },
  { id: "barometer", nameKey: "sensor.tool.barometer.title", routeId: "barometer", icon: "speedometer", hardware: "barometer", en: ["barometer", "pressure", "altitude"], my: ["လေဖိအား"] },
  { id: "magnetic", nameKey: "sensor.tool.magnetic.title", routeId: "magnetic", icon: "magnet", hardware: "magnetometer", en: ["magnetic", "field", "magnetometer"], my: ["သံလိုက်စက်ကွင်း"] },
  { id: "light", nameKey: "sensor.tool.light.title", routeId: "light", icon: "sunny", hardware: "light", en: ["light", "lux", "brightness"], my: ["အလင်း"] },
  { id: "gps", nameKey: "sensor.tool.gps.title", routeId: "gps", icon: "navigate", hardware: "location", en: ["gps", "location", "coordinates", "navigation"], my: ["တည်နေရာ"] },
  { id: "speedometer", nameKey: "sensor.tool.speedometer.title", routeId: "speedometer", icon: "speedometer", hardware: "location", en: ["speedometer", "speed", "gps", "travel"], my: ["အမြန်နှုန်း"] },
  { id: "distance", nameKey: "sensor.tool.distance.title", routeId: "distance", icon: "trail-sign", hardware: "location", en: ["distance", "tracker", "route", "gps"], my: ["အကွာအဝေး"] },
  { id: "altimeter", nameKey: "sensor.tool.altimeter.title", routeId: "altimeter", icon: "airplane", hardware: "location", en: ["altimeter", "altitude", "gps", "elevation"], my: ["အမြင့်"] },
  { id: "sound", nameKey: "sensor.tool.sound.title", routeId: "sound", icon: "mic", hardware: "microphone", en: ["sound", "noise", "decibel", "microphone"], my: ["အသံ"] },
];

sensorTools.forEach((tool, index) => {
  FEATURE_REGISTRY.push({
    id: `sensor-${tool.id}`,
    nameKey: tool.nameKey,
    descriptionKey: `sensor.tool.${tool.id}.description`,
    category: "sensors",
    parentId: "sensor",
    route: { pathname: "/sensor/[tool]", params: { tool: tool.routeId } },
    icon: tool.icon,
    keywords: { en: tool.en, my: tool.my },
    defaultOrder: 41 + index,
    favouriteEligible: true,
    recentEligible: true,
    hardware: tool.hardware,
  });
});

const utilityTools: { id: string; nameKey: string; route: string; icon: FeatureDefinition["icon"]; en: string[]; my: string[] }[] = [
  { id: "phone-info", nameKey: "utilities.phone-info.title", route: "/utilities/phone-info", icon: "phone-portrait", en: ["phone info", "device", "system", "specifications"], my: ["ဖုန်းအချက်အလက်", "စက်"] },
  { id: "network", nameKey: "utilities.network.title", route: "/utilities/network", icon: "globe", en: ["network", "internet", "connectivity", "monitor"], my: ["ကွန်ယက်", "အင်တာနက်"] },
  { id: "speed-test", nameKey: "utilities.speed-test.title", route: "/utilities/speed-test", icon: "speedometer", en: ["internet", "speed test", "download", "upload", "network"], my: ["အင်တာနက်", "မြန်နှုန်း"] },
  { id: "battery", nameKey: "utilities.battery.title", route: "/utilities/battery", icon: "battery-charging", en: ["battery", "battery monitor", "power"], my: ["ဘက်ထရီ"] },
  { id: "diagnostics", nameKey: "utilities.diagnostics.title", route: "/utilities/diagnostics", icon: "hardware-chip", en: ["hardware", "diagnostics", "sensor", "device"], my: ["စက်စစ်ဆေး"] },
  { id: "flashlight", nameKey: "utilities.flashlight.title", route: "/utilities/flashlight", icon: "flashlight", en: ["flashlight", "torch", "led", "light"], my: ["ဓာတ်မီး", "မီး"] },
  { id: "screen-light", nameKey: "utilities.screen-light.title", route: "/utilities/screen-light", icon: "sunny", en: ["screen light", "flashlight", "brightness"], my: ["အလင်း", "ဖန်သားပြင်"] },
];

utilityTools.forEach((tool, index) => {
  FEATURE_REGISTRY.push({
    id: `utility-${tool.id}`,
    nameKey: tool.nameKey,
    descriptionKey: `utilities.${tool.id}.short-description`,
    category: "utilities",
    parentId: "utilities",
    route: tool.route,
    icon: tool.icon,
    keywords: { en: tool.en, my: tool.my },
    defaultOrder: 51 + index,
    favouriteEligible: true,
    recentEligible: true,
  });
});

export const FEATURE_MAP = new Map(FEATURE_REGISTRY.map((feature) => [feature.id, feature]));

export function getFeature(featureId: string): FeatureDefinition | undefined {
  return FEATURE_MAP.get(featureId);
}
