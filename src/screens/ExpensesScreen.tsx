import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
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
import { strings } from '../lib/i18n';
import type { DemoReceiptPreset } from '../services';
import type { Expense, SplitMethod } from '../types/domain';
import {
  Card,
  ChipSelector,
  EmptyState,
  ModalSheet,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StatusBadge,
  TextField,
} from '../components/ui';
import { colors, radii, spacing } from '../theme/tokens';

interface EditableItem {
  id: string;
  name: string;
  quantity: string;
  lineTotalInput: string;
  assignedUserIds: string[];
}

type ViewTab = 'expenses' | 'summary';

export function ExpensesScreen() {
  const { snapshot, currentUserId, repository, mode, refresh } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [viewTab, setViewTab] = useState<ViewTab>('expenses');

  // Create / AI Scan Modal State
  const [createOpen, setCreateOpen] = useState(false);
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

  const { room, members, expenses } = snapshot;
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  );

  // P1: Currency-grouped expense summary & per-member spending analytics
  const summaryByCurrency = useMemo(() => {
    const map = new Map<
      string,
      {
        currencyCode: string;
        totalMinor: number;
        paidMinor: number;
        unpaidMinor: number;
        count: number;
        perMember: Map<string, { shareMinor: number; paidMinor: number }>;
      }
    >();
    for (const exp of expenses) {
      let bucket = map.get(exp.currencyCode);
      if (!bucket) {
        bucket = {
          currencyCode: exp.currencyCode,
          totalMinor: 0,
          paidMinor: 0,
          unpaidMinor: 0,
          count: 0,
          perMember: new Map(),
        };
        map.set(exp.currencyCode, bucket);
      }
      bucket.totalMinor += exp.totalMinor;
      bucket.count += 1;
      for (const p of exp.participants) {
        if (p.paymentStatus === 'paid') bucket.paidMinor += p.shareMinor;
        else bucket.unpaidMinor += p.shareMinor;

        const mStats = bucket.perMember.get(p.userId) ?? { shareMinor: 0, paidMinor: 0 };
        mStats.shareMinor += p.shareMinor;
        if (p.paymentStatus === 'paid') mStats.paidMinor += p.shareMinor;
        bucket.perMember.set(p.userId, mStats);
      }
    }
    return [...map.values()];
  }, [expenses]);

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

  const openNewExpense = () => {
    resetForm();
    setCreateOpen(true);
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
        <SectionTitle
          title="Smart Split"
          subtitle="ISO 4217 multi-currency expenses · P0 + P1 splits & analytics"
          action={
            <TouchableOpacity style={styles.addBtn} onPress={openNewExpense}>
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          }
        />

        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector<ViewTab>
            options={[
              { value: 'expenses', label: `Expenses (${expenses.length})` },
              { value: 'summary', label: 'Summary & Charts' },
            ]}
            selected={viewTab}
            onSelect={setViewTab}
          />
        </View>

        {viewTab === 'summary' ? (
          summaryByCurrency.length === 0 ? (
            <Card>
              <EmptyState
                icon="bar-chart-outline"
                title="No spending data yet"
                message="Add shared expenses to see currency-safe totals and roommate breakdowns."
              />
            </Card>
          ) : (
            summaryByCurrency.map((bucket) => {
              const collectedPct =
                bucket.totalMinor > 0
                  ? Math.round((bucket.paidMinor / bucket.totalMinor) * 100)
                  : 0;
              const memberRows = [...bucket.perMember.entries()].sort(
                (a, b) => b[1].shareMinor - a[1].shareMinor,
              );
              const maxShare = Math.max(
                1,
                ...memberRows.map(([, stats]) => stats.shareMinor),
              );

              return (
                <Card key={bucket.currencyCode}>
                  <View style={styles.expTop}>
                    <View>
                      <Text style={styles.sectionLabel}>
                        {bucket.currencyCode} Summary ({bucket.count}{' '}
                        {bucket.count === 1 ? 'expense' : 'expenses'})
                      </Text>
                      <Text style={styles.summaryBigTotal}>
                        {formatMinorUnits(bucket.totalMinor, bucket.currencyCode)}
                      </Text>
                    </View>
                    <StatusBadge
                      label={`${collectedPct}% paid`}
                      tone={collectedPct === 100 ? 'success' : 'warning'}
                    />
                  </View>

                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.min(100, collectedPct)}%` },
                      ]}
                    />
                  </View>
                  <View style={styles.summarySplitRow}>
                    <Text style={styles.summaryPaidText}>
                      Paid: {formatMinorUnits(bucket.paidMinor, bucket.currencyCode)}
                    </Text>
                    <Text style={styles.summaryUnpaidText}>
                      Unpaid: {formatMinorUnits(bucket.unpaidMinor, bucket.currencyCode)}
                    </Text>
                  </View>

                  <View style={styles.chartDivider} />
                  <Text style={styles.fieldLabel}>Per-Roommate Share vs Paid</Text>
                  {memberRows.map(([uid, stats]) => {
                    const widthPct = Math.round((stats.shareMinor / maxShare) * 100);
                    const paidWidthPct =
                      stats.shareMinor > 0
                        ? Math.round((stats.paidMinor / stats.shareMinor) * 100)
                        : 0;
                    return (
                      <View key={uid} style={styles.barItem}>
                        <View style={styles.barLabelRow}>
                          <Text style={styles.barName}>
                            {memberMap.get(uid)?.profile.displayName ?? uid}
                          </Text>
                          <Text style={styles.barValue}>
                            {formatMinorUnits(stats.paidMinor, bucket.currencyCode)} /{' '}
                            {formatMinorUnits(stats.shareMinor, bucket.currencyCode)}
                          </Text>
                        </View>
                        <View style={styles.barOuter}>
                          <View style={[styles.barShare, { width: `${widthPct}%` }]}>
                            <View
                              style={[styles.barPaid, { width: `${paidWidthPct}%` }]}
                            />
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </Card>
              );
            })
          )
        ) : (
          <>
            <View style={styles.noteBanner}>
              <Ionicons name="information-circle-outline" size={16} color={colors.info} />
              <Text style={styles.noteText}>{strings.paymentSelfReportNote}</Text>
            </View>

            {expenses.length === 0 ? (
              <Card>
                <EmptyState
                  icon="receipt-outline"
                  title="No shared expenses yet"
                  message="Scan a receipt with AI or add an expense manually to split fairly."
                />
              </Card>
            ) : (
              expenses.map((expense) => {
                const paidCount = expense.participants.filter(
                  (p) => p.paymentStatus === 'paid',
                ).length;
                const totalCount = expense.participants.length;
                const myPart = expense.participants.find(
                  (p) => p.userId === currentUserId,
                );
                const isOverdue =
                  Date.parse(expense.dueAt) < Date.now() && paidCount < totalCount;

                return (
                  <TouchableOpacity
                    key={expense.id}
                    activeOpacity={0.85}
                    onPress={() => setSelectedExpense(expense)}
                  >
                    <Card>
                      <View style={styles.expTop}>
                        <View style={{ flex: 1, paddingRight: spacing.sm }}>
                          <Text style={styles.expTitle}>{expense.title}</Text>
                          <Text style={styles.expMeta}>
                            Paid by{' '}
                            {memberMap.get(expense.paidBy)?.profile.displayName ??
                              'Member'}{' '}
                            · {expense.splitMethod.replace('_', ' ').toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.expTotal}>
                            {formatMinorUnits(expense.totalMinor, expense.currencyCode)}
                          </Text>
                          <Text style={styles.expCurr}>{expense.currencyCode}</Text>
                        </View>
                      </View>

                      <View style={styles.expBadges}>
                        <StatusBadge
                          label={`${paidCount}/${totalCount} paid`}
                          tone={paidCount === totalCount ? 'success' : 'warning'}
                        />
                        {isOverdue ? <StatusBadge label="Overdue" tone="danger" /> : null}
                        {expense.receiptPreviewUrl ? (
                          <StatusBadge label="Receipt" tone="info" />
                        ) : null}
                        {myPart ? (
                          <StatusBadge
                            label={`You: ${formatMinorUnits(myPart.shareMinor, expense.currencyCode)} (${myPart.paymentStatus})`}
                            tone={myPart.paymentStatus === 'paid' ? 'success' : 'danger'}
                          />
                        ) : (
                          <StatusBadge label="Not included" tone="neutral" />
                        )}
                      </View>
                    </Card>
                  </TouchableOpacity>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Add Expense & AI Receipt Review Modal */}
      <ModalSheet
        visible={createOpen}
        title="Scan Receipt & Split"
        onClose={() => setCreateOpen(false)}
      >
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
        onClose={() => setSelectedExpense(null)}
      >
        {selectedExpense ? (
          <>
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
              <Text style={styles.noteText}>{strings.paymentSelfReportNote}</Text>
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
  container: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, paddingBottom: 32 },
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
});
