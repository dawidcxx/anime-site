import { type InferOutput, object, picklist } from "valibot";

// Connectivity to the snatcher service, independent of any individual transfer.
export const SnatcherStatus = object({
  state: picklist(["disabled", "unavailable", "connected"]),
});
export type SnatcherStatus = InferOutput<typeof SnatcherStatus>;
