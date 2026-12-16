import { desc } from "drizzle-orm";
import { db, externalSyncRuns, passkeyCredentials } from "@/db";
import {
  CONNECTOR_REGISTRY,
  getConnectorConfigFlags,
} from "@/lib/connectors/types";
import { getConflictSummary } from "@/lib/analytics/truth-comparison";
import { IntegrationsClient } from "@/components/IntegrationsClient";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  const [runs, conflictSummary, passkeys] = await Promise.all([
    db
      .select()
      .from(externalSyncRuns)
      .orderBy(desc(externalSyncRuns.startedAt))
      .limit(20),
    getConflictSummary(),
    db.select({ id: passkeyCredentials.id }).from(passkeyCredentials),
  ]);

  const serializedRuns = runs.map((r) => ({
    id: r.id,
    sourceSystem: r.sourceSystem,
    startedAt: r.startedAt.toISOString(),
    finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
    status: r.status,
    recordsImported: r.recordsImported,
  }));

  return (
    <IntegrationsClient
      connectors={CONNECTOR_REGISTRY}
      configFlags={getConnectorConfigFlags()}
      syncRuns={serializedRuns}
      conflictSummary={conflictSummary}
      passkeyCount={passkeys.length}
    />
  );
}
