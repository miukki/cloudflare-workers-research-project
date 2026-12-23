# Care pathways: Cloudflare Workers research project

A small care-pathways content API on Cloudflare's edge, built to learn the stack:
Workers, D1, Drizzle ORM, Durable Objects and Wrangler, in a pnpm + Turborepo monorepo,
with a SolidJS + TanStack Start front end.

## Repo layout

```
apps/
  api/            Cloudflare Worker (the REST API) + wrangler.jsonc
  web/            SolidJS + TanStack Start front end
packages/
  db/             @care/db: shared Drizzle schema (pathways table)
turbo.json        Turborepo tasks: dev, test, lint, deploy
pnpm-workspace.yaml
```

## Cloudflare resources used

| Resource | Binding / name | Where it is defined | What it does here |
|---|---|---|---|
| **Worker** | `api` | `apps/api/wrangler.jsonc` (`name`, `main`) | The REST API. `src/index.ts` exports a `fetch` handler that routes requests. |
| **D1 database** | `DB` → `care-pathways-db` | `d1_databases` | SQL database (SQLite) holding the `pathways` table. Queried through Drizzle. |
| **Durable Object** | `PATHWAY_ROOM` → class `PathwayRoom` | `durable_objects` + `exports` | One instance per pathway ID. Records edits in order and keeps its own storage, so two editors can't overwrite each other. |
| **Observability** | n/a | `observability.enabled` | Request logs and traces for the Worker in the Cloudflare dashboard. |

Not used: KV, R2, Queues, Workflows, Workers AI. The front end (`apps/web`) runs locally and is not deployed to Cloudflare.

## Routes

| Method | Path | Does |
|---|---|---|
| GET | `/pathways` | List all pathways (D1) |
| GET | `/pathways/:id` | One pathway, 404 if missing |
| POST | `/pathways` | Create a pathway. 400 if invalid, 409 if the id exists |
| POST | `/pathways/:id/edits` | Record an edit by `{ "editor": "name" }` in the pathway's Durable Object. 404 if the pathway doesn't exist |

## How Wrangler glues it together

**`apps/api/wrangler.jsonc` is the single place that says what the Worker is and what it is connected to.**
Wrangler is the CLI that reads that file and does the work: it runs everything locally, manages the database, and deploys.

### 1. The config declares the resources (bindings)

```jsonc
"main": "src/index.ts",                       // the Worker's entry file
"d1_databases": [{
  "binding": "DB",                            // → env.DB in code
  "database_name": "care-pathways-db",
  "database_id": "…",                         // the real D1 database in your account
  "migrations_dir": "drizzle/migrations"      // where SQL migrations live
}],
"durable_objects": {
  "bindings": [{ "name": "PATHWAY_ROOM", "class_name": "PathwayRoom" }]  // → env.PATHWAY_ROOM
},
"exports": {
  "PathwayRoom": { "type": "durable-object", "storage": "sqlite" }       // registers the class
}
```

A **binding** is a named variable that Cloudflare gives your Worker at runtime. The code never connects to anything by URL or password. It just uses `env.DB` and `env.PATHWAY_ROOM`.

### 2. `wrangler types` makes the bindings type-safe

TypeScript can't read `wrangler.jsonc`, so Wrangler generates `apps/api/worker-configuration.d.ts` with an `Env` type:

```ts
interface Env {
  DB: D1Database;
  PATHWAY_ROOM: DurableObjectNamespace<import("./src/index").PathwayRoom>;
}
```

Run `pnpm wrangler types` (or `pnpm cf-typegen`) in `apps/api` after every change to `wrangler.jsonc` or any new Durable Object class. Don't edit the generated file.

### 3. The code uses the bindings

```ts
export { PathwayRoom } from "./room";            // Durable Object class must be exported from the entry file

const db = drizzle(env.DB);                      // Drizzle on top of the D1 binding
await db.select().from(pathways).all();          // pathways comes from @care/db

const room = env.PATHWAY_ROOM.getByName(id);     // same id → same instance, anywhere
await room.recordEdit(editor);                   // direct method call (RPC)
```

### 4. Wrangler commands connect config to the real world

| Command (run in `apps/api`) | What Wrangler does with the config |
|---|---|
| `pnpm wrangler dev` | Bundles the Worker and runs it locally in `workerd`, with a **local** D1 and local Durable Object storage matching the bindings. Nothing touches your Cloudflare account. |
| `pnpm wrangler d1 create care-pathways-db` | Creates the real D1 database and prints the `database_id` to put in the config. |
| `pnpm wrangler d1 migrations apply care-pathways-db --local` | Applies the SQL files in `migrations_dir` to the local database. |
| `pnpm wrangler d1 migrations apply care-pathways-db --remote` | Applies the same migrations to the real database. |
| `pnpm wrangler deploy` | Uploads the bundled code and the bindings. Cloudflare wires `env.DB` to the real database and registers the Durable Object class. |
| `pnpm wrangler types` | Generates `worker-configuration.d.ts` from the config. |

### 5. How the schema reaches the database

```
packages/db/src/schema.ts          Drizzle schema (TypeScript), shared via @care/db
        │  drizzle-kit generate    (apps/api/drizzle.config.ts)
        ▼
apps/api/drizzle/migrations/*.sql  generated SQL migration files
        │  wrangler d1 migrations apply
        ▼
D1 database                        local (--local) or real (--remote)
```

Drizzle owns the schema and generates the SQL. Wrangler owns running that SQL against D1 and knows which database to use from the config.

### 6. How Turborepo fits in

Turborepo runs the same script names in every package. `apps/api/package.json` maps them to Wrangler:

| Root command | Runs in `apps/api` |
|---|---|
| `pnpm dev` | `wrangler dev` (and the web app's dev server) |
| `pnpm test` | `vitest run` |
| `pnpm lint` | `biome check .` |
| `pnpm run deploy` | `wrangler deploy`, only after `test` and `lint` pass (`turbo.json` `dependsOn`) |

Use `pnpm run deploy`, not `pnpm deploy`. The latter is a different built-in pnpm command.

## Local development

**One-time setup** (from the repo root):

```bash
pnpm install
cd apps/api
pnpm wrangler types
pnpm wrangler d1 migrations apply care-pathways-db --local
```

**Run the two apps** in two separate terminals. Start the API first, because the web page fetches from it.

| Terminal | Command | URL |
|---|---|---|
| 1: API (Worker) | `cd apps/api && pnpm dev` | http://localhost:8787 |
| 2: Web (SolidJS) | `cd apps/web && pnpm dev` | http://localhost:3000 |

```bash
# Terminal 1
cd apps/api && pnpm dev

# Terminal 2
cd apps/web && pnpm dev
```

Stop either one with `Ctrl+C`. Don't run `wrangler dev` separately while the API is running: two servers can't share port 8787.

To start both with one command, run `pnpm dev` from the repo root (Turborepo runs both).

Quick check:

```bash
curl -X POST http://localhost:8787/pathways -H "Content-Type: application/json" \
  -d '{"id":"stroke","title":"Stroke assessment","condition":"Stroke","steps":["FAST","CT scan"]}'
curl http://localhost:8787/pathways
curl -X POST http://localhost:8787/pathways/stroke/edits -H "Content-Type: application/json" -d '{"editor":"anya"}'
```

Use `pnpm`, never `npx`, in this repo: the root `package.json` pins pnpm and npm refuses to run.

## Deploy

```bash
cd apps/api
pnpm wrangler login
pnpm wrangler d1 migrations apply care-pathways-db --remote
cd ../..
pnpm run deploy
```
