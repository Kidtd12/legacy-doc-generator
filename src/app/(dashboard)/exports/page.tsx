import type { Metadata } from "next";
import { Archive, FileCode, FileText, FolderArchive } from "lucide-react";
import { ExportsHistoryTable } from "@/components/export/exports-history-table";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/auth/dal";
import { listExportsForUser } from "@/lib/db/repositories/exports";

export const metadata: Metadata = {
  title: "Exports",
};

export default async function ExportsPage() {
  const user = await requirePageUser();
  const exportsList = await listExportsForUser(user.id, 100);

  const mdCount = exportsList.filter((e) => e.exportFormat === "markdown").length;
  const pdfCount = exportsList.filter((e) => e.exportFormat === "pdf").length;
  const zipCount = exportsList.filter((e) => e.exportFormat === "zip").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Export History</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage, download, and delete Markdown, PDF, and complete ZIP documentation packages across all your projects.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Exports</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{exportsList.length}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Archive className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Markdown</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{mdCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <FileCode className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">PDF Reports</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{pdfCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <FileText className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">ZIP Packages</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{zipCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <FolderArchive className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <ExportsHistoryTable initialExports={exportsList} />
    </div>
  );
}
