import { useState, useEffect, useCallback } from 'react';
import { toast } from "@/hooks/use-toast";
import { setGymPreferences } from "@/app/account/gympreferences/actions";

interface UseFavoritesProps {
    initialFavorites: string[];
    isAuthenticated: boolean;
}

export function useFavorites({ initialFavorites, isAuthenticated }: UseFavoritesProps) {
    const [favorites, setFavorites] = useState<string[]>(initialFavorites);

    // Initialize from LocalStorage if not authenticated
    useEffect(() => {
        if (!isAuthenticated) {
            try {
                const stored = localStorage.getItem('gymFavorites');
                if (!stored) return;
                const saved: unknown = JSON.parse(stored);
                if (Array.isArray(saved) && saved.every(name => typeof name === "string")) {
                    // eslint-disable-next-line react-hooks/set-state-in-effect -- Hydrate anonymous favourites from browser storage after SSR.
                    setFavorites(saved);
                }
            } catch {
                // Storage may be blocked or contain invalid data.
            }
        }
    }, [isAuthenticated]);

    const isFavorite = (gymName: string) => favorites.includes(gymName);

    const toggleFavorite = useCallback(async (gymName: string) => {
        let newFavorites: string[];
        const isAdding = !favorites.includes(gymName);

        if (isAdding) {
            newFavorites = [...favorites, gymName];
        } else {
            newFavorites = favorites.filter(f => f !== gymName);
        }

        // Optimistic update
        setFavorites(newFavorites);

        if (isAuthenticated) {
            try {
                const formData = new FormData();
                formData.append('gyms', JSON.stringify(newFavorites));
                await setGymPreferences(formData);
                toast({
                    title: isAdding ? "Added to favorites" : "Removed from favorites",
                    description: `Updated preferences for ${gymName}`,
                });
            } catch (error) {
                console.error("Failed to update preferences on server", error);
                setFavorites(favorites); // Revert on error
                toast({
                    title: "Error",
                    description: "Failed to update favorites. Please try again.",
                    variant: "destructive"
                });
            }
        } else {
            // Local Storage
            try {
                localStorage.setItem('gymFavorites', JSON.stringify(newFavorites));
            } catch {
                setFavorites(favorites);
                toast({ title: "Could not save favourites in this browser", variant: "destructive" });
                return;
            }
            toast({
                title: isAdding ? "Added to favorites" : "Removed from favorites",
                description: "Saved to your browser",
            });
        }
    }, [favorites, isAuthenticated]);

    return { favorites, isFavorite, toggleFavorite };
}
