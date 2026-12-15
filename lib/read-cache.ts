// Bound both user-selected history dates and pending cache entries.
export function readCache<T>(limit: number) {
    const entries = new Map<string, { expires: number; value: Promise<T> }>();
    return (key: string, ttl: number, load: () => Promise<T>) => {
        const hit = entries.get(key);
        if (hit && hit.expires > Date.now()) return hit.value;
        entries.delete(key);
        if (entries.size >= limit) entries.delete(entries.keys().next().value!);
        const value = load();
        entries.set(key, { expires: Date.now() + ttl, value });
        value.catch(() => {
            if (entries.get(key)?.value === value) entries.delete(key);
        });
        return value;
    };
}
