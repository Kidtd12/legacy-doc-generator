import JSZip from "jszip";
import {
  UPLOAD_LIMITS,
  isZipFile,
  stripCommonZipRoot,
  validateRelativePath,
  validateSourceFileBuffer,
} from "@/lib/uploads/validator";
import {
  getExistingPathsMap,
  insertSourceFileTransactional,
  replaceSourceFileTransactional,
} from "@/lib/db/repositories/files";
import { syncProjectUploadStatus } from "@/lib/db/repositories/projects";
import { recordActivity } from "@/lib/db/repositories/activity";
import { AppError } from "@/lib/errors";
import type { DuplicateStrategy } from "@/lib/validation/projects";
import type { ProjectSummary, UploadResultSummary } from "@/types/domain";

interface CandidateEntry {
  rawPath: string;
  mimeType: string | null;
  getBuffer: () => Promise<Buffer>;
}

export async function processProjectUpload(input: {
  project: ProjectSummary;
  userId: number;
  files: File[];
  relativePaths: string[];
  duplicateStrategy: DuplicateStrategy;
}): Promise<UploadResultSummary> {
  if (input.files.length === 0) {
    throw new AppError("Please select at least one file or ZIP archive to upload.", 400, "NO_FILES");
  }

  const summary: UploadResultSummary = {
    uploaded: [],
    replaced: [],
    skipped: [],
    ignored: [],
    rejected: [],
    totalStored: input.project.fileCount,
  };

  const candidates: CandidateEntry[] = [];
  let estimatedTotalBytes = 0;

  for (let i = 0; i < input.files.length; i++) {
    const file = input.files[i];
    const suppliedPath = (input.relativePaths[i] || file.name || "").trim();

    if (isZipFile(file.name, file.type)) {
      if (file.size > UPLOAD_LIMITS.MAX_ZIP_UPLOAD_BYTES) {
        summary.rejected.push({
          path: file.name,
          reason: `ZIP archive exceeds ${(UPLOAD_LIMITS.MAX_ZIP_UPLOAD_BYTES / 1024 / 1024).toFixed(0)} MB compressed limit.`,
        });
        continue;
      }

      const zipArrayBuf = await file.arrayBuffer();
      const zipBuffer = Buffer.from(zipArrayBuf);
      let archive: JSZip;
      try {
        archive = await JSZip.loadAsync(zipBuffer, { checkCRC32: true });
      } catch {
        summary.rejected.push({
          path: file.name,
          reason: "Invalid or corrupted ZIP archive.",
        });
        continue;
      }

      const fileEntries = Object.values(archive.files).filter((entry) => !entry.dir);
      if (fileEntries.length > UPLOAD_LIMITS.MAX_FILES_PER_UPLOAD) {
        throw new AppError(
          `ZIP archive contains ${fileEntries.length} files, exceeding the ${UPLOAD_LIMITS.MAX_FILES_PER_UPLOAD}-file limit per upload.`,
          400,
          "TOO_MANY_FILES"
        );
      }

      // Normalize ZIP paths and optionally strip a single wrapper root folder.
      const normalizedZipPaths = fileEntries.map((entry) => {
        let name = entry.name.replaceAll("\\", "/");
        while (name.startsWith("./")) name = name.slice(2);
        return name;
      });

      const hasTraversalBeforeStrip = normalizedZipPaths.some(
        (p) => p.startsWith("/") || /^[a-zA-Z]:/.test(p) || p.split("/").includes("..")
      );

      const effectivePaths = hasTraversalBeforeStrip
        ? normalizedZipPaths
        : stripCommonZipRoot(normalizedZipPaths);

      let zipUncompressedAccum = 0;

      for (let j = 0; j < fileEntries.length; j++) {
        const entry = fileEntries[j];
        const entryPath = effectivePaths[j] || entry.name;

        // Read metadata safely for ZIP bomb check before extracting.
        const rawEntry = entry as JSZip.JSZipObject & {
          _data?: { uncompressedSize?: number; compressedSize?: number };
        };
        const declaredUncompressed = Number(rawEntry._data?.uncompressedSize ?? 0);
        const declaredCompressed = Number(rawEntry._data?.compressedSize ?? 0);

        if (
          declaredUncompressed > 1024 * 1024 &&
          declaredCompressed > 0 &&
          declaredUncompressed / declaredCompressed > UPLOAD_LIMITS.MAX_ZIP_COMPRESSION_RATIO
        ) {
          summary.rejected.push({
            path: entryPath,
            reason: "Rejected suspected ZIP bomb (abnormal compression ratio).",
          });
          continue;
        }

        if (zipUncompressedAccum + declaredUncompressed > UPLOAD_LIMITS.MAX_TOTAL_UNCOMPRESSED_BYTES) {
          summary.rejected.push({
            path: entryPath,
            reason: `Exceeded ${(UPLOAD_LIMITS.MAX_TOTAL_UNCOMPRESSED_BYTES / 1024 / 1024).toFixed(0)} MB extracted archive limit.`,
          });
          continue;
        }

        zipUncompressedAccum += declaredUncompressed;

        candidates.push({
          rawPath: entryPath,
          mimeType: null,
          getBuffer: async () => Buffer.from(await entry.async("uint8array")),
        });
      }
    } else {
      candidates.push({
        rawPath: suppliedPath || file.name,
        mimeType: file.type ? file.type.slice(0, 128) : null,
        getBuffer: async () => Buffer.from(await file.arrayBuffer()),
      });
    }
  }

  if (candidates.length > UPLOAD_LIMITS.MAX_FILES_PER_UPLOAD) {
    throw new AppError(
      `Upload contains ${candidates.length} files, exceeding the ${UPLOAD_LIMITS.MAX_FILES_PER_UPLOAD}-file limit per request.`,
      400,
      "TOO_MANY_FILES"
    );
  }

  const existingPaths = await getExistingPathsMap(input.project.id);
  let currentFileCount = existingPaths.size;

  for (const candidate of candidates) {
    const pathCheck = validateRelativePath(candidate.rawPath);
    if (!pathCheck.ok) {
      summary.rejected.push({ path: candidate.rawPath, reason: pathCheck.reason });
      continue;
    }

    if (pathCheck.ignoredReason) {
      summary.ignored.push({ path: pathCheck.relativePath, reason: pathCheck.ignoredReason });
      continue;
    }

    let buffer: Buffer;
    try {
      buffer = await candidate.getBuffer();
    } catch {
      summary.rejected.push({
        path: pathCheck.relativePath,
        reason: "Failed to read file bytes.",
      });
      continue;
    }

    estimatedTotalBytes += buffer.byteLength;
    if (estimatedTotalBytes > UPLOAD_LIMITS.MAX_TOTAL_UNCOMPRESSED_BYTES) {
      summary.rejected.push({
        path: pathCheck.relativePath,
        reason: `Total upload size exceeds ${(UPLOAD_LIMITS.MAX_TOTAL_UNCOMPRESSED_BYTES / 1024 / 1024).toFixed(0)} MB limit.`,
      });
      continue;
    }

    const contentCheck = validateSourceFileBuffer(buffer);
    if (!contentCheck.ok) {
      summary.rejected.push({ path: pathCheck.relativePath, reason: contentCheck.reason });
      continue;
    }

    const existingId = existingPaths.get(pathCheck.relativePath);
    if (existingId !== undefined) {
      if (input.duplicateStrategy === "skip") {
        summary.skipped.push({
          path: pathCheck.relativePath,
          reason: "A file already exists at this path (skipped).",
        });
        continue;
      }
      if (input.duplicateStrategy === "error") {
        summary.rejected.push({
          path: pathCheck.relativePath,
          reason: "Duplicate file path already exists in this project.",
        });
        continue;
      }

      await replaceSourceFileTransactional(existingId, {
        projectId: input.project.id,
        relativePath: pathCheck.relativePath,
        filename: pathCheck.filename,
        extension: pathCheck.extension,
        language: pathCheck.language,
        mimeType: candidate.mimeType,
        sizeBytes: contentCheck.sizeBytes,
        lineCount: contentCheck.lineCount,
        sha256Hash: contentCheck.sha256Hash,
        content: contentCheck.content,
      });

      summary.replaced.push({
        path: pathCheck.relativePath,
        sizeBytes: contentCheck.sizeBytes,
        language: pathCheck.language,
      });
      continue;
    }

    if (currentFileCount >= UPLOAD_LIMITS.MAX_FILES_PER_PROJECT) {
      summary.rejected.push({
        path: pathCheck.relativePath,
        reason: `Project file limit (${UPLOAD_LIMITS.MAX_FILES_PER_PROJECT} files) reached.`,
      });
      continue;
    }

    const insertedId = await insertSourceFileTransactional({
      projectId: input.project.id,
      relativePath: pathCheck.relativePath,
      filename: pathCheck.filename,
      extension: pathCheck.extension,
      language: pathCheck.language,
      mimeType: candidate.mimeType,
      sizeBytes: contentCheck.sizeBytes,
      lineCount: contentCheck.lineCount,
      sha256Hash: contentCheck.sha256Hash,
      content: contentCheck.content,
    });

    existingPaths.set(pathCheck.relativePath, insertedId);
    currentFileCount++;
    summary.uploaded.push({
      path: pathCheck.relativePath,
      sizeBytes: contentCheck.sizeBytes,
      language: pathCheck.language,
    });
  }

  summary.totalStored = currentFileCount;
  await syncProjectUploadStatus(input.project.id);

  const mutatedCount = summary.uploaded.length + summary.replaced.length;
  if (mutatedCount > 0) {
    await recordActivity({
      userId: input.userId,
      projectId: input.project.id,
      action: "files_uploaded",
      description: `Uploaded ${summary.uploaded.length} and replaced ${summary.replaced.length} source file(s) in ${input.project.name}`,
      metadata: {
        uploaded: summary.uploaded.length,
        replaced: summary.replaced.length,
        skipped: summary.skipped.length,
        rejected: summary.rejected.length,
      },
    }).catch(() => undefined);
  }

  return summary;
}
