import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
    generateEventCode,
    validateEventName,
    validateEventCode,
    validateEventVenue,
    validateEventCategory,
    validateEventDateTime,
    validateTicketPrice,
    validateAvailableSeats,
    validateBookingQuantity,
} from '../../src/modules/events/event.validation.js';

test('test should accept a non-empty event name', () => {
    assert.equal(validateEventName('Tech Conference'), true);
});

test('test should reject an empty event name', () => {
    assert.equal(validateEventName(''), false);
});

test('test should reject an event name with only whitespace', () => {
    assert.equal(validateEventName('   '), false);
});

test('should accept a valid event code', () => {
    assert.equal(validateEventCode('EVT-7K4M9Q2PXA'), true);
});

test('should reject an event code with incorrect prefix', () => {
    assert.equal(validateEventCode('ABC-7K4M9Q2PXA'), false);
});

test('should reject an event code with incorrect length', () => {
    assert.equal(validateEventCode('EVT-7K4M9Q'), false);
});

test('should reject lowercase event code', () => {
    assert.equal(validateEventCode('EVT-7k4m9q2pxa'), false);
});

test('should reject ambiguous characters (I, O, 0, 1) in a correctly sized code', () => {
    // Every candidate has the correct prefix and a 10-character suffix, so the
    // ONLY reason to reject it is the ambiguous character.
    for (const ambiguous of ['I', 'O', '0', '1']) {
        for (const position of [0, 4, 9]) {
            const suffix = 'A2345'.repeat(2).split('');
            suffix[position] = ambiguous;
            const code = `EVT-${suffix.join('')}`;
            assert.equal(code.length, 14);
            assert.equal(
                validateEventCode(code),
                false,
                `${code} should be rejected`
            );
        }
    }
});

test('should accept every character of the allowed alphabet', () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (const character of alphabet) {
        assert.equal(validateEventCode(`EVT-${character.repeat(10)}`), true);
    }
});

const EVENT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

test('generateEventCode creates codes with the exact EVT prefix and length', () => {
    for (let i = 0; i < 200; i += 1) {
        const code = generateEventCode();
        assert.equal(typeof code, 'string');
        assert.equal(code.length, 14);
        assert.equal(code.startsWith('EVT-'), true);
        assert.equal(validateEventCode(code), true);
    }
});

test('generateEventCode only uses the allowed alphabet and never ambiguous characters', () => {
    for (let i = 0; i < 500; i += 1) {
        const suffix = generateEventCode().slice(4);
        for (const character of suffix) {
            assert.equal(
                EVENT_CODE_ALPHABET.includes(character),
                true,
                `unexpected character ${character}`
            );
            assert.equal('IO01'.includes(character), false);
        }
    }
});

test('generateEventCode creates unique codes', () => {
    const generated = new Set();
    for (let i = 0; i < 2000; i += 1) {
        generated.add(generateEventCode());
    }
    assert.equal(generated.size, 2000);
});

test('generateEventCode does not rely on Math.random', () => {
    const originalRandom = Math.random;
    Math.random = () => {
        throw new Error('Math.random must not be used for event codes');
    };
    try {
        assert.equal(validateEventCode(generateEventCode()), true);
    } finally {
        Math.random = originalRandom;
    }
});

//Event Venue Validation
test('should accept a valid event venue', () => {
    assert.equal(validateEventVenue('Convention Center'), true);
});

test('should reject an empty event venue', () => {
    assert.equal(validateEventVenue(' '), false);
});

test('should reject a numeric event venue', () => {
    assert.equal(validateEventVenue(42), false);
});

test('should reject a null event venue', () => {
    assert.equal(validateEventVenue(null), false);
});

//Event Category Validation
test('should accept a valid event category', () => {
    assert.equal(validateEventCategory('Technology'), true);
});

test('should reject an empty event category', () => {
    assert.equal(validateEventCategory(''), false);
});

test('should reject a numeric event category', () => {
    assert.equal(validateEventCategory(42), false);
});

test('should reject a null event category', () => {
    assert.equal(validateEventCategory(null), false);
});

//Event Date and Time Validation
test('should accept a future event date and time', () => {
    const futureDate = new Date(Date.now() + 86400000).toISOString();
    assert.equal(validateEventDateTime(futureDate), true);
});

test('should reject an invalid event date and time', () => {
    assert.equal(validateEventDateTime('not-a-date'), false);
});

test('should reject a past event date and time', () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString();
    assert.equal(validateEventDateTime(pastDate), false);
});

test('should reject February 30', () => {
    const nextYear = new Date().getUTCFullYear() + 1;
    assert.equal(
        validateEventDateTime(`${nextYear}-02-30T12:00:00Z`),
        false
    );
});

test('should reject a future date-time without timezone information', () => {
    const futureDateWithoutTimezone = new Date(Date.now() + 86400000)
        .toISOString()
        .slice(0, -1);
    assert.equal(validateEventDateTime(futureDateWithoutTimezone), false);
});

test('should reject a non-string date-time', () => {
    assert.equal(validateEventDateTime(123456789), false);
});

test('should accept a future ISO date-time with Z timezone', () => {
    const futureDate = new Date(Date.now() + 86400000).toISOString();
    assert.equal(validateEventDateTime(futureDate), true);
});

const futureDateTimeWithOffset = (offsetMinutes) => {
    const futureTimestamp = Date.now() + 86400000;
    const localDateTime = new Date(
        futureTimestamp + offsetMinutes * 60000
    ).toISOString().slice(0, -1);
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absoluteOffset = Math.abs(offsetMinutes);
    const hours = String(Math.floor(absoluteOffset / 60)).padStart(2, '0');
    const minutes = String(absoluteOffset % 60).padStart(2, '0');

    return `${localDateTime}${sign}${hours}:${minutes}`;
};

test('should accept a future ISO date-time with +05:30 timezone', () => {
    assert.equal(validateEventDateTime(futureDateTimeWithOffset(330)), true);
});

test('should reject an invalid +15:00 timezone offset', () => {
    assert.equal(validateEventDateTime(futureDateTimeWithOffset(900)), false);
});

//Ticket Price Validation (paise)
test('should accept a valid ticket price', () => {
    assert.equal(validateTicketPrice(50000), true);
});

test('should accept a zero ticket price for free events', () => {
    assert.equal(validateTicketPrice(0), true);
});

test('should reject a negative ticket price', () => {
    assert.equal(validateTicketPrice(-100), false);
});

test('should reject a non-integer ticket price', () => {
    assert.equal(validateTicketPrice(100.5), false);
});

test('should reject NaN as a ticket price', () => {
    assert.equal(validateTicketPrice(NaN), false);
});

test('should reject Infinity as a ticket price', () => {
    assert.equal(validateTicketPrice(Infinity), false);
});

test('should reject a numeric string as a ticket price', () => {
    assert.equal(validateTicketPrice('50000'), false);
});

//Available Seats Validation
test('should accept a valid number of available seats', () => {
    assert.equal(validateAvailableSeats(100), true);
});

test('should reject a zero available seats when creating an event', () => {
    assert.equal(validateAvailableSeats(0), false);
});

test('should reject a negative seat count', () => {
    assert.equal(validateAvailableSeats(-5), false);
});

test('should reject a non-integer seat count', () => {
    assert.equal(validateAvailableSeats(10.5), false);
});

test('should reject NaN as an available seat count', () => {
    assert.equal(validateAvailableSeats(NaN), false);
});

test('should reject Infinity as an available seat count', () => {
    assert.equal(validateAvailableSeats(Infinity), false);
});

test('should reject a numeric string as an available seat count', () => {
    assert.equal(validateAvailableSeats('100'), false);
});

//Booking Quantity Validation
test('should accept positive integer booking quantities', () => {
    assert.equal(validateBookingQuantity(1), true);
    assert.equal(validateBookingQuantity(2), true);
    assert.equal(validateBookingQuantity(10), true);
});

test('should accept the maximum safe integer booking quantity', () => {
    assert.equal(validateBookingQuantity(Number.MAX_SAFE_INTEGER), true);
});

test('should reject zero booking quantity', () => {
    assert.equal(validateBookingQuantity(0), false);
});

test('should reject negative booking quantities', () => {
    assert.equal(validateBookingQuantity(-1), false);
});

test('should reject decimal booking quantities', () => {
    assert.equal(validateBookingQuantity(1.5), false);
});

test('should reject numeric string booking quantities', () => {
    assert.equal(validateBookingQuantity('2'), false);
});

test('should reject null booking quantity', () => {
    assert.equal(validateBookingQuantity(null), false);
});

test('should reject undefined booking quantity', () => {
    assert.equal(validateBookingQuantity(undefined), false);
});

test('should reject NaN booking quantity', () => {
    assert.equal(validateBookingQuantity(NaN), false);
});

test('should reject Infinity booking quantity', () => {
    assert.equal(validateBookingQuantity(Infinity), false);
});

test('should reject unsafe integer booking quantities', () => {
    assert.equal(validateBookingQuantity(Number.MAX_SAFE_INTEGER + 1), false);
});
