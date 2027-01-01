import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { AvatarCircle, EmptyState } from '../components/ui';
import { welcomeColors } from '../components/welcome/welcomeTokens';

export function ChatScreen() {
  const { snapshot, currentUserId, repository, refresh } = useApp();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const roomId = snapshot?.room.id;
  const unreadCount =
    snapshot?.chatMessages.filter(
      (m) => m.senderId !== currentUserId && !m.readBy.includes(currentUserId ?? ''),
    ).length ?? 0;

  useEffect(() => {
    if (!roomId || !currentUserId || unreadCount === 0) return;
    repository
      .markChatMessagesRead?.(roomId, currentUserId)
      .then(() => refresh())
      .catch(() => {});
  }, [roomId, currentUserId, unreadCount, repository, refresh]);

  if (!snapshot || !currentUserId) return null;

  const { room, members, chatMessages } = snapshot;
  const memberMap = new Map(members.map((m, idx) => [m.userId, { m, idx }]));

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await repository.sendChatMessage?.(room.id, currentUserId, trimmed);
      setDraft('');
      await refresh();
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Text style={styles.title}>{room.name} Chat</Text>
        <Text style={styles.subtitle}>
          Room-scoped conversation ({members.length} members)
        </Text>
      </View>

      <ScrollView
        style={styles.messagesScroll}
        contentContainerStyle={styles.messagesContent}
      >
        {chatMessages.length === 0 ? (
          <View style={styles.emptyCard}>
            <EmptyState
              icon="chatbubbles-outline"
              title="No messages yet"
              message="Start a conversation with your roommates about chores, groceries, or house plans."
            />
          </View>
        ) : (
          chatMessages.map((msg) => {
            const isMine = msg.senderId === currentUserId;
            const info = memberMap.get(msg.senderId);
            const senderName = info?.m.profile.displayName ?? 'Roommate';

            return (
              <View
                key={msg.id}
                style={[styles.msgRow, isMine && styles.msgRowMine]}
              >
                {!isMine ? (
                  <AvatarCircle
                    name={senderName}
                    index={info?.idx ?? 0}
                    size={30}
                  />
                ) : null}
                <View
                  style={[
                    styles.bubble,
                    isMine ? styles.bubbleMine : styles.bubbleOther,
                  ]}
                >
                  {!isMine ? (
                    <Text style={styles.senderName}>{senderName}</Text>
                  ) : null}
                  <Text
                    style={[styles.msgText, isMine && styles.msgTextMine]}
                  >
                    {msg.body}
                  </Text>
                  <Text
                    style={[styles.msgTime, isMine && styles.msgTimeMine]}
                  >
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Message your roommates..."
          placeholderTextColor="#94A3B8"
          style={styles.input}
          onSubmitEditing={handleSend}
          returnKeyType="send"
        />
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={handleSend}
          disabled={sending || !draft.trim()}
          style={[
            styles.sendBtn,
            (!draft.trim() || sending) && { opacity: 0.45 },
          ]}
        >
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  header: {
    backgroundColor: welcomeColors.white,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: welcomeColors.lightBorder,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  subtitle: {
    fontSize: 12.5,
    color: welcomeColors.secondaryText,
    marginTop: 2,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    gap: 12,
  },
  emptyCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  msgRowMine: {
    justifyContent: 'flex-end',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleOther: {
    backgroundColor: welcomeColors.white,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  bubbleMine: {
    backgroundColor: welcomeColors.navy,
  },
  senderName: {
    fontSize: 11.5,
    fontWeight: '700',
    color: welcomeColors.teal,
    marginBottom: 2,
  },
  msgText: {
    fontSize: 14.5,
    color: welcomeColors.navy,
    lineHeight: 20,
  },
  msgTextMine: {
    color: '#FFFFFF',
  },
  msgTime: {
    fontSize: 10,
    color: welcomeColors.secondaryText,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  msgTimeMine: {
    color: '#CBD5E1',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: welcomeColors.white,
    borderTopWidth: 1,
    borderTopColor: welcomeColors.lightBorder,
  },
  input: {
    flex: 1,
    backgroundColor: welcomeColors.background,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14.5,
    color: welcomeColors.navy,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: welcomeColors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
