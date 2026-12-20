import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectsManager } from "@/components/projects/projects-manager";
import { requirePageUser } from "@/lib/auth/dal";
import { listProjectsForUser } from "@/lib/db/repositories/projects";
import { listProjectsQuerySchema } from "@/lib/validation/projects";

export const metadata: Metadata = {
  title: "My Projects",
};

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser();
  const params = await searchParams;

  const query = listProjectsQuerySchema.parse({
    q: typeof params.q === "string" ? params.q : undefined,
    language: typeof params.language === "string" ? params.language : undefined,
    status: typeof params.status === "string" ? params.status : undefined,
    sort: typeof params.sort === "string" ? params.sort : undefined,
    page: typeof params.page === "string" ? params.page : undefined,
    pageSize: 9,
  });

  const initialData = await listProjectsForUser(user.id, query);

  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-surface-muted" />}>
      <ProjectsManager initialData={initialData} />
    </Suspense>
  );
}
