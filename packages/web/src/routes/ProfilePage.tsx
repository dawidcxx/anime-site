import { uuidFromString } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { SignInLink } from "@/components/SignInLink";
import { Alert } from "@/components/ui/Alert";
import { useLoading } from "@/hooks/useLoading";
import { membersApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function ProfilePage({ memberId }: { memberId: string }) {
  const { data: me, error: sessionError } = useLoading("me", () =>
    membersApi.me(),
  );
  return (
    <main className="mx-auto w-full min-w-0 max-w-2xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      <Link to="/" className="text-sm text-muted hover:text-foreground">
        ← Back to catalog
      </Link>
      {me && <ProfileDetails memberId={memberId} />}
      {me === null && (
        <p className="mt-5 text-sm text-muted">
          <SignInLink className="font-medium text-primary hover:underline" /> to
          view this member profile.
        </p>
      )}
      {sessionError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(sessionError, "Failed to check sign-in status")}
        </Alert>
      )}
    </main>
  );
}

function ProfileDetails({ memberId }: { memberId: string }) {
  const parsedId = tryUuid(memberId);
  const { data, error, isLoading } = useLoading(
    `profile:${memberId}`,
    async () => {
      if (!parsedId) throw new Error("Invalid profile link");
      return membersApi.getProfile({ params: { memberId: parsedId } });
    },
  );

  return (
    <>
      {error && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(error, "Failed to load profile")}
        </Alert>
      )}
      {isLoading && <p className="mt-5 text-sm text-muted">Loading profile…</p>}

      {data && (
        <div className="mt-5">
          <p className="font-mono text-xs tracking-widest text-primary uppercase">
            Member profile
          </p>
          <h1 className="mt-1 text-3xl font-semibold">
            {data.member.displayName}
          </h1>

          <h2 className="mt-8 mb-3 text-lg font-semibold">Recent anime</h2>
          {data.recentAnime.length === 0 ? (
            <Alert>No recent watches yet.</Alert>
          ) : (
            <ol className="space-y-2">
              {data.recentAnime.map((item) => (
                <li key={item.anime.id}>
                  <Link
                    to="/episodes/$episodeId"
                    params={{ episodeId: item.latestEpisodeId }}
                    className="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface px-4 py-3 hover:border-primary/50"
                  >
                    <span className="font-medium">{item.anime.title}</span>
                    <time className="text-xs text-muted">
                      {new Date(item.lastWatchedAt).toLocaleString()}
                    </time>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  );
}

function tryUuid(value: string) {
  try {
    return uuidFromString(value);
  } catch {
    return null;
  }
}
