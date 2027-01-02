import React, { useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  formatMinorUnits,
  minorToInputString,
  parseMajorToMinor,
} from '../domain/currency';
import type { ReviewedReceiptDraft } from '../domain/receiptReview';
import {
  calculateEqualSplit,
  calculateItemBasedSplit,
  calculatePercentageSplit,
  sumAllocations,
  validateAndBuildCustomSplit,
  type SplitAllocation,
} from '../domain/splitEngine';
import type { RoomMember, SplitMethod } from '../types/domain';
import { EmptyState, PrimaryButton } from '../components/ui';

export interface SplitConfigDraft {
  selectedParticipantIds: string[];
  splitMethod: SplitMethod;
  customInputs: Record<string, string>;
  percentInputs?: Record<string, string>;
  itemAssignees?: Record<string, string[]>;
  allocations: SplitAllocation[];
}

interface SplitExpenseScreenProps {
  draft: ReviewedReceiptDraft;
  members: RoomMember[];
  currentUserId: string;
  initialSplit?: SplitConfigDraft | null;
  onBack: (currentDraft: SplitConfigDraft) => void;
  onReviewSplit: (splitDraft: SplitConfigDraft) => void;
}

export function SplitExpenseScreen({
  draft,
  members,
  currentUserId,
  initialSplit = null,
  onBack,
  onReviewSplit,
}: SplitExpenseScreenProps) {
  const validMemberIds = useMemo(
    () => new Set(members.map((m) => m.userId)),
    [members],
  );

  const [selectedParticipantIds, setSelectedParticipantIds] = useState<
    string[]
  >(() => {
    if (initialSplit) {
      return initialSplit.selectedParticipantIds.filter((id) =>
        validMemberIds.has(id),
      );
    }
    return members.map((m) => m.userId);
  });

  const [splitMethod, setSplitMethod] = useState<SplitMethod>(
    initialSplit?.splitMethod ?? 'equal',
  );

  const [customInputs, setCustomInputs] = useState<Record<string, string>>(
    initialSplit?.customInputs ?? {},
  );

  const [percentInputs, setPercentInputs] = useState<Record<string, string>>(
    initialSplit?.percentInputs ?? {},
  );

  const [itemAssignees, setItemAssignees] = useState<Record<string, string[]>>(
    () => {
      if (initialSplit?.itemAssignees) return initialSplit.itemAssignees;
      const seeded: Record<string, string[]> = {};
      const allIds = members.map((m) => m.userId);
      for (const item of draft.items) {
        seeded[item.id] = [...allIds];
      }
      return seeded;
    },
  );

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  );

  const payerName =
    memberMap.get(currentUserId)?.profile.displayName ?? 'You';

  const splitResult = useMemo<{
    allocations: SplitAllocation[];
    error: string | null;
    allocatedTotalMinor: number;
  }>(() => {
    if (selectedParticipantIds.length === 0) {
      return {
        allocations: [],
        error: 'Select at least one roommate to split this expense.',
        allocatedTotalMinor: 0,
      };
    }

    try {
      if (splitMethod === 'equal') {
        const allocations = calculateEqualSplit(
          draft.totalMinor,
          selectedParticipantIds,
        );
        return {
          allocations,
          error: null,
          allocatedTotalMinor: sumAllocations(allocations),
        };
      }

      if (splitMethod === 'percentage') {
        const entries = selectedParticipantIds.map((userId) => ({
          userId,
          percentage: Number.parseFloat((percentInputs[userId] ?? '').trim() || '0'),
        }));
        const allocations = calculatePercentageSplit(draft.totalMinor, entries);
        return {
          allocations,
          error: null,
          allocatedTotalMinor: sumAllocations(allocations),
        };
      }

      if (splitMethod === 'item_based') {
        const splitItems = draft.items
          .filter((item) => item.lineTotalMinor > 0)
          .map((item) => {
            const assigned = (itemAssignees[item.id] ?? selectedParticipantIds).filter(
              (id) => validMemberIds.has(id),
            );
            return {
              id: item.id,
              lineTotalMinor: item.lineTotalMinor,
              assignedUserIds: assigned.length > 0 ? assigned : selectedParticipantIds,
            };
          });
        if (splitItems.length === 0) {
          return {
            allocations: [],
            error: 'No receipt line items found. Add items in Review or pick another split method.',
            allocatedTotalMinor: 0,
          };
        }
        const allocations = calculateItemBasedSplit(
          draft.totalMinor,
          splitItems,
          selectedParticipantIds,
        );
        return {
          allocations,
          error: null,
          allocatedTotalMinor: sumAllocations(allocations),
        };
      }

      const entries = selectedParticipantIds.map((userId) => {
        const raw = (customInputs[userId] ?? '').trim();
        const shareMinor =
          raw.length === 0
            ? 0
            : parseMajorToMinor(raw, draft.currencyCode);
        return { userId, shareMinor };
      });
      const allocatedTotalMinor = entries.reduce(
        (sum, entry) => sum + entry.shareMinor,
        0,
      );
      const allocations = validateAndBuildCustomSplit(
        draft.totalMinor,
        entries,
      );
      return {
        allocations,
        error: null,
        allocatedTotalMinor,
      };
    } catch (err) {
      let partialSum = 0;
      if (splitMethod === 'custom') {
        for (const userId of selectedParticipantIds) {
          try {
            const raw = (customInputs[userId] ?? '').trim();
            if (raw) {
              partialSum += parseMajorToMinor(raw, draft.currencyCode);
            }
          } catch {
            // Ignore invalid intermediate input when computing partial sum
          }
        }
      }
      return {
        allocations: [],
        error: err instanceof Error ? err.message : 'Invalid split amounts.',
        allocatedTotalMinor: partialSum,
      };
    }
  }, [
    selectedParticipantIds,
    splitMethod,
    customInputs,
    percentInputs,
    itemAssignees,
    validMemberIds,
    draft.items,
    draft.totalMinor,
    draft.currencyCode,
  ]);

  const buildCurrentDraft = (): SplitConfigDraft => ({
    selectedParticipantIds,
    splitMethod,
    customInputs,
    percentInputs,
    itemAssignees,
    allocations: splitResult.allocations,
  });

  const handleToggleMember = (userId: string) => {
    setFormError(null);
    setSelectedParticipantIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleToggleItemAssignee = (itemId: string, userId: string) => {
    setFormError(null);
    setItemAssignees((prev) => {
      const current = prev[itemId] ?? selectedParticipantIds;
      const exists = current.includes(userId);
      const next = exists
        ? current.filter((id) => id !== userId)
        : [...current, userId];
      return { ...prev, [itemId]: next };
    });
  };

  const handleSelectMethod = (method: SplitMethod) => {
    setFormError(null);
    if (method === 'custom' && splitMethod !== 'custom') {
      const hasAnyCustom = selectedParticipantIds.some(
        (id) => (customInputs[id] ?? '').trim().length > 0,
      );
      if (!hasAnyCustom && selectedParticipantIds.length > 0) {
        const equal = calculateEqualSplit(
          draft.totalMinor,
          selectedParticipantIds,
        );
        const seeded: Record<string, string> = { ...customInputs };
        for (const row of equal) {
          seeded[row.userId] = minorToInputString(
            row.shareMinor,
            draft.currencyCode,
          );
        }
        setCustomInputs(seeded);
      }
    }
    if (method === 'percentage' && splitMethod !== 'percentage') {
      const hasAnyPct = selectedParticipantIds.some(
        (id) => (percentInputs[id] ?? '').trim().length > 0,
      );
      if (!hasAnyPct && selectedParticipantIds.length > 0) {
        const count = selectedParticipantIds.length;
        const baseBp = Math.floor(10000 / count);
        let remBp = 10000 - baseBp * count;
        const seeded: Record<string, string> = { ...percentInputs };
        for (const uid of selectedParticipantIds) {
          const bp = baseBp + (remBp > 0 ? 1 : 0);
          if (remBp > 0) remBp -= 1;
          seeded[uid] = (bp / 100).toFixed(2).replace(/\.00$/, '');
        }
        setPercentInputs(seeded);
      }
    }
    if (method === 'item_based' && splitMethod !== 'item_based') {
      setItemAssignees((prev) => {
        const next = { ...prev };
        for (const item of draft.items) {
          if (!next[item.id] || next[item.id].length === 0) {
            next[item.id] =
              selectedParticipantIds.length > 0
                ? [...selectedParticipantIds]
                : members.map((m) => m.userId);
          }
        }
        return next;
      });
    }
    setSplitMethod(method);
  };

  const handleReviewSplit = () => {
    if (submitting || submitLockRef.current) return;
    setFormError(null);

    if (selectedParticipantIds.length === 0) {
      setFormError('Select at least one roommate to share this expense.');
      return;
    }
    if (splitResult.error || splitResult.allocations.length === 0) {
      setFormError(
        splitResult.error ?? 'Split amounts must equal the expense total.',
      );
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      onReviewSplit(buildCurrentDraft());
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  const allocationByUserId = useMemo(
    () => new Map(splitResult.allocations.map((a) => [a.userId, a.shareMinor])),
    [splitResult.allocations],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.frame}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => onBack(buildCurrentDraft())}
              activeOpacity={0.75}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Back to Review receipt"
            >
              <Ionicons name="chevron-back" size={22} color="#172B4D" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Split expense</Text>
            <View style={styles.headerSpacer} />
          </View>

          {/* Section 1 — Expense Summary */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryEyebrow}>EXPENSE SUMMARY</Text>
                <Text style={styles.summaryMerchant}>{draft.merchant}</Text>
              </View>
              <Text style={styles.summaryTotal}>
                {formatMinorUnits(draft.totalMinor, draft.currencyCode)}
              </Text>
            </View>

            <View style={styles.summaryMetaRow}>
              <View style={styles.metaChip}>
                <Ionicons name="calendar-outline" size={14} color="#64748B" />
                <Text style={styles.metaText}>{draft.transactionDate}</Text>
              </View>
              <View style={styles.metaChip}>
                <Ionicons name="person-outline" size={14} color="#0D9488" />
                <Text style={styles.metaText}>
                  Paid by {payerName} (You)
                </Text>
              </View>
              <View style={styles.metaChip}>
                <Text style={styles.metaText}>{draft.currencyCode}</Text>
              </View>
            </View>
          </View>

          {/* Section 2 — Select Roommates */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>
                Who&apos;s sharing this expense?
              </Text>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>
                  {selectedParticipantIds.length} selected
                </Text>
              </View>
            </View>

            {members.length === 0 ? (
              <EmptyState
                icon="people-outline"
                title="No room members found"
                message="Invite roommates to your room before splitting an expense."
              />
            ) : (
              <View style={styles.memberList}>
                {members.map((member) => {
                  const isSelected = selectedParticipantIds.includes(
                    member.userId,
                  );
                  const isCurrentUser = member.userId === currentUserId;
                  return (
                    <TouchableOpacity
                      key={member.userId}
                      activeOpacity={0.82}
                      onPress={() => handleToggleMember(member.userId)}
                      style={[
                        styles.memberRow,
                        isSelected && styles.memberRowSelected,
                      ]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected }}
                    >
                      <View
                        style={[
                          styles.memberAvatar,
                          isSelected && styles.memberAvatarSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.memberAvatarText,
                            isSelected && styles.memberAvatarTextSelected,
                          ]}
                        >
                          {member.profile.displayName
                            .trim()
                            .slice(0, 2)
                            .toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.memberName}>
                          {member.profile.displayName}
                          {isCurrentUser ? ' (You)' : ''}
                        </Text>
                        <Text style={styles.memberRole}>
                          {member.role === 'owner' ? 'Room admin' : 'Roommate'}
                        </Text>
                      </View>
                      <Ionicons
                        name={
                          isSelected
                            ? 'checkmark-circle'
                            : 'ellipse-outline'
                        }
                        size={24}
                        color={isSelected ? '#0D9488' : '#CBD5E1'}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* Section 3 — Split Method */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Split method</Text>

            <View style={styles.methodGrid}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleSelectMethod('equal')}
                style={[
                  styles.methodCard,
                  splitMethod === 'equal' && styles.methodCardActive,
                ]}
              >
                <Ionicons
                  name="git-compare-outline"
                  size={20}
                  color={splitMethod === 'equal' ? '#0D9488' : '#64748B'}
                />
                <Text
                  style={[
                    styles.methodTitle,
                    splitMethod === 'equal' && styles.methodTitleActive,
                  ]}
                >
                  Equal (P0)
                </Text>
                <Text style={styles.methodDesc}>
                  Evenly across selected members
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleSelectMethod('custom')}
                style={[
                  styles.methodCard,
                  splitMethod === 'custom' && styles.methodCardActive,
                ]}
              >
                <Ionicons
                  name="options-outline"
                  size={20}
                  color={splitMethod === 'custom' ? '#0D9488' : '#64748B'}
                />
                <Text
                  style={[
                    styles.methodTitle,
                    splitMethod === 'custom' && styles.methodTitleActive,
                  ]}
                >
                  Custom (P0)
                </Text>
                <Text style={styles.methodDesc}>
                  Exact share per person
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleSelectMethod('percentage')}
                style={[
                  styles.methodCard,
                  splitMethod === 'percentage' && styles.methodCardActive,
                ]}
              >
                <Ionicons
                  name="pie-chart-outline"
                  size={20}
                  color={splitMethod === 'percentage' ? '#0D9488' : '#64748B'}
                />
                <Text
                  style={[
                    styles.methodTitle,
                    splitMethod === 'percentage' && styles.methodTitleActive,
                  ]}
                >
                  Percentage (P1)
                </Text>
                <Text style={styles.methodDesc}>
                  Split by % (total = 100%)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleSelectMethod('item_based')}
                style={[
                  styles.methodCard,
                  splitMethod === 'item_based' && styles.methodCardActive,
                ]}
              >
                <Ionicons
                  name="list-outline"
                  size={20}
                  color={splitMethod === 'item_based' ? '#0D9488' : '#64748B'}
                />
                <Text
                  style={[
                    styles.methodTitle,
                    splitMethod === 'item_based' && styles.methodTitleActive,
                  ]}
                >
                  By Item (P1)
                </Text>
                <Text style={styles.methodDesc}>
                  Assign each receipt item
                </Text>
              </TouchableOpacity>
            </View>

            {splitMethod === 'percentage' && selectedParticipantIds.length > 0 ? (
              <View style={styles.customInputsList}>
                {selectedParticipantIds.map((userId) => {
                  const member = memberMap.get(userId);
                  if (!member) return null;
                  return (
                    <View key={userId} style={styles.customInputRow}>
                      <Text style={styles.customName}>
                        {member.profile.displayName}
                        {userId === currentUserId ? ' (You)' : ''}
                      </Text>
                      <View style={styles.customInputBox}>
                        <TextInput
                          style={styles.customInput}
                          value={percentInputs[userId] ?? ''}
                          onChangeText={(val) => {
                            setFormError(null);
                            setPercentInputs((prev) => ({
                              ...prev,
                              [userId]: val,
                            }));
                          }}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                        />
                        <Text style={styles.percentTag}>%</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {splitMethod === 'item_based' ? (
              <View style={styles.itemSplitList}>
                {draft.items.length === 0 ? (
                  <Text style={styles.emptyBreakdownText}>
                    No receipt line items were detected. Go back to Review to add items, or choose Equal / Custom / Percentage.
                  </Text>
                ) : (
                  draft.items.map((item) => {
                    const assigned = itemAssignees[item.id] ?? selectedParticipantIds;
                    return (
                      <View key={item.id} style={styles.itemSplitCard}>
                        <View style={styles.itemSplitHeader}>
                          <Text style={styles.itemSplitName} numberOfLines={1}>
                            {item.quantity}x {item.name}
                          </Text>
                          <Text style={styles.itemSplitPrice}>
                            {formatMinorUnits(item.lineTotalMinor, draft.currencyCode)}
                          </Text>
                        </View>
                        <View style={styles.itemAssigneeRow}>
                          {members.map((member) => {
                            const active = assigned.includes(member.userId);
                            return (
                              <TouchableOpacity
                                key={member.userId}
                                activeOpacity={0.8}
                                onPress={() =>
                                  handleToggleItemAssignee(item.id, member.userId)
                                }
                                style={[
                                  styles.itemAssigneeChip,
                                  active && styles.itemAssigneeChipActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.itemAssigneeText,
                                    active && styles.itemAssigneeTextActive,
                                  ]}
                                >
                                  {member.profile.displayName}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            ) : null}

            {splitMethod === 'custom' && selectedParticipantIds.length > 0 ? (
              <View style={styles.customInputsList}>
                {selectedParticipantIds.map((userId) => {
                  const member = memberMap.get(userId);
                  if (!member) return null;
                  return (
                    <View key={userId} style={styles.customInputRow}>
                      <Text style={styles.customName}>
                        {member.profile.displayName}
                        {userId === currentUserId ? ' (You)' : ''}
                      </Text>
                      <View style={styles.customInputBox}>
                        <Text style={styles.currencyTag}>
                          {draft.currencyCode}
                        </Text>
                        <TextInput
                          style={styles.customInput}
                          value={customInputs[userId] ?? ''}
                          onChangeText={(val) => {
                            setFormError(null);
                            setCustomInputs((prev) => ({
                              ...prev,
                              [userId]: val,
                            }));
                          }}
                          keyboardType="decimal-pad"
                          placeholder="0.00"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {splitResult.error ? (
              <View style={styles.validationBanner}>
                <Ionicons name="warning-outline" size={16} color="#B45309" />
                <Text style={styles.validationText}>{splitResult.error}</Text>
              </View>
            ) : null}
          </View>

          {/* Section 4 — Payment Breakdown */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Payment breakdown</Text>

            {selectedParticipantIds.length === 0 ? (
              <Text style={styles.emptyBreakdownText}>
                Select at least one roommate to see the breakdown.
              </Text>
            ) : (
              <>
                {selectedParticipantIds.map((userId, idx) => {
                  const member = memberMap.get(userId);
                  if (!member) return null;
                  const shareMinor = allocationByUserId.get(userId);
                  return (
                    <View
                      key={userId}
                      style={[
                        styles.breakdownRow,
                        idx < selectedParticipantIds.length - 1 &&
                          styles.breakdownDivider,
                      ]}
                    >
                      <Text style={styles.breakdownName}>
                        {member.profile.displayName}
                        {userId === currentUserId ? ' (You)' : ''}
                      </Text>
                      <Text style={styles.breakdownAmount}>
                        {shareMinor !== undefined
                          ? formatMinorUnits(shareMinor, draft.currencyCode)
                          : '—'}
                      </Text>
                    </View>
                  );
                })}

                <View style={styles.breakdownTotalRow}>
                  <Text style={styles.breakdownTotalLabel}>Total allocated</Text>
                  <Text
                    style={[
                      styles.breakdownTotalValue,
                      splitResult.allocatedTotalMinor !== draft.totalMinor &&
                        styles.breakdownTotalMismatch,
                    ]}
                  >
                    {formatMinorUnits(
                      splitResult.allocatedTotalMinor,
                      draft.currencyCode,
                    )}{' '}
                    /{' '}
                    {formatMinorUnits(draft.totalMinor, draft.currencyCode)}
                  </Text>
                </View>
              </>
            )}
          </View>

          {formError ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
              <Text style={styles.errorBannerText}>{formError}</Text>
            </View>
          ) : null}

          <PrimaryButton
            label="Review split"
            onPress={handleReviewSplit}
            loading={submitting}
            disabled={
              submitting ||
              selectedParticipantIds.length === 0 ||
              Boolean(splitResult.error)
            }
            style={{ backgroundColor: '#0D9488' }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F3F6FA',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    alignItems: 'center',
  },
  frame: {
    width: '100%',
    maxWidth: 520,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 4,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#172B4D',
  },
  headerSpacer: {
    width: 38,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0D9488',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  summaryMerchant: {
    fontSize: 18,
    fontWeight: '800',
    color: '#172B4D',
  },
  summaryTotal: {
    fontSize: 22,
    fontWeight: '800',
    color: '#172B4D',
  },
  summaryMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#172B4D',
    marginBottom: 8,
  },
  countPill: {
    backgroundColor: '#D5FFFA',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 8,
  },
  countPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D9488',
  },
  memberList: {
    gap: 8,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  memberRowSelected: {
    borderColor: '#0D9488',
    backgroundColor: '#F0FDFA',
  },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarSelected: {
    backgroundColor: '#D5FFFA',
  },
  memberAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#172B4D',
  },
  memberAvatarTextSelected: {
    color: '#0D9488',
  },
  memberName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#172B4D',
  },
  memberRole: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  methodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  methodCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 12,
    gap: 4,
  },
  percentTag: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginLeft: 6,
  },
  itemSplitList: {
    marginTop: 14,
    gap: 10,
  },
  itemSplitCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#F8FAFC',
    gap: 8,
  },
  itemSplitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itemSplitName: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#172B4D',
  },
  itemSplitPrice: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0D9488',
  },
  itemAssigneeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  itemAssigneeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  itemAssigneeChipActive: {
    borderColor: '#0D9488',
    backgroundColor: '#0D9488',
  },
  itemAssigneeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  itemAssigneeTextActive: {
    color: '#FFFFFF',
  },
  methodCardActive: {
    borderColor: '#0D9488',
    backgroundColor: '#D5FFFA',
  },
  methodTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#172B4D',
    marginTop: 4,
  },
  methodTitleActive: {
    color: '#0D9488',
  },
  methodDesc: {
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 16,
  },
  customInputsList: {
    marginTop: 14,
    gap: 10,
  },
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  customName: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#172B4D',
  },
  customInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    minWidth: 126,
  },
  currencyTag: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    marginRight: 6,
  },
  customInput: {
    flex: 1,
    textAlign: 'right',
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#172B4D',
  },
  validationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 10,
    marginTop: 12,
  },
  validationText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#92400E',
  },
  emptyBreakdownText: {
    fontSize: 13,
    color: '#64748B',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
  },
  breakdownDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  breakdownName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#172B4D',
  },
  breakdownAmount: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#172B4D',
  },
  breakdownTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  breakdownTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#172B4D',
  },
  breakdownTotalValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0D9488',
  },
  breakdownTotalMismatch: {
    color: '#B45309',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    padding: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#B91C1C',
  },
});
