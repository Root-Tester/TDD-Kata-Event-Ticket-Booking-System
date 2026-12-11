export function validateEventName(name) {
    return typeof name === 'string' && name.trim().length > 0;
}

export function validateEventCode(code) {
    if (typeof code !== 'string') {
        return false;
    }

    return /^EVT-[A-HJ-NP-Z2-9]{10}$/.test(code);
}