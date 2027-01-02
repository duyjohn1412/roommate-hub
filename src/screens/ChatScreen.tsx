import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { useI18n } from '../context/LanguageContext';
import { appConfig } from '../lib/config';
import {
  askRoomAssistant,
  type AssistantToolName,
} from '../lib/roomAssistant';
import { AvatarCircle, EmptyState } from '../components/ui';
import { welcomeColors } from '../components/welcome/welcomeTokens';

type ChatTab = 'room' | 'assistant';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  usedTools?: AssistantToolName[];
  source?: 'gemini' | 'local';
}

export function ChatScreen() {
  const { snapshot, currentUserId, repository, refresh } = useApp();
  const { language, t } = useI18n();
  const [activeTab, setActiveTab] = useState<ChatTab>('room');

  // Room Chat state
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // AI Room Assistant state
  const [aiDraft, setAiDraft] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      text: t.chat.assistantWelcome,
      source: appConfig.geminiApiKey ? 'gemini' : 'local',
    },
  ]);

  const roomId = snapshot?.room.id;
  const unreadCount =
    snapshot?.chatMessages.filter(
      (m) => m.senderId !== currentUserId && !m.readBy.includes(currentUserId ?? ''),
    ).length ?? 0;

  useEffect(() => {
    if (activeTab !== 'room' || !roomId || !currentUserId || unreadCount === 0) return;
    repository
      .markChatMessagesRead?.(roomId, currentUserId)
      .then(() => refresh())
      .catch(() => {});
  }, [activeTab, roomId, currentUserId, unreadCount, repository, refresh]);

  useEffect(() => {
    setAiMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome-ai'
        ? [{ ...prev[0], text: t.chat.assistantWelcome }]
        : prev,
    );
  }, [t.chat.assistantWelcome]);

  if (!snapshot || !currentUserId) return null;

  const { room, members, chatMessages } = snapshot;
  const memberMap = new Map(members.map((m, idx) => [m.userId, { m, idx }]));

  const handleSendRoomMessage = async () => {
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

  const handleAskAssistant = async (overrideQuestion?: string) => {
    const question = (overrideQuestion ?? aiDraft).trim();
    if (!question || aiBusy) return;
    setAiDraft('');
    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };
    setAiMessages((prev) => [...prev, userMsg]);
    setAiBusy(true);
    try {
      const reply = await askRoomAssistant({
        question,
        snapshot,
        userId: currentUserId,
        language,
        apiKey: appConfig.geminiApiKey,
        model: appConfig.geminiModel,
      });
      setAiMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply.text,
          usedTools: reply.usedTools,
          source: reply.source,
        },
      ]);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Text style={styles.title}>{room.name}</Text>
        <View style={styles.segment}>
          <TouchableOpacity
            style={[styles.segBtn, activeTab === 'room' && styles.segBtnActive]}
            onPress={() => setActiveTab('room')}
          >
            <Ionicons
              name="chatbubbles-outline"
              size={15}
              color={activeTab === 'room' ? welcomeColors.white : welcomeColors.navy}
            />
            <Text
              style={[styles.segText, activeTab === 'room' && styles.segTextActive]}
            >
              {t.chat.roomChatTab}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segBtn, activeTab === 'assistant' && styles.segBtnActive]}
            onPress={() => setActiveTab('assistant')}
          >
            <Ionicons
              name="sparkles-outline"
              size={15}
              color={
                activeTab === 'assistant' ? welcomeColors.white : welcomeColors.navy
              }
            />
            <Text
              style={[
                styles.segText,
                activeTab === 'assistant' && styles.segTextActive,
              ]}
            >
              {t.chat.aiAssistantTab}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {activeTab === 'room' ? (
        <>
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
                        size={30}
                        index={info?.idx ?? 0}
                      />
                    ) : null}
                    <View
                      style={[
                        styles.bubble,
                        isMine ? styles.bubbleMine : styles.bubbleOther,
                      ]}
                    >
                      {!isMine ? (
                        <Text style={styles.senderLabel}>{senderName}</Text>
                      ) : null}
                      <Text
                        style={[
                          styles.bubbleText,
                          isMine && { color: welcomeColors.white },
                        ]}
                      >
                        {msg.body}
                      </Text>
                      <Text
                        style={[styles.timeText, isMine && { color: '#D1E7EA' }]}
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
              style={styles.input}
              placeholder={t.chat.roomPlaceholder}
              placeholderTextColor="#94A3B8"
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={handleSendRoomMessage}
              returnKeyType="send"
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!draft.trim() || sending) && { opacity: 0.45 },
              ]}
              disabled={!draft.trim() || sending}
              onPress={handleSendRoomMessage}
            >
              <Ionicons name="send" size={18} color={welcomeColors.white} />
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <View style={styles.aiBadgeBar}>
            <Ionicons name="shield-checkmark-outline" size={14} color={welcomeColors.teal} />
            <Text style={styles.aiBadgeText}>
              {appConfig.geminiApiKey ? t.chat.poweredByAi : t.chat.offlineFallback}
            </Text>
          </View>

          <ScrollView
            style={styles.messagesScroll}
            contentContainerStyle={styles.messagesContent}
          >
            {aiMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <View
                  key={msg.id}
                  style={[styles.msgRow, isUser && styles.msgRowMine]}
                >
                  {!isUser ? (
                    <View style={styles.aiAvatar}>
                      <Ionicons name="sparkles" size={15} color={welcomeColors.white} />
                    </View>
                  ) : null}
                  <View
                    style={[
                      styles.bubble,
                      isUser ? styles.bubbleMine : styles.bubbleAi,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bubbleText,
                        isUser && { color: welcomeColors.white },
                      ]}
                    >
                      {msg.text}
                    </Text>
                    {msg.usedTools && msg.usedTools.length > 0 ? (
                      <View style={styles.toolsRow}>
                        {msg.usedTools.map((tool) => (
                          <Text key={tool} style={styles.toolTag}>
                            {tool}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
            {aiBusy ? (
              <View style={styles.thinkingRow}>
                <ActivityIndicator size="small" color={welcomeColors.teal} />
                <Text style={styles.thinkingText}>Checking room data...</Text>
              </View>
            ) : null}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickRow}
            style={styles.quickScroll}
          >
            {t.chat.quickPrompts.map((prompt) => (
              <TouchableOpacity
                key={prompt}
                style={styles.quickChip}
                onPress={() => handleAskAssistant(prompt)}
                disabled={aiBusy}
              >
                <Text style={styles.quickChipText}>{prompt}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              placeholder={t.chat.assistantPlaceholder}
              placeholderTextColor="#94A3B8"
              value={aiDraft}
              onChangeText={setAiDraft}
              onSubmitEditing={() => handleAskAssistant()}
              returnKeyType="send"
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!aiDraft.trim() || aiBusy) && { opacity: 0.45 },
              ]}
              disabled={!aiDraft.trim() || aiBusy}
              onPress={() => handleAskAssistant()}
            >
              <Ionicons name="sparkles" size={18} color={welcomeColors.white} />
            </TouchableOpacity>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: welcomeColors.background },
  header: {
    backgroundColor: welcomeColors.white,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: welcomeColors.lightBorder,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: welcomeColors.navy,
    marginBottom: 10,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#EDF3F6',
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  segBtnActive: {
    backgroundColor: welcomeColors.navy,
  },
  segText: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  segTextActive: {
    color: welcomeColors.white,
  },
  aiBadgeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: welcomeColors.lightTeal,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  aiBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  messagesScroll: { flex: 1 },
  messagesContent: { padding: 16, gap: 10 },
  emptyCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    maxWidth: '88%',
  },
  msgRowMine: {
    alignSelf: 'flex-end',
    justifyContent: 'flex-end',
  },
  aiAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: welcomeColors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  bubbleOther: {
    backgroundColor: welcomeColors.white,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  bubbleAi: {
    backgroundColor: '#F2F9FA',
    borderWidth: 1,
    borderColor: '#C5DDE3',
  },
  bubbleMine: {
    backgroundColor: welcomeColors.teal,
  },
  senderLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: welcomeColors.navy,
    marginBottom: 2,
  },
  bubbleText: {
    fontSize: 14,
    color: welcomeColors.navy,
    lineHeight: 20,
  },
  timeText: {
    fontSize: 10,
    color: welcomeColors.secondaryText,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  toolsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
  },
  toolTag: {
    fontSize: 9.5,
    fontWeight: '700',
    color: welcomeColors.teal,
    backgroundColor: welcomeColors.white,
    borderWidth: 1,
    borderColor: '#CBE0E5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 38,
  },
  thinkingText: {
    fontSize: 12,
    color: welcomeColors.secondaryText,
    fontWeight: '600',
  },
  quickScroll: {
    maxHeight: 44,
    backgroundColor: welcomeColors.white,
    borderTopWidth: 1,
    borderTopColor: welcomeColors.lightBorder,
  },
  quickRow: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
    alignItems: 'center',
  },
  quickChip: {
    backgroundColor: welcomeColors.lightTeal,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: welcomeColors.navy,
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
    backgroundColor: '#F3F6F9',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: welcomeColors.navy,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: welcomeColors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
