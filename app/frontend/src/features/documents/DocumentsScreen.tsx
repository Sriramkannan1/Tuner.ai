import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  FileText,
  RefreshCw,
  Trash2,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import type { Project, SourceDocument } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { formatBytes } from '../../utils/format';

interface DocumentsScreenProps {
  project: Project | null;
  documents: SourceDocument[];
  onUpload: (files: File[]) => Promise<void>;
  onReprocess: (docId: string) => Promise<void>;
  onDelete: (docId: string) => Promise<void>;
  onNextStage: () => void;
  onCreateProject: () => void;
}

export const DocumentsScreen: React.FC<DocumentsScreenProps> = ({
  project,
  documents,
  onUpload,
  onReprocess,
  onDelete,
  onNextStage,
  onCreateProject,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!project) {
    return (
      <div className="glass-surface rounded-3xl p-10 text-center space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Select or create a project first</h2>
        <p className="text-sm text-slate-600">Documents belong to a local project workspace.</p>
        <button
          type="button"
          onClick={onCreateProject}
          className="rounded-full bg-[#0f172a] text-white px-5 py-2 text-sm font-medium cursor-pointer"
        >
          Create New Project
        </button>
      </div>
    );
  }

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      await onUpload(Array.from(fileList));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const extractedCount = documents.filter((d) => d.processing_status === 'extracted').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Add Documents</h1>
          <p className="text-sm text-slate-600">
            Import source files for <strong>{project.name}</strong>. Originals stay untouched on your device.
          </p>
        </div>

        <button
          type="button"
          disabled={extractedCount === 0}
          onClick={onNextStage}
          className="inline-flex items-center gap-2 rounded-full bg-[#0b57d0] hover:bg-[#0947b0] disabled:opacity-40 text-white px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
        >
          <span>Prepare Dataset</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`glass-surface rounded-3xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
          dragging ? 'border-[#0b57d0] bg-blue-50/50' : 'border-slate-300/80 hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
        <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-blue-50 text-[#0b57d0] flex items-center justify-center">
          <UploadCloud className="h-6 w-6" />
        </div>
        <div className="text-sm font-semibold text-slate-900">
          {uploading ? 'Uploading and extracting text...' : 'Drop files here or click to browse'}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Accepted formats: <strong>PDF, DOCX, TXT, Markdown</strong> · Maximum 50 MB per file
        </p>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 flex items-start gap-2.5 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Document List */}
      <div className="glass-surface rounded-3xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/60 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">
            Imported Sources ({documents.length})
          </span>
          <span className="text-xs text-slate-500 tabular-nums">{extractedCount} extracted ready</span>
        </div>

        {documents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No documents added yet. Upload a PDF, DOCX, TXT, or Markdown file above.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/60">
            {documents.map((doc) => {
              const tone =
                doc.processing_status === 'extracted'
                  ? 'success'
                  : doc.processing_status === 'warning'
                    ? 'warning'
                    : doc.processing_status === 'failed'
                      ? 'error'
                      : 'info';
              return (
                <div key={doc.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="h-9 w-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="h-4 w-4 text-slate-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 truncate">{doc.original_name}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {formatBytes(doc.size_bytes)}
                        {doc.page_count > 0 && ` · ${doc.page_count} page${doc.page_count === 1 ? '' : 's'}`}
                        {doc.char_count > 0 && ` · ${doc.char_count.toLocaleString()} chars`}
                        {doc.extraction_method && ` · ${doc.extraction_method}`}
                      </div>
                      {doc.warning_message && (
                        <p className="mt-1 text-xs text-amber-700">{doc.warning_message}</p>
                      )}
                      {doc.error_message && (
                        <p className="mt-1 text-xs text-red-600">{doc.error_message}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <StatusBadge
                      tone={tone}
                      label={
                        doc.processing_status === 'extracted'
                          ? 'Extracted'
                          : doc.processing_status === 'warning'
                            ? 'Warning'
                            : doc.processing_status === 'failed'
                              ? 'Failed'
                              : 'Pending'
                      }
                      compact
                    />
                    <button
                      type="button"
                      title="Retry extraction"
                      onClick={() => onReprocess(doc.id)}
                      className="h-8 w-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-white/90 hover:text-slate-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Remove document"
                      onClick={() => onDelete(doc.id)}
                      className="h-8 w-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
