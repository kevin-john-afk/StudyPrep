import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

/**
 * Last-resort screen for unexpected render errors.
 *
 * Without this, a component that throws while a screen changes unmounts the
 * whole React tree, which leaves an empty app root: on a phone in dark mode
 * that is an apparently "black screen" with no way back. The fallback uses
 * plain react-native primitives (never the themed wrappers) so a failure in
 * the theme runtime cannot take it down as well.
 */
export default class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.handleRetry = this.handleRetry.bind(this);
    this.handleReload = this.handleReload.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    const detail = {
      message: typeof error?.message === "string" ? error.message : String(error),
      stack: error?.stack || "",
      componentStack: info?.componentStack || "",
    };
    if (typeof console !== "undefined" && typeof console.error === "function") {
      console.error("StudyPrep screen error", detail.message, detail);
    }
    if (Platform.OS === "web" && typeof window !== "undefined") {
      // Available in the browser console for reporting: window.__studyprepLastError
      window.__studyprepLastError = detail;
    }
  }

  handleRetry() {
    this.setState({ error: null });
  }

  handleReload() {
    if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.reload) {
      window.location.reload();
      return;
    }
    this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const message =
      typeof error?.message === "string" && error.message.trim()
        ? error.message.trim()
        : "An unexpected error stopped this screen from loading.";
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.card}>
          <Text style={styles.eyebrow}>STUDYPREP</Text>
          <Text style={styles.title}>This screen could not load</Text>
          <Text style={styles.body}>
            Your saved materials are still on this device. Nothing was deleted.
            Go back to try the screen again, or reload the app if the problem
            repeats.
          </Text>
          <View style={styles.detailCard}>
            <Text style={styles.detailLabel}>DETAILS</Text>
            <Text selectable style={styles.detailText}>
              {message}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back and try again"
            onPress={this.handleRetry}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>Go back and try again</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reload StudyPrep"
            onPress={this.handleReload}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Reload StudyPrep</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#eeeaf5" },
  card: {
    flexGrow: 1,
    justifyContent: "center",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.3,
    fontWeight: "800",
    color: "#7e6c9a",
    marginBottom: 8,
  },
  title: { fontSize: 24, lineHeight: 31, fontWeight: "800", color: "#26163e" },
  body: { fontSize: 14, lineHeight: 21, color: "#5d4b72", marginTop: 10 },
  detailCard: {
    marginTop: 18,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e0d6ee",
    backgroundColor: "#fff",
  },
  detailLabel: {
    fontSize: 9,
    letterSpacing: 1.1,
    fontWeight: "800",
    color: "#7e6c9a",
    marginBottom: 6,
  },
  detailText: { fontSize: 13, lineHeight: 19, color: "#3d2b54" },
  primaryButton: {
    marginTop: 22,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: "#5921db",
  },
  primaryButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  secondaryButton: {
    marginTop: 10,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: "#efe7fb",
  },
  secondaryButtonText: { color: "#5523bf", fontSize: 14, fontWeight: "800" },
});
