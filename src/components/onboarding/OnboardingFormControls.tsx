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
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        (disabled || loading) && styles.btnDisabled,
        style,
      ]}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator size="small" color={welcomeColors.white} />
      ) : (
        <Text style={styles.primaryBtnText}>{label}</Text>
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
  error,
  hint,
  ...props
}: TextInputProps & {
  label: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={styles.requiredMark}> *</Text> : null}
      </Text>
      <TextInput
        placeholderTextColor="#94A3B8"
        style={[styles.input, error ? styles.inputError : null]}
        {...props}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {hint && !error ? <Text style={styles.hintText}>{hint}</Text> : null}
    </View>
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
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        Age range<Text style={styles.requiredMark}> *</Text>
      </Text>
      <View style={styles.chipWrap}>
        {AGE_RANGES.map((range) => {
          const active = value === range;
          return (
            <TouchableOpacity
              key={range}
              activeOpacity={0.8}
              onPress={() => onChange(range)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {range}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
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
      <Text style={styles.fieldLabel}>Current country of residence</Text>
      <TouchableOpacity
        activeOpacity={0.82}
        style={styles.selectBox}
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
      >
        <Text style={value ? styles.selectValue : styles.selectPlaceholder}>
          {value || 'Where do you currently live?'}
        </Text>
        <Ionicons name="chevron-down" size={18} color={welcomeColors.secondaryText} />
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
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>Preferred language</Text>
      <View style={styles.chipWrap}>
        {PREFERRED_LANGUAGES.map((lang) => {
          const active = value === lang;
          return (
            <TouchableOpacity
              key={lang}
              activeOpacity={0.8}
              onPress={() => onChange(lang)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {lang}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.navy,
    marginBottom: 7,
  },
  requiredMark: {
    color: welcomeColors.teal,
  },
  input: {
    backgroundColor: welcomeColors.white,
    borderWidth: 1.5,
    borderColor: welcomeColors.lightBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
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
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: welcomeColors.white,
    borderWidth: 1.5,
    borderColor: welcomeColors.lightBorder,
  },
  chipActive: {
    backgroundColor: welcomeColors.lightTeal,
    borderColor: welcomeColors.teal,
  },
  chipText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: welcomeColors.secondaryText,
  },
  chipTextActive: {
    color: welcomeColors.navy,
    fontWeight: '700',
  },
  selectBox: {
    backgroundColor: welcomeColors.white,
    borderWidth: 1.5,
    borderColor: welcomeColors.lightBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectValue: {
    fontSize: 15,
    color: welcomeColors.navy,
    fontWeight: '600',
  },
  selectPlaceholder: {
    fontSize: 15,
    color: '#94A3B8',
  },
  primaryBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: welcomeColors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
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
