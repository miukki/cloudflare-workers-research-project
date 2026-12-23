export { PathwayRoom } from "./room";

import { pathways } from "@care/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

type NewPathway = { id?: string; title?: string; condition?: string; steps?: unknown };

// Returns null instead of throwing when the body isn't valid JSON
async function readJson<T>(request: Request): Promise<T | null> {
  return (await request.json().catch(() => null)) as T | null;
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const db = drizzle(env.DB);
    const byId = url.pathname.match(/^\/pathways\/([\w-]+)$/);
    const editMatch = url.pathname.match(/^\/pathways\/([\w-]+)\/edits$/);

    if (request.method === "GET" && url.pathname === "/pathways") {
      return Response.json(await db.select().from(pathways).all());
    }

    if (request.method === "GET" && byId) {
      const row = await db.select().from(pathways).where(eq(pathways.id, byId[1])).get();
      return row ? Response.json(row) : new Response("Not found", { status: 404 });
    }

    if (request.method === "POST" && url.pathname === "/pathways") {
      const body = await readJson<NewPathway>(request);
      // Validate before touching the database
      if (
        !body ||
        typeof body.id !== "string" ||
        !body.id ||
        typeof body.title !== "string" ||
        !body.title ||
        typeof body.condition !== "string" ||
        !body.condition ||
        !Array.isArray(body.steps)
      ) {
        return new Response("Invalid pathway", { status: 400 });
      }
      const row = {
        id: body.id,
        title: body.title,
        condition: body.condition,
        version: 1,
        content: { steps: body.steps as string[] },
        updatedAt: new Date(),
      };
      try {
        await db.insert(pathways).values(row);
      } catch (err) {
        // Most likely a duplicate id (primary key); confirm before answering 409
        const existing = await db
          .select({ id: pathways.id })
          .from(pathways)
          .where(eq(pathways.id, row.id))
          .get();
        if (existing) return new Response("Pathway already exists", { status: 409 });
        throw err;
      }
      return Response.json(row, { status: 201 });
    }

    if (request.method === "POST" && editMatch) {
      const body = await readJson<{ editor?: unknown }>(request);
      if (!body || typeof body.editor !== "string" || !body.editor) {
        return new Response("Missing editor", { status: 400 });
      }
      // Only pathways that exist in D1 get a Durable Object
      const exists = await db
        .select({ id: pathways.id })
        .from(pathways)
        .where(eq(pathways.id, editMatch[1]))
        .get();
      if (!exists) return new Response("Not found", { status: 404 });

      const room = env.PATHWAY_ROOM.getByName(editMatch[1]); // same pathway, same instance
      return Response.json(await room.recordEdit(body.editor));
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
