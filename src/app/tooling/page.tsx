import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  isAnyAuthConfigured,
  isEmailAllowed,
  verifySessionToken,
} from "@/lib/auth/session";
import { ToolingHubClient } from "@/components/ToolingHubClient";

export const dynamic = "force-dynamic";

export default async function ToolingPage() {
  let isAuthenticated = false;

  if (!isAnyAuthConfigured() && process.env.NODE_ENV !== "production") {
    isAuthenticated = true;
  } else {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = token ? await verifySessionToken(token) : null;
    isAuthenticated = Boolean(session && isEmailAllowed(session.email));
  }

  return <ToolingHubClient isAuthenticated={isAuthenticated} />;
}
