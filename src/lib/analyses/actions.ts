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
import type { Client } from "@/lib/pipeline/store";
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

  That client is built before the analysis is created or reset, not inside the
  scheduled task: a missing key has to fail in front of the user, not leave a
  row at "parsing" with nobody writing to it.
*/
function schedule(
  client: Client,
  organizationId: string,
  prepared: PreparedAnalysis,
): void {
  after(async () => {
    try {
      await runAnalysis({
        client,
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

  let background: Client;
  try {
    background = createSupabaseAdminClient();
  } catch (error) {
    return { error: messageOf(error) };
  }

  let prepared: PreparedAnalysis;
  try {
    prepared = await prepareAnalysis({ client, organizationId: orgId, repoUrl });
  } catch (error) {
    return { error: messageOf(error) };
  }

  if (!prepared.reused) schedule(background, orgId, prepared);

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

  // Built before the rerun resets anything: a missing key must not leave the
  // row at "parsing" with no run behind it.
  const background = createSupabaseAdminClient();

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

  if (!prepared.reused) schedule(background, orgId, prepared);

  redirect(`/analyses/${prepared.analysisId}`);
}
