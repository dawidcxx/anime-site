import { Container } from "@needle-di/core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { CatalogApi } from "./features/catalog/CatalogApi";
import { CatalogService } from "./features/catalog/CatalogService";
import { VideoEncodeService } from "./features/catalog/VideoEncodeService";
import { CommentsApi } from "./features/comments/CommentsApi";
import { CommentsService } from "./features/comments/CommentsService";
import { MediaApi } from "./features/media/MediaApi";
import { MediaService } from "./features/media/MediaService";
import { MembersApi } from "./features/members/MembersApi";
import { MembersService } from "./features/members/MembersService";
import { MediaImportService } from "./features/snatcher/MediaImportService";
import { SnatcherApi } from "./features/snatcher/SnatcherApi";
import { SnatcherClient } from "./features/snatcher/SnatcherClient";
import { SnatcherJobProcessor } from "./features/snatcher/SnatcherJobProcessor";
import { SnatchJobService } from "./features/snatcher/SnatchJobService";
import { TodosApi } from "./features/todos/TodosApi";
import { Cache } from "./shared/Cache";
import { Config } from "./shared/Config";
import { DB, DB_SQL, type Sql } from "./shared/Db";
import { HttpServer } from "./shared/HttpServer";
import { Migrator } from "./shared/migrations/Migrator";
import { OnDeinit } from "./shared/OnDeinit";
import { OnInit } from "./shared/OnInit";

export function createContainer(): Container {
  const container = new Container();

  // Shared
  container.bind(Config);
  container.bind(Migrator);
  container.bind({
    provide: Cache,
    useFactory(container) {
      return new Cache(container.get(Config).ttlCacheSize);
    },
  });
  container.bind({
    provide: DB_SQL,
    useFactory() {
      return postgres(process.env.DATABASE_URL!, { onnotice: () => {} });
    },
  });
  container.bind({
    provide: DB,
    useFactory(container) {
      return drizzle(container.get(DB_SQL) as Sql);
    },
  });
  container.bind(HttpServer);

  // Features
  container.bind(MembersService);
  container.bind(CatalogService);
  container.bind(VideoEncodeService);
  container.bind(MediaService);
  container.bind(CommentsService);
  container.bind(MembersApi);
  container.bind(CatalogApi);
  container.bind(MediaApi);
  container.bind(CommentsApi);
  container.bind(SnatcherClient);
  container.bind(MediaImportService);
  container.bind(SnatchJobService);
  container.bind(SnatcherJobProcessor);
  container.bind(SnatcherApi);
  container.bind(TodosApi);

  // Initables
  container.bind({
    multi: true,
    provide: OnInit,
    useExisting: MediaService,
  });
  container.bind({
    multi: true,
    provide: OnInit,
    useExisting: VideoEncodeService,
  });
  container.bind({
    multi: true,
    provide: OnInit,
    useExisting: SnatcherJobProcessor,
  });
  container.bind({
    multi: true,
    provide: OnInit,
    useExisting: HttpServer,
  });

  // De-initables
  container.bind({
    multi: true,
    provide: OnDeinit,
    useExisting: VideoEncodeService,
  });
  container.bind({
    multi: true,
    provide: OnDeinit,
    useExisting: SnatcherJobProcessor,
  });
  container.bind({
    multi: true,
    provide: OnDeinit,
    useExisting: HttpServer,
  });

  return container;
}
