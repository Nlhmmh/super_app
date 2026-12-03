import PlaylistManagerScreen from "@/components/music/PlaylistManagerScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function MusicPlaylistsRoute() {
  useFeatureUsage("music-playlists");
  return <PlaylistManagerScreen />;
}
