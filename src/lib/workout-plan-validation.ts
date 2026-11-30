export function hasValidScheduledDays(days: readonly number[]) {
  return days.length >= 1 && days.length <= 7
    && days.every((day) => Number.isInteger(day) && day >= 1 && day <= 7)
    && new Set(days).size === days.length;
}
