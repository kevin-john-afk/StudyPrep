import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Image as NativeImage, Platform, StyleSheet } from 'react-native';
import {
  ThemedImage as Image,
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedTextInput as TextInput,
  ThemedView as View,
} from '../theme/ThemeRuntime';
import AppIcon from '../components/AppIcon';
import { interaction, palette, radii } from '../theme/designTokens';
import useResponsiveLayout from '../hooks/responsive';
import {
  clearStoredSession,
  deleteProfileAvatar,
  getProfile,
  isApiConfigured,
  loadStoredSession,
  updateProfile,
  uploadProfileAvatar,
} from '../lib/studyPrepApi';
import {
  PROFILE_NAME_STORAGE_KEY,
  profileAvatarCacheKey,
} from '../lib/profileStorage';

const MAX_PROFILE_NAME_LENGTH = 32;
const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_AVATAR_BYTES = 128 * 1024;
const AVATAR_RESIZE_STEPS = [
  { maxDimension: 256, compress: 0.68 },
  { maxDimension: 224, compress: 0.56 },
  { maxDimension: 192, compress: 0.44 },
  { maxDimension: 160, compress: 0.32 },
];

function getImageDimensions(uri) {
  return new Promise((resolve, reject) => {
    NativeImage.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

async function optimizeProfilePicture(uri) {
  const { width, height } = await getImageDimensions(uri);
  if (!width || !height) throw new Error('Could not read the selected picture.');

  for (const step of AVATAR_RESIZE_STEPS) {
    const ratio = Math.min(1, step.maxDimension / Math.max(width, height));
    const resizedWidth = Math.max(1, Math.round(width * ratio));
    const resizedHeight = Math.max(1, Math.round(height * ratio));
    const optimized = await manipulateAsync(
      uri,
      [{ resize: { width: resizedWidth, height: resizedHeight } }],
      { compress: step.compress, format: SaveFormat.JPEG, base64: true },
    );
    const estimatedBytes = Math.ceil((optimized.base64?.length || 0) * 0.75);
    if (optimized.base64 && estimatedBytes <= MAX_AVATAR_BYTES) return optimized;
  }

  throw new Error('Could not reduce that photo below 128 KB. Choose another image.');
}

export default function ProfileSettings({
  profilePicture,
  onProfilePictureChange,
  onBack,
  onOpenCloudSettings,
  savedCount = null,
  completedLectureCount = 0,
}) {
  const layout = useResponsiveLayout();
  const [displayName, setDisplayName] = useState('Learner');
  const [nameDraft, setNameDraft] = useState('Learner');
  const [loadingName, setLoadingName] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [session, setSession] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingPicture, setSavingPicture] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutMessage, setSignOutMessage] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [pictureMessage, setPictureMessage] = useState('');
  const [profileSyncMessage, setProfileSyncMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const [storedName, storedSession] = await Promise.all([
          AsyncStorage.getItem(PROFILE_NAME_STORAGE_KEY).catch(() => null),
          loadStoredSession(),
        ]);
        if (!active) return;
        if (typeof storedName === 'string' && storedName.trim()) {
          const normalizedName = storedName.trim().slice(0, MAX_PROFILE_NAME_LENGTH);
          setDisplayName(normalizedName);
          setNameDraft(normalizedName);
        }
        setSession(storedSession);
        setLoadingName(false);

        if (!storedSession?.token || !storedSession?.user?.id) {
          onProfilePictureChange?.(null);
          return;
        }

        const cacheKey = profileAvatarCacheKey(storedSession.user.id);
        const cachedPicture = await AsyncStorage.getItem(cacheKey).catch(() => null);
        if (active && cachedPicture) onProfilePictureChange?.(cachedPicture);
        if (!isApiConfigured()) {
          setProfileSyncMessage('Cloud profile is unavailable in this build.');
          return;
        }

        const response = await getProfile(storedSession.token);
        if (!active) return;
        const profile = response?.profile;
        if (typeof profile?.displayName === 'string' && profile.displayName.trim()) {
          const normalizedName = profile.displayName.trim().slice(0, MAX_PROFILE_NAME_LENGTH);
          setDisplayName(normalizedName);
          setNameDraft(normalizedName);
          await AsyncStorage.setItem(PROFILE_NAME_STORAGE_KEY, normalizedName).catch(() => {});
        }
        const picture = profile?.avatarDataUrl || null;
        if (picture) await AsyncStorage.setItem(cacheKey, picture).catch(() => {});
        else await AsyncStorage.removeItem(cacheKey).catch(() => {});
        onProfilePictureChange?.(picture);
        setProfileSyncMessage('');
      } catch {
        if (active) {
          setProfileSyncMessage('Could not refresh your account profile. Showing saved details when available.');
        }
      } finally {
        if (active) {
          setLoadingName(false);
          setLoadingProfile(false);
        }
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [onProfilePictureChange]);

  async function signOut() {
    setSignOutMessage('');
    setSigningOut(true);
    try {
      await clearStoredSession();
      setSession(null);
      setProfileSyncMessage('');
      setPictureMessage('');
      setSignOutMessage('');
      // Clear the avatar shown elsewhere in the app; it belongs to the account.
      onProfilePictureChange?.(null);
    } catch {
      setSignOutMessage('Could not sign out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  async function saveProfileName() {
    const normalizedName = nameDraft.trim().replace(/\s+/g, ' ').slice(0, MAX_PROFILE_NAME_LENGTH);
    if (!normalizedName) {
      setNameDraft(displayName);
      setSaveMessage('Enter a name before saving.');
      return;
    }

    setSavingName(true);
    setSaveMessage('');
    try {
      await AsyncStorage.setItem(PROFILE_NAME_STORAGE_KEY, normalizedName);
      setDisplayName(normalizedName);
      setNameDraft(normalizedName);
      if (session?.token && isApiConfigured()) {
        try {
          await updateProfile(session.token, normalizedName);
          setSaveMessage('Saved to your account and this device.');
        } catch (error) {
          setSaveMessage(`Saved on this device, but account sync failed: ${error.message}`);
        }
      } else {
        setSaveMessage('Saved on this device. Sign in to make it part of your account profile.');
      }
    } catch {
      setSaveMessage('Could not save your profile name. Try again.');
    } finally {
      setSavingName(false);
    }
  }

  async function chooseProfilePicture() {
    if (!session?.token) {
      setPictureMessage('Connect a cloud account first to upload a profile picture.');
      return;
    }
    if (!isApiConfigured()) {
      setPictureMessage('Cloud profile uploads are not configured in this build.');
      return;
    }

    setSavingPicture(true);
    setPictureMessage('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) throw new Error('Choose an image file to continue.');
      if (asset.size && asset.size > MAX_SOURCE_IMAGE_BYTES) {
        throw new Error('Choose a picture smaller than 20 MB.');
      }
      if (asset.mimeType && !asset.mimeType.toLowerCase().startsWith('image/')) {
        throw new Error('Choose a JPEG, PNG, or WebP image.');
      }

      const optimized = await optimizeProfilePicture(asset.uri);
      const response = await uploadProfileAvatar(session.token, optimized.uri);
      const picture = response?.profile?.avatarDataUrl ||
        (optimized.base64 ? `data:image/jpeg;base64,${optimized.base64}` : null);
      if (!picture) throw new Error('The upload completed, but the picture preview was missing.');

      await AsyncStorage.setItem(profileAvatarCacheKey(session.user.id), picture);
      onProfilePictureChange?.(picture);
      setPictureMessage('Picture saved to your account. Only accepted friends can view it.');
      setProfileSyncMessage('');
      if (Platform.OS === 'web' && optimized.uri?.startsWith('blob:')) {
        window.URL.revokeObjectURL(optimized.uri);
      }
    } catch (error) {
      setPictureMessage(error?.message || 'Could not upload the profile picture. Try again.');
    } finally {
      setSavingPicture(false);
    }
  }

  async function removeProfilePicture() {
    if (!session?.token || !profilePicture) return;
    setSavingPicture(true);
    setPictureMessage('');
    try {
      await deleteProfileAvatar(session.token);
      await AsyncStorage.removeItem(profileAvatarCacheKey(session.user.id));
      onProfilePictureChange?.(null);
      setPictureMessage('Profile picture removed from your account.');
    } catch (error) {
      setPictureMessage(error?.message || 'Could not remove the profile picture. Try again.');
    } finally {
      setSavingPicture(false);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        {
          paddingHorizontal: layout.pagePadding,
          paddingBottom: 42,
          maxWidth: layout.contentMaxWidth,
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          onPress={onBack}
          style={({ pressed, hovered, focused }) => [
            styles.backButton,
            hovered && interaction.hovered,
            focused && interaction.focus,
            pressed && interaction.pressed,
          ]}
        >
          <AppIcon name="arrow-left" size={18} color="#5030b7" />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>YOUR PROFILE</Text>
          <Text style={styles.pageTitle}>Profile</Text>
          <Text style={styles.pageSubtitle}>Manage your profile and see your learning progress.</Text>
        </View>
      </View>

      <View style={styles.profileCard}>
        <View
          style={styles.avatar}
          accessibilityRole="image"
          accessibilityLabel={profilePicture ? 'Profile picture' : 'Default profile picture'}
        >
          {profilePicture ? (
            <Image source={{ uri: profilePicture }} style={styles.avatarImage} />
          ) : (
            <AppIcon name="user-round" size={27} color="#fff" />
          )}
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileEyebrow}>LEARNER PROFILE</Text>
          <Text numberOfLines={1} style={styles.profileName}>{displayName}</Text>
          <Text style={styles.profileMeta}>{session ? 'Account profile' : 'Saved on this device'}</Text>
        </View>
      </View>

      <View style={styles.profileProgressCard}>
        <View style={styles.profileProgressHeading}>
          <View style={styles.progressCopy}>
            <Text style={styles.progressTitle}>Your progress</Text>
            <Text style={styles.progressSubtitle}>A snapshot of your StudyPrep activity.</Text>
          </View>
          <View style={styles.progressIcon}>
            <AppIcon name="chart-no-axes-column-increasing" size={18} color="#5d38c7" />
          </View>
        </View>
        <View style={styles.profileProgressStats}>
          <View style={styles.profileProgressStat}>
            <Text style={styles.profileProgressValue}>{completedLectureCount}</Text>
            <Text style={styles.profileProgressLabel}>Finished lectures</Text>
          </View>
          <View style={styles.profileProgressStat}>
            <Text style={styles.profileProgressValue}>{savedCount === null ? '—' : savedCount}</Text>
            <Text style={styles.profileProgressLabel}>Saved materials</Text>
          </View>
        </View>
        <Text style={styles.profileProgressNote}>
          Finished built-in lectures are saved locally or synced with your account. Study time and streaks are not tracked.
        </Text>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Profile picture</Text>
        <Text style={styles.sectionCaption}>{session ? 'ACCOUNT' : 'OPTIONAL'}</Text>
      </View>
      <View style={styles.pictureCard}>
        <View style={styles.pictureCardIntro}>
          <View style={styles.pictureCardIcon}>
            <AppIcon name="image" size={18} color="#5d38c7" />
          </View>
          <View style={styles.pictureCardCopy}>
            <Text style={styles.pictureCardTitle}>{profilePicture ? 'Update your photo' : 'Add a photo'}</Text>
            <Text style={styles.pictureCardHint}>JPEG, PNG, WebP or HEIC · resized to 256 px max and compressed to 128 KB or less before upload.</Text>
          </View>
        </View>
        {loadingProfile ? (
          <Text style={styles.accountStatus}>Checking your account…</Text>
        ) : !session?.token ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Connect a cloud account to upload a profile picture"
            onPress={onOpenCloudSettings}
            style={({ pressed, hovered, focused }) => [
              styles.connectAccountButton,
              hovered && styles.connectAccountButtonHovered,
              focused && interaction.focus,
              pressed && interaction.pressed,
            ]}
          >
            <AppIcon name="cloud" size={16} color="#fff" />
            <Text style={styles.connectAccountText}>Connect cloud account</Text>
          </Pressable>
        ) : !isApiConfigured() ? (
          <Text style={styles.accountStatus}>Cloud profile upload is unavailable in this build.</Text>
        ) : (
          <View style={styles.pictureActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={profilePicture ? 'Change profile picture' : 'Upload profile picture'}
              accessibilityState={{ disabled: savingPicture }}
              disabled={savingPicture}
              onPress={chooseProfilePicture}
              style={({ pressed, hovered, focused }) => [
                styles.uploadPictureButton,
                hovered && !savingPicture && styles.uploadPictureButtonHovered,
                focused && interaction.focus,
                pressed && !savingPicture && interaction.pressed,
                savingPicture && styles.saveButtonDisabled,
              ]}
            >
              <AppIcon name={profilePicture ? 'rotate-ccw' : 'upload'} size={16} color="#fff" />
              <Text style={styles.connectAccountText}>
                {savingPicture ? 'Uploading…' : profilePicture ? 'Change picture' : 'Upload picture'}
              </Text>
            </Pressable>
            {profilePicture ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove profile picture"
                accessibilityState={{ disabled: savingPicture }}
                disabled={savingPicture}
                onPress={removeProfilePicture}
                style={({ pressed, hovered, focused }) => [
                  styles.removePictureButton,
                  hovered && styles.removePictureButtonHovered,
                  focused && interaction.focus,
                  pressed && interaction.pressed,
                ]}
              >
                <AppIcon name="trash-2" size={15} color="#8f3553" />
                <Text style={styles.removePictureText}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        <Text style={styles.picturePrivacy}>
          {session
            ? 'Stored with your account and visible only to accepted friends. There is no public profile directory.'
            : 'Profile pictures are account-based so they can follow you across devices.'}
        </Text>
        {pictureMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.pictureMessage}>{pictureMessage}</Text>
        ) : null}
        {profileSyncMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.profileSyncMessage}>{profileSyncMessage}</Text>
        ) : null}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Profile details</Text>
        <Text style={styles.sectionCaption}>PERSONAL</Text>
      </View>
      <View style={styles.nameCard}>
        <Text style={styles.fieldLabel}>Display name</Text>
        <Text style={styles.fieldHint}>Saved on this device, and to your account when you are signed in.</Text>
        <View style={styles.nameInputRow}>
          <TextInput
            accessibilityLabel="Profile display name"
            autoCapitalize="words"
            autoCorrect={false}
            editable={!loadingName && !savingName}
            maxLength={MAX_PROFILE_NAME_LENGTH}
            onChangeText={(value) => {
              setNameDraft(value);
              setSaveMessage('');
            }}
            onSubmitEditing={saveProfileName}
            returnKeyType="done"
            style={styles.nameInput}
            value={nameDraft}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save profile name"
            accessibilityState={{ disabled: loadingName || savingName }}
            disabled={loadingName || savingName}
            onPress={saveProfileName}
            style={({ pressed, hovered, focused }) => [
              styles.saveButton,
              hovered && !savingName && styles.saveButtonHovered,
              focused && interaction.focus,
              pressed && !savingName && interaction.pressed,
              (loadingName || savingName) && styles.saveButtonDisabled,
            ]}
          >
            <Text style={styles.saveButtonText}>{savingName ? 'Saving…' : 'Save'}</Text>
          </Pressable>
        </View>
        {saveMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.saveMessage}>
            {saveMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Cloud account</Text>
        <Text style={styles.sectionCaption}>{session?.token ? 'SIGNED IN' : 'NOT CONNECTED'}</Text>
      </View>
      <View style={styles.accountCard}>
        {session?.token ? (
          <>
            <Text style={styles.accountEmail}>{session.user?.email || 'Signed in'}</Text>
            <Text style={styles.accountHint}>
              Signing out keeps local materials on this device. Cloud copies remain in your account.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              accessibilityState={{ disabled: signingOut }}
              disabled={signingOut}
              onPress={signOut}
              style={({ pressed, hovered, focused }) => [
                styles.signOutButton,
                hovered && !signingOut && styles.signOutButtonHovered,
                focused && interaction.focus,
                pressed && !signingOut && interaction.pressed,
                signingOut && styles.saveButtonDisabled,
              ]}
            >
              <Text style={styles.signOutButtonText}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </Text>
            </Pressable>
            {signOutMessage ? (
              <Text accessibilityLiveRegion="polite" style={styles.signOutMessage}>
                {signOutMessage}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Text style={styles.accountHint}>
              You are studying without a cloud account. Local materials stay on this device until you connect one.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cloud account and AI settings"
              onPress={onOpenCloudSettings}
              style={({ pressed, hovered, focused }) => [
                styles.cloudSettingsButton,
                hovered && styles.cloudSettingsButtonHovered,
                focused && interaction.focus,
                pressed && interaction.pressed,
              ]}
            >
              <AppIcon name="cloud" size={15} color="#5523bf" />
              <Text style={styles.cloudSettingsButtonText}>Cloud account &amp; AI settings</Text>
            </Pressable>
          </>
        )}
      </View>

      <View style={styles.privacyNote}>
        <AppIcon name="info" size={16} color="#6b5687" />
        <Text style={styles.privacyText}>
          Your display name and picture sync with your account when you sign in. Study materials sync only when you choose to enable cloud sync.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  page: { width: '100%', alignSelf: 'center', paddingTop: 22, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 3 },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e8e0f0',
    borderRadius: 14,
    backgroundColor: '#fff',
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
  pageSubtitle: { color: '#7f748b', fontSize: 12, lineHeight: 18, marginTop: 4 },
  profileCard: {
    minHeight: 98,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 16,
    borderRadius: radii.panel,
    backgroundColor: '#5c38c5',
  },
  avatar: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.17)',
  },
  avatarImage: { width: 54, height: 54, borderRadius: 18 },
  profileCopy: { flex: 1, minWidth: 0 },
  profileEyebrow: {
    color: '#ddd2fb',
    fontSize: 8,
    lineHeight: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  profileName: { color: '#fff', fontSize: 19, lineHeight: 24, fontWeight: '800', marginTop: 3 },
  profileMeta: { color: '#ded5f5', fontSize: 10, lineHeight: 14, marginTop: 2 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 5,
  },
  sectionTitle: {
    color: '#2c1d40',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionCaption: {
    color: '#9789a6',
    fontSize: 8,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  pictureCard: {
    padding: 14,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 16,
    backgroundColor: '#fbfafc',
    gap: 11,
  },
  pictureCardIntro: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pictureCardIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#f0eafd',
  },
  pictureCardCopy: { flex: 1, minWidth: 0 },
  pictureCardTitle: { color: '#3a2d48', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  pictureCardHint: { color: '#887d92', fontSize: 9, lineHeight: 14, marginTop: 3 },
  pictureActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  uploadPictureButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: palette.brand,
  },
  uploadPictureButtonHovered: { backgroundColor: '#4d1dc2' },
  removePictureButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#eadce2',
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  removePictureButtonHovered: { backgroundColor: '#fff5f7' },
  removePictureText: { color: '#8f3553', fontSize: 10, fontWeight: '800' },
  connectAccountButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    alignSelf: 'flex-start',
    borderRadius: 12,
    backgroundColor: palette.brand,
  },
  connectAccountButtonHovered: { backgroundColor: '#4d1dc2' },
  connectAccountText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  accountStatus: { color: '#837791', fontSize: 10, lineHeight: 15 },
  picturePrivacy: { color: '#8b8196', fontSize: 9, lineHeight: 14 },
  pictureMessage: { color: '#5c4b73', fontSize: 9, lineHeight: 14, fontWeight: '700' },
  profileSyncMessage: { color: '#94734a', fontSize: 9, lineHeight: 14 },
  nameCard: {
    padding: 15,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 16,
    backgroundColor: '#fbfafc',
  },
  fieldLabel: { color: '#3a2d48', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  fieldHint: { color: '#887d92', fontSize: 10, lineHeight: 15, marginTop: 3, marginBottom: 10 },
  nameInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e5deec',
    borderRadius: 12,
    backgroundColor: '#fff',
    color: '#302342',
    fontSize: 13,
  },
  saveButton: {
    minWidth: 68,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: palette.brand,
  },
  saveButtonHovered: { backgroundColor: '#4d1dc2' },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  saveMessage: { color: '#6d5f7b', fontSize: 10, lineHeight: 14, marginTop: 8 },
  profileProgressCard: {
    padding: 15,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 16,
    backgroundColor: '#fbfafc',
    gap: 13,
  },
  profileProgressHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressCopy: { flex: 1, minWidth: 0 },
  progressTitle: { color: '#372a45', fontSize: 14, lineHeight: 19, fontWeight: '800' },
  progressSubtitle: { color: '#897e94', fontSize: 9, lineHeight: 14, marginTop: 3 },
  progressIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#f0eafd',
  },
  profileProgressStats: { flexDirection: 'row', gap: 10 },
  profileProgressStat: {
    flex: 1,
    minHeight: 68,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#f3eff9',
  },
  profileProgressValue: { color: '#4f2db3', fontSize: 20, lineHeight: 25, fontWeight: '800' },
  profileProgressLabel: {
    color: '#746683',
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  profileProgressNote: { color: '#837791', fontSize: 9, lineHeight: 14 },
  accountCard: {
    padding: 15,
    gap: 10,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 16,
    backgroundColor: '#fbfafc',
  },
  accountEmail: { color: '#3a2d48', fontSize: 12, lineHeight: 17, fontWeight: '800' },
  accountHint: { color: '#887d92', fontSize: 10, lineHeight: 15 },
  signOutButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#eadce2',
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  signOutButtonHovered: { backgroundColor: '#fff5f7' },
  signOutButtonText: { color: '#8f3553', fontSize: 11, fontWeight: '800' },
  signOutMessage: { color: '#8f3553', fontSize: 10, lineHeight: 14 },
  cloudSettingsButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#efe7fb',
  },
  cloudSettingsButtonHovered: { opacity: 0.92 },
  cloudSettingsButtonText: { color: '#5523bf', fontSize: 11, fontWeight: '800' },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 1,
    paddingHorizontal: 3,
  },
  privacyText: { flex: 1, color: '#8b8196', fontSize: 9, lineHeight: 14 },
});
