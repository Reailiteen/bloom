export const duration = 55;
export const shots = [
  { id: 'opener', start: 0 },
  { id: 'introduction', start: 5 },
  { id: 'screenTime', start: 10 },
  { id: 'exercise', start: 17, index: 0, headline: 'Exercise.', copy: 'Make movement part of your day.', tint: '#e6f5ef' },
  { id: 'study', start: 21, index: 1, headline: 'Study.', copy: 'Give learning your full attention.', tint: '#e7f1ff' },
  { id: 'read', start: 25, index: 2, headline: 'Read.', copy: 'Make space for a few more pages.', tint: '#f0ebff' },
  { id: 'tasks', start: 29, index: 3, headline: 'Achieve.', copy: 'Get the things that matter done.', tint: '#fbeaf1' },
  { id: 'crossDevice', start: 33 },
  { id: 'website', start: 43 },
  { id: 'closing', start: 50 },
];

// The render and sound generator read the same cut and interaction times.
export const effects = [
  { time: .08, type: 'tick', pan: -.53 }, { time: .20, type: 'tick', pan: -.19 },
  { time: .32, type: 'tick', pan: .47 }, { time: .48, type: 'tick', pan: -.23 },
  { time: .60, type: 'tick', pan: .19 }, { time: .72, type: 'tick', pan: .58 },
  { time: .88, type: 'tick', pan: -.42 }, { time: 1.00, type: 'tick', pan: -.12 },
  { time: 1.12, type: 'tick', pan: .33 }, { time: 1.53, type: 'air', pan: 0 },
  { time: 2.045, type: 'paper', pan: 0 }, { time: 4.68, type: 'air', pan: 0 },
  { time: 5.23, type: 'petal', pan: -.55 }, { time: 5.34, type: 'petal', pan: .49 },
  { time: 5.45, type: 'petal', pan: -.21 }, { time: 5.56, type: 'petal', pan: .35 },
  { time: 6.27, type: 'bloom', pan: 0 }, { time: 10.16, type: 'paper', pan: -.23 },
  { time: 10.58, type: 'paper', pan: .50 }, { time: 13.00, type: 'airyTick', pan: .44 },
  { time: 17.03, type: 'flip', pan: -.18 }, { id: 'exercise', time: 18.54, type: 'click', pan: .32 },
  { time: 21.03, type: 'flip', pan: -.10 }, { id: 'study', time: 22.54, type: 'click', pan: .32 },
  { time: 25.03, type: 'flip', pan: -.20 }, { id: 'read', time: 26.54, type: 'click', pan: .32 },
  { time: 29.03, type: 'flip', pan: -.10 }, { id: 'tasks', time: 30.54, type: 'click', pan: .32 },
  { time: 33.41, type: 'paper', pan: -.28 }, { time: 34.12, type: 'paper', pan: .44 },
  { time: 36.17, type: 'bloom', pan: 0 }, { time: 43.07, type: 'flip', pan: .05 },
  { time: 44.38, type: 'scroll', pan: 0 }, { time: 49.61, type: 'air', pan: 0 },
  { time: 50.34, type: 'bloom', pan: 0 }, { time: 51.51, type: 'airyTick', pan: 0 },
];

export const studioEffects = [
  ...effects,
  { time: 1.445, type: 'impact', pan: 0 },
  { time: 22.72, type: 'petal', pan: .33 },
].sort((left, right) => left.time - right.time);
