"use server";

import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { messageOf } from "@/lib/pipeline/errors";
import {
  prepareAnalysis,
  runAnalysis,
  type PreparedAnalysis,
} from "@/lib/pipeline/run";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type StartState = { error: string } | null;

/*
  The response leaves before the repository is fetched. That is what makes the
  progress page possible: the browser is already on /analyses/<id> when the
  first stage lands, and the database is what drives the updates. The run is not
  a queue and not a worker; it is this process finishing a request it already
  answered.

  Which is why the run gets its own client: the scheduled work has no request
  left to take a token from, so it authenticates with the service role and names
  the organization on every query. The caller's right to this organization was
  already checked by the user client that prepared the analysis.
*/
function schedule(
  organizationId: string,
  prepared: PreparedAnalysis,
): void {
  after(async () => {
    try {
      await runAnalysis({
        client: createSupabaseAdminClient(),
        organizationId,
        analysisId: prepared.analysisId,
        ref: prepared.ref,
      });
    } catch (error) {
      // The row already records the failure. This keeps the process honest.
      console.error(
        `Analysis ${prepared.analysisId} failed: ${messageOf(error)}`,
      );
    }
  });
}

export async function startAnalysis(
  _state: StartState,
  formData: FormData,
): Promise<StartState> {
  const { orgId } = await auth();

  if (!orgId) {
    return { error: "Choose an organization before analysing a repository." };
  }

  const repoUrl = String(formData.get("repoUrl") ?? "").trim();
  if (repoUrl === "") {
    return { error: "Paste a public GitHub repository URL." };
  }

  const client = await createSupabaseServerClient();

  let prepared: PreparedAnalysis;
  try {
    prepared = await prepareAnalysis({ client, organizationId: orgId, repoUrl });
  } catch (error) {
    return { error: messageOf(error) };
  }

  if (!prepared.reused) schedule(orgId, prepared);

  redirect(`/analyses/${prepared.analysisId}`);
}

/*
  A re-run is only reachable from an analysis that already exists, which is the
  point: pasting the URL again takes you to the analysis, it does not replace it.
*/
export async function rerunAnalysis(formData: FormData): Promise<void> {
  const { orgId } = await auth();

  if (!orgId) {
    throw new Error("Choose an organization before re-running an analysis.");
  }

  const analysisId = String(formData.get("analysisId") ?? "");
  if (analysisId === "") {
    throw new Error("Re-run needs an analysis id.");
  }

  const client = await createSupabaseServerClient();

  // The row policy is what decides whether this analysis is the caller's.
  const { data, error } = await client
    .from("analyses")
    .select("id, projects ( repo_url )")
    .eq("id", analysisId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not read the analysis: ${error.message}`);
  }
  if (data === null) {
    throw new Error("That analysis is not in this organization.");
  }

  const prepared = await prepareAnalysis({
    client,
    organizationId: orgId,
    repoUrl: data.projects.repo_url,
    rerun: true,
  });

  if (!prepared.reused) schedule(orgId, prepared);

  redirect(`/analyses/${prepared.analysisId}`);
}
