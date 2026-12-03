import React, { useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Calendar, Check, X } from 'lucide-react-native';
import { Colors, FontFamily } from '../theme/colors';
import {
  formatDisplayDate,
  formatIsoDateParts,
  getDaysInMonth,
} from '../utils/customerValidation';

const MONTHS = [
  { value: 1, label: 'Jan' },
  { value: 2, label: 'Feb' },
  { value: 3, label: 'Mar' },
  { value: 4, label: 'Apr' },
  { value: 5, label: 'May' },
  { value: 6, label: 'Jun' },
  { value: 7, label: 'Jul' },
  { value: 8, label: 'Aug' },
  { value: 9, label: 'Sep' },
  { value: 10, label: 'Oct' },
  { value: 11, label: 'Nov' },
  { value: 12, label: 'Dec' },
];

interface DateSelectModalProps {
  visible: boolean;
  title: string;
  value?: string | null;
  minYear?: number;
  maxYear?: number;
  defaultYear?: number;
  variant?: 'dark' | 'light';
  onConfirm: (isoDate: string) => void;
  onClear?: () => void;
  onClose: () => void;
}

function getInitialDateParts(
  value: string | null | undefined,
  minYear: number,
  effectiveMaxYear: number,
  defaultYear: number,
  currentYear: number,
  currentMonth: number,
  currentDay: number,
) {
  const match = (value ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const y = Math.min(Math.max(Number(match[1]), minYear), effectiveMaxYear);
    const maxM = y === currentYear ? currentMonth : 12;
    const m = Math.min(Math.max(Number(match[2]), 1), maxM);
    const monthDays = getDaysInMonth(y, m);
    const maxD = y === currentYear && m === currentMonth ? Math.min(monthDays, currentDay) : monthDays;
    const d = Math.min(Math.max(Number(match[3]), 1), maxD);
    return { year: y, month: m, day: d };
  }

  return {
    year: Math.min(Math.max(defaultYear, minYear), effectiveMaxYear),
    month: 1,
    day: 1,
  };
}

interface InnerProps extends Omit<DateSelectModalProps, 'visible' | 'maxYear'> {
  minYear: number;
  effectiveMaxYear: number;
  defaultYear: number;
  variant: 'dark' | 'light';
  currentYear: number;
  currentMonth: number;
  currentDay: number;
}

function DateSelectContent({
  title,
  value,
  minYear,
  effectiveMaxYear,
  defaultYear,
  variant,
  currentYear,
  currentMonth,
  currentDay,
  onConfirm,
  onClear,
  onClose,
}: InnerProps) {
  const initial = getInitialDateParts(
    value,
    minYear,
    effectiveMaxYear,
    defaultYear,
    currentYear,
    currentMonth,
    currentDay,
  );

  const [selectedYear, setSelectedYear] = useState(initial.year);
  const [selectedMonth, setSelectedMonth] = useState(initial.month);
  const [selectedDay, setSelectedDay] = useState(initial.day);

  const getMaxDay = (year: number, month: number) => {
    const monthDays = getDaysInMonth(year, month);
    if (year === currentYear && month === currentMonth) {
      return Math.min(monthDays, currentDay);
    }
    return monthDays;
  };

  const handleSelectYear = (year: number) => {
    const nextMonth = year === currentYear && selectedMonth > currentMonth ? currentMonth : selectedMonth;
    const maxD = getMaxDay(year, nextMonth);
    setSelectedYear(year);
    setSelectedMonth(nextMonth);
    if (selectedDay > maxD) {
      setSelectedDay(maxD);
    }
  };

  const handleSelectMonth = (month: number) => {
    const maxD = getMaxDay(selectedYear, month);
    setSelectedMonth(month);
    if (selectedDay > maxD) {
      setSelectedDay(maxD);
    }
  };

  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = effectiveMaxYear; y >= minYear; y -= 1) {
      list.push(y);
    }
    return list;
  }, [minYear, effectiveMaxYear]);

  const availableMonths = useMemo(() => {
    if (selectedYear === currentYear) {
      return MONTHS.filter((m) => m.value <= currentMonth);
    }
    return MONTHS;
  }, [selectedYear, currentYear, currentMonth]);

  const maxDayForSelection = getMaxDay(selectedYear, selectedMonth);
  const days = useMemo(() => {
    const list: number[] = [];
    for (let d = 1; d <= maxDayForSelection; d += 1) {
      list.push(d);
    }
    return list;
  }, [maxDayForSelection]);

  const previewIso = formatIsoDateParts(selectedYear, selectedMonth, selectedDay);
  const isDark = variant === 'dark';

  return (
    <View style={styles.overlay}>
      <View style={[styles.card, isDark ? styles.cardDark : styles.cardLight]}>
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <Calendar size={18} color={isDark ? Colors.gold : Colors.primary} />
            <Text style={[styles.title, isDark ? styles.textWhite : styles.textDark]}>
              {title}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeBtn, isDark ? styles.closeBtnDark : styles.closeBtnLight]}
            accessibilityLabel="Close date picker"
          >
            <X size={16} color={isDark ? '#A8A29E' : Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={[styles.previewBox, isDark ? styles.previewDark : styles.previewLight]}>
          <Text style={[styles.previewLabel, isDark ? styles.mutedDark : styles.mutedLight]}>
            SELECTED DATE
          </Text>
          <Text style={[styles.previewValue, { color: isDark ? Colors.goldLight : Colors.primary }]}>
            {formatDisplayDate(previewIso)}
          </Text>
        </View>

        <View style={styles.columnsHeader}>
          <Text style={[styles.colHeaderText, isDark ? styles.mutedDark : styles.mutedLight]}>DAY</Text>
          <Text style={[styles.colHeaderText, isDark ? styles.mutedDark : styles.mutedLight]}>MONTH</Text>
          <Text style={[styles.colHeaderText, isDark ? styles.mutedDark : styles.mutedLight]}>YEAR</Text>
        </View>

        <View style={styles.columnsWrap}>
          <ScrollView style={styles.column} showsVerticalScrollIndicator={false}>
            {days.map((d) => {
              const active = d === selectedDay;
              return (
                <TouchableOpacity
                  key={d}
                  onPress={() => setSelectedDay(d)}
                  style={[
                    styles.optionBtn,
                    active && (isDark ? styles.optionActiveDark : styles.optionActiveLight),
                  ]}
                >
                  <Text
                    style={[
                      styles.optionText,
                      isDark ? styles.textMutedDark : styles.textDark,
                      active && (isDark ? styles.optionTextActiveDark : styles.optionTextActiveLight),
                    ]}
                  >
                    {String(d).padStart(2, '0')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView style={styles.column} showsVerticalScrollIndicator={false}>
            {availableMonths.map((m) => {
              const active = m.value === selectedMonth;
              return (
                <TouchableOpacity
                  key={m.value}
                  onPress={() => handleSelectMonth(m.value)}
                  style={[
                    styles.optionBtn,
                    active && (isDark ? styles.optionActiveDark : styles.optionActiveLight),
                  ]}
                >
                  <Text
                    style={[
                      styles.optionText,
                      isDark ? styles.textMutedDark : styles.textDark,
                      active && (isDark ? styles.optionTextActiveDark : styles.optionTextActiveLight),
                    ]}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView style={styles.column} showsVerticalScrollIndicator={false}>
            {years.map((y) => {
              const active = y === selectedYear;
              return (
                <TouchableOpacity
                  key={y}
                  onPress={() => handleSelectYear(y)}
                  style={[
                    styles.optionBtn,
                    active && (isDark ? styles.optionActiveDark : styles.optionActiveLight),
                  ]}
                >
                  <Text
                    style={[
                      styles.optionText,
                      isDark ? styles.textMutedDark : styles.textDark,
                      active && (isDark ? styles.optionTextActiveDark : styles.optionTextActiveLight),
                    ]}
                  >
                    {y}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.footerRow}>
          {onClear ? (
            <TouchableOpacity
              onPress={() => {
                onClear();
                onClose();
              }}
              style={[styles.secondaryBtn, isDark ? styles.secondaryBtnDark : styles.secondaryBtnLight]}
            >
              <Text style={[styles.secondaryBtnText, isDark ? styles.mutedDark : styles.mutedLight]}>
                Clear
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={onClose}
              style={[styles.secondaryBtn, isDark ? styles.secondaryBtnDark : styles.secondaryBtnLight]}
            >
              <Text style={[styles.secondaryBtnText, isDark ? styles.mutedDark : styles.mutedLight]}>
                Cancel
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => {
              onConfirm(previewIso);
              onClose();
            }}
            style={[styles.confirmBtn, { backgroundColor: isDark ? Colors.gold : Colors.primary }]}
          >
            <Check size={16} color={isDark ? '#1A1205' : '#FFFFFF'} />
            <Text style={[styles.confirmBtnText, { color: isDark ? '#1A1205' : '#FFFFFF' }]}>
              Confirm Date
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

export function DateSelectModal({
  visible,
  title,
  value,
  minYear = 1925,
  maxYear,
  defaultYear = 1995,
  variant = 'dark',
  onConfirm,
  onClear,
  onClose,
}: DateSelectModalProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentDay = now.getDate();
  const effectiveMaxYear = maxYear ?? currentYear;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible ? (
        <DateSelectContent
          title={title}
          value={value}
          minYear={minYear}
          effectiveMaxYear={effectiveMaxYear}
          defaultYear={defaultYear}
          variant={variant}
          currentYear={currentYear}
          currentMonth={currentMonth}
          currentDay={currentDay}
          onConfirm={onConfirm}
          onClear={onClear}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
  },
  cardDark: {
    backgroundColor: '#161412',
    borderColor: '#2E2822',
  },
  cardLight: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 16,
    fontWeight: '700',
  },
  textWhite: {
    color: '#FFFFFF',
  },
  textDark: {
    color: Colors.text,
  },
  textMutedDark: {
    color: '#D6D3D1',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnDark: {
    backgroundColor: '#24201C',
  },
  closeBtnLight: {
    backgroundColor: Colors.surfaceSecondary,
  },
  previewBox: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  previewDark: {
    backgroundColor: '#0D0C0A',
    borderColor: 'rgba(208, 155, 43, 0.3)',
  },
  previewLight: {
    backgroundColor: Colors.surfaceSecondary,
    borderColor: Colors.border,
  },
  previewLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  previewValue: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },
  mutedDark: {
    color: '#A8A29E',
  },
  mutedLight: {
    color: Colors.textSecondary,
  },
  columnsHeader: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  colHeaderText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  columnsWrap: {
    flexDirection: 'row',
    gap: 8,
    height: 196,
  },
  column: {
    flex: 1,
  },
  optionBtn: {
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 4,
  },
  optionActiveDark: {
    backgroundColor: 'rgba(208, 155, 43, 0.22)',
    borderWidth: 1,
    borderColor: Colors.gold,
  },
  optionActiveLight: {
    backgroundColor: Colors.primaryMuted,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  optionText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  optionTextActiveDark: {
    color: Colors.goldLight,
    fontWeight: '800',
  },
  optionTextActiveLight: {
    color: Colors.primary,
    fontWeight: '800',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnDark: {
    borderColor: '#38322B',
    backgroundColor: '#1E1B18',
  },
  secondaryBtnLight: {
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
});
