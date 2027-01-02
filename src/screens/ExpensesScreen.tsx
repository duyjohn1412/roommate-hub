import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/LanguageContext';
import {
  buildCurrencyExpenseSummaries,
  buildRecurringSpendForecast,
  computeRoommateGamification,
} from '../domain/analyticsAndGamification';
import {
  formatMinorUnits,
  minorToInputString,
  parseMajorToMinor,
  SUPPORTED_CURRENCIES,
} from '../domain/currency';
import {
  calculateEqualSplit,
  calculateItemBasedSplit,
  calculatePercentageSplit,
  sumAllocations,
  validateAndBuildCustomSplit,
  type SplitAllocation,
} from '../domain/splitEngine';
import { triggerLocalPushNotification } from '../lib/pushNotifications';
import type { DemoReceiptPreset } from '../services';
import type {
  Expense,
  ReceiptExtractionResult,
  SplitMethod,
} from '../types/domain';
import type { ReviewedReceiptDraft } from '../domain/receiptReview';
import {
  Card,
  ChipSelector,
  EmptyState,
  ModalSheet,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  TextField,
} from '../components/ui';
import { SmartSplitHeader } from '../components/split/SmartSplitHeader';
import { ReceiptScanCard } from '../components/split/ReceiptScanCard';
import { RecentExpensesSection } from '../components/split/RecentExpensesSection';
import { PaymentRemindersCard } from '../components/split/PaymentRemindersCard';
import { ExpenseListItem } from '../components/split/ExpenseListItem';
import { deriveExpensePaymentState } from '../components/split/PaymentStatusBadge';
import {
  ScanReceiptScreen,
  type SelectedReceipt,
} from './ScanReceiptScreen';
import { ProcessingReceiptScreen } from './ProcessingReceiptScreen';
import { ReviewReceiptScreen } from './ReviewReceiptScreen';
import {
  SplitExpenseScreen,
  type SplitConfigDraft,
} from './SplitExpenseScreen';
import { ConfirmExpenseScreen } from './ConfirmExpenseScreen';
import { colors, radii, spacing } from '../theme/tokens';

interface EditableItem {
  id: string;
  name: string;
  quantity: string;
  lineTotalInput: string;
  assignedUserIds: string[];
}

type ExpenseFilter = 'all' | 'unpaid' | 'paid';
type SplitViewTab = 'expenses' | 'insights';

export function ExpensesScreen() {
  const { snapshot, currentUserId, repository, mode, refresh } = useApp();
  const { t } = useI18n();
  const [activeView, setActiveView] = useState<SplitViewTab>('expenses');
  const [refreshing, setRefreshing] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);

  // All Expenses / Unpaid Filter Modal State
  const [allExpensesOpen, setAllExpensesOpen] = useState(false);
  const [expenseFilter, setExpenseFilter] = useState<ExpenseFilter>('all');

  // Scan Receipt Full-Screen Capture, AI Processing, Review, Split & Confirm Flow
  const [scanFlowStep, setScanFlowStep] = useState<
    'closed' | 'scan' | 'processing' | 'review' | 'split' | 'confirm'
  >('closed');
  const [pendingReceipt, setPendingReceipt] = useState<SelectedReceipt | null>(
    null,
  );
  const [pendingExtraction, setPendingExtraction] = useState<{
    result: ReceiptExtractionResult;
    localUri: string;
  } | null>(null);
  const [reviewedDraft, setReviewedDraft] =
    useState<ReviewedReceiptDraft | null>(null);
  const [splitDraft, setSplitDraft] = useState<SplitConfigDraft | null>(null);
  const [expenseCreatedSuccess, setExpenseCreatedSuccess] = useState(false);

  // Create / AI Scan Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<'scan' | 'manual'>('scan');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [receiptStoragePath, setReceiptStoragePath] = useState<string | null>(null);
  const [extractionWarnings, setExtractionWarnings] = useState<string[]>([]);
  const [needsReview, setNeedsReview] = useState(false);

  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [transactionDate, setTransactionDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [totalInput, setTotalInput] = useState('');
  const [items, setItems] = useState<EditableItem[]>([]);
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([]);
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [percentInputs, setPercentInputs] = useState<Record<string, string>>({});
  const [duePresetHours, setDuePresetHours] = useState<'24' | '48' | '168'>('48');
  const [paidBy, setPaidBy] = useState<string>('');

  // Detail Modal State
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);

  if (!snapshot || !currentUserId) return null;

  const { room, members, expenses, assignments } = snapshot;
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  );

  const currencySummaries = useMemo(
    () => buildCurrencyExpenseSummaries(expenses),
    [expenses],
  );
  const forecasts = useMemo(
    () => buildRecurringSpendForecast(expenses, members.length),
    [expenses, members.length],
  );
  const leaderboard = useMemo(
    () => computeRoommateGamification(members, assignments, expenses),
    [members, assignments, expenses],
  );

  const filteredAllExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const state = deriveExpensePaymentState(exp);
      if (expenseFilter === 'unpaid') return state.kind === 'unpaid';
      if (expenseFilter === 'paid') return state.kind === 'all_paid';
      return true;
    });
  }, [expenses, expenseFilter]);

  const resetForm = () => {
    setReceiptUri(null);
    setReceiptStoragePath(null);
    setExtractionWarnings([]);
    setNeedsReview(false);
    setTitle('');
    setMerchant('');
    setTransactionDate(new Date().toISOString().slice(0, 10));
    setCurrencyCode(room.defaultCurrency);
    setTotalInput('');
    setItems([]);
    setSelectedParticipantIds(members.map((m) => m.userId));
    setSplitMethod('equal');
    setCustomInputs({});
    setPercentInputs({});
    setDuePresetHours('48');
    setPaidBy(currentUserId);
  };

  const openScanFlow = () => {
    resetForm();
    setPendingReceipt(null);
    setPendingExtraction(null);
    setReviewedDraft(null);
    setSplitDraft(null);
    setScanFlowStep('scan');
  };

  const openManualFlow = () => {
    resetForm();
    setEntryMode('manual');
    setCreateOpen(true);
  };

  const handleSendReminders = async () => {
    setSendingReminders(true);
    try {
      const res = await repository.runOverdueReminderCheck(room.id);
      await refresh();
      if (res.remindersSent > 0) {
        await triggerLocalPushNotification({
          title: 'Payment Reminders Sent',
          body: `Sent ${res.remindersSent} reminder(s) for unpaid shares in ${room.name}.`,
        });
      }
      Alert.alert(
        'Payment Reminders Checked',
        res.remindersSent > 0
          ? `Sent ${res.remindersSent} reminder(s) to unpaid participants.`
          : 'No new overdue reminders were needed right now (respects due dates, paid status, cooldown, and reminder caps).',
      );
    } catch (err) {
      Alert.alert(
        'Reminder error',
        err instanceof Error ? err.message : 'Could not run reminders',
      );
    } finally {
      setSendingReminders(false);
    }
  };

  const applyReviewedDraft = (draft: ReviewedReceiptDraft) => {
    setReceiptStoragePath(draft.storagePath);
    setReceiptUri(draft.previewUrl ?? draft.localUri);
    setExtractionWarnings(draft.warnings);
    setNeedsReview(draft.needsReview);
    setCurrencyCode(draft.currencyCode);
    setMerchant(draft.merchant);
    setTitle(draft.merchant);
    setTransactionDate(draft.transactionDate);
    setTotalInput(minorToInputString(draft.totalMinor, draft.currencyCode));
    const defaultAssignees =
      selectedParticipantIds.length > 0
        ? selectedParticipantIds
        : members.map((m) => m.userId);
    setItems(
      draft.items.map((item) => ({
        id: item.id,
        name: item.name,
        quantity: String(item.quantity),
        lineTotalInput: minorToInputString(
          item.lineTotalMinor,
          draft.currencyCode,
        ),
        assignedUserIds: [...defaultAssignees],
      })),
    );
  };

  const applyExtraction = (result: Awaited<ReturnType<typeof repository.scanReceipt>>) => {
    const ext = result.extraction;
    setReceiptStoragePath(result.storagePath);
    if (result.previewUrl) setReceiptUri(result.previewUrl);
    setExtractionWarnings(result.warnings);
    setNeedsReview(result.needsReview);
    const chosenCurrency = ext.currencyCode ?? room.defaultCurrency;
    setCurrencyCode(chosenCurrency);
    if (ext.merchant) {
      setMerchant(ext.merchant);
      setTitle(ext.merchant);
    }
    if (ext.transactionDate) {
      setTransactionDate(ext.transactionDate);
    }
    if (ext.totalMinor !== null) {
      setTotalInput(minorToInputString(ext.totalMinor, chosenCurrency));
    } else {
      setTotalInput('');
    }
    const defaultAssignees =
      selectedParticipantIds.length > 0
        ? selectedParticipantIds
        : members.map((m) => m.userId);
    setItems(
      ext.items.map((item, idx) => ({
        id: `ext-${Date.now()}-${idx}`,
        name: item.name,
        quantity: String(item.quantity),
        lineTotalInput:
          item.lineTotalMinor !== null
            ? minorToInputString(item.lineTotalMinor, chosenCurrency)
            : '',
        assignedUserIds: [...defaultAssignees],
      })),
    );
  };

  const handlePickAndScanReceipt = async (
    source: 'camera' | 'library' | 'demo',
    demoPreset?: DemoReceiptPreset,
  ) => {
    setScanning(true);
    try {
      let localUri: string | null = null;
      if (source !== 'demo') {
        const permission =
          source === 'camera'
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(
            'Permission required',
            `Allow ${source} access to scan receipts.`,
          );
          return;
        }
        const picked =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync({ quality: 0.75 })
            : await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.75,
              });
        if (picked.canceled || !picked.assets[0]?.uri) return;
        localUri = picked.assets[0].uri;
        setReceiptUri(localUri);
      }

      const extracted = await repository.scanReceipt({
        roomId: room.id,
        photoUri: localUri,
        demoPreset,
      });
      applyExtraction(extracted);
    } catch (err) {
      Alert.alert(
        'Receipt scan failed',
        err instanceof Error ? err.message : 'Enter fields manually below.',
      );
    } finally {
      setScanning(false);
    }
  };

  const toggleParticipant = (userId: string) => {
    setSelectedParticipantIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const toggleItemAssignee = (itemId: string, userId: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.assignedUserIds.includes(userId);
        return {
          ...item,
          assignedUserIds: exists
            ? item.assignedUserIds.filter((id) => id !== userId)
            : [...item.assignedUserIds, userId],
        };
      }),
    );
  };

  const addLineItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}-${prev.length}`,
        name: '',
        quantity: '1',
        lineTotalInput: '',
        assignedUserIds: [...selectedParticipantIds],
      },
    ]);
  };

  const removeLineItem = (itemId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  // Live deterministic split preview (P0 Equal/Custom + P1 Percentage/Item-based)
  const splitPreview = useMemo<{
    totalMinor: number | null;
    allocations: SplitAllocation[];
    error: string | null;
  }>(() => {
    if (!totalInput.trim()) {
      return { totalMinor: null, allocations: [], error: null };
    }
    let totalMinor: number;
    try {
      totalMinor = parseMajorToMinor(totalInput, currencyCode);
      if (totalMinor <= 0) {
        return { totalMinor: null, allocations: [], error: 'Total must be greater than zero' };
      }
    } catch (err) {
      return {
        totalMinor: null,
        allocations: [],
        error: err instanceof Error ? err.message : 'Invalid total',
      };
    }

    if (selectedParticipantIds.length === 0 && splitMethod !== 'item_based') {
      return {
        totalMinor,
        allocations: [],
        error: 'Select at least one participating roommate.',
      };
    }

    try {
      if (splitMethod === 'equal') {
        return {
          totalMinor,
          allocations: calculateEqualSplit(totalMinor, selectedParticipantIds),
          error: null,
        };
      }
      if (splitMethod === 'custom') {
        const entries = selectedParticipantIds.map((userId) => ({
          userId,
          shareMinor: parseMajorToMinor(customInputs[userId] || '0', currencyCode),
        }));
        return {
          totalMinor,
          allocations: validateAndBuildCustomSplit(totalMinor, entries),
          error: null,
        };
      }
      if (splitMethod === 'percentage') {
        const pctEntries = selectedParticipantIds.map((userId) => ({
          userId,
          percentage: Number.parseFloat(percentInputs[userId] || '0'),
        }));
        return {
          totalMinor,
          allocations: calculatePercentageSplit(totalMinor, pctEntries),
          error: null,
        };
      }
      // P1: Item-based split
      const validItems = items
        .filter((i) => i.lineTotalInput.trim().length > 0)
        .map((i) => ({
          id: i.id,
          lineTotalMinor: parseMajorToMinor(i.lineTotalInput, currencyCode),
          assignedUserIds:
            i.assignedUserIds.length > 0 ? i.assignedUserIds : selectedParticipantIds,
        }));
      return {
        totalMinor,
        allocations: calculateItemBasedSplit(
          totalMinor,
          validItems,
          selectedParticipantIds,
        ),
        error: null,
      };
    } catch (err) {
      return {
        totalMinor,
        allocations: [],
        error: err instanceof Error ? err.message : 'Invalid split',
      };
    }
  }, [
    totalInput,
    currencyCode,
    selectedParticipantIds,
    splitMethod,
    customInputs,
    percentInputs,
    items,
  ]);

  const handleSaveExpense = async () => {
    if (title.trim().length < 2) {
      Alert.alert('Missing title', 'Enter a short title for this expense.');
      return;
    }
    if (!splitPreview.totalMinor || splitPreview.error || splitPreview.allocations.length === 0) {
      Alert.alert(
        'Cannot save expense',
        splitPreview.error ?? 'Check the total amount and split allocations.',
      );
      return;
    }

    setSaving(true);
    try {
      const parsedItems = items
        .filter((i) => i.name.trim().length > 0 && i.lineTotalInput.trim().length > 0)
        .map((i) => {
          const lineTotalMinor = parseMajorToMinor(i.lineTotalInput, currencyCode);
          const qty = Math.max(1, Number.parseFloat(i.quantity) || 1);
          return {
            name: i.name.trim(),
            quantity: qty,
            unitPriceMinor: Math.round(lineTotalMinor / qty),
            lineTotalMinor,
            assignedUserIds: i.assignedUserIds,
          };
        });

      await repository.createExpense(
        {
          roomId: room.id,
          title: title.trim(),
          merchant: merchant.trim() || null,
          transactionDate: transactionDate.trim() || null,
          currencyCode,
          totalMinor: splitPreview.totalMinor,
          splitMethod,
          dueAt: new Date(
            Date.now() + Number.parseInt(duePresetHours, 10) * 3600 * 1000,
          ).toISOString(),
          paidBy: paidBy || currentUserId,
          receiptStoragePath,
          receiptPreviewUrl: receiptUri,
          needsReview,
          items: parsedItems,
          allocations: splitPreview.allocations,
        },
        currentUserId,
      );
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      Alert.alert('Save failed', err instanceof Error ? err.message : 'Error saving expense');
    } finally {
      setSaving(false);
    }
  };

  const handlePaymentToggle = async (
    expense: Expense,
    participantId: string,
    targetStatus: 'paid' | 'unpaid',
    action: 'marked_paid' | 'marked_unpaid' | 'creator_confirmed',
  ) => {
    try {
      await repository.updatePaymentStatus({
        participantId,
        expenseId: expense.id,
        roomId: room.id,
        actorId: currentUserId,
        newStatus: targetStatus,
        action,
        note:
          action === 'marked_paid'
            ? 'Self-reported transfer complete'
            : action === 'creator_confirmed'
              ? 'Receiver verified payment received'
              : 'Reverted status manually',
      });
      await refresh();
      setSelectedExpense(null);
    } catch (err) {
      Alert.alert('Update failed', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await refresh();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={styles.frame}>
          {/* SECTION A — HEADER */}
          <SmartSplitHeader
            roomName={room.name}
            memberCount={members.length}
          />

          {/* Segmented View Toggle: Expenses | Insights & Forecast */}
          <View style={styles.viewToggle}>
            <TouchableOpacity
              style={[
                styles.viewToggleBtn,
                activeView === 'expenses' && styles.viewToggleBtnActive,
              ]}
              onPress={() => setActiveView('expenses')}
              activeOpacity={0.85}
            >
              <Ionicons
                name="receipt-outline"
                size={15}
                color={activeView === 'expenses' ? colors.white : colors.textSecondary}
              />
              <Text
                style={[
                  styles.viewToggleText,
                  activeView === 'expenses' && styles.viewToggleTextActive,
                ]}
              >
                {t.split.expensesTab}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.viewToggleBtn,
                activeView === 'insights' && styles.viewToggleBtnActive,
              ]}
              onPress={() => setActiveView('insights')}
              activeOpacity={0.85}
            >
              <Ionicons
                name="trending-up-outline"
                size={15}
                color={activeView === 'insights' ? colors.white : colors.textSecondary}
              />
              <Text
                style={[
                  styles.viewToggleText,
                  activeView === 'insights' && styles.viewToggleTextActive,
                ]}
              >
                {t.split.insightsTab}
              </Text>
            </TouchableOpacity>
          </View>

          {activeView === 'expenses' ? (
            <>
              {/* SECTION B — PRIMARY ACTION CARD */}
              <ReceiptScanCard
                onScanReceipt={openScanFlow}
                onAddManual={openManualFlow}
              />

              {/* SECTION C — RECENT EXPENSES (Latest 3 real expenses) */}
              <RecentExpensesSection
                expenses={expenses}
                members={members}
                onPressExpense={(exp) => setSelectedExpense(exp)}
                onViewAll={() => {
                  setExpenseFilter('all');
                  setAllExpensesOpen(true);
                }}
              />

              {/* SECTION D — PAYMENT REMINDERS */}
              <PaymentRemindersCard
                expenses={expenses}
                sendingReminders={sendingReminders}
                onViewUnpaid={() => {
                  setExpenseFilter('unpaid');
                  setAllExpensesOpen(true);
                }}
                onSendReminders={handleSendReminders}
              />
            </>
          ) : (
            <View style={{ gap: spacing.md }}>
              {/* Card 1: Spending Summary & Charts */}
              <Card>
                <Text style={styles.sectionLabel}>{t.split.summaryTitle}</Text>
                {currencySummaries.length === 0 ? (
                  <EmptyState
                    icon="bar-chart-outline"
                    title="No spending data yet"
                    message="Add or scan an expense to unlock currency-accurate charts."
                  />
                ) : (
                  currencySummaries.map((summary, sIdx) => (
                    <View
                      key={summary.currencyCode}
                      style={sIdx > 0 ? { marginTop: spacing.lg } : undefined}
                    >
                      <View style={styles.summaryHeaderRow}>
                        <Text style={styles.summaryBigTotal}>
                          {formatMinorUnits(summary.totalMinor, summary.currencyCode)}
                        </Text>
                        <StatusBadge
                          label={`${summary.currencyCode} · ${summary.collectedPercent}% paid`}
                          tone={summary.collectedPercent === 100 ? 'success' : 'info'}
                        />
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${summary.collectedPercent}%` },
                          ]}
                        />
                      </View>
                      <View style={styles.summarySplitRow}>
                        <Text style={styles.summaryPaidText}>
                          Paid: {formatMinorUnits(summary.paidMinor, summary.currencyCode)}
                        </Text>
                        <Text style={styles.summaryUnpaidText}>
                          Unpaid: {formatMinorUnits(summary.unpaidMinor, summary.currencyCode)}
                        </Text>
                      </View>

                      <View style={styles.chartDivider} />
                      {summary.perMember.map((row) => {
                        const name =
                          memberMap.get(row.userId)?.profile.displayName ?? 'Roommate';
                        const maxShare = Math.max(
                          1,
                          ...summary.perMember.map((m) => m.shareMinor),
                        );
                        const sharePct = Math.round((row.shareMinor / maxShare) * 100);
                        const paidRatio =
                          row.shareMinor > 0
                            ? Math.round((row.paidMinor / row.shareMinor) * 100)
                            : 0;
                        return (
                          <View key={row.userId} style={styles.barItem}>
                            <View style={styles.barLabelRow}>
                              <Text style={styles.barName}>
                                {name}
                                {row.userId === currentUserId ? ' (You)' : ''}
                              </Text>
                              <Text style={styles.barValue}>
                                {formatMinorUnits(row.paidMinor, summary.currencyCode)} /{' '}
                                {formatMinorUnits(row.shareMinor, summary.currencyCode)}
                              </Text>
                            </View>
                            <View style={styles.barOuter}>
                              <View style={[styles.barShare, { width: `${sharePct}%` }]}>
                                <View
                                  style={[styles.barPaid, { width: `${paidRatio}%` }]}
                                />
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ))
                )}
              </Card>

              {/* Card 2: 30-Day Recurring Spend Forecast */}
              <Card>
                <Text style={styles.sectionLabel}>{t.split.forecastTitle}</Text>
                <Text style={styles.subHint}>{t.split.forecastSubtitle}</Text>
                {forecasts.length === 0 ? (
                  <Text style={styles.subHint}>
                    Record expenses to calculate a 30-day projection.
                  </Text>
                ) : (
                  forecasts.map((fc) => (
                    <View key={fc.currencyCode} style={styles.forecastBlock}>
                      <View style={styles.summaryHeaderRow}>
                        <Text style={styles.forecastCurr}>{fc.currencyCode}</Text>
                        <StatusBadge
                          label={`${fc.confidence.toUpperCase()} confidence`}
                          tone={
                            fc.confidence === 'high'
                              ? 'success'
                              : fc.confidence === 'medium'
                                ? 'info'
                                : 'warning'
                          }
                        />
                      </View>
                      <View style={styles.forecastStatsRow}>
                        <View style={styles.forecastStatBox}>
                          <Text style={styles.forecastStatLabel}>
                            {t.split.projected30Days}
                          </Text>
                          <Text style={styles.forecastStatValue}>
                            {formatMinorUnits(
                              fc.projected30DayTotalMinor,
                              fc.currencyCode,
                            )}
                          </Text>
                        </View>
                        <View style={styles.forecastStatBox}>
                          <Text style={styles.forecastStatLabel}>
                            {t.split.projectedPerMember}
                          </Text>
                          <Text style={styles.forecastStatValue}>
                            {formatMinorUnits(
                              fc.projectedPerMemberMinor,
                              fc.currencyCode,
                            )}
                          </Text>
                        </View>
                      </View>
                      {fc.topCategories.length > 0 ? (
                        <View style={{ marginTop: 8, gap: 4 }}>
                          <Text style={styles.fieldLabel}>Top recurring items</Text>
                          {fc.topCategories.map((cat) => (
                            <View key={cat.label} style={styles.allocRow}>
                              <Text style={styles.barName} numberOfLines={1}>
                                • {cat.label} ({cat.count}x)
                              </Text>
                              <Text style={styles.barValue}>
                                {formatMinorUnits(cat.totalMinor, fc.currencyCode)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ))
                )}
              </Card>

              {/* Card 3: Roommate Gamification Leaderboard */}
              <Card>
                <Text style={styles.sectionLabel}>{t.split.gamificationTitle}</Text>
                <Text style={styles.subHint}>{t.split.gamificationSubtitle}</Text>
                {leaderboard.map((entry, idx) => (
                  <View
                    key={entry.userId}
                    style={[
                      styles.leaderRow,
                      idx < leaderboard.length - 1 && styles.leaderDivider,
                    ]}
                  >
                    <View style={styles.rankBadge}>
                      <Text style={styles.rankText}>#{idx + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.leaderName}>
                        {entry.displayName}
                        {entry.userId === currentUserId ? ' (You)' : ''}
                      </Text>
                      <Text style={styles.leaderMeta}>
                        {entry.completedChores} chores ({entry.onTimeChores} on-time) ·{' '}
                        {entry.paidShares} paid
                        {entry.verifiedShares > 0
                          ? ` (${entry.verifiedShares} verified)`
                          : ''}
                      </Text>
                      {entry.badges.length > 0 ? (
                        <View style={styles.badgeWrap}>
                          {entry.badges.map((b) => (
                            <View
                              key={b.id}
                              style={[
                                styles.miniBadge,
                                b.id === 'room_mvp' && styles.miniBadgeMvp,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.miniBadgeText,
                                  b.id === 'room_mvp' && styles.miniBadgeMvpText,
                                ]}
                              >
                                {b.label}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.leaderPts}>{entry.points}</Text>
                      <Text style={styles.leaderPtsUnit}>{t.split.points}</Text>
                    </View>
                  </View>
                ))}
              </Card>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Scan Receipt (Step 1), AI Processing (Step 2), Review (Step 3), Split & Confirm Flow */}
      <Modal
        visible={scanFlowStep !== 'closed'}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (scanFlowStep === 'confirm') {
            setScanFlowStep('split');
          } else if (scanFlowStep === 'split') {
            setScanFlowStep('review');
          } else if (scanFlowStep === 'processing' || scanFlowStep === 'review') {
            setScanFlowStep('scan');
          } else {
            setPendingReceipt(null);
            setPendingExtraction(null);
            setReviewedDraft(null);
            setSplitDraft(null);
            setScanFlowStep('closed');
          }
        }}
      >
        {scanFlowStep === 'confirm' && reviewedDraft && splitDraft ? (
          <ConfirmExpenseScreen
            roomId={room.id}
            draft={reviewedDraft}
            split={splitDraft}
            members={members}
            currentUserId={currentUserId}
            repository={repository}
            onGoBackAndEdit={() => setScanFlowStep('split')}
            onExpenseCreated={async (created) => {
              setPendingReceipt(null);
              setPendingExtraction(null);
              setReviewedDraft(null);
              setSplitDraft(null);
              setScanFlowStep('closed');
              setExpenseCreatedSuccess(true);
              setSelectedExpense(created);
              await refresh();
            }}
          />
        ) : scanFlowStep === 'split' && reviewedDraft ? (
          <SplitExpenseScreen
            draft={reviewedDraft}
            members={members}
            currentUserId={currentUserId}
            initialSplit={splitDraft}
            onBack={(currentSplit) => {
              setSplitDraft(currentSplit);
              setScanFlowStep('review');
            }}
            onReviewSplit={(split) => {
              setSplitDraft(split);
              setScanFlowStep('confirm');
            }}
          />
        ) : scanFlowStep === 'review' && pendingExtraction ? (
          <ReviewReceiptScreen
            extractionResult={pendingExtraction.result}
            localUri={pendingExtraction.localUri}
            defaultCurrency={room.defaultCurrency}
            initialDraft={reviewedDraft}
            onBack={() => setScanFlowStep('scan')}
            onRescan={() => {
              setPendingExtraction(null);
              setReviewedDraft(null);
              setSplitDraft(null);
              setScanFlowStep('scan');
            }}
            onContinueToSplit={(draft) => {
              setReviewedDraft(draft);
              setScanFlowStep('split');
            }}
          />
        ) : scanFlowStep === 'processing' && pendingReceipt ? (
          <ProcessingReceiptScreen
            roomId={room.id}
            receipt={pendingReceipt}
            repository={repository}
            onBack={() => setScanFlowStep('scan')}
            onExtractionComplete={(result, localUri) => {
              setPendingExtraction({ result, localUri });
              setReviewedDraft(null);
              setSplitDraft(null);
              setScanFlowStep('review');
            }}
          />
        ) : (
          <ScanReceiptScreen
            roomId={room.id}
            repository={repository}
            initialSelected={pendingReceipt}
            onBack={() => {
              setPendingReceipt(null);
              setPendingExtraction(null);
              setReviewedDraft(null);
              setSplitDraft(null);
              setScanFlowStep('closed');
            }}
            onSubmitReceipt={(asset) => {
              setPendingReceipt(asset);
              setScanFlowStep('processing');
            }}
            onExtractionComplete={(result, localUri) => {
              setPendingExtraction({ result, localUri });
              setReviewedDraft(null);
              setSplitDraft(null);
              setScanFlowStep('review');
            }}
          />
        )}
      </Modal>

      {/* All / Unpaid Expenses Modal */}
      <ModalSheet
        visible={allExpensesOpen}
        title={
          expenseFilter === 'unpaid' ? 'Unpaid Expenses' : 'All Shared Expenses'
        }
        onClose={() => setAllExpensesOpen(false)}
      >
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector<ExpenseFilter>
            options={[
              { value: 'all', label: `All (${expenses.length})` },
              {
                value: 'unpaid',
                label: `Unpaid (${expenses.filter((e) => deriveExpensePaymentState(e).kind === 'unpaid').length})`,
              },
              {
                value: 'paid',
                label: `All paid (${expenses.filter((e) => deriveExpensePaymentState(e).kind === 'all_paid').length})`,
              },
            ]}
            selected={expenseFilter}
            onSelect={setExpenseFilter}
          />
        </View>

        {filteredAllExpenses.length === 0 ? (
          <EmptyState
            icon="checkmark-circle-outline"
            title={
              expenseFilter === 'unpaid'
                ? 'Everyone is up to date!'
                : 'No expenses in this filter'
            }
            message={
              expenseFilter === 'unpaid'
                ? 'All shared expenses have been marked as paid.'
                : 'Scan a receipt or add an expense to get started.'
            }
          />
        ) : (
          filteredAllExpenses.map((exp, idx) => (
            <ExpenseListItem
              key={exp.id}
              expense={exp}
              payerName={memberMap.get(exp.paidBy)?.profile.displayName ?? 'Roommate'}
              onPress={() => {
                setAllExpensesOpen(false);
                setSelectedExpense(exp);
              }}
              showDivider={idx < filteredAllExpenses.length - 1}
            />
          ))
        )}
      </ModalSheet>

      {/* Add Expense & AI Receipt Review Modal */}
      <ModalSheet
        visible={createOpen}
        title={entryMode === 'scan' ? 'Confirm & Save Expense' : 'Add Expense Manually'}
        onClose={() => setCreateOpen(false)}
      >
        {entryMode === 'scan' && reviewedDraft ? (
          <SecondaryButton
            label="Back to Split Expense"
            icon="arrow-back-outline"
            onPress={() => {
              setCreateOpen(false);
              setScanFlowStep('split');
            }}
            style={{ marginBottom: spacing.md }}
          />
        ) : null}
        {entryMode === 'scan' ? (
          <Card style={{ backgroundColor: colors.primarySoft, borderColor: '#C5DDE3' }}>
          <Text style={styles.sectionLabel}>1. Receipt Capture (AI Extraction)</Text>
          <Text style={styles.subHint}>
            AI extracts structured JSON; you must always review and edit before saving.
          </Text>
          <View style={styles.btnRow}>
            <SecondaryButton
              label="Camera"
              icon="camera-outline"
              onPress={() => handlePickAndScanReceipt('camera')}
              disabled={scanning}
              style={{ flex: 1, backgroundColor: colors.white }}
            />
            <SecondaryButton
              label="Library"
              icon="images-outline"
              onPress={() => handlePickAndScanReceipt('library')}
              disabled={scanning}
              style={{ flex: 1, backgroundColor: colors.white }}
            />
          </View>

          {mode === 'demo' ? (
            <View style={{ marginTop: spacing.sm }}>
              <Text style={styles.demoLabel}>Quick Demo Receipts:</Text>
              <View style={styles.presetRow}>
                <TouchableOpacity
                  style={styles.presetPill}
                  onPress={() => handlePickAndScanReceipt('demo', 'clean_usd')}
                >
                  <Text style={styles.presetText}>Clean USD</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.presetPill}
                  onPress={() => handlePickAndScanReceipt('demo', 'uncertain_eur')}
                >
                  <Text style={styles.presetText}>Blurry / Uncertain</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.presetPill}
                  onPress={() => handlePickAndScanReceipt('demo', 'ramen_jpy')}
                >
                  <Text style={styles.presetText}>JPY (0 decimals)</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {scanning ? (
            <Text style={styles.scanningText}>Extracting receipt fields...</Text>
          ) : null}
          {receiptUri ? (
            <Image
              source={{ uri: receiptUri }}
              style={styles.receiptPreview}
              resizeMode="cover"
            />
          ) : null}
          </Card>
        ) : null}

        {extractionWarnings.length > 0 ? (
          <View style={styles.warningCard}>
            <View style={styles.warningHeader}>
              <Ionicons name="warning-outline" size={18} color={colors.warning} />
              <Text style={styles.warningTitle}>Review Needed (Uncertainty Flagged)</Text>
            </View>
            {extractionWarnings.map((w, i) => (
              <Text key={`${w}-${i}`} style={styles.warningItem}>
                • {w}
              </Text>
            ))}
          </View>
        ) : null}

        <Text style={styles.sectionLabel}>2. Review & Edit Expense Details</Text>
        <TextField
          label="Title"
          placeholder="e.g., Weekly Groceries"
          value={title}
          onChangeText={setTitle}
        />
        <TextField
          label="Merchant (optional)"
          placeholder="e.g., Trader Joe’s"
          value={merchant}
          onChangeText={setMerchant}
        />
        <TextField
          label="Transaction Date (YYYY-MM-DD)"
          value={transactionDate}
          onChangeText={setTransactionDate}
        />

        <Text style={styles.fieldLabel}>Currency (ISO 4217)</Text>
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector
            options={SUPPORTED_CURRENCIES.slice(0, 10).map((c) => ({
              value: c.code,
              label: `${c.code} (${c.symbol.trim()})`,
            }))}
            selected={currencyCode}
            onSelect={setCurrencyCode}
          />
        </View>

        <TextField
          label={`Final Total (${currencyCode})`}
          placeholder={currencyCode === 'JPY' || currencyCode === 'VND' ? '3100' : '45.00'}
          value={totalInput}
          onChangeText={setTotalInput}
          keyboardType="decimal-pad"
          hint="Stored as integer minor units — zero floating-point rounding drift."
        />

        <Text style={styles.sectionLabel}>3. Select Participants</Text>
        <Text style={styles.subHint}>
          Unselected roommates receive no share and no payment reminders.
        </Text>
        <View style={styles.participantGrid}>
          {members.map((m) => {
            const active = selectedParticipantIds.includes(m.userId);
            return (
              <TouchableOpacity
                key={m.userId}
                onPress={() => toggleParticipant(m.userId)}
                style={[styles.partChip, active && styles.partChipActive]}
              >
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={16}
                  color={active ? colors.white : colors.textSecondary}
                />
                <Text
                  style={[styles.partChipText, active && { color: colors.white }]}
                >
                  {m.profile.displayName}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>
          4. Split Method
        </Text>
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector<SplitMethod>
            options={[
              { value: 'equal', label: 'Equal (P0)' },
              { value: 'custom', label: 'Custom (P0)' },
              { value: 'percentage', label: 'Percent (P1)' },
              { value: 'item_based', label: 'By Item (P1)' },
            ]}
            selected={splitMethod}
            onSelect={setSplitMethod}
          />
        </View>

        {splitMethod === 'item_based' || items.length > 0 ? (
          <Card style={{ backgroundColor: colors.surfaceMuted }}>
            <View style={styles.itemsHeader}>
              <Text style={styles.fieldLabel}>Line Items ({items.length})</Text>
              <TouchableOpacity onPress={addLineItem}>
                <Text style={styles.addItemLink}>+ Add Item</Text>
              </TouchableOpacity>
            </View>
            {items.length === 0 ? (
              <Text style={styles.subHint}>
                Tap "+ Add Item" or scan a receipt to assign items to roommates.
              </Text>
            ) : null}
            {items.map((item, idx) => (
              <View key={item.id} style={styles.itemBlock}>
                <View style={styles.itemEditRow}>
                  <TextInput
                    style={[styles.inlineInput, { flex: 2 }]}
                    value={item.name}
                    placeholder="Item name"
                    onChangeText={(txt) =>
                      setItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: txt } : row)),
                      )
                    }
                  />
                  <TextInput
                    style={[styles.inlineInput, { flex: 1 }]}
                    value={item.lineTotalInput}
                    placeholder="Total"
                    keyboardType="decimal-pad"
                    onChangeText={(txt) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, lineTotalInput: txt } : row,
                        ),
                      )
                    }
                  />
                  <TouchableOpacity
                    onPress={() => removeLineItem(item.id)}
                    style={styles.removeItemBtn}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  </TouchableOpacity>
                </View>

                {splitMethod === 'item_based' ? (
                  <View style={styles.itemAssignRow}>
                    <Text style={styles.assignLabel}>Shared by:</Text>
                    {members.map((m) => {
                      const assigned = item.assignedUserIds.includes(m.userId);
                      return (
                        <TouchableOpacity
                          key={m.userId}
                          onPress={() => toggleItemAssignee(item.id, m.userId)}
                          style={[
                            styles.miniAssignee,
                            assigned && styles.miniAssigneeActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniAssigneeText,
                              assigned && { color: colors.white },
                            ]}
                          >
                            {m.profile.displayName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ))}
          </Card>
        ) : null}

        {splitMethod === 'custom'
          ? selectedParticipantIds.map((uid) => (
              <TextField
                key={uid}
                label={`${memberMap.get(uid)?.profile.displayName ?? uid} share (${currencyCode})`}
                placeholder="0"
                keyboardType="decimal-pad"
                value={customInputs[uid] ?? ''}
                onChangeText={(txt) =>
                  setCustomInputs((prev) => ({ ...prev, [uid]: txt }))
                }
              />
            ))
          : null}

        {splitMethod === 'percentage'
          ? selectedParticipantIds.map((uid) => (
              <TextField
                key={uid}
                label={`${memberMap.get(uid)?.profile.displayName ?? uid} percentage (%)`}
                placeholder="25"
                keyboardType="decimal-pad"
                value={percentInputs[uid] ?? ''}
                onChangeText={(txt) =>
                  setPercentInputs((prev) => ({ ...prev, [uid]: txt }))
                }
              />
            ))
          : null}

        {splitPreview.error ? (
          <Text style={styles.errorBox}>{splitPreview.error}</Text>
        ) : null}

        {splitPreview.allocations.length > 0 && splitPreview.totalMinor ? (
          <Card style={{ backgroundColor: colors.successBg, borderColor: '#B5E0D2' }}>
            <Text style={[styles.fieldLabel, { color: colors.success }]}>
              Exact Share Preview (Sum Verified)
            </Text>
            {splitPreview.allocations.map((alloc) => (
              <View key={alloc.userId} style={styles.allocRow}>
                <Text style={styles.allocName}>
                  {memberMap.get(alloc.userId)?.profile.displayName ?? alloc.userId}
                </Text>
                <Text style={styles.allocAmt}>
                  {formatMinorUnits(alloc.shareMinor, currencyCode)}
                </Text>
              </View>
            ))}
            <View style={[styles.allocRow, styles.allocTotalRow]}>
              <Text style={[styles.allocName, { fontWeight: '800' }]}>Total Check</Text>
              <Text style={[styles.allocAmt, { fontWeight: '800' }]}>
                {formatMinorUnits(sumAllocations(splitPreview.allocations), currencyCode)}
              </Text>
            </View>
          </Card>
        ) : null}

        <Text style={styles.fieldLabel}>Who paid originally?</Text>
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector
            options={members.map((m) => ({
              value: m.userId,
              label: m.profile.displayName,
            }))}
            selected={paidBy || currentUserId}
            onSelect={setPaidBy}
          />
        </View>

        <Text style={styles.fieldLabel}>Payment Due Preset</Text>
        <View style={{ marginBottom: spacing.lg }}>
          <ChipSelector<'24' | '48' | '168'>
            options={[
              { value: '24', label: '24 hours' },
              { value: '48', label: '48 hours' },
              { value: '168', label: '7 days' },
            ]}
            selected={duePresetHours}
            onSelect={setDuePresetHours}
          />
        </View>

        <PrimaryButton
          label="Save Expense & Notify Participants"
          icon="checkmark-circle-outline"
          onPress={handleSaveExpense}
          loading={saving}
        />
      </ModalSheet>

      {/* Expense Detail & P1 Receiver Confirmation + Receipt Viewer */}
      <ModalSheet
        visible={Boolean(selectedExpense)}
        title={selectedExpense?.title ?? 'Expense Detail'}
        onClose={() => {
          setSelectedExpense(null);
          setExpenseCreatedSuccess(false);
        }}
      >
        {selectedExpense ? (
          <>
            {expenseCreatedSuccess ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#DCFCE7',
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  marginBottom: spacing.md,
                }}
              >
                <Ionicons name="checkmark-circle" size={18} color="#15803D" />
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: '700',
                    color: '#166534',
                  }}
                >
                  Expense created successfully
                </Text>
              </View>
            ) : null}
            <View style={styles.detailHero}>
              <Text style={styles.detailAmount}>
                {formatMinorUnits(
                  selectedExpense.totalMinor,
                  selectedExpense.currencyCode,
                )}
              </Text>
              <Text style={styles.detailSub}>
                {selectedExpense.currencyCode} · Split:{' '}
                {selectedExpense.splitMethod.replace('_', ' ')} · Due{' '}
                {new Date(selectedExpense.dueAt).toLocaleString()}
              </Text>
            </View>

            <View style={styles.noteBanner}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.info} />
              <Text style={styles.noteText}>{t.paymentSelfReportNote}</Text>
            </View>

            {selectedExpense.receiptPreviewUrl ? (
              <Card>
                <Text style={styles.fieldLabel}>Attached Receipt Photo</Text>
                <Image
                  source={{ uri: selectedExpense.receiptPreviewUrl }}
                  style={styles.receiptDetailImage}
                  resizeMode="cover"
                />
              </Card>
            ) : null}

            {selectedExpense.items.length > 0 ? (
              <Card>
                <Text style={styles.fieldLabel}>Line Items</Text>
                {selectedExpense.items.map((item) => (
                  <View key={item.id} style={styles.allocRow}>
                    <Text style={styles.allocName}>
                      {item.quantity}x {item.name}
                    </Text>
                    <Text style={styles.allocAmt}>
                      {formatMinorUnits(
                        item.lineTotalMinor,
                        selectedExpense.currencyCode,
                      )}
                    </Text>
                  </View>
                ))}
              </Card>
            ) : null}

            <Card>
              <Text style={styles.fieldLabel}>Participant Payment Status</Text>
              {selectedExpense.participants.map((part) => {
                const name =
                  memberMap.get(part.userId)?.profile.displayName ?? part.userId;
                const isSelf = part.userId === currentUserId;
                const isPayer =
                  selectedExpense.paidBy === currentUserId ||
                  selectedExpense.createdBy === currentUserId;
                const isVerifiedByPayer = selectedExpense.confirmations.some(
                  (c) =>
                    c.participantId === part.id && c.action === 'creator_confirmed',
                );

                return (
                  <View key={part.id} style={styles.partDetailRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.allocName}>
                        {name}
                        {isSelf ? ' (You)' : ''}
                      </Text>
                      <Text style={styles.partShareText}>
                        {formatMinorUnits(part.shareMinor, selectedExpense.currencyCode)}
                      </Text>
                      {isVerifiedByPayer ? (
                        <Text style={styles.verifiedTag}>✓ Verified by payer</Text>
                      ) : null}
                    </View>
                    <View style={styles.partActionCol}>
                      <StatusBadge
                        label={part.paymentStatus.toUpperCase()}
                        tone={part.paymentStatus === 'paid' ? 'success' : 'danger'}
                      />
                      {part.paymentStatus === 'unpaid' && (isSelf || isPayer) ? (
                        <TouchableOpacity
                          style={styles.markPaidBtn}
                          onPress={() =>
                            handlePaymentToggle(
                              selectedExpense,
                              part.id,
                              'paid',
                              isSelf ? 'marked_paid' : 'creator_confirmed',
                            )
                          }
                        >
                          <Text style={styles.markPaidText}>
                            {isSelf ? 'Mark as Paid' : 'Confirm Paid'}
                          </Text>
                        </TouchableOpacity>
                      ) : part.paymentStatus === 'paid' && isPayer && !isSelf && !isVerifiedByPayer ? (
                        <TouchableOpacity
                          style={styles.verifyBtn}
                          onPress={() =>
                            handlePaymentToggle(
                              selectedExpense,
                              part.id,
                              'paid',
                              'creator_confirmed',
                            )
                          }
                        >
                          <Text style={styles.markPaidText}>Verify Receipt</Text>
                        </TouchableOpacity>
                      ) : part.paymentStatus === 'paid' && (isSelf || isPayer) ? (
                        <TouchableOpacity
                          onPress={() =>
                            handlePaymentToggle(
                              selectedExpense,
                              part.id,
                              'unpaid',
                              'marked_unpaid',
                            )
                          }
                        >
                          <Text style={styles.undoText}>Undo</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </Card>

            <Card>
              <Text style={styles.fieldLabel}>Payment Audit Trail</Text>
              {selectedExpense.confirmations.length === 0 ? (
                <Text style={styles.subHint}>No status changes recorded yet.</Text>
              ) : (
                selectedExpense.confirmations.map((conf) => (
                  <View key={conf.id} style={styles.auditRow}>
                    <Text style={styles.auditText}>
                      {memberMap.get(conf.actorId)?.profile.displayName ?? 'Member'} ·{' '}
                      {conf.action.replace('_', ' ')}
                      {conf.note ? ` — "${conf.note}"` : ''}
                    </Text>
                    <Text style={styles.auditTime}>
                      {new Date(conf.createdAt).toLocaleString()}
                    </Text>
                  </View>
                ))
              )}
            </Card>
          </>
        ) : null}
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F6FA' },
  content: { padding: 16, paddingBottom: 32, alignItems: 'center' },
  frame: { width: '100%', maxWidth: 720 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    gap: 3,
  },
  addBtnText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  noteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.infoBg,
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  noteText: { flex: 1, fontSize: 12, color: colors.info, lineHeight: 16 },
  summaryBigTotal: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.primaryDark,
    marginTop: 2,
  },
  progressTrack: {
    height: 10,
    backgroundColor: colors.dangerBg,
    borderRadius: 5,
    overflow: 'hidden',
    marginTop: spacing.md,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.success,
    borderRadius: 5,
  },
  summarySplitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  summaryPaidText: { fontSize: 12, fontWeight: '700', color: colors.success },
  summaryUnpaidText: { fontSize: 12, fontWeight: '700', color: colors.danger },
  chartDivider: {
    height: 1,
    backgroundColor: colors.surfaceMuted,
    marginVertical: spacing.md,
  },
  barItem: { marginBottom: 10 },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  barName: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  barValue: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  barOuter: {
    height: 10,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barShare: {
    height: '100%',
    backgroundColor: '#F3D299',
    borderRadius: 5,
    overflow: 'hidden',
  },
  barPaid: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 5,
  },
  expTop: { flexDirection: 'row', justifyContent: 'space-between' },
  expTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  expMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 3 },
  expTotal: { fontSize: 18, fontWeight: '800', color: colors.primaryDark },
  expCurr: { fontSize: 11, color: colors.textMuted, fontWeight: '700' },
  expBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.md,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primaryDark,
    marginBottom: 4,
  },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  subHint: { fontSize: 12, color: colors.textSecondary, marginBottom: spacing.sm },
  btnRow: { flexDirection: 'row', gap: spacing.sm },
  demoLabel: { fontSize: 11, fontWeight: '700', color: colors.primary, marginBottom: 6 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  presetText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  scanningText: {
    marginTop: spacing.sm,
    color: colors.primary,
    fontWeight: '600',
    fontSize: 13,
  },
  receiptPreview: {
    width: '100%',
    height: 140,
    borderRadius: radii.md,
    marginTop: spacing.sm,
  },
  receiptDetailImage: {
    width: '100%',
    height: 200,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  warningCard: {
    backgroundColor: colors.warningBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: '#F3D299',
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  warningHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  warningTitle: { fontSize: 13, fontWeight: '800', color: colors.warning },
  warningItem: { fontSize: 12, color: colors.warning, lineHeight: 17 },
  itemsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  addItemLink: { fontSize: 13, fontWeight: '700', color: colors.primary },
  itemBlock: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemEditRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  inlineInput: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    color: colors.textPrimary,
  },
  removeItemBtn: { padding: 6 },
  itemAssignRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  assignLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  miniAssignee: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  miniAssigneeActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  miniAssigneeText: { fontSize: 11, fontWeight: '600', color: colors.textPrimary },
  participantGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  partChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  partChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  partChipText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  errorBox: {
    color: colors.danger,
    backgroundColor: colors.dangerBg,
    padding: spacing.sm,
    borderRadius: radii.sm,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  allocRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  allocTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#B5E0D2',
    marginTop: 6,
    paddingTop: 6,
  },
  allocName: { fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  allocAmt: { fontSize: 14, color: colors.textPrimary, fontWeight: '700' },
  detailHero: { alignItems: 'center', paddingVertical: spacing.md },
  detailAmount: { fontSize: 30, fontWeight: '800', color: colors.primaryDark },
  detailSub: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  partDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  partShareText: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  verifiedTag: { fontSize: 11, color: colors.success, fontWeight: '700', marginTop: 3 },
  partActionCol: { alignItems: 'flex-end', gap: 6 },
  markPaidBtn: {
    backgroundColor: colors.success,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  verifyBtn: {
    backgroundColor: colors.info,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  markPaidText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  undoText: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  auditRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  auditText: { fontSize: 13, color: colors.textPrimary },
  auditTime: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.pill,
    padding: 4,
    gap: 4,
    marginBottom: spacing.md,
  },
  viewToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.pill,
  },
  viewToggleBtnActive: {
    backgroundColor: colors.primary,
  },
  viewToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  viewToggleTextActive: {
    color: colors.white,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  forecastBlock: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  forecastCurr: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  forecastStatsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  forecastStatBox: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  forecastStatLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  forecastStatValue: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.primaryDark,
    marginTop: 2,
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  leaderDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  rankBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primary,
  },
  leaderName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  leaderMeta: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  badgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
  },
  miniBadge: {
    backgroundColor: colors.infoBg,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  miniBadgeMvp: {
    backgroundColor: colors.warningBg,
  },
  miniBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.info,
  },
  miniBadgeMvpText: {
    color: colors.warning,
  },
  leaderPts: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.primary,
  },
  leaderPtsUnit: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
});
