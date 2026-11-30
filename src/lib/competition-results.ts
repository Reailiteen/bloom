import type { Competition, CompetitionResult } from './competitions';

function ordinal(value: number) {
  const tens = value % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : value % 10 === 1 ? 'st' : value % 10 === 2 ? 'nd' : value % 10 === 3 ? 'rd' : 'th';
  return `${value}${suffix} place`;
}

export function competitionResultPresentation(
  result: CompetitionResult,
  metric: Competition['metric'],
  ended: boolean,
  locale?: string,
) {
  const unit = metric === 'minutes' ? 'active minutes' : 'completed workouts';
  const score = result.score.toLocaleString(locale, { maximumFractionDigits: metric === 'minutes' ? 1 : 0 });
  const rank = Number.isInteger(result.placement) && result.placement > 0 ? ordinal(result.placement) : 'Unranked';
  const outcome = result.winner ? 'Winner' : ended ? 'Final standing' : 'Current standing';
  const subject = `${result.display_name}${result.is_self ? ' (you)' : ''}`;
  const summary = result.placement > 0
    ? `${subject} ${ended ? `finished in ${rank}` : `is currently in ${rank}`} with ${score} ${unit}.`
    : `${subject} has ${score} ${unit}; no rank is available.`;
  return { rank, outcome, score: `${score} ${unit}`, summary };
}
