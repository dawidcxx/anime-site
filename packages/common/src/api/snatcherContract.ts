import { SnatcherStatus } from "../domain/snatcher/SnatcherStatus";

export const snatcherContract = {
  status: {
    method: "GET",
    path: "/snatcher/status",
    response: SnatcherStatus,
  },
} as const;
