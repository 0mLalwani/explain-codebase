export type RepoFileSpec = {
  id: string;
  path: string;
  folder: string;
  role: string;
  layerLabel: string;
  cluster: "application" | "api" | "database";
  summary: string;
  imports: string[];
  importedBy: string[];
  snippet: string[];
};

export type DependencyEdgeSpec = {
  id: string;
  from: string;
  to: string;
  label: string;
  explanation: string;
};

export type CallFlowStep = {
  step: number;
  fileId: string;
  edgeId: string | null;
  fn: string;
  detail: string;
};

export type HeroPhaseSpec = {
  id: "import" | "analyze" | "understand" | "architecture";
  label: string;
  activeFileId: string;
  caption: string;
};

export type StoryStageSpec = {
  id: string;
  num: string;
  phase: "Ingest" | "Resolve" | "Inspect" | "Fold" | "Walk";
  title: string;
  description: string;
  highlightFileId: string;
  metric: string;
};

export type CodeExplainExampleSpec = {
  id: string;
  path: string;
  role: string;
  inputs: string[];
  outputs: string[];
  code: string[];
  explanation: string;
  neighborNotes: string[];
};

export const CODE_TO_EXPLAIN_EXAMPLES: CodeExplainExampleSpec[] = [
  {
    id: "resolve",
    path: "src/lib/parser/resolve.ts",
    role: "AST RESOLVER",
    inputs: ["src/lib/parser/imports.ts", "tsconfig.json"],
    outputs: ["src/lib/graph/edges.ts"],
    code: [
      "export function resolveSpecifier(spec: string, fromFile: string, paths: AliasMap) {",
      "  const aliased = matchTsconfigAlias(spec, paths);",
      "  const target = aliased ?? resolveRelative(fromFile, spec);",
      "  return findIndexedSourceFile(target);",
      "}",
    ],
    explanation:
      "Resolves static import and export specifiers to concrete repository files using tsconfig path mappings before recording a graph edge.",
    neighborNotes: [
      "Called by imports.ts for every static ES module declaration",
      "Feeds verified source -> target file IDs into graph/edges.ts",
    ],
  },
  {
    id: "walk",
    path: "src/lib/graph/walk.ts",
    role: "GRAPH MATH",
    inputs: ["src/lib/graph/edges.ts", "src/lib/graph/fold.ts"],
    outputs: ["src/lib/graph/details.ts"],
    code: [
      "export function collectReachable(rootId: string, adj: AdjacencyMap) {",
      "  const visited = new Set<string>([rootId]);",
      "  const queue = [rootId];",
      "  while (queue.length > 0) expandOneHop(queue.shift()!, adj, visited, queue);",
      "  return visited;",
    ],
    explanation:
      "Runs deterministic breadth-first traversal over verified edges so selecting a module immediately highlights upstream callers and downstream impact.",
    neighborNotes: [
      "Computes one-hop and transitive blast radius directly in the browser",
      "Pairs with fold.ts to collapse large folders without losing edge counts",
    ],
  },
  {
    id: "explain",
    path: "src/lib/ai/explain.ts",
    role: "HASH-CACHED SUMMARY",
    inputs: ["src/lib/explain/hash.ts", "src/lib/graph/details.ts"],
    outputs: ["src/lib/analyses/queries.ts"],
    code: [
      "export async function explainModule(target: ExplainTarget, orgId: string) {",
      "  const hash = computeTargetContentHash(target.source, target.edges);",
      "  const cached = await findCachedExplanation(orgId, target.commitSha, hash);",
      "  return cached ?? generateGroundedExplanation(target);",
      "}",
    ],
    explanation:
      "Hashes the selected file source and its verified neighbor edges at a pinned commit SHA, returning cached explanations instantaneously per organization.",
    neighborNotes: [
      "Grounded strictly in inspected source code and verified AST edges",
      "Scoped by Clerk organization ID and Postgres row-level security",
    ],
  },
];

export const REPO_FILES: RepoFileSpec[] = [
  {
    id: "app",
    path: "src/app.tsx",
    folder: "src/",
    role: "Entry UI",
    layerLabel: "CLIENT UI",
    cluster: "application",
    summary: "Root checkout page rendering items and invoking order submission.",
    imports: ["src/hooks/useCart.ts"],
    importedBy: [],
    snippet: [
      "import { useCart } from './hooks/useCart';",
      "export function App() {",
      "  const { items, submit } = useCart();",
      "  return <Checkout items={items} onPay={submit} />;",
      "}",
    ],
  },
  {
    id: "useCart",
    path: "src/hooks/useCart.ts",
    folder: "hooks/",
    role: "State Hook",
    layerLabel: "STATE",
    cluster: "application",
    summary: "Manages cart state and dispatches POST /api/orders requests.",
    imports: ["src/api/orders.ts"],
    importedBy: ["src/app.tsx"],
    snippet: [
      "export function useCart() {",
      "  const submit = (order) =>",
      "    fetch('/api/orders', { method: 'POST', body: order });",
      "  return { items, submit };",
      "}",
    ],
  },
  {
    id: "apiOrders",
    path: "src/api/orders.ts",
    folder: "api/",
    role: "API Route",
    layerLabel: "API / AUTH",
    cluster: "api",
    summary: "Verifies organization session and writes the validated order.",
    imports: ["src/db/schema.ts"],
    importedBy: ["src/hooks/useCart.ts"],
    snippet: [
      "import { db } from '../db/schema';",
      "export async function POST(req: Request) {",
      "  const org = await requireOrg(req);",
      "  return db.orders.insert({ orgId: org.id });",
      "}",
    ],
  },
  {
    id: "database",
    path: "src/db/schema.ts",
    folder: "database",
    role: "Postgres + RLS",
    layerLabel: "DATABASE",
    cluster: "database",
    summary: "Defines the orders table and organization row-level security.",
    imports: [],
    importedBy: ["src/api/orders.ts"],
    snippet: [
      "export const orders = pgTable('orders', {",
      "  id: uuid('id').primaryKey(),",
      "  organizationId: text('organization_id').notNull(),",
      "  status: text('status').default('queued'),",
      "});",
    ],
  },
];

export const DEPENDENCY_EDGES: DependencyEdgeSpec[] = [
  {
    id: "e-app-hook",
    from: "app",
    to: "useCart",
    label: "imports useCart()",
    explanation: "Entry UI consumes cart state and submission handler from hooks/.",
  },
  {
    id: "e-hook-api",
    from: "useCart",
    to: "apiOrders",
    label: "POST /api/orders",
    explanation: "Client hook dispatches the validated checkout payload to the API route.",
  },
  {
    id: "e-api-db",
    from: "apiOrders",
    to: "database",
    label: "db.orders.insert()",
    explanation: "Authenticated route persists the order under Postgres RLS policy.",
  },
];

export const CALL_FLOW_STEPS: CallFlowStep[] = [
  {
    step: 1,
    fileId: "app",
    edgeId: null,
    fn: "App() -> onPay()",
    detail: "User triggers checkout inside src/app.tsx",
  },
  {
    step: 2,
    fileId: "useCart",
    edgeId: "e-app-hook",
    fn: "useCart().submit()",
    detail: "Client hook serializes payload and posts to /api/orders",
  },
  {
    step: 3,
    fileId: "apiOrders",
    edgeId: "e-hook-api",
    fn: "POST(req) -> requireOrg()",
    detail: "API handler validates Clerk organization token",
  },
  {
    step: 4,
    fileId: "database",
    edgeId: "e-api-db",
    fn: "db.orders.insert()",
    detail: "Row persisted under Postgres RLS organization policy",
  },
];

export const HERO_PHASES: HeroPhaseSpec[] = [
  {
    id: "import",
    label: "Import",
    activeFileId: "app",
    caption: "Clones public GitHub repository and indexes source tree.",
  },
  {
    id: "analyze",
    label: "Analyze",
    activeFileId: "useCart",
    caption: "Resolves TypeScript AST imports against tsconfig.json.",
  },
  {
    id: "understand",
    label: "Understand",
    activeFileId: "apiOrders",
    caption: "Summarizes module responsibilities from one-hop neighbors.",
  },
  {
    id: "architecture",
    label: "Architecture",
    activeFileId: "database",
    caption: "Organizes modules into Application, API, and Database layers.",
  },
];

export const STORY_STAGES: StoryStageSpec[] = [
  {
    id: "stage-import",
    num: "01",
    phase: "Ingest",
    title: "Index repository files at an exact commit SHA.",
    description:
      "Fetch public GitHub source trees in memory, load tsconfig.json path aliases, and group files by folder and layer.",
    highlightFileId: "app",
    metric: "Commit-pinned index",
  },
  {
    id: "stage-analyze",
    num: "02",
    phase: "Resolve",
    title: "Trace verified AST edges between source modules.",
    description:
      "Static ts-morph analysis resolves concrete imports and framework bindings while logging dynamic or unresolvable specifiers separately.",
    highlightFileId: "useCart",
    metric: "3 verified AST edges",
  },
  {
    id: "stage-understand",
    num: "03",
    phase: "Inspect",
    title: "Read a file alongside its immediate callers.",
    description:
      "Select any node to examine its actual source lines, neighbor edges, and cached explanation grounded in one-hop imports.",
    highlightFileId: "apiOrders",
    metric: "One-hop context",
  },
  {
    id: "stage-architecture",
    num: "04",
    phase: "Fold",
    title: "Collapse folder trees into Application, API, and DB tiers.",
    description:
      "Bottom-up graph folding and fan-in weighted layout separate client state hooks from route handlers and Postgres tables.",
    highlightFileId: "database",
    metric: "3 architectural tiers",
  },
  {
    id: "stage-execution",
    num: "05",
    phase: "Walk",
    title: "Follow one request path through frontend, API, and RLS.",
    description:
      "Walk upstream callers and downstream dependencies from CheckoutButton in src/app.tsx through POST /api/orders to public.orders.",
    highlightFileId: "apiOrders",
    metric: "UI -> API -> RLS DB",
  },
];
