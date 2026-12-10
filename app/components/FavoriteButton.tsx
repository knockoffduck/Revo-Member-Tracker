"use client";

import { Heart } from "lucide-react";
import { useFavorites } from "@/app/gyms/useFavorites";

/**
 * Favourite toggle for the gym detail page. Shares the list page hook so
 * anonymous saves go to localStorage and signed-in saves sync, exactly
 * like the hearts on gym cards.
 */
export default function FavoriteButton({
  gymName,
  initialFavorites,
  isAuthenticated,
}: {
  gymName: string;
  initialFavorites: string[];
  isAuthenticated: boolean;
}) {
  const { isFavorite, toggleFavorite } = useFavorites({
    initialFavorites,
    isAuthenticated,
  });
  const favorite = isFavorite(gymName);

  return (
    <button
      type="button"
      onClick={() => void toggleFavorite(gymName)}
      aria-label={favorite ? `Remove ${gymName} from favourites` : `Add ${gymName} to favourites`}
      aria-pressed={favorite}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        favorite
          ? "text-red-500 hover:bg-red-500/10"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      <Heart className={`h-5 w-5 ${favorite ? "fill-current" : ""}`} aria-hidden="true" />
    </button>
  );
}
