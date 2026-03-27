'use client';

// plurallog-converter/src/components/FileDropzone.tsx
//
// drag-and-drop file upload component. accepts JSON files only.
// all processing happens client-side for privacy.

import { useState, useCallback, useRef } from 'react';

interface FileDropzoneProps {
  onFileLoaded: (data: unknown, filename: string) => void;
  onError: (error: string) => void;
  disabled?: boolean;
}

export function FileDropzone({ onFileLoaded, onError, disabled }: FileDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    if (!file.name.endsWith('.json')) {
      onError('Please upload a JSON file');
      return;
    }

    setIsLoading(true);
    
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      onFileLoaded(data, file.name);
    } catch (err) {
      if (err instanceof SyntaxError) {
        onError('Invalid JSON file. Make sure the file is not corrupted.');
      } else {
        onError('Failed to read file. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [onFileLoaded, onError]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) {
      setIsDragging(true);
    }
  }, [disabled]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (disabled) return;

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  }, [disabled, handleFile]);

  const handleClick = useCallback(() => {
    if (!disabled && inputRef.current) {
      inputRef.current.click();
    }
  }, [disabled]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFile(files[0]);
    }
    // reset input so the same file can be selected again
    e.target.value = '';
  }, [handleFile]);

  return (
    <div
      className={`dropzone ${isDragging ? 'dragover' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && handleClick()}
      aria-label="Upload file"
    >
      <input
        ref={inputRef}
        type="file"
        accept=".json"
        onChange={handleInputChange}
        style={{ display: 'none' }}
        disabled={disabled}
      />
      
      {isLoading ? (
        <div className="flex flex-col items-center gap-2">
          <div className="spinner" />
          <p className="dropzone-text">Reading file...</p>
        </div>
      ) : (
        <>
          <div className="dropzone-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>
          <p className="dropzone-text">
            Drop your export file here, or click to browse
          </p>
          <p className="dropzone-hint">
            Supports Simply Plural exports (.json)
          </p>
        </>
      )}
    </div>
  );
}
