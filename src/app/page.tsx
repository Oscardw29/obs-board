import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { getCurrentUser } from "@/lib/auth";
import { getAppMode } from "@/lib/config";
import { listBoardsForUser, listMediaForUser } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Supabase returns here when /auth/callback isn't in its allowed redirect URLs
  const params = await searchParams;
  const forwarded = new URLSearchParams();
  for (const name of ["code", "error", "error_description"]) {
    const value = params[name];
    if (typeof value === "string") forwarded.set(name, value);
  }
  if (forwarded.has("code") || forwarded.has("error")) {
    redirect(`/auth/callback?${forwarded}`);
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const [boards, media] = await Promise.all([
    listBoardsForUser(user).catch((err) => {
      console.error("[home] boards:", err);
      return null;
    }),
    listMediaForUser(user),
  ]);

  return (
    <DashboardClient
      user={user}
      mode={getAppMode()}
      initialBoards={boards}
      initialMediaCount={media.length}
    />
  );
}
