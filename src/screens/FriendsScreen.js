import React, { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet } from 'react-native';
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
  getFriendInviteCode,
  getFriendProfile,
  getFriends,
  isApiConfigured,
  loadStoredSession,
  removeFriend,
  respondToFriendRequest,
  sendFriendRequest,
} from '../lib/studyPrepApi';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : '';
}

function ActionButton({ label, icon, onPress, disabled = false, tone = 'brand', accessibilityLabel }) {
  const baseStyle = tone === 'quiet'
    ? styles.quietButton
    : tone === 'danger'
      ? styles.dangerButton
      : styles.primaryButton;
  const hoverStyle = tone === 'quiet'
    ? styles.quietButtonHovered
    : tone === 'danger'
      ? styles.dangerButtonHovered
      : styles.primaryButtonHovered;
  const textStyle = tone === 'quiet'
    ? styles.quietButtonText
    : tone === 'danger'
      ? styles.dangerButtonText
      : styles.primaryButtonText;
  const iconColor = tone === 'brand' ? '#fff' : tone === 'danger' ? '#9a3654' : '#5e3bc0';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        baseStyle,
        hovered && !disabled && hoverStyle,
        focused && interaction.focus,
        pressed && !disabled && interaction.pressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      {icon ? <AppIcon name={icon} size={15} color={iconColor} /> : null}
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}

function FriendAvatar({ picture, name, large = false }) {
  const initials = (name || 'L')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
  return (
    <View style={[styles.friendAvatar, large && styles.friendAvatarLarge]}>
      {picture ? (
        <Image
          source={{ uri: picture }}
          style={[styles.friendAvatarImage, large && styles.friendAvatarImageLarge]}
        />
      ) : (
        <Text style={[styles.friendAvatarInitials, large && styles.friendAvatarInitialsLarge]}>
          {initials || 'L'}
        </Text>
      )}
    </View>
  );
}

function FriendRequestCard({ request, incoming, workingId, onAction }) {
  const isWorking = workingId === request.id;
  return (
    <View style={styles.requestCard}>
      <View style={styles.requestCopy}>
        <Text style={styles.friendName}>{request.displayName || 'Learner'}</Text>
        <Text style={styles.mutedText}>
          {incoming ? 'Wants to connect' : 'Request sent'}
          {formatDate(request.createdAt) ? ` · ${formatDate(request.createdAt)}` : ''}
        </Text>
      </View>
      {incoming ? (
        <View style={styles.requestActions}>
          <ActionButton
            label={isWorking ? 'Working…' : 'Accept'}
            icon="check"
            disabled={Boolean(workingId)}
            onPress={() => onAction(request.id, 'accept')}
          />
          <ActionButton
            label="Decline"
            disabled={Boolean(workingId)}
            onPress={() => onAction(request.id, 'decline')}
            tone="quiet"
          />
        </View>
      ) : (
        <ActionButton
          label={isWorking ? 'Cancelling…' : 'Cancel'}
          disabled={Boolean(workingId)}
          onPress={() => onAction(request.id, 'cancel')}
          tone="quiet"
        />
      )}
    </View>
  );
}

export default function FriendsScreen({ onBack, onOpenCloudSettings }) {
  const layout = useResponsiveLayout();
  const [session, setSession] = useState(null);
  const [inviteCode, setInviteCode] = useState('');
  const [inviteDraft, setInviteDraft] = useState('');
  const [friendData, setFriendData] = useState({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
  });
  const [selectedFriend, setSelectedFriend] = useState(null);
  const [friendProfile, setFriendProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingFriend, setLoadingFriend] = useState(false);
  const [workingId, setWorkingId] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);
  const [showRemoveConfirmation, setShowRemoveConfirmation] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  async function refreshFriends(token = session?.token) {
    if (!token) return;
    const [inviteResponse, friendsResponse] = await Promise.all([
      getFriendInviteCode(token),
      getFriends(token),
    ]);
    setInviteCode(inviteResponse?.inviteCode || '');
    setFriendData({
      friends: Array.isArray(friendsResponse?.friends) ? friendsResponse.friends : [],
      incomingRequests: Array.isArray(friendsResponse?.incomingRequests)
        ? friendsResponse.incomingRequests
        : [],
      outgoingRequests: Array.isArray(friendsResponse?.outgoingRequests)
        ? friendsResponse.outgoingRequests
        : [],
    });
  }

  useEffect(() => {
    let active = true;
    async function loadFriends() {
      try {
        const storedSession = await loadStoredSession();
        if (!active) return;
        setSession(storedSession);
        if (!storedSession?.token || !storedSession?.user?.id) return;
        if (!isApiConfigured()) {
          setErrorMessage('Friends are unavailable because this build has no cloud API configured.');
          return;
        }
        const [inviteResponse, friendsResponse] = await Promise.all([
          getFriendInviteCode(storedSession.token),
          getFriends(storedSession.token),
        ]);
        if (!active) return;
        setInviteCode(inviteResponse?.inviteCode || '');
        setFriendData({
          friends: Array.isArray(friendsResponse?.friends) ? friendsResponse.friends : [],
          incomingRequests: Array.isArray(friendsResponse?.incomingRequests)
            ? friendsResponse.incomingRequests
            : [],
          outgoingRequests: Array.isArray(friendsResponse?.outgoingRequests)
            ? friendsResponse.outgoingRequests
            : [],
        });
      } catch (error) {
        if (active) setErrorMessage(error?.message || 'Could not load your friends. Try again.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadFriends();
    return () => {
      active = false;
    };
  }, []);

  async function shareInviteCode() {
    if (!inviteCode) return;
    const message = `Join me on StudyPrep. Send me this friend invite code: ${inviteCode}`;
    setErrorMessage('');
    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(inviteCode);
        setStatusMessage('Invite code copied. Share it with someone you trust.');
        return;
      }
      await Share.share({ message, title: 'StudyPrep friend invite' });
      setStatusMessage('Share the code only with people you want to connect with.');
    } catch {
      setStatusMessage(`Share this code with someone you trust: ${inviteCode}`);
    }
  }

  async function handleSendRequest() {
    const normalizedCode = inviteDraft.trim().replace(/\s+/g, '').toUpperCase();
    if (!normalizedCode) {
      setErrorMessage('Enter a friend invite code first.');
      return;
    }
    if (!session?.token) return;
    setSendingRequest(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await sendFriendRequest(session.token, normalizedCode);
      setInviteDraft('');
      setStatusMessage('Friend request sent. You will connect after they accept.');
      await refreshFriends(session.token);
    } catch (error) {
      setErrorMessage(error?.message || 'Could not send that friend request. Check the code and retry.');
      if (error?.code === 'INCOMING_REQUEST_EXISTS') {
        await refreshFriends(session.token).catch(() => {});
      }
    } finally {
      setSendingRequest(false);
    }
  }

  async function handleRequestAction(requestId, action) {
    if (!session?.token) return;
    setWorkingId(requestId);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await respondToFriendRequest(session.token, requestId, action);
      setStatusMessage(
        action === 'accept'
          ? 'Friend request accepted.'
          : action === 'decline'
            ? 'Friend request declined.'
            : 'Friend request cancelled.',
      );
      await refreshFriends(session.token);
    } catch (error) {
      setErrorMessage(error?.message || 'Could not update that friend request. Try again.');
    } finally {
      setWorkingId('');
    }
  }

  async function openFriend(friend) {
    if (!session?.token) return;
    setSelectedFriend(friend);
    setFriendProfile(null);
    setLoadingFriend(true);
    setShowRemoveConfirmation(false);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const response = await getFriendProfile(session.token, friend.id);
      setFriendProfile(response?.profile || null);
    } catch (error) {
      setErrorMessage(error?.message || 'Could not open this friend profile. Try again.');
    } finally {
      setLoadingFriend(false);
    }
  }

  async function confirmRemoveFriend() {
    if (!session?.token || !selectedFriend) return;
    setWorkingId(selectedFriend.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await removeFriend(session.token, selectedFriend.id);
      setSelectedFriend(null);
      setFriendProfile(null);
      setShowRemoveConfirmation(false);
      setStatusMessage('Friend removed. Their profile and finished lessons are no longer shared.');
      await refreshFriends(session.token);
    } catch (error) {
      setErrorMessage(error?.message || 'Could not remove this friend. Try again.');
    } finally {
      setWorkingId('');
    }
  }

  function returnToFriendList() {
    setSelectedFriend(null);
    setFriendProfile(null);
    setShowRemoveConfirmation(false);
    setErrorMessage('');
  }

  const currentFriendName = friendProfile?.displayName || selectedFriend?.displayName || 'Learner';
  const completedLectures = Array.isArray(friendProfile?.completedLectures)
    ? friendProfile.completedLectures
    : [];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        {
          paddingHorizontal: layout.pagePadding,
          paddingBottom: 116,
          maxWidth: layout.contentMaxWidth,
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={selectedFriend ? 'Back to friend list' : 'Back to Home'}
          onPress={selectedFriend ? returnToFriendList : onBack}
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
          <Text style={styles.eyebrow}>SOCIAL &amp; COMMUNITY</Text>
          <Text style={styles.pageTitle}>{selectedFriend ? 'Friend profile' : 'Your friends'}</Text>
          <Text style={styles.pageSubtitle}>
            {selectedFriend
              ? 'See their profile and the built-in lessons they marked finished.'
              : 'Connect by invite code. Requests must be accepted before profiles are shared.'}
          </Text>
        </View>
      </View>

      {!session?.token && !loading ? (
        <View style={styles.connectCard}>
          <View style={styles.sectionIcon}><AppIcon name="cloud" size={19} color="#5d38c7" /></View>
          <Text style={styles.cardTitle}>Connect a cloud account</Text>
          <Text style={styles.cardBody}>Friends and shared lesson progress are account-based.</Text>
          <ActionButton label="Open account settings" icon="arrow-right" onPress={onOpenCloudSettings} />
        </View>
      ) : null}

      {session?.token && !isApiConfigured() ? (
        <View style={styles.noticeCard}>
          <AppIcon name="info" size={16} color="#6b5687" />
          <Text style={styles.noticeText}>Friends are unavailable because this build has no cloud API configured.</Text>
        </View>
      ) : null}

      {session?.token && isApiConfigured() && selectedFriend ? (
        <View style={styles.profileCard}>
          {loadingFriend ? (
            <Text style={styles.loadingText}>Loading friend profile…</Text>
          ) : friendProfile ? (
            <>
              <View style={styles.friendHero}>
                <FriendAvatar picture={friendProfile.avatarDataUrl} name={currentFriendName} large />
                <View style={styles.friendHeroCopy}>
                  <Text style={styles.profileEyebrow}>FRIEND PROFILE</Text>
                  <Text style={styles.friendProfileName}>{currentFriendName}</Text>
                  <Text style={styles.mutedText}>{completedLectures.length} finished lecture{completedLectures.length === 1 ? '' : 's'}</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <Text style={styles.sectionTitle}>Finished lectures</Text>
              {completedLectures.length ? (
                <View style={styles.lectureList}>
                  {completedLectures.map((lecture) => (
                    <View key={lecture.lessonId} style={styles.lectureRow}>
                      <View style={styles.lectureIcon}><AppIcon name="circle-check" size={16} color="#2b8068" /></View>
                      <View style={styles.lectureCopy}>
                        <Text style={styles.lectureTitle}>{lecture.title}</Text>
                        <Text style={styles.mutedText}>Finished {formatDate(lecture.completedAt)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>No finished lectures yet</Text>
                  <Text style={styles.mutedText}>When they mark a built-in lesson as finished, it will show here.</Text>
                </View>
              )}
              {showRemoveConfirmation ? (
                <View style={styles.removeConfirm}>
                  <Text style={styles.cardBody}>Remove {currentFriendName}? Shared profile details will no longer be visible.</Text>
                  <View style={styles.requestActions}>
                    <ActionButton label="Keep friend" onPress={() => setShowRemoveConfirmation(false)} tone="quiet" />
                    <ActionButton
                      label={workingId ? 'Removing…' : 'Remove friend'}
                      disabled={Boolean(workingId)}
                      onPress={confirmRemoveFriend}
                      tone="danger"
                    />
                  </View>
                </View>
              ) : (
                <ActionButton label="Remove friend" icon="trash-2" onPress={() => setShowRemoveConfirmation(true)} tone="danger" />
              )}
            </>
          ) : (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Profile unavailable</Text>
              <Text style={styles.mutedText}>This friendship may have changed. Refresh the friends list and try again.</Text>
            </View>
          )}
        </View>
      ) : null}

      {session?.token && isApiConfigured() && !selectedFriend ? (
        <>
          <View style={styles.inviteCard}>
            <View style={styles.cardTopRow}>
              <View style={styles.sectionIcon}><AppIcon name="user-round-plus" size={18} color="#5d38c7" /></View>
              <View style={styles.cardTopCopy}>
                <Text style={styles.cardTitle}>Your invite code</Text>
                <Text style={styles.cardBody}>Share this code with someone you trust. They still need your approval to become a friend.</Text>
              </View>
            </View>
            <Text selectable style={styles.inviteCode}>{loading ? '••••••••••' : inviteCode || 'Unavailable'}</Text>
            <ActionButton
              label="Share invite code"
              icon="arrow-up-right"
              disabled={!inviteCode || loading}
              onPress={shareInviteCode}
            />
          </View>

          <View style={styles.addCard}>
            <Text style={styles.sectionTitle}>Add a friend</Text>
            <Text style={styles.mutedText}>Enter the 10-character code they shared with you.</Text>
            <View style={styles.codeInputRow}>
              <TextInput
                accessibilityLabel="Friend invite code"
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!sendingRequest}
                maxLength={10}
                onChangeText={(value) => setInviteDraft(value.toUpperCase().replace(/\s+/g, ''))}
                onSubmitEditing={handleSendRequest}
                placeholder="Example: 8KQ7M2TR9V"
                placeholderTextColor="#9a8ea5"
                returnKeyType="send"
                style={styles.codeInput}
                value={inviteDraft}
              />
              <ActionButton
                label={sendingRequest ? 'Sending…' : 'Send request'}
                icon="arrow-right"
                disabled={sendingRequest || !inviteDraft.trim()}
                onPress={handleSendRequest}
              />
            </View>
          </View>

          {friendData.incomingRequests.length ? (
            <View style={styles.listCard}>
              <Text style={styles.sectionTitle}>Incoming requests · {friendData.incomingRequests.length}</Text>
              {friendData.incomingRequests.map((request) => (
                <FriendRequestCard
                  key={request.id}
                  request={request}
                  incoming
                  workingId={workingId}
                  onAction={handleRequestAction}
                />
              ))}
            </View>
          ) : null}

          {friendData.outgoingRequests.length ? (
            <View style={styles.listCard}>
              <Text style={styles.sectionTitle}>Sent requests · {friendData.outgoingRequests.length}</Text>
              {friendData.outgoingRequests.map((request) => (
                <FriendRequestCard
                  key={request.id}
                  request={request}
                  incoming={false}
                  workingId={workingId}
                  onAction={handleRequestAction}
                />
              ))}
            </View>
          ) : null}

          <View style={styles.listCard}>
            <View style={styles.friendsHeading}>
              <Text style={styles.sectionTitle}>Friends · {friendData.friends.length}</Text>
              <AppIcon name="users-round" size={19} color="#6f58a0" />
            </View>
            {loading ? (
              <Text style={styles.loadingText}>Loading friends…</Text>
            ) : friendData.friends.length ? (
              friendData.friends.map((friend) => (
                <Pressable
                  key={friend.id}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${friend.displayName}'s profile. ${friend.completedLectureCount} finished lectures`}
                  onPress={() => openFriend(friend)}
                  style={({ pressed, hovered, focused }) => [
                    styles.friendRow,
                    hovered && interaction.hovered,
                    focused && interaction.focus,
                    pressed && interaction.pressed,
                  ]}
                >
                  <FriendAvatar
                    picture={friend.avatarDataUrl}
                    name={friend.displayName}
                  />
                  <View style={styles.friendRowCopy}>
                    <Text style={styles.friendName}>{friend.displayName}</Text>
                    <Text style={styles.mutedText}>{friend.completedLectureCount} finished lecture{friend.completedLectureCount === 1 ? '' : 's'}</Text>
                  </View>
                  <AppIcon name="arrow-right" size={16} color="#87779d" />
                </Pressable>
              ))
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>Your friend list starts here</Text>
                <Text style={styles.mutedText}>Share your invite code or enter a friend’s code above.</Text>
              </View>
            )}
          </View>
        </>
      ) : null}

      {loading && !session?.token ? <Text style={styles.loadingText}>Checking your account…</Text> : null}
      {errorMessage ? <Text accessibilityLiveRegion="polite" style={styles.errorMessage}>{errorMessage}</Text> : null}
      {statusMessage ? <Text accessibilityLiveRegion="polite" style={styles.statusMessage}>{statusMessage}</Text> : null}
      <View style={styles.privacyNote}>
        <AppIcon name="info" size={15} color="#6b5687" />
        <Text style={styles.noticeText}>Friend requests require acceptance. Accepted friends can see your display name, picture, and finished built-in lessons; your email and custom materials stay private.</Text>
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
  connectCard: {
    padding: 18,
    gap: 10,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 18,
    backgroundColor: '#fbfafc',
  },
  sectionIcon: {
    width: 39,
    height: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#f0eafd',
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  cardTopCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: '#352743', fontSize: 13, lineHeight: 18, fontWeight: '800' },
  cardBody: { color: '#837791', fontSize: 10, lineHeight: 15, marginTop: 3 },
  inviteCard: {
    padding: 16,
    gap: 12,
    borderRadius: 18,
    backgroundColor: '#f7f4fb',
    borderWidth: 1,
    borderColor: '#eee8f3',
  },
  inviteCode: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#fff',
    color: '#382458',
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '900',
    letterSpacing: 2.1,
  },
  addCard: {
    padding: 15,
    gap: 9,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 17,
    backgroundColor: '#fff',
  },
  codeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  codeInput: {
    flexGrow: 1,
    flexBasis: 180,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e5deec',
    borderRadius: 12,
    backgroundColor: '#fff',
    color: '#302342',
    fontSize: 13,
    letterSpacing: 1.1,
  },
  listCard: {
    padding: 15,
    gap: 10,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 17,
    backgroundColor: '#fff',
  },
  friendsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  friendRow: {
    minHeight: 67,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#f0ebf4',
  },
  friendAvatar: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 15,
    backgroundColor: '#eee8f8',
  },
  friendAvatarLarge: { width: 68, height: 68, borderRadius: 22 },
  friendAvatarImage: { width: 40, height: 40, borderRadius: 15 },
  friendAvatarImageLarge: { width: 68, height: 68, borderRadius: 22 },
  friendAvatarInitials: { color: '#6043aa', fontSize: 13, fontWeight: '900' },
  friendAvatarInitialsLarge: { fontSize: 20 },
  friendRowCopy: { flex: 1, minWidth: 0 },
  friendName: { color: '#352743', fontSize: 12, lineHeight: 17, fontWeight: '800' },
  mutedText: { color: '#887d92', fontSize: 9, lineHeight: 14, marginTop: 2 },
  requestCard: { paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f0ebf4', gap: 9 },
  requestCopy: { flex: 1, minWidth: 0 },
  requestActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  primaryButton: {
    minHeight: 39,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: palette.brand,
  },
  primaryButtonHovered: { backgroundColor: '#4d1dc2' },
  primaryButtonText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  quietButton: {
    minHeight: 39,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e6dff0',
    borderRadius: 11,
    backgroundColor: '#fff',
  },
  quietButtonHovered: { backgroundColor: '#f6f2fa' },
  quietButtonText: { color: '#5e3bc0', fontSize: 10, fontWeight: '800' },
  dangerButton: {
    minHeight: 39,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#eadce2',
    borderRadius: 11,
    backgroundColor: '#fff',
  },
  dangerButtonHovered: { backgroundColor: '#fff4f6' },
  dangerButtonText: { color: '#9a3654', fontSize: 10, fontWeight: '800' },
  buttonDisabled: { opacity: 0.55 },
  profileCard: {
    padding: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: '#eee8f3',
    borderRadius: 18,
    backgroundColor: '#fff',
  },
  friendHero: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  friendHeroCopy: { flex: 1, minWidth: 0 },
  profileEyebrow: { color: '#8873a7', fontSize: 8, fontWeight: '900', letterSpacing: 1.1 },
  friendProfileName: {
    color: '#302342',
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '900',
    marginTop: 4,
  },
  divider: { height: 1, backgroundColor: '#f0ebf4' },
  sectionTitle: { color: '#302342', fontSize: 15, lineHeight: 20, fontWeight: '800' },
  lectureList: { gap: 7, marginTop: 3 },
  lectureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#f8f6fa',
  },
  lectureIcon: {
    width: 29,
    height: 29,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#e4f3ed',
  },
  lectureCopy: { flex: 1, minWidth: 0 },
  lectureTitle: { color: '#40334f', fontSize: 11, lineHeight: 16, fontWeight: '800' },
  removeConfirm: { padding: 12, gap: 10, borderRadius: 13, backgroundColor: '#fff5f7' },
  emptyBox: { padding: 14, gap: 4, borderRadius: 13, backgroundColor: '#f8f6fa' },
  emptyTitle: { color: '#453653', fontSize: 11, lineHeight: 16, fontWeight: '800' },
  loadingText: { color: '#82758e', fontSize: 10, lineHeight: 15 },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#f7f4fa',
  },
  noticeText: { flex: 1, color: '#81748e', fontSize: 9, lineHeight: 14 },
  errorMessage: { color: '#9a3654', fontSize: 10, lineHeight: 15, fontWeight: '700' },
  statusMessage: { color: '#496d5e', fontSize: 10, lineHeight: 15, fontWeight: '700' },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 2,
    paddingHorizontal: 3,
  },
});
