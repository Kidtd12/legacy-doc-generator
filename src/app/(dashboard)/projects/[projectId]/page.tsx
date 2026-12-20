import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectWorkspace } from "@/components/projects/project-workspace";
import { requirePageUser } from "@/lib/auth/dal";
import {
  getAnalysisSessionDetailForUser,
  listAnalysisSessionsForProject,
} from "@/lib/db/repositories/analysis";
import {
  getDocRunDetailForUser,
  listDocRunsForProject,
} from "@/lib/db/repositories/documentation";
import { listExportsForProject } from "@/lib/db/repositories/exports";
import { listSourceFilesForProject } from "@/lib/db/repositories/files";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { projectPublicIdSchema } from "@/lib/validation/projects";

export const metadata: Metadata = {
  title: "Project Workspace",
};

export default async function ProjectWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser();
  const [{ projectId }, sParams] = await Promise.all([params, searchParams]);

  const parsedId = projectPublicIdSchema.safeParse(projectId);
  if (!parsedId.success) {
    notFound();
  }

  const project = await findProjectByPublicIdForUser(parsedId.data, user.id);
  if (!project) {
    notFound();
  }

  const [files, sessions, docRuns, exportsList] = await Promise.all([
    listSourceFilesForProject(project.id, user.id),
    listAnalysisSessionsForProject(project.id, user.id),
    listDocRunsForProject(project.id, user.id),
    listExportsForProject(project.id, user.id),
  ]);

  const [latestDetail, latestDocDetail] = await Promise.all([
    sessions.length > 0
      ? getAnalysisSessionDetailForUser(project.id, sessions[0].publicId, user.id)
      : Promise.resolve(null),
    docRuns.length > 0
      ? getDocRunDetailForUser(project.id, docRuns[0].publicId, user.id)
      : Promise.resolve(null),
  ]);

  const requestedTab = typeof sParams.tab === "string" ? sParams.tab : null;

  return (
    <ProjectWorkspace
      initialProject={project}
      initialFiles={files}
      initialSessions={sessions}
      initialAnalysisDetail={latestDetail}
      initialDocRuns={docRuns}
      initialDocDetail={latestDocDetail}
      initialExports={exportsList}
      initialTab={
        requestedTab === "analysis"
          ? "analysis"
          : requestedTab === "documentation"
            ? "documentation"
            : requestedTab === "export"
              ? "export"
              : undefined
      }
    />
  );
}
