import { Redirect } from "expo-router";

/**
 * Legacy route (favourites, recents and completion notifications): Downloaded
 * Media now lives in the Library tab of the unified Downloads screen.
 */
export default function MediaLibraryRoute() {
  return (
    <Redirect href={{ pathname: "/media-tools/downloads", params: { tab: "library" } }} />
  );
}
