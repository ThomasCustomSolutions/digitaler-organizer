import { File, FileArchive, FileImage, FileSpreadsheet, FileText, FileVideo, FileAudio } from "lucide-react";

export function FileIcon({ mimeType, className = "size-5" }: { mimeType: string; className?: string }) {
  const Icon = mimeType.startsWith("image/")
    ? FileImage
    : mimeType.startsWith("video/")
      ? FileVideo
      : mimeType.startsWith("audio/")
        ? FileAudio
        : /pdf|word|text|document/.test(mimeType)
          ? FileText
          : /sheet|excel|csv/.test(mimeType)
            ? FileSpreadsheet
            : /zip|compressed|tar/.test(mimeType)
              ? FileArchive
              : File;
  return <Icon className={className} />;
}
