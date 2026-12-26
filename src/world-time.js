// v0.4-A: a deterministic integer-minute world clock. No wall-clock or RNG reads.
const MINUTES_PER_DAY = 24 * 60;
const START_OF_DAY_MINUTE = 8 * 60;

function assertWorldMinute(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('世界時間必須是非負安全整數分鐘');
  return value;
}

function minuteAt(day, hour = 0, minute = 0) {
  if (!Number.isSafeInteger(day) || day < 1 || !Number.isInteger(hour) || hour < 0 || hour >= 24 || !Number.isInteger(minute) || minute < 0 || minute >= 60) {
    throw new RangeError('無效的世界日期或時刻');
  }
  const value = (day - 1) * MINUTES_PER_DAY + hour * 60 + minute;
  return assertWorldMinute(value);
}

function worldDayAt(value) {
  return Math.floor(assertWorldMinute(value) / MINUTES_PER_DAY) + 1;
}

function worldHourAt(value) {
  return Math.floor((assertWorldMinute(value) % MINUTES_PER_DAY) / 60);
}

function worldMinuteOfHourAt(value) {
  return assertWorldMinute(value) % 60;
}

function worldTimeLabel(value, id = 'time.label') {
  const clock = `${String(worldHourAt(value)).padStart(2, '0')}:${String(worldMinuteOfHourAt(value)).padStart(2, '0')}`;
  return textOf(id, { day: worldDayAt(value), clock });
}

function nextWorldMidnight(value) {
  const boundary = worldDayAt(value) * MINUTES_PER_DAY;
  return assertWorldMinute(boundary);
}

// Split elapsed time at midnight; a day-transition callback runs exactly once
// per crossed boundary. Caller owns side effects and checkpoint persistence.
function advanceMinuteClock(start, duration, onSegment, onDayBoundary) {
  assertWorldMinute(start);
  if (!Number.isSafeInteger(duration) || duration < 0 || !Number.isSafeInteger(start + duration)) {
    throw new RangeError('無效的時間推進長度');
  }
  if (typeof onSegment !== 'function' || typeof onDayBoundary !== 'function') throw new TypeError('缺少時間結算回呼');
  let current = start;
  const end = start + duration;
  while (current < end) {
    const next = Math.min(end, nextWorldMidnight(current));
    onSegment(current, next);
    current = next;
    if (current % MINUTES_PER_DAY === 0 && onDayBoundary(current) === false) break;
  }
  return current;
}

// The saved day is a read-only projection for existing date-based rules.
// Hydration changes only the property descriptor; it does not advance time.
function attachWorldClock(world) {
  assertWorldMinute(world.worldMinute);
  Object.defineProperty(world, 'day', { enumerable: true, configurable: true,
    get() { return worldDayAt(this.worldMinute); } });
  return world;
}
function validWorldClock(world) {
  return Number.isSafeInteger(world.worldMinute) && world.worldMinute >= 0 && world.day === worldDayAt(world.worldMinute);
}
