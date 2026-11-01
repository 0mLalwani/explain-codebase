import { createClient } from "@supabase/supabase-js";

import { ingestRepository } from "../src/lib/pipeline/run";
import type { PipelineStage } from "../src/lib/pipeline/types";
import type { Database } from "../src/lib/supabase/database.types";

const USAGE = `Usage: npm run ingest -- <github-repository-url> --org <clerk-organization-id>

  <github-repository-url>  e.g. https://github.com/owner/repo
  --org                    the Clerk organization id the analysis belongs to

Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.`;

function parseArgs(argv: readonly string[]): {
  url: string;
  organizationId: string;
} {
  let url: string | null = null;
  let organizationId: string | null = null;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--org") {
      const value = argv[index + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("--org needs a Clerk organization id.");
      }
      organizationId = value;
      index += 1;
      continue;
    }

    if (argument.startsWith("-")) {
      throw new Error(`Unknown option ${argument}.`);
    }

    if (url !== null) {
      throw new Error(`Only one repository URL can be ingested; got ${argument} too.`);
    }

    url = argument;
  }

  if (url === null) throw new Error("Pass a GitHub repository URL.");
  if (organizationId === null) {
    throw new Error("Pass --org <clerk-organization-id>.");
  }

  return { url, organizationId };
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing ${name}. Add it to .env.local.`);
  }
  return value;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    return;
  }

  const args = parseArgs(argv);
  const client = createClient<Database>(
    requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );

  const result = await ingestRepository({
    client,
    organizationId: args.organizationId,
    repoUrl: args.url,
    onStage: (stage: PipelineStage, message: string) => {
      console.log(`${stage.padEnd(8)}${message}`);
    },
  });

  if (result.reused) {
    console.log(
      `existing analysis ${result.analysisId} is ${result.status}`,
    );
    return;
  }

  console.log(
    `${"done".padEnd(8)}analysis ${result.analysisId}: ${result.files} files, ${result.edges} edges`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
