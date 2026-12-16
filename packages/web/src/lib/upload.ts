import {
  CompleteUploadResponse,
  type MediaKind,
  StartUploadResponse,
} from "@anime-site/common";
import * as v from "valibot";

export type UploadProgress = (
  uploadedBytes: number,
  totalBytes: number,
) => void;

export async function uploadFile(
  file: File,
  kind: MediaKind,
  onProgress?: UploadProgress,
): Promise<CompleteUploadResponse> {
  const contentType = inferContentType(file, kind);
  const startResponse = await fetch("/api/uploads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      kind,
      filename: file.name,
      contentType,
      sizeBytes: file.size,
    }),
  });
  if (!startResponse.ok) {
    throw await toResponseError(startResponse);
  }
  const { uploadId, chunkSize } = v.parse(
    StartUploadResponse,
    await startResponse.json(),
  );

  let offset = 0;
  let index = 0;
  try {
    while (offset < file.size) {
      const chunk = file.slice(offset, Math.min(offset + chunkSize, file.size));
      const chunkResponse = await fetch(
        `/api/uploads/${uploadId}/chunks/${index}`,
        {
          method: "PUT",
          headers: { "content-type": "application/octet-stream" },
          body: chunk,
        },
      );
      if (!chunkResponse.ok) {
        throw await toResponseError(chunkResponse);
      }
      offset += chunk.size;
      index += 1;
      onProgress?.(offset, file.size);
    }

    const completeResponse = await fetch(`/api/uploads/${uploadId}/complete`, {
      method: "POST",
    });
    if (!completeResponse.ok) {
      throw await toResponseError(completeResponse);
    }
    return v.parse(CompleteUploadResponse, await completeResponse.json());
  } catch (error) {
    await fetch(`/api/uploads/${uploadId}`, { method: "DELETE" }).catch(
      () => undefined,
    );
    throw error;
  }
}

function inferContentType(file: File, kind: MediaKind): string {
  if (file.type) return file.type;
  if (kind === "video") return "video/mp4";
  if (kind === "subtitle") return "text/vtt";
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}

async function toResponseError(response: Response): Promise<Error> {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text) as { message?: unknown };
    if (typeof parsed.message === "string" && parsed.message.length > 0) {
      return new Error(parsed.message);
    }
  } catch {
    // Keep the raw response body when it is not JSON.
  }
  return new Error(
    text.length > 0 ? text : `Upload failed with status ${response.status}`,
  );
}