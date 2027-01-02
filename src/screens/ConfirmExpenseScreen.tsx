import React, { useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatMinorUnits } from '../domain/currency';
import {
  validateReviewedReceipt,
  type ReviewedReceiptDraft,
} from '../domain/receiptReview';
import {
  sumAllocations,
  validateAndBuildCustomSplit,
} from '../domain/splitEngine';
import type { RoommateRepository } from '../services/repository';
import type { Expense, RoomMember } from '../types/domain';
import { PrimaryButton, SecondaryButton } from '../components/ui';
import type { SplitConfigDraft } from './SplitExpenseScreen';

interface ConfirmExpenseScreenProps {
  roomId: string;
  draft: ReviewedReceiptDraft;
  split: SplitConfigDraft;
  members: RoomMember[];
  currentUserId: string;
  repository: RoommateRepository;
  onGoBackAndEdit: () => void;
  onExpenseCreated: (created: Expense) => Promise<void> | void;
}

export function ConfirmExpenseScreen({
  roomId,
  draft,
  split,
  members,
  currentUserId,
  repository,
  onGoBackAndEdit,
  onExpenseCreated,
}: ConfirmExpenseScreenProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  );

  const payerName =
    memberMap.get(currentUserId)?.profile.displayName ?? 'You';

  const allocatedTotalMinor = useMemo(
    () => sumAllocations(split.allocations),
    [split.allocations],
  );

  const handleConfirm = async () => {
    if (submitting || submitLockRef.current) return;
    setErrorMessage(null);

    const receiptErr = validateReviewedReceipt({
      merchant: draft.merchant,
      transactionDate: draft.transactionDate,
      finalTotalMinor: draft.totalMinor,
    });
    if (receiptErr) {
      setErrorMessage(receiptErr);
      return;
    }

    try {
      validateAndBuildCustomSplit(draft.totalMinor, split.allocations);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Invalid split configuration.',
      );
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const created = await repository.createExpense(
        {
          roomId,
          title: draft.merchant.trim(),
          merchant: draft.merchant.trim() || null,
          transactionDate: draft.transactionDate.trim() || null,
          currencyCode: draft.currencyCode,
          subtotalMinor: draft.subtotalMinor,
          taxMinor: draft.taxMinor,
          discountMinor: draft.discountMinor,
          totalMinor: draft.totalMinor,
          splitMethod: split.splitMethod,
          dueAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
          paidBy: currentUserId,
          receiptStoragePath: draft.storagePath,
          receiptPreviewUrl: draft.previewUrl ?? draft.localUri,
          needsReview: draft.needsReview,
          items: draft.items.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unitPriceMinor: item.unitPriceMinor,
            lineTotalMinor: item.lineTotalMinor,
            assignedUserIds:
              split.splitMethod === 'item_based' && split.itemAssignees?.[item.id]?.length
                ? split.itemAssignees[item.id]
                : split.selectedParticipantIds,
          })),
          allocations: split.allocations,
        },
        currentUserId,
      );
      await onExpenseCreated(created);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not create expense. Please try again.',
      );
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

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
              onPress={onGoBackAndEdit}
              disabled={submitting}
              activeOpacity={0.75}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Back to Split expense"
            >
              <Ionicons name="chevron-back" size={22} color="#172B4D" />
            </TouchableOpacity>

            <Text style={styles.headerTitle}>Confirm expense</Text>

            <View style={styles.stepPill}>
              <Text style={styles.stepText}>Final step</Text>
            </View>
          </View>

          {/* Section 1 — Expense Details */}
          <View style={styles.card}>
            <Text style={styles.eyebrow}>EXPENSE DETAILS</Text>
            <View style={styles.titleRow}>
              <Text style={styles.merchantTitle}>{draft.merchant}</Text>
              <Text style={styles.totalAmount}>
                {formatMinorUnits(draft.totalMinor, draft.currencyCode)}
              </Text>
            </View>

            <View style={styles.detailsGrid}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Currency</Text>
                <Text style={styles.detailValue}>{draft.currencyCode}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Expense date</Text>
                <Text style={styles.detailValue}>
                  {draft.transactionDate || 'Today'}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Payer</Text>
                <Text style={styles.detailValue}>{payerName} (You)</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Split method</Text>
                <Text style={styles.detailValue}>
                  {split.splitMethod === 'equal'
                    ? 'Split equally'
                    : split.splitMethod === 'custom'
                      ? 'Custom amounts'
                      : split.splitMethod === 'percentage'
                        ? 'Percentage (%)'
                        : 'By item'}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Participants</Text>
                <Text style={styles.detailValue}>
                  {split.allocations.length} participants
                </Text>
              </View>
            </View>
          </View>

          {/* Section 2 — Payment Breakdown */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Payment breakdown</Text>

            {split.allocations.map((allocation, idx) => {
              const member = memberMap.get(allocation.userId);
              const displayName = member?.profile.displayName ?? 'Roommate';
              const isPayer = allocation.userId === currentUserId;
              return (
                <View
                  key={allocation.userId}
                  style={[
                    styles.participantRow,
                    idx < split.allocations.length - 1 &&
                      styles.participantDivider,
                  ]}
                >
                  <View
                    style={[
                      styles.avatarCircle,
                      isPayer && styles.avatarCirclePayer,
                    ]}
                  >
                    <Text
                      style={[
                        styles.avatarText,
                        isPayer && styles.avatarTextPayer,
                      ]}
                    >
                      {displayName.trim().slice(0, 2).toUpperCase()}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.participantName}>
                      {displayName}
                      {isPayer ? ' (You)' : ''}
                    </Text>
                    <Text style={styles.participantRole}>
                      {isPayer ? 'Payer' : 'Roommate'}
                    </Text>
                  </View>

                  <Text style={styles.participantAmount}>
                    {formatMinorUnits(
                      allocation.shareMinor,
                      draft.currencyCode,
                    )}
                  </Text>
                </View>
              );
            })}

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total allocated</Text>
              <Text style={styles.totalValue}>
                {formatMinorUnits(allocatedTotalMinor, draft.currencyCode)}
              </Text>
            </View>
          </View>

          {/* Section 3 — Information Notice */}
          <View style={styles.noticeCard}>
            <Ionicons
              name="notifications-outline"
              size={18}
              color="#0D9488"
              style={{ marginTop: 1 }}
            />
            <Text style={styles.noticeText}>
              Everyone will be notified about their share. They can mark their
              payment as paid after transferring money to the payer.
            </Text>
          </View>

          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
          ) : null}

          {/* Main Actions */}
          <View style={styles.actions}>
            <PrimaryButton
              label="Confirm expense"
              onPress={handleConfirm}
              loading={submitting}
              disabled={submitting}
              style={{ backgroundColor: '#0D9488' }}
            />
            <SecondaryButton
              label="Go back and edit"
              onPress={onGoBackAndEdit}
              disabled={submitting}
            />
          </View>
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
  stepPill: {
    backgroundColor: '#D5FFFA',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stepText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0D9488',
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
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0D9488',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  merchantTitle: {
    flex: 1,
    fontSize: 19,
    fontWeight: '800',
    color: '#172B4D',
  },
  totalAmount: {
    fontSize: 21,
    fontWeight: '800',
    color: '#172B4D',
  },
  detailsGrid: {
    marginTop: 12,
    gap: 9,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
  },
  detailValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#172B4D',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#172B4D',
    marginBottom: 8,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  participantDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCirclePayer: {
    backgroundColor: '#D5FFFA',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#172B4D',
  },
  avatarTextPayer: {
    color: '#0D9488',
  },
  participantName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#172B4D',
  },
  participantRole: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  participantAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#172B4D',
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  totalLabel: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#172B4D',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0D9488',
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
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
  actions: {
    gap: 10,
    marginTop: 2,
  },
});
