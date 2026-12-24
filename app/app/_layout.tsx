import React, { useEffect } from "react";
import { Slot, SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "$/context/AuthContext";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { usePushRegistration } from "@/src/hooks/usePushRegistration";
import { initSentry } from "@/src/sentry/sentry";
import { SentryErrorBoundary } from "@/src/sentry/SentryErrorBoundary";
import { NavigationBreadcrumbs } from "@/src/sentry/NavigationBreadcrumbs";
import '../global.css';


// Initialize Sentry once, before any provider mounts, so uncaught JS errors
// from the very first render are captured. initSentry() guards against
// re-initialization and is a no-op when no SENTRY_DSN is configured.
initSentry();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AppShell() {
  // Must live inside AuthProvider so the token is only registered for a
  // signed-in user (the backend ties the token to that user).
  usePushRegistration();

  return (
    <>
      <StatusBar style="auto" />
      {/* Breadcrumbs for expo-router navigation changes, so Sentry knows the
          screen the user was on before a crash. */}
      <NavigationBreadcrumbs />
      <Slot />
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.preventAutoHideAsync();
  }, []);

  const [fontsLoaded, fontError] = useFonts({
    inter_regular: Inter_400Regular,
    inter_medium: Inter_500Medium,
    inter_semi: Inter_600SemiBold,
    inter_bold: Inter_700Bold,
  });

  useEffect(() => {
    // Hide the native splash when fonts are ready OR failed — otherwise a font
    // error leaves the app stuck on the splash forever.
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {/* Capture React component errors via Sentry and show a fallback UI
              instead of crashing the whole app. Wraps the Slot/content. */}
          <SentryErrorBoundary>
            <AppShell />
          </SentryErrorBoundary>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
