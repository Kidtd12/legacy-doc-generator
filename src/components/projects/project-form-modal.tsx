"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PROJECT_LANGUAGES, PROJECT_TYPES } from "@/lib/validation/projects";
import type { ApiErrorPayload, ProjectSummary } from "@/types/domain";

function ProjectFormBody({
  onClose,
  onSaved,
  project,
}: {
  onClose: () => void;
  onSaved: (saved: ProjectSummary, mode: "create" | "edit") => void;
  project?: ProjectSummary | null;
}) {
  const isEdit = Boolean(project);

  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [primaryLanguage, setPrimaryLanguage] = useState(
    project?.primaryLanguage ?? "typescript"
  );
  const [projectType, setProjectType] = useState(project?.projectType ?? "web_app");
  const [techStack, setTechStack] = useState(project?.techStack ?? "");
  const [versionLabel, setVersionLabel] = useState(project?.versionLabel ?? "");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const url = isEdit && project ? `/api/projects/${project.publicId}` : "/api/projects";
      const method = isEdit ? "PATCH" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          primaryLanguage,
          projectType,
          techStack,
          versionLabel,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | ({ project?: ProjectSummary } & Partial<ApiErrorPayload>)
        | null;

      if (!response.ok || !payload?.project) {
        setFormError(
          payload?.error?.message ??
            (isEdit ? "Failed to update project." : "Failed to create project.")
        );
        setFieldErrors(payload?.error?.fields ?? {});
        return;
      }

      onSaved(payload.project, isEdit ? "edit" : "create");
      onClose();
    } catch {
      setFormError("Network error while saving project. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? <Alert variant="danger">{formError}</Alert> : null}

      <Input
        id="project-name"
        label="Project name"
        placeholder="e.g., Legacy Billing Service"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={fieldErrors.name?.[0]}
        required
      />

      <div className="space-y-1.5">
        <label htmlFor="project-description" className="block text-sm font-medium text-foreground">
          Description
        </label>
        <textarea
          id="project-description"
          rows={3}
          placeholder="Briefly describe the legacy system, purpose, or modules..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
        />
        {fieldErrors.description?.[0] ? (
          <p className="text-xs text-danger">{fieldErrors.description[0]}</p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="project-language" className="block text-sm font-medium text-foreground">
            Primary language
          </label>
          <select
            id="project-language"
            value={primaryLanguage}
            onChange={(e) => setPrimaryLanguage(e.target.value)}
            className="w-full h-10 rounded-lg border border-border-strong bg-surface px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          >
            {PROJECT_LANGUAGES.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="project-type" className="block text-sm font-medium text-foreground">
            Project type
          </label>
          <select
            id="project-type"
            value={projectType}
            onChange={(e) => setProjectType(e.target.value)}
            className="w-full h-10 rounded-lg border border-border-strong bg-surface px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          >
            {PROJECT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          id="project-tech-stack"
          label="Tech stack (optional)"
          placeholder="e.g., Express 4, React 17, MySQL"
          value={techStack}
          onChange={(e) => setTechStack(e.target.value)}
          error={fieldErrors.techStack?.[0]}
        />
        <Input
          id="project-version"
          label="Version (optional)"
          placeholder="e.g., v2.4.0"
          value={versionLabel}
          onChange={(e) => setVersionLabel(e.target.value)}
          error={fieldErrors.versionLabel?.[0]}
        />
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {saving
            ? isEdit
              ? "Saving..."
              : "Creating..."
            : isEdit
              ? "Save changes"
              : "Create project"}
        </Button>
      </div>
    </form>
  );
}

export function ProjectFormModal({
  open,
  onClose,
  onSaved,
  project,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (saved: ProjectSummary, mode: "create" | "edit") => void;
  project?: ProjectSummary | null;
}) {
  const isEdit = Boolean(project);
  const formKey = `${project?.publicId ?? "new"}-${open ? "open" : "closed"}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit Project" : "Create New Project"}
      description={
        isEdit
          ? "Update project metadata and technical stack information."
          : "Create a workspace to upload and organize legacy source code."
      }
    >
      {open ? (
        <ProjectFormBody
          key={formKey}
          onClose={onClose}
          onSaved={onSaved}
          project={project}
        />
      ) : null}
    </Modal>
  );
}
