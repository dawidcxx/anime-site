import type { EpisodeComment, MemberSummary, Uuid } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { SignInLink } from "@/components/SignInLink";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Inputs";
import { useLoading } from "@/hooks/useLoading";
import { commentsApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function CommentsSection({
  episodeId,
  signedIn,
}: {
  episodeId: Uuid;
  signedIn: boolean | undefined;
}) {
  const {
    data,
    error: fetchError,
    isLoading,
    reload,
  } = useLoading(`comments:${episodeId}`, () =>
    commentsApi.list({ params: { episodeId } }),
  );
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<Uuid | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const comments = data?.comments ?? [];
  const topLevel = comments.filter(
    (comment) => comment.parentCommentId === null,
  );
  const repliesFor = (parentId: Uuid) =>
    comments.filter((comment) => comment.parentCommentId === parentId);

  const submit = async (text: string, parentCommentId: Uuid | null) => {
    if (!signedIn || !text.trim() || submitting) return;
    try {
      setActionError(null);
      setSubmitting(true);
      await commentsApi.create({
        params: { episodeId },
        body: { body: text.trim(), parentCommentId },
      });
      if (parentCommentId) {
        setReplyBody("");
        setReplyTo(null);
      } else {
        setBody("");
      }
      await reload();
    } catch (error) {
      setActionError(toErrorMessage(error, "Failed to post comment"));
    } finally {
      setSubmitting(false);
    }
  };

  const error =
    actionError ??
    (fetchError ? toErrorMessage(fetchError, "Failed to load comments") : null);

  return (
    <section className="mt-10" aria-labelledby="comments-heading">
      <h2 id="comments-heading" className="mb-4 text-lg font-semibold">
        Comments ({comments.length})
      </h2>

      {error && (
        <Alert variant="danger" className="mb-4" role="alert">
          {error}
        </Alert>
      )}

      {signedIn === false && (
        <p className="mb-6 text-sm text-muted">
          <SignInLink className="font-medium text-primary hover:underline" /> to
          post a comment or reply.
        </p>
      )}
      {signedIn && (
        <form
          className="mb-6 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(body, null);
          }}
        >
          <label htmlFor="comment-body" className="text-sm font-medium">
            Add a comment
          </label>
          <Textarea
            id="comment-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Share a thought about this episode…"
            maxLength={4000}
          />
          <Button
            type="submit"
            disabled={submitting || body.trim().length === 0}
          >
            Post comment
          </Button>
        </form>
      )}

      {isLoading ? (
        <p className="text-sm text-muted">Loading comments…</p>
      ) : topLevel.length === 0 ? (
        <p className="text-sm text-muted">No comments yet.</p>
      ) : (
        <ul className="space-y-5">
          {topLevel.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              replies={repliesFor(comment.id)}
              canReply={Boolean(signedIn)}
              replyOpen={replyTo === comment.id}
              replyBody={replyBody}
              submitting={submitting}
              onReplyToggle={() => {
                setReplyTo(replyTo === comment.id ? null : comment.id);
                setReplyBody("");
              }}
              onReplyBodyChange={setReplyBody}
              onSubmitReply={() => void submit(replyBody, comment.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function CommentItem({
  comment,
  replies,
  canReply,
  replyOpen,
  replyBody,
  submitting,
  onReplyToggle,
  onReplyBodyChange,
  onSubmitReply,
}: {
  comment: EpisodeComment;
  replies: EpisodeComment[];
  canReply: boolean;
  replyOpen: boolean;
  replyBody: string;
  submitting: boolean;
  onReplyToggle: () => void;
  onReplyBodyChange: (value: string) => void;
  onSubmitReply: () => void;
}) {
  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <CommentAuthor author={comment.author} linkToProfile={canReply} />
        <time className="text-xs text-muted">
          {new Date(comment.createdAt).toLocaleString()}
        </time>
      </div>
      <p className="mt-2 text-sm break-words whitespace-pre-wrap">
        {comment.body}
      </p>
      {canReply && (
        <div className="mt-2">
          <Button size="sm" variant="ghost" onClick={onReplyToggle}>
            {replyOpen ? "Cancel reply" : "Reply"}
          </Button>
        </div>
      )}

      {canReply && replyOpen && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmitReply();
          }}
        >
          <label
            htmlFor={`reply-${comment.id}`}
            className="text-xs font-medium text-muted"
          >
            Reply to {comment.author.displayName}
          </label>
          <Textarea
            id={`reply-${comment.id}`}
            value={replyBody}
            onChange={(event) => onReplyBodyChange(event.target.value)}
            maxLength={4000}
            className="min-h-16"
          />
          <Button
            size="sm"
            type="submit"
            disabled={submitting || replyBody.trim().length === 0}
          >
            Post reply
          </Button>
        </form>
      )}

      {replies.length > 0 && (
        <ul className="mt-4 space-y-3 border-l border-line pl-4">
          {replies.map((reply) => (
            <li key={reply.id}>
              <div className="flex flex-wrap items-baseline gap-2">
                <CommentAuthor author={reply.author} linkToProfile={canReply} />
                <time className="text-xs text-muted">
                  {new Date(reply.createdAt).toLocaleString()}
                </time>
              </div>
              <p className="mt-1 text-sm break-words whitespace-pre-wrap">
                {reply.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function CommentAuthor({
  author,
  linkToProfile,
}: {
  author: MemberSummary;
  linkToProfile: boolean;
}) {
  if (!linkToProfile) {
    return <span className="text-sm font-semibold">{author.displayName}</span>;
  }
  return (
    <Link
      to="/profiles/$memberId"
      params={{ memberId: author.id }}
      className="text-sm font-semibold text-primary hover:underline"
    >
      {author.displayName}
    </Link>
  );
}
