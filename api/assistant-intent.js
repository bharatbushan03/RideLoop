const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const PERSONAL_PLACE = /^(?:my\s+)?(?:college|home|work|office|campus|university)$/i;
function timeClause() {
  return /\b(?:tomorrow(?:\s+morning|\s+afternoon|\s+evening)?|today|tonight|this\s+(?:morning|afternoon|evening)|within\s+the\s+next\s+hour|in\s+\d+\s+(?:minutes?|hours?)|around\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?|at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)|between\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s+and\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)|on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:this|next)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|flexible|any\s*time|whenever)\b/gi;
}

const INDEX_WORDS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };

export function validTimeZone(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 80) return null;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return value;
  } catch {
    return null;
  }
}

export function zoneOffsetMs(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour) % 24,
    Number(map.minute),
    Number(map.second),
  );
  return asUtc - date.getTime();
}

export function zonedLocalToUtc(year, month, day, hour, minute, timeZone) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
  let instant = utcGuess;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const next = utcGuess - zoneOffsetMs(new Date(instant), timeZone);
    if (next === instant) break;
    instant = next;
  }
  return new Date(instant);
}

export function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'long',
  }).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    weekday: String(map.weekday || '').toLowerCase(),
  };
}

function addCalendarDays(year, month, day, days) {
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function formatWhen(from, to, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${fmt.format(from)} – ${fmt.format(to)}`;
}

function clock(match, fallbackMeridiem) {
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = (match[3] || fallbackMeridiem || '').toLowerCase();
  if (hour > 23 || minute > 59) return null;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (hour > 23) return null;
  return { hour, minute };
}

function windowOnDate(date, startHour, startMinute, endHour, endMinute, timeZone, label, ambiguous) {
  const from = zonedLocalToUtc(date.year, date.month, date.day, startHour, startMinute, timeZone);
  let endDate = date;
  let endHourValue = endHour;
  let endMinuteValue = endMinute;
  if (endHour === 24) {
    endDate = addCalendarDays(date.year, date.month, date.day, 1);
    endHourValue = 0;
    endMinuteValue = 0;
  }
  let to = zonedLocalToUtc(endDate.year, endDate.month, endDate.day, endHourValue, endMinuteValue, timeZone);
  if (to.getTime() <= from.getTime()) {
    endDate = addCalendarDays(endDate.year, endDate.month, endDate.day, 1);
    to = zonedLocalToUtc(endDate.year, endDate.month, endDate.day, endHourValue, endMinuteValue, timeZone);
  }
  return { from, to, label, ambiguous: Boolean(ambiguous), expired: false, missing: false };
}

export function parseSchedule(message, { now = new Date(), timeZone = 'UTC' } = {}) {
  const text = message.toLowerCase();
  const local = zonedParts(now, timeZone);
  const today = { year: local.year, month: local.month, day: local.day };
  let date = null;
  let ambiguous = false;
  const weekday = WEEKDAYS.find((name) => new RegExp(`\\b${name}\\b`).test(text));
  if (/\btomorrow\b/.test(text)) date = addCalendarDays(today.year, today.month, today.day, 1);
  else if (/\b(today|tonight|this morning|this afternoon|this evening)\b/.test(text)) date = today;
  else if (weekday) {
    const target = WEEKDAYS.indexOf(weekday);
    const current = WEEKDAYS.indexOf(local.weekday);
    let delta = (target - current + 7) % 7;
    if (/\bnext\s+/.test(text) && delta === 0) delta = 7;
    else if (/\bnext\s+/.test(text)) delta += 7;
    date = addCalendarDays(today.year, today.month, today.day, delta);
    ambiguous = !/\b(this|next)\s+/.test(text);
  }

  const relativeMinutes = text.match(/\bin\s+(\d+)\s+(minutes?|hours?)\b/);
  if (!date && (/\bwithin\s+the\s+next\s+hour\b/.test(text) || relativeMinutes)) {
    const amount = /\bwithin\s+the\s+next\s+hour\b/.test(text)
      ? 60
      : Number(relativeMinutes[1]) * (relativeMinutes[2].startsWith('hour') ? 60 : 1);
    const target = new Date(now.getTime() + amount * 60_000);
    const from = new Date(Math.max(now.getTime(), target.getTime() - 15 * 60_000));
    const to = new Date(target.getTime() + (/\bwithin\s+the\s+next\s+hour\b/.test(text) ? 0 : 15 * 60_000));
    const start = /\bwithin\s+the\s+next\s+hour\b/.test(text) ? now : from;
    const end = /\bwithin\s+the\s+next\s+hour\b/.test(text) ? target : to;
    return {
      from: start,
      to: end,
      label: formatWhen(start, end, timeZone),
      ambiguous: false,
      expired: end.getTime() <= now.getTime(),
      missing: false,
    };
  }

  const between = text.match(
    /\bbetween\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+and\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/,
  );
  const around = text.match(/\b(?:around|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  const stated = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  let clockWindow = null;
  if (between) {
    const start = clock([null, between[1], between[2], between[3]], between[6]);
    const end = clock([null, between[4], between[5], between[6]], between[3]);
    if (start && end) clockWindow = { ...start, endHour: end.hour, endMinute: end.minute, kind: 'between' };
  } else if (around || stated) {
    const start = clock(around || stated, null);
    if (start) {
      const startTotal = start.hour * 60 + start.minute - 30;
      const endTotal = start.hour * 60 + start.minute + 30;
      clockWindow = {
        hour: Math.floor((((startTotal % 1440) + 1440) % 1440) / 60),
        minute: ((startTotal % 1440) + 1440) % 1440 % 60,
        endHour: Math.floor((endTotal % 1440) / 60),
        endMinute: endTotal % 60,
        kind: 'around',
      };
    }
  }

  if (!date && clockWindow) {
    return {
      from: null, to: null, label: null, ambiguous: false, expired: false, missing: true, reason: 'date', clock: clockWindow,
    };
  }
  if (!date) {
    return { from: null, to: null, label: null, ambiguous: false, expired: false, missing: true, reason: 'date' };
  }

  let built;
  if (clockWindow) {
    built = windowOnDate(date, clockWindow.hour, clockWindow.minute, clockWindow.endHour, clockWindow.endMinute, timeZone, '', ambiguous);
  } else if (/\bmorning\b/.test(text)) {
    built = windowOnDate(date, 5, 0, 12, 0, timeZone, 'morning', ambiguous);
  } else if (/\bafternoon\b/.test(text)) {
    built = windowOnDate(date, 12, 0, 17, 0, timeZone, 'afternoon', ambiguous);
  } else if (/\bevening\b|\btonight\b/.test(text)) {
    built = windowOnDate(date, 17, 0, 21, 0, timeZone, 'evening', ambiguous);
  } else if (/\b(flexible|any\s*time|whenever)\b/.test(text)) {
    built = windowOnDate(date, 0, 0, 24, 0, timeZone, 'any time that day', ambiguous);
  } else {
    return {
      from: null,
      to: null,
      label: null,
      ambiguous,
      expired: false,
      missing: true,
      reason: 'time',
      dateKnown: true,
      date,
    };
  }
  if (built.from.getTime() < now.getTime()) built.from = new Date(now.getTime());
  built.expired = built.to.getTime() <= now.getTime();
  built.missing = false;
  built.date = date;
  built.label = formatWhen(built.from, built.to, timeZone);
  return built;
}

function cleanPlace(value) {
  if (!value) return null;
  const place = value
    .replace(timeClause(), ' ')
    .replace(/\b(?:please|for me|a ride|ride|going|travelling|traveling|suitable|cheapest|available)\b/gi, ' ')
    .replace(/[?.!,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:the|a|an)\s+/i, '');
  if (!place || place.length > 120) return null;
  return place;
}

function extractPlaces(message) {
  const text = message.replace(timeClause(), ' ').replace(/\s+/g, ' ').trim();
  const pickupThenDestination = text.match(/\b(?:my\s+)?pickup(?:\s+location)?\s+is\s+(.+?)\s+and\s+(?:my\s+)?destination\s+is\s+(.+)$/i);
  if (pickupThenDestination) {
    return { pickupQuery: cleanPlace(pickupThenDestination[1]), destinationQuery: cleanPlace(pickupThenDestination[2]) };
  }
  const destinationThenPickup = text.match(/\b(?:my\s+)?destination\s+is\s+(.+?)\s+and\s+(?:my\s+)?pickup(?:\s+location)?\s+is\s+(.+)$/i);
  if (destinationThenPickup) {
    return { pickupQuery: cleanPlace(destinationThenPickup[2]), destinationQuery: cleanPlace(destinationThenPickup[1]) };
  }
  const explicitPickup = text.match(/\b(?:my\s+)?pickup(?:\s+location)?\s+is\s+(.+)$/i);
  const explicitDestination = text.match(/\b(?:my\s+)?destination\s+is\s+(.+)$/i);
  if (explicitPickup || explicitDestination) {
    return {
      pickupQuery: explicitPickup ? cleanPlace(explicitPickup[1]) : null,
      destinationQuery: explicitDestination ? cleanPlace(explicitDestination[1]) : null,
    };
  }
  const fromTo = text.match(/\bfrom\s+(.+?)\s+to\s+(.+)$/i);
  if (fromTo) {
    return { pickupQuery: cleanPlace(fromTo[1]), destinationQuery: cleanPlace(fromTo[2]) };
  }
  const towards = text.match(/\b(?:to|towards|toward)\s+(.+)$/i);
  if (towards) return { pickupQuery: null, destinationQuery: cleanPlace(towards[1]) };
  return { pickupQuery: null, destinationQuery: null };
}

export function rideIndexFromMessage(message) {
  const text = message.toLowerCase();
  if (/\b(?:on|of)\s+(?:the\s+)?\d+(?:st|nd|rd|th)\b/.test(text) && !/\b(?:ride|option|number)\s+\d+\b/.test(text)) {
    const word = text.match(/\b(first|second|third|fourth|fifth)\b/);
    return word ? INDEX_WORDS[word[1]] : null;
  }
  const numbered = text.match(/\b(?:ride|option|number)\s+(\d+)\b/) || text.match(/\b(\d+)(?:st|nd|rd|th)\s+(?:ride|option|one)\b/);
  if (numbered) {
    const index = Number(numbered[1]);
    return index >= 1 && index <= 20 ? index : null;
  }
  const word = text.match(/\b(first|second|third|fourth|fifth)\b/);
  return word ? INDEX_WORDS[word[1]] : null;
}

export function isExplicitConfirmation(message) {
  const text = message.trim().toLowerCase().replace(/[.!]+$/g, '');
  if (!text || text.length > 80) return false;
  if (/\b(don't|do not|not now|never|nope|nah|cancel|stop)\b/.test(text)) return false;
  if (rideIndexFromMessage(text)) return false;
  return /^(yes|yeah|yep|yup|confirm|confirmed|ok|okay|sure|go ahead|book it|send( the| my)?( ride)? request)( please)?$/.test(text);
}

export function isExplicitDecline(message) {
  const text = message.trim().toLowerCase();
  if (/\bcancel\b.*\b(request|booking|seat)\b/.test(text)) return false;
  return /^(no|nope|nah|don't|do not|not now|never mind|stop)(\b|[,]|$).*/.test(text);
}

export function isProceduralQuestion(message) {
  const text = message.trim();
  if (/\b(booking status|request status|my requests|my bookings|find me|book the|book ride|need a ride|get me a ride|is anyone)\b/i.test(text)) return false;
  if (/\b(what|which|any)\b.{0,40}\brides?\b/i.test(text)) return false;
  return /^(how|what|why|where|when|who|can i|could i|explain|tell me|what are|what should)\b/i.test(text);
}

export function isRideAction(message) {
  if (isProceduralQuestion(message)) return false;
  return /\b(find|book|need|looking for|search|get me|is anyone|anyone travelling|anyone traveling|ride to|ride from|rides to|going to|towards|toward|cheapest|cancel|request status|booking status|my requests|show other|use my current location|pickup is|destination is)\b/i.test(
    message,
  );
}

export function shouldUseRideAgent(message, session) {
  if (isProceduralQuestion(message)) return false;
  if (session?.pending && (isExplicitConfirmation(message) || isExplicitDecline(message))) return true;
  if (session?.results?.length && (rideIndexFromMessage(message) || /\b(details|show other|more rides)\b/i.test(message))) {
    return true;
  }
  return isRideAction(message);
}

function seatCount(message) {
  const match = message.match(/\b(\d+)\s*(?:seats?|passengers?|people|persons)\b/i)
    || message.match(/\bfor\s+(\d+)\b(?!\s*(?::\d{2}\s*)?(?:am|pm|hours?|minutes?)\b)/i);
  if (!match) return { seats: 1, specified: false };
  const seats = Number(match[1]);
  if (!Number.isInteger(seats) || seats < 1 || seats > 8) return { seats: 1, specified: false };
  return { seats, specified: true };
}

export function parseRideIntent(message, { now = new Date(), timeZone = 'UTC' } = {}) {
  const text = String(message || '');
  const places = extractPlaces(text);
  const schedule = parseSchedule(text, { now, timeZone });
  const seats = seatCount(text);
  const index = rideIndexFromMessage(text);
  let action = 'search';
  if (isExplicitDecline(text)) action = 'decline';
  else if (isExplicitConfirmation(text)) action = 'confirm';
  else if (/\bcancel\b.*\b(request|booking|seat)\b/i.test(text)) action = 'cancel';
  else if (/\b(booking status|request status|my requests|my bookings|status of my)\b/i.test(text)) action = 'status';
  else if (index && /\b(detail|details|view)\b/i.test(text)) action = 'details';
  else if (index && /\b(book|request|take|choose|select)\b/i.test(text)) action = 'select';
  else if (index) action = 'select';

  const destinationUnresolved = Boolean(places.destinationQuery && PERSONAL_PLACE.test(places.destinationQuery));
  const pickupUnresolved = Boolean(places.pickupQuery && PERSONAL_PLACE.test(places.pickupQuery));
  const intent = {
    action,
    pickupQuery: pickupUnresolved ? null : places.pickupQuery,
    destinationQuery: destinationUnresolved ? null : places.destinationQuery,
    unresolvedPlace: destinationUnresolved ? places.destinationQuery : pickupUnresolved ? places.pickupQuery : null,
    schedule,
    seats: seats.seats,
    seatsSpecified: seats.specified,
    rideIndex: index,
    preferences: {
      cheapest: /\bcheapest\b/i.test(text),
      freeOnly: /\bfree\b/i.test(text) && !/\bfeel\s+free\b/i.test(text),
      verifiedOnly: /\bverified\b/i.test(text),
    },
    genderPreference: /\b(female|male|women only|girls only|boys only)\b/i.test(text),
    useCurrentLocation: /\b(current location|my location|use my location|this location)\b/i.test(text),
  };
  return intent;
}

export function mergeSlots(previous, intent, { now = new Date(), timeZone = 'UTC' } = {}) {
  const prior = previous || {};
  let schedule = null;
  if (intent.schedule && !intent.schedule.missing) schedule = intent.schedule;
  else if (intent.schedule?.clock && prior.schedule?.date) {
    const date = prior.schedule.date;
    const clockWindow = intent.schedule.clock;
    schedule = windowOnDate(
      date,
      clockWindow.hour,
      clockWindow.minute,
      clockWindow.endHour,
      clockWindow.endMinute,
      timeZone,
      '',
      prior.schedule.ambiguous,
    );
    if (schedule.from.getTime() < now.getTime()) schedule.from = new Date(now.getTime());
    schedule.expired = schedule.to.getTime() <= now.getTime();
    schedule.missing = false;
    schedule.date = date;
    schedule.label = formatWhen(schedule.from, schedule.to, timeZone);
  } else if (intent.schedule?.dateKnown) schedule = intent.schedule;
  else schedule = prior.schedule || null;
  return {
    pickupQuery: intent.pickupQuery || prior.pickupQuery || null,
    destinationQuery: intent.destinationQuery || prior.destinationQuery || null,
    unresolvedPlace: intent.unresolvedPlace || null,
    schedule,
    seats: intent.seatsSpecified ? intent.seats : prior.seats || intent.seats || 1,
    seatsSpecified: intent.seatsSpecified || prior.seatsSpecified || false,
    preferences: {
      cheapest: intent.preferences.cheapest || prior.preferences?.cheapest || false,
      freeOnly: intent.preferences.freeOnly || prior.preferences?.freeOnly || false,
      verifiedOnly: intent.preferences.verifiedOnly || prior.preferences?.verifiedOnly || false,
    },
    genderPreference: intent.genderPreference || prior.genderPreference || false,
  };
}
