import { connection } from "next/server";
import { ItemPage, ItemProblem } from "@/components/item-page";
import { PullReview } from "@/components/pull-review";
import { appName } from "@/lib/client-api";
import { getPull, parseRef, type PullDetail } from "@/lib/notes-github";

type Params = Promise<{ owner: string; repo: string; number: string }>;

async function PullData({ params }: { params: Params }) {
  await connection();
  const { owner, repo, number } = await params;
  const ref = parseRef(owner, repo, number);
  if (!ref) return <ItemProblem>Unknown pull request.</ItemProblem>;
  let pull: PullDetail;
  try {
    pull = await getPull(ref.repo, ref.number);
  } catch (error) {
    console.warn("[patchboard] pull request failed:", error);
    return (
      <ItemProblem>
        Couldn&apos;t load this pull request. Go back and retry.
      </ItemProblem>
    );
  }
  return (
    <>
      <p className="mb-1 text-sm font-medium text-teal-800">
        {appName(pull.repoName)}
      </p>
      <PullReview pull={pull} />
    </>
  );
}

export default function PullPage({ params }: { params: Params }) {
  return (
    <ItemPage back="/?tab=pulls" backLabel="PRs">
      <PullData params={params} />
    </ItemPage>
  );
}
