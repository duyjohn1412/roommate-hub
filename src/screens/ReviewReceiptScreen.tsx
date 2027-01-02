import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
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
  SUPPORTED_CURRENCIES,
} from '../domain/currency';
import {
  checkReceiptTotalMismatch,
  computeExpectedReceiptTotalMinor,
  parseOptionalMinor,
  sumReviewItemsMinor,
  validateReviewedReceipt,
  type ReviewedReceiptDraft,
  type ReviewReceiptItemDraft,
} from '../domain/receiptReview';
import type { ReceiptExtractionResult } from '../types/domain';
import { ChipSelector, PrimaryButton, SecondaryButton } from '../components/ui';

interface ReviewReceiptScreenProps {
  extractionResult: ReceiptExtractionResult;
  localUri: string;
  defaultCurrency: string;
  initialDraft?: ReviewedReceiptDraft | null;
  onBack: () => void;
  onRescan: () => void;
  onContinueToSplit: (draft: ReviewedReceiptDraft) => void;
}

function buildInitialItems(
  extractionResult: ReceiptExtractionResult,
  initialDraft?: ReviewedReceiptDraft | null,
): ReviewReceiptItemDraft[] {
  if (initialDraft) return initialDraft.items;
  return extractionResult.extraction.items.map((item, idx) => {
    const qty = item.quantity > 0 ? item.quantity : 1;
    const lineTotalMinor =
      item.lineTotalMinor ??
      (item.unitPriceMinor !== null ? Math.round(item.unitPriceMinor * qty) : 0);
    const unitPriceMinor =
      item.unitPriceMinor ?? Math.round(lineTotalMinor / qty);
    return {
      id: `ext-${Date.now()}-${idx}`,
      name: item.name,
      quantity: qty,
      unitPriceMinor,
      lineTotalMinor,
    };
  });
}

export function ReviewReceiptScreen({
  extractionResult,
  localUri,
  defaultCurrency,
  initialDraft = null,
  onBack,
  onRescan,
  onContinueToSplit,
}: ReviewReceiptScreenProps) {
  const ext = extractionResult.extraction;
  const startingCurrency =
    initialDraft?.currencyCode ?? ext.currencyCode ?? defaultCurrency;

  const [currencyCode, setCurrencyCode] = useState(startingCurrency);
  const [merchant, setMerchant] = useState(
    initialDraft?.merchant ?? ext.merchant ?? '',
  );
  const [transactionDate, setTransactionDate] = useState(
    initialDraft?.transactionDate ??
      ext.transactionDate ??
      new Date().toISOString().slice(0, 10),
  );

  const [items, setItems] = useState<ReviewReceiptItemDraft[]>(() =>
    buildInitialItems(extractionResult, initialDraft),
  );

  const initialSubtotal =
    initialDraft?.subtotalMinor ??
    ext.subtotalMinor ??
    sumReviewItemsMinor(buildInitialItems(extractionResult, initialDraft));
  const initialTax = initialDraft?.taxMinor ?? ext.taxMinor ?? 0;
  const initialDiscount = initialDraft?.discountMinor ?? ext.discountMinor ?? 0;
  const initialTotal =
    initialDraft?.totalMinor ??
    ext.totalMinor ??
    computeExpectedReceiptTotalMinor({
      subtotalMinor: initialSubtotal,
      taxMinor: initialTax,
      discountMinor: initialDiscount,
    });

  const [subtotalInput, setSubtotalInput] = useState(() =>
    minorToInputString(initialSubtotal, startingCurrency),
  );
  const [taxInput, setTaxInput] = useState(() =>
    initialTax > 0 ? minorToInputString(initialTax, startingCurrency) : '',
  );
  const [discountInput, setDiscountInput] = useState(() =>
    initialDiscount > 0
      ? minorToInputString(initialDiscount, startingCurrency)
      : '',
  );
  const [totalInput, setTotalInput] = useState(() =>
    initialTotal > 0 ? minorToInputString(initialTotal, startingCurrency) : '',
  );

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemNameInput, setItemNameInput] = useState('');
  const [itemQtyInput, setItemQtyInput] = useState('1');
  const [itemUnitPriceInput, setItemUnitPriceInput] = useState('');
  const [itemLineTotalInput, setItemLineTotalInput] = useState('');
  const [itemModalError, setItemModalError] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const imageUri =
    initialDraft?.previewUrl ??
    extractionResult.previewUrl ??
    initialDraft?.localUri ??
    localUri;

  const parsedSubtotal = useMemo(
    () => parseOptionalMinor(subtotalInput, currencyCode),
    [subtotalInput, currencyCode],
  );
  const parsedTax = useMemo(
    () => parseOptionalMinor(taxInput, currencyCode),
    [taxInput, currencyCode],
  );
  const parsedDiscount = useMemo(
    () => parseOptionalMinor(discountInput, currencyCode),
    [discountInput, currencyCode],
  );
  const parsedTotal = useMemo(() => {
    if (!totalInput.trim()) return { ok: true as const, minor: 0 };
    try {
      return {
        ok: true as const,
        minor: parseMajorToMinor(totalInput, currencyCode),
      };
    } catch {
      return { ok: false as const, minor: 0 };
    }
  }, [totalInput, currencyCode]);

  const mismatch = useMemo(() => {
    if (!parsedSubtotal.ok || !parsedTax.ok || !parsedDiscount.ok || !parsedTotal.ok) {
      return { hasMismatch: false, expectedTotalMinor: 0, diffMinor: 0 };
    }
    return checkReceiptTotalMismatch({
      items,
      subtotalMinor: parsedSubtotal.minor,
      taxMinor: parsedTax.minor,
      discountMinor: parsedDiscount.minor,
      finalTotalMinor: parsedTotal.minor,
    });
  }, [items, parsedSubtotal, parsedTax, parsedDiscount, parsedTotal]);

  const showDiscountRow =
    (ext.discountMinor !== null && ext.discountMinor > 0) ||
    (initialDraft !== null && initialDraft.discountMinor > 0) ||
    discountInput.trim().length > 0;

  const recalculateFromItems = (nextItems: ReviewReceiptItemDraft[]) => {
    const nextSubtotal = sumReviewItemsMinor(nextItems);
    const taxMinor = parsedTax.ok ? parsedTax.minor : 0;
    const discountMinor = parsedDiscount.ok ? parsedDiscount.minor : 0;
    const nextTotal = computeExpectedReceiptTotalMinor({
      subtotalMinor: nextSubtotal,
      taxMinor,
      discountMinor,
    });
    setSubtotalInput(minorToInputString(nextSubtotal, currencyCode));
    setTotalInput(minorToInputString(nextTotal, currencyCode));
  };

  const handleCurrencyChange = (nextCurrency: string) => {
    const subM = parsedSubtotal.ok ? parsedSubtotal.minor : 0;
    const taxM = parsedTax.ok ? parsedTax.minor : 0;
    const discM = parsedDiscount.ok ? parsedDiscount.minor : 0;
    const totM = parsedTotal.ok ? parsedTotal.minor : 0;

    setCurrencyCode(nextCurrency);
    setSubtotalInput(minorToInputString(subM, nextCurrency));
    if (taxInput.trim()) setTaxInput(minorToInputString(taxM, nextCurrency));
    if (discountInput.trim()) {
      setDiscountInput(minorToInputString(discM, nextCurrency));
    }
    if (totalInput.trim()) setTotalInput(minorToInputString(totM, nextCurrency));
  };

  const openAddItemModal = () => {
    setEditingItemId(null);
    setItemNameInput('');
    setItemQtyInput('1');
    setItemUnitPriceInput('');
    setItemLineTotalInput('');
    setItemModalError(null);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: ReviewReceiptItemDraft) => {
    setEditingItemId(item.id);
    setItemNameInput(item.name);
    setItemQtyInput(String(item.quantity));
    setItemUnitPriceInput(minorToInputString(item.unitPriceMinor, currencyCode));
    setItemLineTotalInput(minorToInputString(item.lineTotalMinor, currencyCode));
    setItemModalError(null);
    setItemModalOpen(true);
  };

  const syncLineTotalFromQtyAndUnit = (qtyRaw: string, unitRaw: string) => {
    const qty = Number(qtyRaw);
    if (!Number.isFinite(qty) || qty <= 0 || !unitRaw.trim()) return;
    try {
      const unitMinor = parseMajorToMinor(unitRaw, currencyCode);
      const lineTotal = Math.round(unitMinor * qty);
      setItemLineTotalInput(minorToInputString(lineTotal, currencyCode));
    } catch {
      // Wait for valid number
    }
  };

  const handleSaveItem = () => {
    const trimmedName = itemNameInput.trim();
    if (!trimmedName) {
      setItemModalError('Item name is required.');
      return;
    }
    const qty = Number(itemQtyInput);
    if (!Number.isFinite(qty) || qty <= 0) {
      setItemModalError('Quantity must be greater than zero.');
      return;
    }

    let unitPriceMinor = 0;
    let lineTotalMinor = 0;
    try {
      if (itemUnitPriceInput.trim()) {
        unitPriceMinor = parseMajorToMinor(itemUnitPriceInput, currencyCode);
      }
      if (itemLineTotalInput.trim()) {
        lineTotalMinor = parseMajorToMinor(itemLineTotalInput, currencyCode);
      } else {
        lineTotalMinor = Math.round(unitPriceMinor * qty);
      }
      if (!itemUnitPriceInput.trim() && lineTotalMinor > 0) {
        unitPriceMinor = Math.round(lineTotalMinor / qty);
      }
    } catch (err) {
      setItemModalError(
        err instanceof Error ? err.message : 'Enter valid item prices.',
      );
      return;
    }

    const nextItem: ReviewReceiptItemDraft = {
      id: editingItemId ?? `item-${Date.now()}`,
      name: trimmedName,
      quantity: qty,
      unitPriceMinor,
      lineTotalMinor,
    };

    const nextItems = editingItemId
      ? items.map((i) => (i.id === editingItemId ? nextItem : i))
      : [...items, nextItem];

    setItems(nextItems);
    recalculateFromItems(nextItems);
    setItemModalOpen(false);
  };

  const handleDeleteItem = (itemId: string) => {
    const nextItems = items.filter((i) => i.id !== itemId);
    setItems(nextItems);
    recalculateFromItems(nextItems);
  };

  const handleTaxOrDiscountChange = (
    kind: 'tax' | 'discount',
    rawValue: string,
  ) => {
    if (kind === 'tax') {
      setTaxInput(rawValue);
    } else {
      setDiscountInput(rawValue);
    }
    const subM = parsedSubtotal.ok ? parsedSubtotal.minor : sumReviewItemsMinor(items);
    const nextTax =
      kind === 'tax'
        ? parseOptionalMinor(rawValue, currencyCode)
        : parsedTax;
    const nextDisc =
      kind === 'discount'
        ? parseOptionalMinor(rawValue, currencyCode)
        : parsedDiscount;
    if (nextTax.ok && nextDisc.ok) {
      const nextTotal = computeExpectedReceiptTotalMinor({
        subtotalMinor: subM,
        taxMinor: nextTax.minor,
        discountMinor: nextDisc.minor,
      });
      setTotalInput(minorToInputString(nextTotal, currencyCode));
    }
  };

  const handleContinue = () => {
    if (submitting || submitLockRef.current) return;
    setFormError(null);

    if (!parsedSubtotal.ok) {
      setFormError(parsedSubtotal.error);
      return;
    }
    if (!parsedTax.ok) {
      setFormError(parsedTax.error);
      return;
    }
    if (!parsedDiscount.ok) {
      setFormError(parsedDiscount.error);
      return;
    }

    const validationError = validateReviewedReceipt({
      merchant,
      transactionDate,
      finalTotalMinor: parsedTotal.ok ? parsedTotal.minor : null,
    });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const draft: ReviewedReceiptDraft = {
        merchant: merchant.trim(),
        transactionDate: transactionDate.trim(),
        currencyCode,
        items,
        subtotalMinor: parsedSubtotal.minor,
        taxMinor: parsedTax.minor,
        discountMinor: parsedDiscount.minor,
        totalMinor: parsedTotal.minor,
        warnings: extractionResult.warnings,
        needsReview: extractionResult.needsReview,
        storagePath: extractionResult.storagePath,
        previewUrl: extractionResult.previewUrl,
        localUri,
      };
      onContinueToSplit(draft);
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
            <View style={styles.headerTopRow}>
              <TouchableOpacity
                onPress={onBack}
                activeOpacity={0.75}
                style={styles.backBtn}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <Ionicons name="chevron-back" size={22} color="#172B4D" />
              </TouchableOpacity>

              <Text style={styles.headerTitle}>Review receipt</Text>

              <View style={styles.stepPill}>
                <Text style={styles.stepText}>STEP 3 OF 3</Text>
              </View>
            </View>

            {/* 3-step progress indicator showing all steps completed */}
            <View
              style={styles.stepsTrack}
              accessibilityRole="progressbar"
              accessibilityLabel="Step 3 of 3"
            >
              <View style={[styles.stepSegment, styles.stepComplete]} />
              <View style={[styles.stepSegment, styles.stepComplete]} />
              <View style={[styles.stepSegment, styles.stepComplete]} />
            </View>
          </View>

          {extractionResult.warnings.length > 0 ? (
            <View style={styles.infoBanner}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color="#0D9488"
              />
              <Text style={styles.infoBannerText}>
                {extractionResult.warnings[0]}
              </Text>
            </View>
          ) : null}

          {/* Section 1 — Receipt Preview */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Receipt image</Text>
              <TouchableOpacity
                onPress={onRescan}
                activeOpacity={0.75}
                style={styles.inlineLinkBtn}
              >
                <Ionicons name="camera-outline" size={15} color="#0D9488" />
                <Text style={styles.inlineLinkText}>Replace / Rescan</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => setImageModalOpen(true)}
              style={styles.imagePreviewWrapper}
            >
              <Image
                source={{ uri: imageUri }}
                style={styles.imagePreview}
                resizeMode="cover"
              />
              <View style={styles.zoomBadge}>
                <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
                <Text style={styles.zoomBadgeText}>Tap to view</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Section 2 — Receipt Details */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Receipt details</Text>

            <Text style={styles.fieldLabel}>Merchant name</Text>
            <TextInput
              style={styles.input}
              value={merchant}
              onChangeText={setMerchant}
              placeholder="e.g. Trader Joe's"
              placeholderTextColor="#94A3B8"
            />

            <Text style={styles.fieldLabel}>Receipt date</Text>
            <TextInput
              style={styles.input}
              value={transactionDate}
              onChangeText={setTransactionDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
            />

            <Text style={styles.fieldLabel}>Currency</Text>
            <ChipSelector
              options={SUPPORTED_CURRENCIES.slice(0, 10).map((c) => ({
                value: c.code,
                label: `${c.code} (${c.symbol.trim()})`,
              }))}
              selected={currencyCode}
              onSelect={handleCurrencyChange}
            />
          </View>

          {/* Section 3 — Items */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>
                Items ({items.length})
              </Text>
              <TouchableOpacity
                onPress={openAddItemModal}
                activeOpacity={0.8}
                style={styles.addItemBtn}
              >
                <Ionicons name="add" size={16} color="#0D9488" />
                <Text style={styles.addItemText}>Add item</Text>
              </TouchableOpacity>
            </View>

            {items.length === 0 ? (
              <Text style={styles.emptyItemsText}>
                No line items extracted yet. Tap Add item to enter items
                manually.
              </Text>
            ) : (
              items.map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.itemRow,
                    idx < items.length - 1 && styles.itemDivider,
                  ]}
                >
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemMeta}>
                      Qty {item.quantity} ·{' '}
                      {formatMinorUnits(item.unitPriceMinor, currencyCode)} each
                    </Text>
                  </View>

                  <View style={styles.itemRight}>
                    <Text style={styles.itemTotal}>
                      {formatMinorUnits(item.lineTotalMinor, currencyCode)}
                    </Text>
                    <View style={styles.itemActions}>
                      <TouchableOpacity
                        onPress={() => openEditItemModal(item)}
                        style={styles.iconActionBtn}
                        accessibilityLabel={`Edit ${item.name}`}
                      >
                        <Ionicons
                          name="pencil-outline"
                          size={16}
                          color="#172B4D"
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDeleteItem(item.id)}
                        style={styles.iconActionBtn}
                        accessibilityLabel={`Delete ${item.name}`}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color="#DC2626"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>

          {/* Section 4 — Total */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Total</Text>

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <TextInput
                style={styles.amountInput}
                value={subtotalInput}
                onChangeText={setSubtotalInput}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Tax</Text>
              <TextInput
                style={styles.amountInput}
                value={taxInput}
                onChangeText={(v) => handleTaxOrDiscountChange('tax', v)}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {showDiscountRow ? (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Discount</Text>
                <TextInput
                  style={styles.amountInput}
                  value={discountInput}
                  onChangeText={(v) => handleTaxOrDiscountChange('discount', v)}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            ) : null}

            <View style={styles.finalTotalRow}>
              <Text style={styles.finalTotalLabel}>
                Final total ({currencyCode})
              </Text>
              <TextInput
                style={styles.finalTotalInput}
                value={totalInput}
                onChangeText={setTotalInput}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {mismatch.hasMismatch ? (
              <View style={styles.warningBanner}>
                <Ionicons name="warning-outline" size={18} color="#B45309" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.warningText}>
                    Items + tax total (
                    {formatMinorUnits(mismatch.expectedTotalMinor, currencyCode)}
                    ) does not match final total.
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() =>
                    setTotalInput(
                      minorToInputString(
                        mismatch.expectedTotalMinor,
                        currencyCode,
                      ),
                    )
                  }
                  style={styles.matchBtn}
                >
                  <Text style={styles.matchBtnText}>Match</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          {formError ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
              <Text style={styles.errorBannerText}>{formError}</Text>
            </View>
          ) : null}

          {/* Main Actions */}
          <View style={styles.actions}>
            <PrimaryButton
              label="Continue to Split Expense"
              onPress={handleContinue}
              loading={submitting}
              disabled={submitting}
              style={{ backgroundColor: '#0D9488' }}
            />
            <SecondaryButton
              label="Rescan Receipt"
              icon="camera-outline"
              onPress={onRescan}
              disabled={submitting}
            />
          </View>
        </View>
      </ScrollView>

      {/* Fullscreen Image Lightbox Modal */}
      <Modal
        visible={imageModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setImageModalOpen(false)}
      >
        <View style={styles.lightboxBackdrop}>
          <TouchableOpacity
            onPress={() => setImageModalOpen(false)}
            style={styles.lightboxCloseBtn}
            accessibilityLabel="Close receipt preview"
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Image
            source={{ uri: imageUri }}
            style={styles.lightboxImage}
            resizeMode="contain"
          />
        </View>
      </Modal>

      {/* Add / Edit Item Modal */}
      <Modal
        visible={itemModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setItemModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingItemId ? 'Edit item' : 'Add item'}
            </Text>

            <Text style={styles.fieldLabel}>Item name</Text>
            <TextInput
              style={styles.input}
              value={itemNameInput}
              onChangeText={setItemNameInput}
              placeholder="e.g. Organic Milk"
              placeholderTextColor="#94A3B8"
            />

            <View style={styles.modalTwoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Quantity</Text>
                <TextInput
                  style={styles.input}
                  value={itemQtyInput}
                  onChangeText={(v) => {
                    setItemQtyInput(v);
                    syncLineTotalFromQtyAndUnit(v, itemUnitPriceInput);
                  }}
                  keyboardType="decimal-pad"
                  placeholder="1"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>
                  Unit price ({currencyCode})
                </Text>
                <TextInput
                  style={styles.input}
                  value={itemUnitPriceInput}
                  onChangeText={(v) => {
                    setItemUnitPriceInput(v);
                    syncLineTotalFromQtyAndUnit(itemQtyInput, v);
                  }}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Line total ({currencyCode})</Text>
            <TextInput
              style={styles.input}
              value={itemLineTotalInput}
              onChangeText={setItemLineTotalInput}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
            />

            {itemModalError ? (
              <Text style={styles.modalError}>{itemModalError}</Text>
            ) : null}

            <View style={styles.modalButtons}>
              <SecondaryButton
                label="Cancel"
                onPress={() => setItemModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label={editingItemId ? 'Save item' : 'Add item'}
                onPress={handleSaveItem}
                style={{ flex: 1, backgroundColor: '#0D9488' }}
              />
            </View>
          </View>
        </View>
      </Modal>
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
    paddingTop: 6,
    paddingBottom: 4,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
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
  stepsTrack: {
    flexDirection: 'row',
    gap: 6,
  },
  stepSegment: {
    flex: 1,
    height: 5,
    borderRadius: 999,
  },
  stepComplete: {
    backgroundColor: '#0D9488',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#D5FFFA',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#172B4D',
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
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#172B4D',
    marginBottom: 8,
  },
  inlineLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  inlineLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D9488',
  },
  imagePreviewWrapper: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    height: 170,
  },
  imagePreview: {
    width: '100%',
    height: '100%',
  },
  zoomBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(23, 43, 77, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  zoomBadgeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
    fontWeight: '600',
    color: '#172B4D',
  },
  addItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#D5FFFA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  addItemText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0D9488',
  },
  emptyItemsText: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 19,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 12,
  },
  itemDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#172B4D',
  },
  itemMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  itemRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  itemTotal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#172B4D',
  },
  itemActions: {
    flexDirection: 'row',
    gap: 10,
  },
  iconActionBtn: {
    padding: 4,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  amountInput: {
    minWidth: 110,
    textAlign: 'right',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 14,
    fontWeight: '700',
    color: '#172B4D',
  },
  finalTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  finalTotalLabel: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#172B4D',
  },
  finalTotalInput: {
    minWidth: 130,
    textAlign: 'right',
    backgroundColor: '#D5FFFA',
    borderWidth: 1.5,
    borderColor: '#0D9488',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 18,
    fontWeight: '800',
    color: '#172B4D',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 10,
  },
  warningText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  matchBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  matchBtnText: {
    fontSize: 12,
    fontWeight: '700',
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
  actions: {
    gap: 10,
    marginTop: 4,
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  lightboxCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 2,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    width: '100%',
    height: '82%',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#172B4D',
    marginBottom: 8,
  },
  modalTwoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  modalError: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: 8,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
});
