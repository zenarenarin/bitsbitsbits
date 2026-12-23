// Scoring: good planning is worth more than survival.
const POINTS = { delivery: 100, late: 50, onTime: 50, efficient: 30, perfect: 100, near: 20 };
const STREAK = [1, 1.25, 1.5, 2, 2.5];
const multiplier = streak => STREAK[clamp(streak, 0, STREAK.length - 1)];
// Full marks up to 4% longer than the best open route, nothing from 45% longer.
const efficiency = (length, reference) => Math.round(POINTS.efficient * clamp(1 - (length / reference - 1.04) / 0.41, 0, 1));
function deliveryPoints(t, due, length, reference) {
  const onTime = t <= due + 1e-6;
  return { onTime, points: (onTime ? POINTS.delivery + POINTS.onTime : POINTS.late) + efficiency(length, reference) };
}
