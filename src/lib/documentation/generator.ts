import { apiDocumentationGenerator } from "@/lib/documentation/api-documentation";
import { architectureGenerator } from "@/lib/documentation/architecture-generator";
import { classDocumentationGenerator } from "@/lib/documentation/class-documentation";
import {
  dependencyDocumentationGenerator,
  relationshipsDocumentationGenerator,
} from "@/lib/documentation/dependency-documentation";
import { architectureDiagramGenerator } from "@/lib/documentation/diagrams/architecture-diagram";
import { classDiagramGenerator } from "@/lib/documentation/diagrams/class-diagram";
import { dependencyDiagramGenerator } from "@/lib/documentation/diagrams/dependency-diagram";
import { flowchartDiagramGenerator } from "@/lib/documentation/diagrams/flowchart-diagram";
import { functionRelationshipDiagramGenerator } from "@/lib/documentation/diagrams/function-rel-diagram";
import { fileDocumentationGenerator } from "@/lib/documentation/file-documentation";
import { functionDocumentationGenerator } from "@/lib/documentation/function-documentation";
import { projectOverviewGenerator } from "@/lib/documentation/project-overview";
import {
  DEFAULT_DOC_SECTIONS,
  type DiagramGenerator,
  type DocSectionGenerator,
  type DocSectionSelection,
  type DocumentationGenerationError,
  type DocumentationGenerationInput,
  type DocumentationGenerationResult,
  type GeneratedDiagramDraft,
  type GeneratedDocDraft,
} from "@/lib/documentation/types";
import { slugify } from "@/lib/documentation/utils/markdown";

function ensureUniqueSlugs(docs: GeneratedDocDraft[]): GeneratedDocDraft[] {
  const seen = new Map<string, number>();
  return docs.map((doc) => {
    const base = slugify(doc.slug || doc.title);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    if (count === 1) return { ...doc, slug: base };
    return { ...doc, slug: `${base}-${count}`.slice(0, 255) };
  });
}

export function resolveSelectedSections(
  partial?: Partial<DocSectionSelection>
): DocSectionSelection {
  return {
    ...DEFAULT_DOC_SECTIONS,
    ...(partial ?? {}),
  };
}

export const defaultSectionGenerators: ReadonlyArray<DocSectionGenerator> = [
  projectOverviewGenerator,
  architectureGenerator,
  fileDocumentationGenerator,
  functionDocumentationGenerator,
  classDocumentationGenerator,
  apiDocumentationGenerator,
  dependencyDocumentationGenerator,
  relationshipsDocumentationGenerator,
];

export const defaultDiagramGenerators: ReadonlyArray<DiagramGenerator> = [
  architectureDiagramGenerator,
  classDiagramGenerator,
  dependencyDiagramGenerator,
  functionRelationshipDiagramGenerator,
  flowchartDiagramGenerator,
];

/**
 * Orchestrates modular section and diagram generators with fault isolation.
 * Never executes uploaded source code; collects structured errors per section
 * so one failing generator does not crash the entire documentation bundle.
 */
export function runDocumentationGenerators(
  input: DocumentationGenerationInput,
  sectionGenerators: ReadonlyArray<DocSectionGenerator>,
  diagramGenerators: ReadonlyArray<DiagramGenerator>
): DocumentationGenerationResult {
  const selected = resolveSelectedSections(input.sections);
  const docs: GeneratedDocDraft[] = [];
  const diagrams: GeneratedDiagramDraft[] = [];
  const errors: DocumentationGenerationError[] = [];
  const warnings: string[] = [];

  if (input.analysis.session.status === "partial") {
    warnings.push(
      `Source analysis session was partial (${input.analysis.session.metrics.failedFiles} failed, ${input.analysis.session.metrics.unsupportedFiles} unsupported). Documentation reflects analyzed files only.`
    );
  }

  let succeededSteps = 0;
  let failedSteps = 0;

  for (const generator of sectionGenerators) {
    if (!selected[generator.id]) continue;
    try {
      const produced = generator.generate(input);
      docs.push(...produced);
      succeededSteps++;
    } catch (error) {
      failedSteps++;
      errors.push({
        section: generator.id,
        message: error instanceof Error ? error.message : "Failed to generate documentation section.",
        recoverable: true,
      });
    }
  }

  if (selected.diagrams) {
    for (const diagGen of diagramGenerators) {
      try {
        const produced = diagGen.generate(input);
        diagrams.push(...produced);
        succeededSteps++;
      } catch (error) {
        failedSteps++;
        errors.push({
          section: `diagram:${diagGen.id}`,
          message: error instanceof Error ? error.message : "Failed to generate Mermaid diagram.",
          recoverable: true,
        });
      }
    }
  }

  let status: DocumentationGenerationResult["status"] = "completed";
  if (failedSteps > 0 && succeededSteps === 0) {
    status = "failed";
  } else if (failedSteps > 0 || input.analysis.session.status === "partial") {
    status = "partial";
  }

  return {
    status,
    docs: ensureUniqueSlugs(docs),
    diagrams,
    errors,
    warnings,
    generatedAt: new Date().toISOString(),
  };
}

export function generateDocumentation(
  input: DocumentationGenerationInput
): DocumentationGenerationResult {
  return runDocumentationGenerators(
    input,
    defaultSectionGenerators,
    defaultDiagramGenerators
  );
}
