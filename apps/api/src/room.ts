import { DurableObject } from "cloudflare:workers";

export class PathwayRoom extends DurableObject<Env> {
  async recordEdit(editor: string): Promise<{ edits: number; lastEditor: string }> {
    const edits = ((await this.ctx.storage.get<number>("edits")) ?? 0) + 1;
    await this.ctx.storage.put({ edits, lastEditor: editor });
    return { edits, lastEditor: editor };
  }
}