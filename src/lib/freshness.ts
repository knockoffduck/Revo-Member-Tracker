export function readingAge(timestamp: string, thresholdMinutes: number, now = Date.now()) {
    const updated = Date.parse(timestamp.replace(" ", "T"));
    if (!Number.isFinite(updated)) return null;
    const ageMinutes = Math.max(0, Math.floor((now - updated) / 60000));
    return { ageMinutes, stale: ageMinutes >= thresholdMinutes };
}
