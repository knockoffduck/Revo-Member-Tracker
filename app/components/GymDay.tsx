"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const GymDay = createContext<{
  selectedDate: string;
  selectDate: (date: string) => void;
} | null>(null);

export function GymDayProvider({ today, children }: { today: string; children: ReactNode }) {
  const [selectedDate, selectDate] = useState(today);
  return <GymDay.Provider value={{ selectedDate, selectDate }}>{children}</GymDay.Provider>;
}

export function useGymDay() {
  const day = useContext(GymDay);
  if (!day) throw new Error("GymDayProvider is missing");
  return day;
}
