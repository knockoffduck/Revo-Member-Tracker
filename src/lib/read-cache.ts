// Bound both user-selected history dates and pending cache entries.
export function readCache<T>(limit: number) {
    const entries = new Map<string, { expires: number; value: Promise<T>; resolved?: T }>();
    const read = (key: string, ttl: number, load: () => Promise<T>) => {
        const hit = entries.get(key);
        if (hit && hit.expires > Date.now()) return hit.value;
        entries.delete(key);
        if (entries.size >= limit) entries.delete(entries.keys().next().value!);
        const value = load();
        entries.set(key, { expires: Date.now() + ttl, value });
        value.then(result => {
            const entry = entries.get(key);
            if (entry?.value === value) entry.resolved = result;
        }, () => {
            if (entries.get(key)?.value === value) entries.delete(key);
        });
        return value;
    };
    read.peek = (key: string) => {
        const entry = entries.get(key);
        return entry && entry.expires > Date.now() ? entry.resolved : undefined;
    };
    read.clear = () => entries.clear();
    return read;
}
