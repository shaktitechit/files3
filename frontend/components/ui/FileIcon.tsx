import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
} from 'lucide-react';
import { getFileKind } from '@/lib/format';

export function FileIcon({
  mimeType,
  name,
  size = 20,
  className = '',
}: {
  mimeType: string;
  name?: string;
  size?: number;
  className?: string;
}) {
  const kind = getFileKind(mimeType, name);
  const cls = `file-type-icon kind-${kind} ${className}`.trim();
  switch (kind) {
    case 'image':
      return <FileImage size={size} className={cls} aria-hidden />;
    case 'pdf':
      return <FileText size={size} className={cls} aria-hidden />;
    case 'video':
      return <FileVideo size={size} className={cls} aria-hidden />;
    case 'audio':
      return <FileAudio size={size} className={cls} aria-hidden />;
    case 'archive':
      return <FileArchive size={size} className={cls} aria-hidden />;
    case 'code':
      return <FileCode2 size={size} className={cls} aria-hidden />;
    case 'doc':
      return <FileSpreadsheet size={size} className={cls} aria-hidden />;
    default:
      return <File size={size} className={cls} aria-hidden />;
  }
}
