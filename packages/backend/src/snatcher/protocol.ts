import { type InferOutput, object, picklist } from "valibot";

export const statusPath = "/internal/v1/snatcher/status";
export const SnatcherStatusResponse = object({ service: picklist(["snatcher"]) });
export type SnatcherStatusResponse = InferOutput<typeof SnatcherStatusResponse>;