import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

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
const ALARM_HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const ALARM_MINUTES = Array.from({ length: 60 }, (_, minute) => minute);
const ALARM_HOUR_LABELS = ALARM_HOURS.map((hour) => pad2(hour));
const ALARM_MINUTE_LABELS = ALARM_MINUTES.map((minute) => pad2(minute));
const ALARM_PERIODS = ['AM', 'PM'] as const;
const WHEEL_ROW = 48;
const WHEEL_VISIBLE = 3;
const LOOP_COPIES = 5;
const ALARM_BG = colors.surface.background;
const ALARM_LINE = colors.outline.strong;
const ALARM_SELECTED = colors.text.primary;
const ALARM_IDLE = colors.text.tertiary;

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
  const timeIsUnavailable = (hours: number, minutes: number) =>
    !allowPastTime && slotIsPast(date, hours, minutes);
  const pastSelection =
    clock != null && selectedDate != null && timeIsUnavailable(clock.hours, clock.minutes);
  const shownTimeError =
    timeError ?? (pastSelection ? 'That departure time has already passed.' : undefined);

  const commitTime = (hours: number, minutes: number) => {
    if (timeIsUnavailable(hours, minutes)) {
      return false;
    }
    onTimeChange(formatClock(hours, minutes));
    return true;
  };

  const commitHour = (hour: number, minute: number) => {
    if (commitTime(hour, minute)) {
      return true;
    }
    for (let next = minute + 1; next < 60; next += 1) {
      if (commitTime(hour, next)) {
        return true;
      }
    }
    return false;
  };

  const dateCaption = selectedDate
    ? selectedDate.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : 'Choose a date';
  const displayHour = clock ? clock.hours % 12 || 12 : 12;
  const hourIndex = Math.max(0, ALARM_HOURS.indexOf(displayHour as (typeof ALARM_HOURS)[number]));
  const minuteIndex = clock?.minutes ?? 0;

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Date</Text>
        <Text style={styles.caption}>{dateCaption}</Text>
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
      </View>

      <View style={styles.divider} />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Time</Text>
        <Text style={styles.caption}>Scroll the wheels, like an alarm.</Text>

        <View style={styles.alarm}>
          <View pointerEvents="none" style={[styles.selectionLine, styles.selectionLineTop]} />
          <View pointerEvents="none" style={[styles.selectionLine, styles.selectionLineBottom]} />
          <AlarmWheel
            labels={ALARM_HOUR_LABELS}
            selectedIndex={hourIndex}
            accessibilityLabel="Hour"
            wide
            isDisabled={(index) => {
              const hour = hourFromFace(ALARM_HOURS[index] ?? 12, isPm);
              return ALARM_MINUTES.every((minute) => timeIsUnavailable(hour, minute));
            }}
            onSelect={(index) =>
              commitHour(hourFromFace(ALARM_HOURS[index] ?? 12, isPm), clock?.minutes ?? 0)
            }
          />
          <AlarmWheel
            labels={ALARM_MINUTE_LABELS}
            selectedIndex={minuteIndex}
            accessibilityLabel="Minute"
            wide
            isDisabled={(index) => clock != null && timeIsUnavailable(clock.hours, index)}
            onSelect={(index) => (clock ? commitTime(clock.hours, index) : false)}
          />
          <AlarmWheel
            labels={ALARM_PERIODS}
            selectedIndex={isPm ? 1 : 0}
            loop={false}
            accessibilityLabel="AM or PM"
            isDisabled={(index) => {
              const hour = hourFromFace(displayHour, index === 1);
              return ALARM_MINUTES.every((minute) => timeIsUnavailable(hour, minute));
            }}
            onSelect={(index) => commitHour(hourFromFace(displayHour, index === 1), clock?.minutes ?? 0)}
          />
        </View>
        {shownTimeError ? <Text style={styles.error}>{shownTimeError}</Text> : null}
      </View>
    </View>
  );
}

type WheelItem = { absolute: number; logical: number; label: string };

function WheelLabel({
  label,
  absolute,
  dim,
  scrollY,
}: {
  label: string;
  absolute: number;
  dim: boolean;
  scrollY: SharedValue<number>;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const centered = Math.round(scrollY.value / WHEEL_ROW) + 1;
    const distance = Math.abs(absolute - centered);
    const selected = distance === 0;
    return {
      opacity: dim ? 0.28 : distance > 1 ? 0 : 1,
      color: selected ? ALARM_SELECTED : ALARM_IDLE,
      transform: [{ scale: selected ? 1 : 0.66 }],
    };
  });

  if (!label) {
    return <View style={styles.wheelRow} />;
  }

  return (
    <View style={styles.wheelRow}>
      <Animated.Text style={[styles.wheelLabel, animatedStyle]}>{label}</Animated.Text>
    </View>
  );
}

function AlarmWheel({
  labels,
  selectedIndex,
  onSelect,
  isDisabled,
  accessibilityLabel,
  wide = false,
  loop = true,
}: {
  labels: readonly string[];
  selectedIndex: number;
  onSelect: (index: number) => boolean;
  isDisabled?: (index: number) => boolean;
  accessibilityLabel: string;
  wide?: boolean;
  loop?: boolean;
}) {
  const cycle = labels.length;
  const anchor = loop ? Math.floor(LOOP_COPIES / 2) * cycle : 0;
  const listRef = useRef<FlatList<WheelItem>>(null);
  const dragging = useRef(false);
  const settling = useRef(false);
  const scrollY = useSharedValue((loop ? anchor + selectedIndex - 1 : selectedIndex) * WHEEL_ROW);
  const rows = useMemo(() => {
    if (!loop) {
      return [
        { absolute: 0, logical: -1, label: '' },
        ...labels.map((label, logical) => ({ absolute: logical + 1, logical, label })),
        { absolute: labels.length + 1, logical: -1, label: '' },
      ];
    }
    return Array.from({ length: cycle * LOOP_COPIES }, (_, absolute) => ({
      absolute,
      logical: absolute % cycle,
      label: labels[absolute % cycle] ?? '',
    }));
  }, [cycle, labels, loop]);

  const scrollToLogical = useCallback(
    (logical: number, animated: boolean) => {
      const offset = (loop ? anchor + logical - 1 : logical) * WHEEL_ROW;
      listRef.current?.scrollToOffset({ offset, animated });
      scrollY.value = offset;
    },
    [anchor, loop, scrollY],
  );

  useEffect(() => {
    if (dragging.current) {
      return;
    }
    scrollToLogical(selectedIndex, false);
  }, [scrollToLogical, selectedIndex]);

  const settle = useCallback(
    (offsetY: number) => {
      if (settling.current) {
        return;
      }
      settling.current = true;
      dragging.current = false;
      const centered = Math.round(offsetY / WHEEL_ROW) + 1;
      const logical = loop
        ? ((centered % cycle) + cycle) % cycle
        : Math.max(0, Math.min(cycle - 1, centered - 1));
      const accepted = logical >= 0 && onSelect(logical);
      const nearEdge = loop && (centered < cycle || centered >= cycle * (LOOP_COPIES - 1));
      if (!loop || !accepted || nearEdge) {
        scrollToLogical(accepted ? logical : selectedIndex, !accepted);
      }
      requestAnimationFrame(() => {
        settling.current = false;
      });
    },
    [cycle, loop, onSelect, scrollToLogical, selectedIndex],
  );

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const getItemLayout = useCallback(
    (_: ArrayLike<WheelItem> | null | undefined, index: number) => ({
      length: WHEEL_ROW,
      offset: WHEEL_ROW * index,
      index,
    }),
    [],
  );

  const renderItem = useCallback(
    ({ item }: { item: WheelItem }) => (
      <WheelLabel
        label={item.label}
        absolute={item.absolute}
        dim={isDisabled?.(item.logical) ?? false}
        scrollY={scrollY}
      />
    ),
    [isDisabled, scrollY],
  );

  return (
    <Animated.FlatList
      ref={listRef}
      data={rows}
      keyExtractor={(item) => String(item.absolute)}
      renderItem={renderItem}
      getItemLayout={getItemLayout}
      accessibilityLabel={accessibilityLabel}
      style={[styles.wheel, wide && styles.wheelWide]}
      initialScrollIndex={Math.max(0, loop ? anchor + selectedIndex - 1 : selectedIndex)}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      snapToInterval={WHEEL_ROW}
      decelerationRate="fast"
      scrollEventThrottle={1}
      initialNumToRender={9}
      maxToRenderPerBatch={12}
      windowSize={3}
      onScroll={onScroll}
      onScrollBeginDrag={() => {
        dragging.current = true;
      }}
      onMomentumScrollEnd={(event) => settle(event.nativeEvent.contentOffset.y)}
      onScrollEndDrag={(event) => {
        const velocity = event.nativeEvent.velocity?.y ?? 0;
        if (Math.abs(velocity) < 0.05) {
          settle(event.nativeEvent.contentOffset.y);
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.lg,
    fontWeight: '700',
    color: colors.text.primary,
  },
  caption: {
    ...typography.caption,
    color: colors.text.secondary,
  },
  helper: {
    ...typography.caption,
    color: colors.text.tertiary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.outline.light,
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
  alarm: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: WHEEL_ROW * WHEEL_VISIBLE,
    marginTop: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: ALARM_BG,
    overflow: 'hidden',
    gap: spacing.lg,
  },
  selectionLine: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    height: StyleSheet.hairlineWidth,
    backgroundColor: ALARM_LINE,
  },
  selectionLineTop: {
    top: WHEEL_ROW,
  },
  selectionLineBottom: {
    top: WHEEL_ROW * 2,
  },
  wheel: {
    width: 64,
    height: WHEEL_ROW * WHEEL_VISIBLE,
    backgroundColor: 'transparent',
  },
  wheelWide: {
    width: 84,
  },
  wheelContent: {
    paddingVertical: WHEEL_ROW,
  },
  wheelRow: {
    height: WHEEL_ROW,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: 30,
    color: ALARM_SELECTED,
    fontVariant: ['tabular-nums'],
  },
});
