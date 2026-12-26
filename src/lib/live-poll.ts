import type { Gym } from "../app/gyms/_types";
import type { DataFreshness } from "./fetchData";

export type CompactDirectoryPoll = {
  changed: boolean;
  now: number;
  freshness: DataFreshness;
  timestamp?: string;
  data?: [gymId: string, count: number, percentage: number | null][];
};

export function applyDirectoryPoll(
  gyms: Gym[],
  poll: CompactDirectoryPoll,
): Gym[] {
  if (!poll.changed || !poll.data) return gyms;
  const updates = new Map(
    poll.data.map(([gymId, count, percentage]) => [
      gymId,
      { count, percentage },
    ]),
  );
  return gyms.map((gym) => {
    const update = updates.get(gym.gymId);
    return update
      ? {
          ...gym,
          ...update,
          created: poll.timestamp ?? gym.created,
        }
      : gym;
  });
}
