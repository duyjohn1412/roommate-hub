import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from '../welcome/welcomeTokens';

interface WeeklyCalendarProps {
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
  weekOffset: number;
  onChangeWeekOffset: (nextOffset: number) => void;
  choreDateKeys: Set<string>;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function WeeklyCalendar({
  selectedDateKey,
  onSelectDate,
  weekOffset,
  onChangeWeekOffset,
  choreDateKeys,
}: WeeklyCalendarProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(today);

  const weekDays = useMemo(() => {
    const anchor = new Date(today);
    anchor.setHours(0, 0, 0, 0);
    const dayOfWeek = (anchor.getDay() + 6) % 7;
    anchor.setDate(anchor.getDate() - dayOfWeek + weekOffset * 7);

    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(anchor);
      dt.setDate(anchor.getDate() + i);
      return {
        dateKey: toLocalDateKey(dt),
        weekday: WEEKDAY_LABELS[i],
        dayNum: dt.getDate(),
        monthLabel: dt.toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        }),
      };
    });
  }, [today, weekOffset]);

  const activeDay =
    weekDays.find((d) => d.dateKey === selectedDateKey) ?? weekDays[0];

  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => {
            onChangeWeekOffset(0);
            onSelectDate(todayKey);
          }}
          style={styles.monthPickerBtn}
        >
          <Text style={styles.monthLabel}>{activeDay.monthLabel}</Text>
          <Ionicons name="chevron-down" size={16} color={welcomeColors.navy} />
        </TouchableOpacity>

        <View style={styles.navRow}>
          <TouchableOpacity
            onPress={() => onChangeWeekOffset(weekOffset - 1)}
            style={styles.navBtn}
            accessibilityLabel="Previous week"
          >
            <Ionicons name="chevron-back" size={16} color={welcomeColors.navy} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onChangeWeekOffset(weekOffset + 1)}
            style={styles.navBtn}
            accessibilityLabel="Next week"
          >
            <Ionicons name="chevron-forward" size={16} color={welcomeColors.navy} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.daysRow}>
        {weekDays.map((item) => {
          const isToday = item.dateKey === todayKey;
          const isSelected = item.dateKey === selectedDateKey;
          const hasChore = choreDateKeys.has(item.dateKey);

          return (
            <View key={item.dateKey} style={styles.daySlot}>
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => onSelectDate(item.dateKey)}
                style={[
                  styles.dayPill,
                  isToday && styles.dayPillToday,
                  isSelected && !isToday && styles.dayPillSelected,
                ]}
              >
                <Text
                  style={[
                    styles.weekdayText,
                    isToday && styles.textOnNavy,
                    isSelected && !isToday && styles.textOnTeal,
                  ]}
                >
                  {item.weekday}
                </Text>
                <Text
                  style={[
                    styles.dayNumText,
                    isToday && styles.textOnNavy,
                    isSelected && !isToday && styles.textOnTeal,
                  ]}
                >
                  {item.dayNum}
                </Text>
                {hasChore ? (
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: welcomeColors.teal,
                      },
                    ]}
                  />
                ) : (
                  <View style={styles.dotSpacer} />
                )}
              </TouchableOpacity>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  monthLabel: {
    fontSize: 17,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  daySlot: {
    flex: 1,
    alignItems: 'center',
  },
  dayPill: {
    width: 46,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 23,
  },
  dayPillToday: {
    backgroundColor: welcomeColors.navy,
  },
  dayPillSelected: {
    backgroundColor: welcomeColors.lightTeal,
    borderWidth: 1.5,
    borderColor: welcomeColors.teal,
  },
  weekdayText: {
    fontSize: 12,
    fontWeight: '600',
    color: welcomeColors.secondaryText,
    marginBottom: 4,
  },
  dayNumText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  textOnNavy: {
    color: '#FFFFFF',
  },
  textOnTeal: {
    color: welcomeColors.navy,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 4,
  },
  dotSpacer: {
    width: 5,
    height: 5,
    marginTop: 4,
  },
});
