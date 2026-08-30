import React, { useRef, useState, useCallback } from 'react';

interface FileUploaderProps {
  label: string;
  description?: string;
  accept?: string;
  onFileSelect: (file: File) => void;
  preview?: string | null;
  onRemove?: () => void;
  maxSizeMB?: number;
}

export const FileUploader: React.FC<FileUploaderProps> = ({
  label,
  description,
  accept,
  onFileSelect,
  preview,
  onRemove,
  maxSizeMB = 5,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateFile = useCallback(
    (file: File): boolean => {
      if (accept) {
        const acceptedExtensions = accept.split(',').map((a) => a.trim().toLowerCase());
        const fileName = file.name.toLowerCase();
        const matchesExt = acceptedExtensions.some((ext) => {
          if (ext.startsWith('.')) return fileName.endsWith(ext);
          const mimeParts = ext.split('/');
          if (mimeParts.length === 2 && mimeParts[1] === '*') {
            return file.type.startsWith(mimeParts[0] + '/');
          }
          return file.type === ext;
        });
        if (!matchesExt) {
          setError('Type de fichier non autorisé');
          return false;
        }
      }
      if (file.size > maxSizeMB * 1024 * 1024) {
        setError(`Le fichier ne doit pas dépasser ${maxSizeMB} Mo`);
        return false;
      }
      setError(null);
      return true;
    },
    [accept, maxSizeMB]
  );

  const handleFile = useCallback(
    (file: File) => {
      if (validateFile(file)) {
        onFileSelect(file);
      }
    },
    [validateFile, onFileSelect]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  return (
    <div>
      <p className="text-sm font-medium text-gray-700 mb-1">{label}</p>
      {description && <p className="text-sm text-campus-gray-dark mb-2">{description}</p>}

      {preview ? (
        <div className="border border-gray-200 rounded-lg p-4">
          <img src={preview} alt="Aperçu" className="max-h-40 rounded" />
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="text-sm text-campus-blue hover:underline"
            >
              Remplacer
            </button>
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                className="text-sm text-red-500 hover:underline"
              >
                Supprimer
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
          className={[
            'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors duration-150',
            isDragging
              ? 'border-campus-blue bg-campus-blue/5'
              : 'border-gray-300 hover:border-campus-blue/50',
          ].join(' ')}
        >
          <svg className="mx-auto mb-2 text-gray-400" width="32" height="32" viewBox="0 0 32 32" fill="none">
            <path d="M16 20V6M16 6l-5 5M16 6l5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M6 22v2a2 2 0 002 2h16a2 2 0 002-2v-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="text-sm text-gray-600">
            Cliquez ou glissez-déposez un fichier ici
          </p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleChange}
        className="hidden"
      />
      {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
    </div>
  );
};
