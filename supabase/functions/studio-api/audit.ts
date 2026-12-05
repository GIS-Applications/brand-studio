import { db } from "../_shared/db.ts";
import type { Actor } from "../_shared/connect.ts";

export async function audit(actor: Actor, action: string, target: string, details: Record<string, unknown> = {}): Promise<void> {
  const { error } = await db().from("gis_audit_log").insert({
    actor_id: actor.id,
    actor_name: actor.name,
    action,
    target,
    details,
  });
  if (error) console.error("audit:", error.message);
}
