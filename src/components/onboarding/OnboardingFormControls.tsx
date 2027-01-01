import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AGE_RANGES,
  COUNTRIES,
  PREFERRED_LANGUAGES,
  type AgeRange,
} from '../../domain/onboarding';
import { welcomeColors } from '../welcome/welcomeTokens';

export function OnboardingPrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  showArrow = false,
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  showArrow?: boolean;
  style?: ViewStyle;
}) {
  const cleanLabel = showArrow ? label.replace(/\s*→\s*$/, '') : label;
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        showArrow && styles.primaryBtnWithArrow,
        (disabled || loading) && styles.btnDisabled,
        style,
      ]}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator size="small" color={welcomeColors.white} />
      ) : showArrow ? (
        <>
          <View style={{ width: 18 }} />
          <Text style={styles.primaryBtnText}>{cleanLabel}</Text>
          <Ionicons name="arrow-forward" size={18} color={welcomeColors.white} />
        </>
      ) : (
        <Text style={styles.primaryBtnText}>{cleanLabel}</Text>
      )}
    </TouchableOpacity>
  );
}

export function OnboardingSecondaryButton({
  label,
  icon,
  onPress,
  disabled,
  style,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.84}
      disabled={disabled}
      onPress={onPress}
      style={[styles.secondaryBtn, disabled && styles.btnDisabled, style]}
      accessibilityRole="button"
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={18}
          color={welcomeColors.navy}
          style={{ marginRight: 6 }}
        />
      ) : null}
      <Text style={styles.secondaryBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

export function FormField({
  label,
  required,
  optionalLabel,
  leftIcon,
  error,
  hint,
  ...props
}: TextInputProps & {
  label: string;
  required?: boolean;
  optionalLabel?: boolean;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  error?: string | null;
  hint?: string;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={styles.requiredMark}> *</Text> : null}
        {optionalLabel ? (
          <Text style={styles.optionalTag}> (Optional)</Text>
        ) : null}
      </Text>
      <View style={[styles.inputBox, error ? styles.inputError : null]}>
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color="#5C7084"
            style={styles.leftIcon}
          />
        ) : null}
        <TextInput
          placeholderTextColor="#94A3B8"
          style={styles.inputInner}
          {...props}
        />
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {hint && !error ? <Text style={styles.hintText}>{hint}</Text> : null}
    </View>
  );
}

function DropdownPickerModal({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: readonly string[];
  selectedValue: string;
  onSelect: (val: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.modalSheet} onPress={() => {}}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={welcomeColors.navy} />
            </TouchableOpacity>
          </View>
          <FlatList
            data={options}
            keyExtractor={(item) => item}
            renderItem={({ item }) => {
              const selected = item === selectedValue;
              return (
                <TouchableOpacity
                  style={[styles.countryRow, selected && styles.countryRowActive]}
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                >
                  <Text
                    style={[
                      styles.countryText,
                      selected && styles.countryTextActive,
                    ]}
                  >
                    {item}
                  </Text>
                  {selected ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={welcomeColors.teal}
                    />
                  ) : null}
                </TouchableOpacity>
              );
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function AgeRangeSelector({
  value,
  onChange,
  error,
}: {
  value: AgeRange | '';
  onChange: (val: AgeRange) => void;
  error?: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        Age range<Text style={styles.requiredMark}> *</Text>
      </Text>
      <TouchableOpacity
        activeOpacity={0.82}
        style={[styles.selectBox, error ? styles.inputError : null]}
        onPress={() => setOpen(true)}
      >
        <View style={styles.selectLeft}>
          <Ionicons
            name="calendar-outline"
            size={18}
            color="#5C7084"
            style={styles.leftIcon}
          />
          <Text style={value ? styles.selectValue : styles.selectPlaceholder}>
            {value || 'Select your age range'}
          </Text>
        </View>
        <Ionicons
          name="chevron-down"
          size={18}
          color={welcomeColors.secondaryText}
        />
      </TouchableOpacity>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <DropdownPickerModal
        visible={open}
        title="Select your age range"
        options={AGE_RANGES}
        selectedValue={value}
        onSelect={(val) => onChange(val as AgeRange)}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

export function SearchableCountrySelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (country: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter((c) => c.toLowerCase().includes(q));
  }, [query]);

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        Current country of residence
        <Text style={styles.optionalTag}> (Optional)</Text>
      </Text>
      <TouchableOpacity
        activeOpacity={0.82}
        style={styles.selectBox}
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
      >
        <View style={styles.selectLeft}>
          <Ionicons
            name="location-outline"
            size={18}
            color="#5C7084"
            style={styles.leftIcon}
          />
          <Text style={value ? styles.selectValue : styles.selectPlaceholder}>
            {value || 'Where do you currently live?'}
          </Text>
        </View>
        <Ionicons
          name="chevron-down"
          size={18}
          color={welcomeColors.secondaryText}
        />
      </TouchableOpacity>

      <Modal
        visible={open}
        animationType="slide"
        transparent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Country of residence</Text>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <Ionicons name="close" size={22} color={welcomeColors.navy} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchBar}>
              <Ionicons
                name="search"
                size={18}
                color={welcomeColors.secondaryText}
              />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search country..."
                placeholderTextColor="#94A3B8"
                style={styles.searchInput}
                autoFocus
              />
              {query ? (
                <TouchableOpacity onPress={() => setQuery('')}>
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={welcomeColors.secondaryText}
                  />
                </TouchableOpacity>
              ) : null}
            </View>

            <FlatList
              data={filtered}
              keyExtractor={(item) => item}
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 360 }}
              ListHeaderComponent={
                value ? (
                  <TouchableOpacity
                    style={styles.clearRow}
                    onPress={() => {
                      onChange('');
                      setOpen(false);
                    }}
                  >
                    <Text style={styles.clearRowText}>Clear selection</Text>
                  </TouchableOpacity>
                ) : undefined
              }
              renderItem={({ item }) => {
                const selected = item === value;
                return (
                  <TouchableOpacity
                    style={[styles.countryRow, selected && styles.countryRowActive]}
                    onPress={() => {
                      onChange(item);
                      setOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.countryText,
                        selected && styles.countryTextActive,
                      ]}
                    >
                      {item}
                    </Text>
                    {selected ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={welcomeColors.teal}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function LanguageSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (lang: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>Preferred language</Text>
      <TouchableOpacity
        activeOpacity={0.82}
        style={styles.selectBox}
        onPress={() => setOpen(true)}
      >
        <View style={styles.selectLeft}>
          <Ionicons
            name="language-outline"
            size={18}
            color="#5C7084"
            style={styles.leftIcon}
          />
          <Text style={value ? styles.selectValue : styles.selectPlaceholder}>
            {value || 'Choose your preferred language'}
          </Text>
        </View>
        <Ionicons
          name="chevron-down"
          size={18}
          color={welcomeColors.secondaryText}
        />
      </TouchableOpacity>

      <DropdownPickerModal
        visible={open}
        title="Preferred language"
        options={PREFERRED_LANGUAGES}
        selectedValue={value}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.navy,
    marginBottom: 6,
  },
  requiredMark: {
    color: '#E11D48',
  },
  optionalTag: {
    fontSize: 12.5,
    fontWeight: '500',
    color: welcomeColors.secondaryText,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F7FB',
    borderWidth: 1,
    borderColor: '#E8EEF5',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  leftIcon: {
    marginRight: 10,
  },
  inputInner: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14.5,
    color: welcomeColors.navy,
  },
  inputError: {
    borderColor: '#DC2626',
  },
  errorText: {
    fontSize: 12.5,
    color: '#DC2626',
    fontWeight: '600',
    marginTop: 5,
  },
  hintText: {
    fontSize: 12.5,
    color: welcomeColors.secondaryText,
    marginTop: 5,
    lineHeight: 17,
  },
  selectBox: {
    backgroundColor: '#F4F7FB',
    borderWidth: 1,
    borderColor: '#E8EEF5',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  selectValue: {
    fontSize: 14.5,
    color: welcomeColors.navy,
    fontWeight: '600',
  },
  selectPlaceholder: {
    fontSize: 14.5,
    color: '#94A3B8',
  },
  primaryBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: welcomeColors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnWithArrow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  primaryBtnText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: welcomeColors.white,
  },
  secondaryBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: welcomeColors.white,
    borderWidth: 1.5,
    borderColor: welcomeColors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 43, 77, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: welcomeColors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: welcomeColors.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: welcomeColors.navy,
  },
  clearRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: welcomeColors.lightBorder,
  },
  clearRowText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.teal,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  countryRowActive: {
    backgroundColor: welcomeColors.lightTeal,
    borderRadius: 10,
  },
  countryText: {
    fontSize: 15,
    color: welcomeColors.navy,
  },
  countryTextActive: {
    fontWeight: '700',
  },
});
