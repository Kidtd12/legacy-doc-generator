import type {
  DiagramGenerator,
  DocumentationGenerationInput,
  GeneratedDiagramDraft,
} from "@/lib/documentation/types";
import {
  MERMAID_LIMITS,
  sanitizeMermaidIdentifier,
} from "@/lib/documentation/utils/mermaid";

function visibilitySymbol(visibility: string): string {
  if (visibility === "private") return "-";
  if (visibility === "protected") return "#";
  return "+";
}

export const classDiagramGenerator: DiagramGenerator = {
  id: "class-diagram",
  diagramType: "class_diagram",
  generate(input: DocumentationGenerationInput): GeneratedDiagramDraft[] {
    const classes = input.analysis.components.filter((c) => c.componentType === "class");
    const interfaces = input.analysis.components.filter((c) => c.componentType === "interface");

    if (classes.length === 0 && interfaces.length === 0) {
      return [];
    }

    const lines: string[] = ["classDiagram"];
    const includedIds = new Map<string, string>();
    const cappedClasses = classes.slice(0, MERMAID_LIMITS.MAX_CLASS_NODES);
    const remainingSlots = Math.max(0, MERMAID_LIMITS.MAX_CLASS_NODES - cappedClasses.length);
    const cappedInterfaces = interfaces.slice(0, remainingSlots);

    const uniqueSafeId = (rawName: string): string => {
      const existing = includedIds.get(rawName);
      if (existing) return existing;
      let candidate = sanitizeMermaidIdentifier(rawName);
      let suffix = 2;
      const usedValues = new Set(includedIds.values());
      while (usedValues.has(candidate)) {
        candidate = `${sanitizeMermaidIdentifier(rawName)}_${suffix++}`;
      }
      includedIds.set(rawName, candidate);
      return candidate;
    };

    for (const iface of cappedInterfaces) {
      const id = uniqueSafeId(iface.name);
      lines.push(`  class ${id} {`);
      lines.push("    <<interface>>");
      lines.push("  }");
    }

    for (const cls of cappedClasses) {
      const id = uniqueSafeId(cls.name);
      const props = input.analysis.components
        .filter((c) => c.parentComponentId === cls.id && c.componentType === "property")
        .slice(0, 8);
      const methods = input.analysis.components
        .filter(
          (c) =>
            c.parentComponentId === cls.id &&
            (c.componentType === "method" || c.componentType === "constructor")
        )
        .slice(0, 10);

      lines.push(`  class ${id} {`);
      if (cls.isAbstract) lines.push("    <<abstract>>");
      for (const p of props) {
        const cleanName = sanitizeMermaidIdentifier(p.name);
        lines.push(`    ${visibilitySymbol(p.visibility)}${cleanName}`);
      }
      for (const mt of methods) {
        const cleanName = sanitizeMermaidIdentifier(mt.name);
        lines.push(`    ${visibilitySymbol(mt.visibility)}${cleanName}()`);
      }
      lines.push("  }");
    }

    // Inheritance & implements edges
    const edges = new Set<string>();
    for (const cls of cappedClasses) {
      const src = uniqueSafeId(cls.name);
      if (cls.extendsName) {
        const baseClean = cls.extendsName.split("<")[0].trim();
        const baseId = uniqueSafeId(baseClean);
        edges.add(`  ${baseId} <|-- ${src}`);
      }
      for (const impl of cls.implementsNames) {
        const implClean = impl.split("<")[0].trim();
        const implId = uniqueSafeId(implClean);
        edges.add(`  ${implId} <|.. ${src}`);
      }
    }

    for (const iface of cappedInterfaces) {
      const src = uniqueSafeId(iface.name);
      for (const ext of iface.implementsNames) {
        const extClean = ext.split("<")[0].trim();
        const extId = uniqueSafeId(extClean);
        edges.add(`  ${extId} <|-- ${src}`);
      }
    }

    lines.push(...edges);

    const truncated =
      classes.length + interfaces.length > MERMAID_LIMITS.MAX_CLASS_NODES;

    return [
      {
        diagramType: "class_diagram",
        sourceFileId: null,
        componentId: null,
        title: "Class & Interface Diagram",
        mermaidCode: lines.join("\n"),
        description: truncated
          ? `Showing first ${MERMAID_LIMITS.MAX_CLASS_NODES} of ${classes.length + interfaces.length} classes/interfaces for readability.`
          : `Shows ${cappedClasses.length} class(es) and ${cappedInterfaces.length} interface(s) with static inheritance and implementation links.`,
      },
    ];
  },
};
