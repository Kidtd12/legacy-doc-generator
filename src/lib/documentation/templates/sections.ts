import { formatCodeSpan } from "@/lib/documentation/utils/markdown";

export function formatDocHeader(input: {
  title: string;
  subtitle?: string;
  sessionPublicId: string;
  generatedAt: string;
}): string {
  const lines = [`# ${input.title}`];
  if (input.subtitle) {
    lines.push("", input.subtitle);
  }
  lines.push(
    "",
    `> **Source basis:** Generated strictly from static AST analysis session ${formatCodeSpan(input.sessionPublicId.slice(0, 8))} on ${input.generatedAt.slice(0, 10)}. Runtime behavior that cannot be determined statically is marked explicitly rather than inferred.`
  );
  return lines.join("\n");
}

export function formatSourceLocation(
  filePath: string,
  startLine?: number,
  endLine?: number
): string {
  if (!startLine) return formatCodeSpan(filePath);
  const range = endLine && endLine !== startLine ? `${startLine}-${endLine}` : `${startLine}`;
  return formatCodeSpan(`${filePath}:${range}`);
}

export function formatEmptySection(reason: string): string {
  return `> _${reason}_`;
}

export function formatFactNotice(
  detectedFacts: string[],
  limitations: string[] = []
): string {
  const lines: string[] = ["### Static Analysis Evidence"];
  for (const fact of detectedFacts) {
    lines.push(`- **Detected:** ${fact}`);
  }
  for (const limit of limitations) {
    lines.push(`- **Limitation:** ${limit}`);
  }
  return lines.join("\n");
}
