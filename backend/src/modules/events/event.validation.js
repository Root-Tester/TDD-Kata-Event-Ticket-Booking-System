import { randomInt } from 'node:crypto';

const EVENT_CODE_PREFIX = 'EVT-';
const EVENT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EVENT_CODE_SUFFIX_LENGTH = 10;

export function generateEventCode() {
    let suffix = '';

    for (let i = 0; i < EVENT_CODE_SUFFIX_LENGTH; i += 1) {
        suffix += EVENT_CODE_ALPHABET[randomInt(EVENT_CODE_ALPHABET.length)];
    }

    return `${EVENT_CODE_PREFIX}${suffix}`;
}

export function validateEventName(name) {
    return typeof name === 'string' && name.trim().length > 0;
}

export function validateEventCode(code) {
    if (typeof code !== 'string') {
        return false;
    }

    return /^EVT-[A-HJ-NP-Z2-9]{10}$/.test(code);
}

export function validateEventVenue(venue) {
    return typeof venue === 'string' && venue.trim().length > 0;
}

export function validateEventCategory(category) {
    return typeof category === 'string' && category.trim().length > 0;
}

export function validateEventDateTime(dateTime) {
    if (typeof dateTime !== 'string') {
        return false;
    }

    const match = dateTime.match(
        /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-](\d{2}):(\d{2}))$/
    );

    if (!match) {
        return false;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6] ?? 0);
    const daysInMonth = [
        31,
        year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ];

    if (
        month < 1 ||
        month > 12 ||
        day < 1 ||
        day > daysInMonth[month - 1] ||
        hour > 23 ||
        minute > 59 ||
        second > 59
    ) {
        return false;
    }

    if (match[8] !== undefined) {
        const offsetHours = Number(match[8]);
        const offsetMinutes = Number(match[9]);

        if (
            offsetHours > 14 ||
            offsetMinutes > 59 ||
            (offsetHours === 14 && offsetMinutes > 0)
        ) {
            return false;
        }
    }

    const timestamp = Date.parse(dateTime);
    return Number.isFinite(timestamp) && timestamp > Date.now();
}

export function validateTicketPrice(price) {
    return Number.isSafeInteger(price) && price >= 0;
}

export function validateAvailableSeats(seats) {
    return Number.isSafeInteger(seats) && seats > 0;
}

export function validateBookingQuantity(quantity) {
    return typeof quantity === 'number' &&
        Number.isSafeInteger(quantity) &&
        quantity >= 1;
}