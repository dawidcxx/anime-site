import {
  type CreateEpisodeCommentRequest,
  EpisodeComment,
  type EpisodeParams,
  type MemberProfile,
  Uuid,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { asc, eq } from "drizzle-orm";
import { EpisodeNotFoundError } from "@/features/catalog/error/catalogErrors";
import { episodeTable } from "@/features/catalog/model/episodeTable";
import { memberProfileTable } from "@/features/members/model/memberProfileTable";
import { DB, type DrizzleDb } from "@/shared/Db";
import { InvalidCommentParentError } from "./error/commentsErrors";
import { episodeCommentTable } from "./model/episodeCommentTable";

@injectable()
export class CommentsService {
  constructor(private readonly db: DrizzleDb = inject(DB)) {}

  async list(episodeId: Uuid): Promise<EpisodeComment[]> {
    await this.requireEpisode(episodeId);
    const rows = await this.db
      .select({
        id: episodeCommentTable.id,
        episodeId: episodeCommentTable.episodeId,
        body: episodeCommentTable.body,
        parentCommentId: episodeCommentTable.parentCommentId,
        createdAt: episodeCommentTable.createdAt,
        authorId: memberProfileTable.id,
        authorDisplayName: memberProfileTable.displayName,
      })
      .from(episodeCommentTable)
      .innerJoin(
        memberProfileTable,
        eq(episodeCommentTable.authorId, memberProfileTable.id),
      )
      .where(eq(episodeCommentTable.episodeId, episodeId))
      .orderBy(asc(episodeCommentTable.createdAt));
    return rows.map((row) => ({
      id: row.id,
      episodeId: row.episodeId,
      author: { id: row.authorId, displayName: row.authorDisplayName },
      body: row.body,
      createdAt: row.createdAt,
      parentCommentId: row.parentCommentId,
    }));
  }

  async create(
    episodeId: EpisodeParams["episodeId"],
    author: MemberProfile,
    input: CreateEpisodeCommentRequest,
  ): Promise<EpisodeComment> {
    await this.requireEpisode(episodeId);
    const parentCommentId = input.parentCommentId ?? null;
    if (parentCommentId) {
      const [parent] = await this.db
        .select({
          id: episodeCommentTable.id,
          episodeId: episodeCommentTable.episodeId,
          parentCommentId: episodeCommentTable.parentCommentId,
        })
        .from(episodeCommentTable)
        .where(eq(episodeCommentTable.id, parentCommentId))
        .limit(1);
      if (
        !parent ||
        parent.episodeId !== episodeId ||
        parent.parentCommentId !== null
      ) {
        throw new InvalidCommentParentError({ parentCommentId });
      }
    }

    const [inserted] = await this.db
      .insert(episodeCommentTable)
      .values({
        episodeId,
        authorId: author.id,
        body: input.body.trim(),
        parentCommentId,
      })
      .returning();
    if (!inserted) throw new Error("Failed to create comment");
    return {
      id: inserted.id,
      episodeId: inserted.episodeId,
      author: { id: author.id, displayName: author.displayName },
      body: inserted.body,
      createdAt: inserted.createdAt,
      parentCommentId: inserted.parentCommentId,
    };
  }

  private async requireEpisode(episodeId: Uuid) {
    const [episode] = await this.db
      .select({ id: episodeTable.id })
      .from(episodeTable)
      .where(eq(episodeTable.id, episodeId))
      .limit(1);
    if (!episode) throw new EpisodeNotFoundError({ id: episodeId });
  }
}