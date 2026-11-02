import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { isValidDateInput, isValidTimeInput } from '@/utils/ride-validation';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const HOUR_NUMBERS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTE_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;
const CLOCK_SIZE = 148;
const HOUR_HIT = 28;

type DepartureSchedulePickerProps = {
  date: string;
  time: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  dateError?: string;
  timeError?: string;
  helperText?: string;
  /** When set, earlier times on the selected day stay available. */
  allowPastTime?: boolean;
};

type ClockTime = { hours: number; minutes: number };

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function parseLocalDate(value: string): Date | null {
  if (!isValidDateInput(value)) {
    return null;
  }
  const [year, month, day] = value.split('-').map((part) => Number.parseInt(part, 10));
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function formatDateValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseClockTime(value: string): ClockTime | null {
  if (!isValidTimeInput(value)) {
    return null;
  }
  const [hours, minutes] = value.split(':').map((part) => Number.parseInt(part, 10));
  return { hours: hours ?? 0, minutes: minutes ?? 0 };
}

function formatClock(hours: number, minutes: number): string {
  return `${pad2(hours)}:${pad2(minutes)}`;
}

function startOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function isBeforeToday(day: Date): boolean {
  return day.getTime() < startOfToday().getTime();
}

function slotIsPast(date: string, hours: number, minutes: number): boolean {
  const day = parseLocalDate(date);
  if (!day) {
    return false;
  }
  const instant = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0);
  return instant.getTime() <= Date.now();
}

function monthCells(year: number, month: number): Array<Date | null> {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [];
  for (let index = 0; index < firstWeekday; index += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function hourFromFace(hour12: number, isPm: boolean): number {
  const base = hour12 % 12;
  return isPm ? base + 12 : base;
}

export function DepartureSchedulePicker({
  date,
  time,
  onDateChange,
  onTimeChange,
  dateError,
  timeError,
  helperText = 'Past days and times are unavailable.',
  allowPastTime = false,
}: DepartureSchedulePickerProps) {
  const selectedDate = parseLocalDate(date);
  const clock = parseClockTime(time);
  const [cursor, setCursor] = useState(() => {
    const initial = selectedDate ?? new Date();
    return { year: initial.getFullYear(), month: initial.getMonth() };
  });

  useEffect(() => {
    const parsed = parseLocalDate(date);
    if (!parsed) {
      return;
    }
    setCursor((current) =>
      current.year === parsed.getFullYear() && current.month === parsed.getMonth()
        ? current
        : { year: parsed.getFullYear(), month: parsed.getMonth() },
    );
  }, [date]);

  const today = new Date();
  const todayValue = formatDateValue(today);
  const canGoBack =
    cursor.year > today.getFullYear() ||
    (cursor.year === today.getFullYear() && cursor.month > today.getMonth());
  const cells = useMemo(() => monthCells(cursor.year, cursor.month), [cursor.year, cursor.month]);
  const isPm = (clock?.hours ?? 0) >= 12;
  const meridiemHour = (clock?.hours ?? 0) % 12;
  const timeIsUnavailable = (hours: number, minutes: number) =>
    !allowPastTime && slotIsPast(date, hours, minutes);
  const amDisabled = timeIsUnavailable(meridiemHour, clock?.minutes ?? 0);
  const pmDisabled = timeIsUnavailable(meridiemHour + 12, clock?.minutes ?? 0);
  const pastSelection =
    clock != null && selectedDate != null && timeIsUnavailable(clock.hours, clock.minutes);
  const shownTimeError =
    timeError ?? (pastSelection ? 'That departure time has already passed.' : undefined);

  const commitTime = (hours: number, minutes: number) => {
    if (timeIsUnavailable(hours, minutes)) {
      return;
    }
    onTimeChange(formatClock(hours, minutes));
  };

  const summary = selectedDate
    ? selectedDate.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
    : 'Choose a date';

  return (
    <View style={styles.container}>
      <Text style={styles.summary}>
        {summary}
        {clock ? ` · ${formatClock(clock.hours, clock.minutes)}` : ''}
      </Text>
      {helperText ? <Text style={styles.helper}>{helperText}</Text> : null}

      <View style={styles.calendar}>
        <View style={styles.monthRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            disabled={!canGoBack}
            onPress={() =>
              setCursor((current) => {
                const next = new Date(current.year, current.month - 1, 1);
                return { year: next.getFullYear(), month: next.getMonth() };
              })
            }
            style={[styles.monthButton, !canGoBack && styles.monthButtonDisabled]}
          >
            <Text style={styles.monthButtonLabel}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTHS[cursor.month]} {cursor.year}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={() =>
              setCursor((current) => {
                const next = new Date(current.year, current.month + 1, 1);
                return { year: next.getFullYear(), month: next.getMonth() };
              })
            }
            style={styles.monthButton}
          >
            <Text style={styles.monthButtonLabel}>›</Text>
          </Pressable>
        </View>

        <View style={styles.weekRow}>
          {WEEKDAYS.map((label) => (
            <Text key={label} style={styles.weekday}>
              {label}
            </Text>
          ))}
        </View>

        <View style={styles.dayGrid}>
          {cells.map((day, index) => {
            if (!day) {
              return <View key={`empty-${index}`} style={styles.dayCell} />;
            }
            const value = formatDateValue(day);
            const disabled = isBeforeToday(day);
            const selected = value === date;
            const isToday = value === todayValue;
            return (
              <View key={value} style={styles.dayCell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={day.toLocaleDateString('en-IN', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => onDateChange(value)}
                  style={[
                    styles.dayButton,
                    isToday && !selected && styles.dayToday,
                    selected && styles.daySelected,
                    disabled && styles.dayDisabled,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayLabel,
                      selected && styles.dayLabelSelected,
                      disabled && styles.dayLabelDisabled,
                    ]}
                  >
                    {day.getDate()}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
      {dateError ? <Text style={styles.error}>{dateError}</Text> : null}

      <View style={styles.clockBlock}>
        <View style={styles.clockRow}>
          <View style={styles.clockFace}>
            {HOUR_NUMBERS.map((hour12, index) => {
              const angle = (index / 12) * Math.PI * 2 - Math.PI / 2;
              const reach = CLOCK_SIZE / 2 - HOUR_HIT / 2 - 6;
              const hour = hourFromFace(hour12, isPm);
              const selected = clock != null && hour === clock.hours;
              const disabled = timeIsUnavailable(hour, 59);
              return (
                <Pressable
                  key={hour12}
                  accessibilityRole="button"
                  accessibilityLabel={`Set hour to ${hour12} ${isPm ? 'PM' : 'AM'}`}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => commitTime(hour, clock?.minutes ?? 0)}
                  style={[
                    styles.hourHit,
                    {
                      left: CLOCK_SIZE / 2 + reach * Math.cos(angle) - HOUR_HIT / 2,
                      top: CLOCK_SIZE / 2 + reach * Math.sin(angle) - HOUR_HIT / 2,
                    },
                    selected && styles.hourHitSelected,
                    disabled && styles.hourHitDisabled,
                  ]}
                >
                  <Text style={[styles.hourLabel, selected && styles.hourLabelSelected]}>
                    {hour12}
                  </Text>
                </Pressable>
              );
            })}
            {clock ? (
              <>
                <ClockHand
                  angle={((clock.hours % 12) + clock.minutes / 60) * 30}
                  length={28}
                  thickness={3}
                />
                <ClockHand angle={clock.minutes * 6} length={36} thickness={2} />
              </>
            ) : null}
            <View pointerEvents="none" style={styles.clockHub} />
          </View>

          <View style={styles.meridiem}>
            <Text style={styles.digital}>
              {clock ? formatClock(clock.hours, clock.minutes) : '--:--'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: !isPm, disabled: amDisabled }}
              disabled={amDisabled}
              onPress={() => commitTime((clock?.hours ?? 0) % 12, clock?.minutes ?? 0)}
              style={[
                styles.meridiemButton,
                !isPm && styles.meridiemButtonSelected,
                amDisabled && styles.meridiemButtonDisabled,
              ]}
            >
              <Text style={[styles.meridiemLabel, !isPm && styles.meridiemLabelSelected]}>AM</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isPm, disabled: pmDisabled }}
              disabled={pmDisabled}
              onPress={() => commitTime(((clock?.hours ?? 0) % 12) + 12, clock?.minutes ?? 0)}
              style={[
                styles.meridiemButton,
                isPm && styles.meridiemButtonSelected,
                pmDisabled && styles.meridiemButtonDisabled,
              ]}
            >
              <Text style={[styles.meridiemLabel, isPm && styles.meridiemLabelSelected]}>PM</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.minuteRow}>
          {MINUTE_STEPS.map((minute) => {
            const selected = clock?.minutes === minute;
            const disabled = clock != null && timeIsUnavailable(clock.hours, minute);
            return (
              <Pressable
                key={minute}
                accessibilityRole="button"
                accessibilityLabel={`Set minutes to ${pad2(minute)}`}
                accessibilityState={{ selected, disabled }}
                disabled={disabled || clock == null}
                onPress={() => {
                  if (clock) {
                    commitTime(clock.hours, minute);
                  }
                }}
                style={[
                  styles.minuteChip,
                  selected && styles.minuteChipSelected,
                  (disabled || clock == null) && styles.minuteChipDisabled,
                ]}
              >
                <Text style={[styles.minuteLabel, selected && styles.minuteLabelSelected]}>
                  {pad2(minute)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {shownTimeError ? <Text style={styles.error}>{shownTimeError}</Text> : null}
    </View>
  );
}

function ClockHand({
  angle,
  length,
  thickness,
}: {
  angle: number;
  length: number;
  thickness: number;
}) {
  return (
    <View
      pointerEvents="none"
      style={[styles.handLayer, { transform: [{ rotate: `${angle}deg` }] }]}
    >
      <View
        style={[
          styles.hand,
          {
            left: CLOCK_SIZE / 2 - thickness / 2,
            top: CLOCK_SIZE / 2 - length,
            width: thickness,
            height: length,
            borderRadius: thickness,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  summary: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  helper: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  calendar: {
    marginTop: spacing.xs,
    gap: spacing.xs,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  monthButton: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.containerLow,
  },
  monthButtonDisabled: {
    opacity: 0.35,
  },
  monthButtonLabel: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.lg,
    color: colors.brand.primary,
    lineHeight: typography.size.lg,
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekday: {
    width: '14.28%',
    textAlign: 'center',
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xxs,
    color: colors.text.tertiary,
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayToday: {
    borderWidth: 1,
    borderColor: colors.brand.primary,
  },
  daySelected: {
    backgroundColor: colors.brand.primary,
  },
  dayDisabled: {
    opacity: 0.35,
  },
  dayLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.primary,
  },
  dayLabelSelected: {
    color: colors.text.inverse,
  },
  dayLabelDisabled: {
    color: colors.text.tertiary,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.state.error,
  },
  clockBlock: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  clockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  clockFace: {
    width: CLOCK_SIZE,
    height: CLOCK_SIZE,
    borderRadius: CLOCK_SIZE / 2,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.backgroundElevated,
  },
  hourHit: {
    position: 'absolute',
    width: HOUR_HIT,
    height: HOUR_HIT,
    borderRadius: HOUR_HIT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourHitSelected: {
    backgroundColor: colors.brand.primary,
  },
  hourHitDisabled: {
    opacity: 0.3,
  },
  hourLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.primary,
  },
  hourLabelSelected: {
    color: colors.text.inverse,
  },
  handLayer: {
    position: 'absolute',
    width: CLOCK_SIZE,
    height: CLOCK_SIZE,
  },
  hand: {
    position: 'absolute',
    backgroundColor: colors.brand.primary,
  },
  clockHub: {
    position: 'absolute',
    left: CLOCK_SIZE / 2 - 4,
    top: CLOCK_SIZE / 2 - 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brand.accent,
  },
  meridiem: {
    gap: spacing.xs,
  },
  digital: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.xl,
    color: colors.text.primary,
    fontVariant: ['tabular-nums'],
  },
  meridiemButton: {
    minWidth: 52,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
  },
  meridiemButtonSelected: {
    backgroundColor: colors.brand.primary,
    borderColor: colors.brand.primary,
  },
  meridiemButtonDisabled: {
    opacity: 0.35,
  },
  meridiemLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  meridiemLabelSelected: {
    color: colors.text.inverse,
  },
  minuteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  minuteChip: {
    minWidth: 40,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
  },
  minuteChipSelected: {
    backgroundColor: colors.brand.primarySoft,
    borderColor: colors.brand.primary,
  },
  minuteChipDisabled: {
    opacity: 0.35,
  },
  minuteLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  minuteLabelSelected: {
    color: colors.brand.primary,
  },
});
