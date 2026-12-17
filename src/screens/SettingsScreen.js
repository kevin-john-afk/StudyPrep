import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View as NativeView } from 'react-native';
import {
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedView as View,
  useTheme,
} from '../theme/ThemeRuntime';
import AppIcon from '../components/AppIcon';
import { useAudio } from '../lib/AudioRuntime';
import { interaction, palette } from '../theme/designTokens';
import useReducedMotion from '../hooks/useReducedMotion';
import useResponsiveLayout from '../hooks/responsive';
import { loadStoredSession } from '../lib/studyPrepApi';
import { DEVELOPERS, PROJECT, developerInitials } from '../config/developers';

function SettingsToggle({ title, enabled, onChange, desktop = false }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: enabled }}
      onPress={() => onChange?.(!enabled)}
      style={({ pressed, hovered }) => [
        styles.toggle,
        hovered && styles.toggleHovered,
        pressed && interaction.pressed,
      ]}
    >
      {({ focused }) => (
        <>
          <View style={styles.toggleCopy}>
            <Text style={[styles.toggleTitle, desktop && styles.toggleTitleDesktop]}>
              {title}
            </Text>
          </View>
          <View style={[styles.toggleTrack, enabled && styles.toggleTrackOn]}>
            <NativeView style={[styles.toggleThumb, enabled && styles.toggleThumbOn]} />
            {focused ? (
              <NativeView
                pointerEvents="none"
                style={[styles.toggleTrackFocusRing, { borderColor: theme.focus }]}
              />
            ) : null}
          </View>
        </>
      )}
    </Pressable>
  );
}

function AppearanceControls({ mode, systemThemeName, onChange, desktop = false }) {
  const followsSystem = mode === 'system';
  const darkModeEnabled = followsSystem
    ? systemThemeName === 'dark'
    : mode === 'dark';

  return (
    <View style={styles.controls}>
      <SettingsToggle
        title="Dark mode"
        enabled={darkModeEnabled}
        onChange={(enabled) => onChange?.(enabled ? 'dark' : 'light')}
        desktop={desktop}
      />
      <View style={styles.divider} />
      <SettingsToggle
        title="Follow device appearance"
        desktop={desktop}
        enabled={followsSystem}
        onChange={(enabled) => {
          if (enabled) onChange?.('system');
          else onChange?.(darkModeEnabled ? 'dark' : 'light');
        }}
      />
    </View>
  );
}

function SettingsAction({ icon, title, onPress, desktop = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.action,
        hovered && interaction.hovered,
        focused && interaction.focus,
        pressed && interaction.pressed,
      ]}
    >
      <View style={styles.actionIcon}>
        <AppIcon name={icon} size={18} color="#5d38c7" />
      </View>
      <View style={styles.actionCopy}>
        <Text style={[styles.actionTitle, desktop && styles.actionTitleDesktop]}>{title}</Text>
      </View>
      <AppIcon name="arrow-right" size={16} color="#87779d" />
    </Pressable>
  );
}

function describeCloudAccount(isLoading, session) {
  if (isLoading) return 'Checking cloud account…';
  if (session) return 'Cloud account connected';
  return 'Cloud account not connected';
}

export default function SettingsScreen({
  themeMode = 'light',
  systemThemeName = 'light',
  onThemeModeChange,
  themeSaveMessage = '',
  onOpenMaterials,
  onOpenCloudSettings,
}) {
  const layout = useResponsiveLayout();
  const reducedMotion = useReducedMotion();
  const {
    tapSoundsEnabled,
    ambientEnabled,
    audioSaveMessage,
    setTapSoundsEnabled,
    setAmbientEnabled,
  } = useAudio();
  const [cloudSession, setCloudSession] = useState(null);
  const [cloudSessionLoading, setCloudSessionLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadStoredSession()
      .then((session) => {
        if (active) setCloudSession(session?.token ? session : null);
      })
      .finally(() => {
        if (active) setCloudSessionLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        {
          paddingHorizontal: layout.pagePadding,
          paddingBottom: 116,
          maxWidth: layout.desktop ? 720 : layout.contentMaxWidth,
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <AppIcon name="settings-2" size={20} color="#5d38c7" />
        </View>
        <View style={styles.headerCopy}>
          <Text style={[styles.eyebrow, layout.desktop && styles.eyebrowDesktop]}>
            PERSONALIZE STUDYPREP
          </Text>
          <Text style={[styles.pageTitle, layout.desktop && styles.pageTitleDesktop]}>
            Settings
          </Text>
        </View>
      </View>

      <View style={styles.cloudAccountCard}>
        <View style={styles.cloudAccountHeading}>
          <View style={styles.cloudAccountIcon}>
            <AppIcon name="cloud" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cloudAccountCopy}>
            <Text style={[styles.cloudAccountTitle, layout.desktop && styles.cloudAccountTitleDesktop]}>
              {describeCloudAccount(cloudSessionLoading, cloudSession)}
            </Text>
            {cloudSession?.user?.email ? (
              <Text
                numberOfLines={1}
                style={[styles.cloudAccountEmail, layout.desktop && styles.cloudAccountEmailDesktop]}
              >
                {cloudSession.user.email}
              </Text>
            ) : null}
          </View>
        </View>
        <Text style={[styles.cloudAccountNotice, layout.desktop && styles.cloudAccountNoticeDesktop]}>
          Gemini is restricted to 18+ professional/business learning, with explicit consent for each request.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cloud account & AI settings"
          onPress={onOpenCloudSettings}
          style={({ pressed, hovered, focused }) => [
            styles.cloudSettingsButton,
            hovered && styles.cloudSettingsButtonHovered,
            focused && interaction.focus,
            pressed && interaction.pressed,
          ]}
        >
          <Text
            style={[
              styles.cloudSettingsButtonText,
              layout.desktop && styles.cloudSettingsButtonTextDesktop,
            ]}
          >
            Cloud account &amp; AI settings
          </Text>
        </Pressable>
      </View>

      <View style={styles.accountCard}>
        <SettingsAction
          icon="book-open-text"
          title="Your materials"
          onPress={onOpenMaterials}
          desktop={layout.desktop}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeading}>
          <View style={styles.cardIcon}>
            <AppIcon name="sun" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cardCopy}>
            <Text style={[styles.cardTitle, layout.desktop && styles.cardTitleDesktop]}>
              Appearance
            </Text>
          </View>
        </View>
        <AppearanceControls
          mode={themeMode}
          systemThemeName={systemThemeName}
          onChange={onThemeModeChange}
          desktop={layout.desktop}
        />
        {themeSaveMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {themeSaveMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeading}>
          <View style={styles.cardIcon}>
            <AppIcon name="volume-2" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cardCopy}>
            <Text style={[styles.cardTitle, layout.desktop && styles.cardTitleDesktop]}>
              Sound
            </Text>
          </View>
        </View>
        <SettingsToggle
          title="Tap sound cues"
          enabled={tapSoundsEnabled}
          onChange={setTapSoundsEnabled}
          desktop={layout.desktop}
        />
        <View style={styles.divider} />
        <SettingsToggle
          title="Ambient background"
          enabled={ambientEnabled}
          onChange={setAmbientEnabled}
          desktop={layout.desktop}
        />
        {audioSaveMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {audioSaveMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.accessibilityCard}>
        <View style={styles.accessibilityIcon}>
          <AppIcon name="accessibility" size={18} color="#5d38c7" />
        </View>
        <View style={styles.accessibilityCopy}>
          <Text style={[styles.accessibilityTitle, layout.desktop && styles.accessibilityTitleDesktop]}>
            Motion &amp; accessibility
          </Text>
        </View>
        <Text style={[styles.preferenceValue, layout.desktop && styles.preferenceValueDesktop]}>
          {reducedMotion ? 'Reduced' : 'Standard'}
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeading}>
          <View style={styles.cardIcon}>
            <AppIcon name="users-round" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cardCopy}>
            <Text style={[styles.cardTitle, layout.desktop && styles.cardTitleDesktop]}>
              About the developers
            </Text>
          </View>
        </View>
        <View style={[styles.developerList, layout.desktop && styles.developerListDesktop]}>
          {DEVELOPERS.map((developer, index) => (
            <View
              key={developer.name}
              style={[styles.developerRow, layout.desktop && styles.developerRowDesktop]}
            >
              {developer.photo ? (
                <Image
                  accessibilityIgnoresInvertColors
                  source={developer.photo}
                  style={[styles.developerPhoto, layout.desktop && styles.developerPhotoDesktop]}
                />
              ) : (
                <View
                  style={[
                    styles.developerAvatar,
                    layout.desktop && styles.developerAvatarDesktop,
                    index % 2 === 1 && styles.developerAvatarAlternate,
                  ]}
                >
                  <Text
                    style={[
                      styles.developerInitials,
                      layout.desktop && styles.developerInitialsDesktop,
                    ]}
                  >
                    {developerInitials(developer.name)}
                  </Text>
                </View>
              )}
              <View style={styles.developerCopy}>
                <Text style={[styles.developerName, layout.desktop && styles.developerNameDesktop]}>
                  {developer.name}
                </Text>
                {developer.roles.length ? (
                  <Text
                    style={[styles.developerRole, layout.desktop && styles.developerRoleDesktop]}
                  >
                    {developer.roles.join(' · ')}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
        <View style={styles.divider} />
        <Text style={[styles.aboutMeta, layout.desktop && styles.aboutMetaDesktop]}>
          {`${PROJECT.name} v${PROJECT.version} · ${PROJECT.course}`}
        </Text>
        <Text style={[styles.aboutMeta, layout.desktop && styles.aboutMetaDesktop]}>
          {PROJECT.stack}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  page: { width: '100%', alignSelf: 'center', paddingTop: 22, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 3 },
  headerIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#f0eafd',
  },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: {
    color: '#806d9b',
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 1.15,
  },
  pageTitle: {
    color: '#27193c',
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginTop: 3,
  },
  card: {
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 16,
    backgroundColor: '#fbfafc',
  },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#f0eafd',
  },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: '#372a45', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  controls: { gap: 2 },
  toggle: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 7,
    borderRadius: 11,
  },
  toggleHovered: { backgroundColor: '#f7f4fa' },
  toggleCopy: { flex: 1, minWidth: 0 },
  toggleTitle: { color: '#372a45', fontSize: 11, lineHeight: 15, fontWeight: '800' },
  toggleTrack: {
    position: 'relative',
    width: 48,
    height: 28,
    justifyContent: 'center',
    padding: 3,
    borderWidth: 1,
    borderColor: '#ded6e9',
    borderRadius: 14,
    backgroundColor: '#efebf4',
  },
  toggleTrackFocusRing: {
    position: 'absolute',
    top: -4,
    right: -4,
    bottom: -4,
    left: -4,
    borderWidth: 2,
    borderRadius: 18,
  },
  toggleTrackOn: { borderColor: palette.brand, backgroundColor: palette.brand },
  toggleThumb: {
    width: 20,
    height: 20,
    alignSelf: 'flex-start',
    borderRadius: 10,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 2,
    elevation: 1,
  },
  toggleThumbOn: { alignSelf: 'flex-end' },
  divider: { height: 1, backgroundColor: '#f0ebf4' },
  message: { color: '#a32242', fontSize: 9, lineHeight: 14, fontWeight: '700' },
  cloudAccountCard: {
    padding: 14,
    gap: 9,
    borderWidth: 1,
    borderColor: '#e8e0f0',
    borderRadius: 16,
    backgroundColor: '#fbf9fd',
  },
  cloudAccountHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cloudAccountIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#f0eafd',
  },
  cloudAccountCopy: { flex: 1, minWidth: 0 },
  cloudAccountTitle: { color: '#251a36', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  cloudAccountEmail: { color: '#5c4b73', fontSize: 10, lineHeight: 14, marginTop: 3 },
  cloudAccountNotice: { color: '#6d617b', fontSize: 9, lineHeight: 14 },
  cloudSettingsButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#f0eafd',
  },
  cloudSettingsButtonHovered: { backgroundColor: '#e9e0f5' },
  cloudSettingsButtonText: {
    color: '#5d38c7',
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  accountCard: {
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 16,
    backgroundColor: '#fff',
  },
  action: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 8,
  },
  actionIcon: {
    width: 39,
    height: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#f0eafd',
  },
  actionCopy: { flex: 1, minWidth: 0 },
  actionTitle: { color: '#372a45', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  accessibilityCard: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#f7f4fa',
  },
  accessibilityIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: '#ebe3f8',
  },
  accessibilityCopy: { flex: 1, minWidth: 0 },
  accessibilityTitle: { color: '#49395a', fontSize: 10, lineHeight: 14, fontWeight: '800' },
  preferenceValue: { color: '#6d5a84', fontSize: 8, lineHeight: 12, fontWeight: '800' },
  developerList: { gap: 4 },
  developerRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 5,
  },
  developerAvatar: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: '#f0eafd',
  },
  developerAvatarAlternate: { backgroundColor: '#e7f1f2' },
  developerPhoto: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#efeaf5' },
  developerInitials: { color: '#5d38c7', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  developerCopy: { flex: 1, minWidth: 0 },
  developerName: { color: '#372a45', fontSize: 11, lineHeight: 15, fontWeight: '800' },
  developerRole: { color: '#6d5a84', fontSize: 9, lineHeight: 13, marginTop: 2 },
  aboutMeta: { color: '#6d5a84', fontSize: 9, lineHeight: 13 },
  // Desktop only: same palette, larger scale and a wider grid, because the
  // phone sizes read as footnotes on a 1300px window.
  eyebrowDesktop: { fontSize: 11, lineHeight: 15 },
  pageTitleDesktop: { fontSize: 30, lineHeight: 36 },
  cardTitleDesktop: { fontSize: 15, lineHeight: 20 },
  developerListDesktop: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 2 },
  developerRowDesktop: { width: '48%', minHeight: 52 },
  developerAvatarDesktop: { width: 44, height: 44, borderRadius: 22 },
  developerInitialsDesktop: { fontSize: 13 },
  developerPhotoDesktop: { width: 44, height: 44, borderRadius: 22 },
  developerNameDesktop: { fontSize: 14, lineHeight: 19 },
  developerRoleDesktop: { fontSize: 12, lineHeight: 16 },
  aboutMetaDesktop: { fontSize: 12, lineHeight: 17 },
  toggleTitleDesktop: { fontSize: 14, lineHeight: 19 },
  actionTitleDesktop: { fontSize: 14, lineHeight: 19 },
  cloudAccountTitleDesktop: { fontSize: 15, lineHeight: 20 },
  cloudAccountEmailDesktop: { fontSize: 12, lineHeight: 16 },
  cloudAccountNoticeDesktop: { fontSize: 12, lineHeight: 18 },
  cloudSettingsButtonTextDesktop: { fontSize: 13, lineHeight: 18 },
  accessibilityTitleDesktop: { fontSize: 13, lineHeight: 17 },
  preferenceValueDesktop: { fontSize: 11, lineHeight: 15 },
});
