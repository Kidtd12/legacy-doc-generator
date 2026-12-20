import { JsTsAnalyzer } from "@/lib/analyzer/adapters/js-ts";
import type { LanguageAnalyzer, SupportedLanguage } from "@/lib/analyzer/types";

/**
 * Extensible registry mapping supported languages to AST analyzer adapters.
 * Future milestones or plugins can register Python, Java, C#, or PHP analyzers here.
 */
export class AnalyzerRegistry {
  private readonly analyzers = new Map<SupportedLanguage, LanguageAnalyzer>();

  public register(analyzer: LanguageAnalyzer): void {
    for (const lang of analyzer.supportedLanguages) {
      this.analyzers.set(lang, analyzer);
    }
  }

  public getAnalyzer(language: SupportedLanguage): LanguageAnalyzer | null {
    return this.analyzers.get(language) ?? null;
  }

  public listSupportedLanguages(): SupportedLanguage[] {
    return Array.from(this.analyzers.keys());
  }

  public listRegisteredAdapters(): Array<{
    id: string;
    displayName: string;
    supportedLanguages: ReadonlyArray<SupportedLanguage>;
  }> {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      displayName: string;
      supportedLanguages: ReadonlyArray<SupportedLanguage>;
    }> = [];
    for (const adapter of this.analyzers.values()) {
      if (seen.has(adapter.id)) continue;
      seen.add(adapter.id);
      list.push({
        id: adapter.id,
        displayName: adapter.displayName,
        supportedLanguages: adapter.supportedLanguages,
      });
    }
    return list;
  }
}

export function createDefaultAnalyzerRegistry(): AnalyzerRegistry {
  const registry = new AnalyzerRegistry();
  registry.register(new JsTsAnalyzer());
  return registry;
}

export const defaultAnalyzerRegistry = createDefaultAnalyzerRegistry();
