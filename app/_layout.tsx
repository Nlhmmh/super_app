import Pad from "@/components/Pad";
import { AudioPlayerProvider } from "@/contexts/AudioPlayerContext";
import { CountryCodeProvider } from "@/contexts/CountryCodeContext";
import { FavouriteStationsProvider } from "@/contexts/FavouriteStationsContext";
import { LanguageCodeProvider } from "@/contexts/LanguageCodeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { UserProvider } from "@/contexts/UserContext";
import { initI18n } from "@/i18n";
import { ThemeProvider, useTheme } from "@/theme/ThemeContext";
import { setAudioModeAsync } from "expo-audio";
import { Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import MusicPlaybackOverlayContainer from "@/components/music/MusicPlaybackOverlayContainer";
import { FeaturePreferencesProvider } from "@/contexts/FeaturePreferencesContext";
import { WeatherAstronomyProvider } from "@/contexts/WeatherAstronomyContext";
import { DownloadManagerProvider } from "@/contexts/DownloadManagerContext";
import { InteractionPreferencesProvider } from "@/contexts/InteractionPreferencesContext";
import { AIAssistantProvider } from "@/contexts/AIAssistantContext";
import { MusicTaggingProvider } from "@/contexts/MusicTaggingContext";
import { cinemaColors } from "@/theme/cinemaTokens";

export default function StackLayout() {
  useEffect(() => {
    initI18n();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <InteractionPreferencesProvider>
            <AppContent />
          </InteractionPreferencesProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Safe-area frame and status bar. Route-aware so the Video Player's dark
 * cinematic surface (both themes) has matching strips and light icons;
 * isolated so navigation does not re-render the provider tree.
 */
function RouteSafeArea({ children }: { children: ReactNode }) {
  const { theme, scheme } = useTheme();
  const pathname = usePathname();
  const { id: videoId } = useGlobalSearchParams<{ id?: string }>();
  const cinema = pathname === "/media-tools/player" && Boolean(videoId);
  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{
        flex: 1,
        backgroundColor: cinema ? cinemaColors.background : theme.background,
      }}
    >
      <StatusBar style={cinema || scheme === "dark" ? "light" : "dark"} />
      {children}
    </SafeAreaView>
  );
}

function AppContent() {
  const { theme } = useTheme();

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "duckOthers",
      interruptionModeAndroid: "duckOthers",
    }).catch((error) => {
      console.error("Failed to configure audio mode:", error);
    });
  }, []);

  return (
    <UserProvider>
      <LanguageProvider>
        <CountryCodeProvider>
          <LanguageCodeProvider>
            <FavouriteStationsProvider>
              <AudioPlayerProvider>
                <FeaturePreferencesProvider>
                  <WeatherAstronomyProvider>
                    <AIAssistantProvider>
                      <MusicTaggingProvider>
                      <View style={{ flex: 1 }}>
                        <RouteSafeArea>
                          <Pad height={5} />
                          <DownloadManagerProvider>
                            <Stack
                              screenOptions={{
                                headerShown: false,
                                contentStyle: {
                                  backgroundColor: theme.background,
                                },
                              }}
                            >
                              <Stack.Screen
                                name="search"
                                options={{
                                  presentation: "modal",
                                  animation: "slide_from_bottom",
                                }}
                              />
                              <Stack.Screen
                                name="dashboard"
                                options={{
                                  presentation: "modal",
                                  animation: "slide_from_bottom",
                                }}
                              />
                              <Stack.Screen
                                name="favourites"
                                options={{
                                  presentation: "modal",
                                  animation: "slide_from_bottom",
                                }}
                              />
                            </Stack>
                          </DownloadManagerProvider>
                        </RouteSafeArea>
                        <MusicPlaybackOverlayContainer />
                      </View>
                      </MusicTaggingProvider>
                    </AIAssistantProvider>
                  </WeatherAstronomyProvider>
                </FeaturePreferencesProvider>
              </AudioPlayerProvider>
            </FavouriteStationsProvider>
          </LanguageCodeProvider>
        </CountryCodeProvider>
      </LanguageProvider>
    </UserProvider>
  );
}
