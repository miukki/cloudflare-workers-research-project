import { createFileRoute } from '@tanstack/solid-router'
import { createServerFn } from "@tanstack/solid-start";
import { createSignal, For } from "solid-js";

type Pathway = { id: string; title: string; condition: string };

// Runs on the server, so the browser never calls the API directly (no CORS setup needed)
const getPathways = createServerFn({ method: "GET" }).handler(async () => {
  const res = await fetch("http://localhost:8787/pathways");
  return (await res.json()) as Pathway[];
});

export const Route = createFileRoute("/")({
  loader: () => getPathways(),
  component: Home,
});

function Home() {
  const pathways = Route.useLoaderData();      // an accessor: call it to read
  const [search, setSearch] = createSignal(""); // a signal

  // A derived value: recalculates only when pathways() or search() changes
  const filtered = () =>
    pathways().filter((p) => p.title.toLowerCase().includes(search().toLowerCase()));

  return (
    <main>
      <h1>Care pathways</h1>
      <input
        placeholder="Search pathways"
        value={search()}
        onInput={(e) => setSearch(e.currentTarget.value)}
      />
      <ul>
        <For each={filtered()}>{(p) => <li>{p.title} ({p.condition})</li>}</For>
      </ul>
    </main>
  );
}
