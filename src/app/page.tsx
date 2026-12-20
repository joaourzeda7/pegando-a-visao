import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { isAuthenticatedServer } from "@/lib/auth";
import { ensureDbInitialized } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import { getAppSettings, getQuotaSummary } from "@/lib/settings-server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authenticated = await isAuthenticatedServer();
  if (!authenticated) {
    redirect("/login");
  }

  const db = await ensureDbInitialized();
  const [initialLeads, initialSettings, initialQuota] = await Promise.all([
    db.select().from(leads).orderBy(desc(leads.updatedAt)),
    getAppSettings(),
    getQuotaSummary(),
  ]);

  return (
    <DashboardClient
      initialLeads={initialLeads}
      initialSettings={initialSettings}
      initialQuota={initialQuota}
    />
  );
}
