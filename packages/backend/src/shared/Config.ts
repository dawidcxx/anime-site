import { isNil } from "@anime-site/common";
import { injectable } from "@needle-di/core";
import { LOG_LEVELS, type LogLevel } from "@/lib/Logger";

@injectable()
export class Config {
  constructor(private readonly overridesMap: Partial<Config> = {}) {}

  public get ttlCacheSize(): number {
    return this.overridesMap.ttlCacheSize ?? 10000;
  }

  public get logLevel(): LogLevel {
    if (!isNil(this.overridesMap.logLevel)) {
      return this.overridesMap.logLevel;
    }
    const fromEnv = process.env["LOG_LEVEL"]?.toLowerCase();
    if (!isNil(fromEnv) && LOG_LEVELS.includes(fromEnv as LogLevel)) {
      return fromEnv as LogLevel;
    } else {
      return "debug";
    }
  }

  public get httpHost(): string {
    return this.overridesMap.httpHost ?? process.env["HOST"] ?? "0.0.0.0";
  }

  public get httpPort(): string {
    return this.overridesMap.httpPort ?? process.env["PORT"] ?? "8080";
  }

  public get snatcherUrl(): string | undefined {
    return this.overridesMap.snatcherUrl ?? process.env.SNATCHER_URL?.trim();
  }

  public get snatcherToken(): string {
    const token = this.overridesMap.snatcherToken ?? process.env.SNATCHER_TOKEN;
    if (!token || !/^[A-Za-z0-9._~+/-]{32,}=*$/.test(token)) {
      throw new Error(
        "SNATCHER_TOKEN must be a bearer token of at least 32 characters",
      );
    }
    return token;
  }

  public get snatcherDataRoot(): string {
    return (
      this.overridesMap.snatcherDataRoot ??
      process.env["SNATCHER_DATA_ROOT"] ??
      `${process.cwd()}/.storage/snatcher`
    );
  }

  public get snatcherDownloadRoot(): string {
    return (
      this.overridesMap.snatcherDownloadRoot ??
      process.env["SNATCHER_DOWNLOAD_ROOT"] ??
      `${this.snatcherDataRoot}/downloads`
    );
  }

  public get snatcherTransmissionRpcPort(): number {
    const value =
      this.overridesMap.snatcherTransmissionRpcPort ??
      Number.parseInt(process.env["SNATCHER_TRANSMISSION_RPC_PORT"] ?? "", 10);
    return Number.isInteger(value) && value > 0 && value < 65536
      ? value
      : 19091;
  }

  public get snatcherPeerPort(): number {
    const value =
      this.overridesMap.snatcherPeerPort ??
      Number.parseInt(process.env["SNATCHER_PEER_PORT"] ?? "", 10);
    return Number.isInteger(value) && value > 0 && value < 65536
      ? value
      : 51413;
  }

  public get maxRequestBodyBytes(): number {
    if (!isNil(this.overridesMap.maxRequestBodyBytes)) {
      return this.overridesMap.maxRequestBodyBytes;
    }
    const fromEnv = process.env["MAX_REQUEST_BODY_BYTES"];
    const parsed = isNil(fromEnv) ? NaN : Number.parseInt(fromEnv, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1024 * 1024;
  }

  public get mediaRoot(): string {
    return (
      this.overridesMap.mediaRoot ??
      process.env["MEDIA_ROOT"] ??
      `${process.cwd()}/.storage/media`
    );
  }

  public get uploaderOidcSubject(): string | undefined {
    if (this.overridesMap.uploaderOidcSubject !== undefined) {
      return this.overridesMap.uploaderOidcSubject;
    }
    const fromEnv = process.env["OIDC_UPLOADER_SUBJECT"]?.trim();
    return fromEnv && fromEnv.length > 0 ? fromEnv : undefined;
  }

  public get systemApiTokens(): readonly string[] {
    const raw = process.env.SYSTEM_API_TOKENS?.trim();
    const tokens =
      this.overridesMap.systemApiTokens ??
      (raw ? raw.split(",").map((token) => token.trim()) : []);
    if (tokens.some((token) => !/^[A-Za-z0-9._~+/-]{32,}=*$/.test(token))) {
      throw new Error(
        "SYSTEM_API_TOKENS must be a comma-separated list of bearer tokens of at least 32 characters",
      );
    }
    return tokens;
  }

  public get systemAdminApiToken(): string | undefined {
    const token =
      this.overridesMap.systemAdminApiToken ??
      process.env.SYSTEM_ADMIN_API_TOKEN?.trim();
    if (token && !this.systemApiTokens.includes(token)) {
      throw new Error("SYSTEM_ADMIN_API_TOKEN must also be in SYSTEM_API_TOKENS");
    }
    return token || undefined;
  }

  public get maxVideoUploadBytes(): number {
    if (!isNil(this.overridesMap.maxVideoUploadBytes)) {
      return this.overridesMap.maxVideoUploadBytes;
    }
    const fromEnv = process.env["MAX_VIDEO_UPLOAD_BYTES"];
    const parsed = isNil(fromEnv) ? NaN : Number.parseInt(fromEnv, 10);
    return Number.isFinite(parsed) && parsed > 0
      ? parsed
      : 8 * 1024 * 1024 * 1024;
  }

  public get ffmpegPath(): string {
    return (
      this.overridesMap.ffmpegPath ?? process.env["FFMPEG_PATH"] ?? "ffmpeg"
    );
  }

  public get ffprobePath(): string {
    return (
      this.overridesMap.ffprobePath ?? process.env["FFPROBE_PATH"] ?? "ffprobe"
    );
  }

  public get corsOrigins(): string[] {
    if (!isNil(this.overridesMap.corsOrigins)) {
      return this.overridesMap.corsOrigins;
    }
    const fromEnv = process.env["CORS_ORIGINS"];
    if (isNil(fromEnv)) {
      return [];
    }
    return fromEnv
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
  }
}
