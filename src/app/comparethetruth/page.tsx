import { getTruthComparisonReport } from "@/lib/analytics/truth-comparison";
import { CompareTheTruthClient } from "@/components/CompareTheTruthClient";

export const dynamic = "force-dynamic";

export default async function CompareTheTruthPage() {
  const report = await getTruthComparisonReport();
  return <CompareTheTruthClient report={report} />;
}
