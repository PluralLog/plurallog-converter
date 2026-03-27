'use client';

// plurallog-converter/src/app/page.tsx
//
// main converter page. handles file upload, conversion, and result display.
// supports both importing TO PluralLog and exporting FROM PluralLog.
// everything runs client-side - your data never leaves your device.

import { useState } from 'react';
import { FileDropzone } from '@/components/FileDropzone';
import { ConversionResults } from '@/components/ConversionResults';
import { 
  autoImport, 
  exportTo,
  getAvailableImports, 
  getAvailableExports,
  Format,
  CommandResult,
} from '@/lib/commands';
import { PluralLogExport } from '@/lib/types/plurallog';

type Mode = 'import' | 'export';

type ConversionState = 
  | { stage: 'idle' }
  | { stage: 'error'; message: string }
  | { stage: 'select_export_format'; data: PluralLogExport; filename: string }
  | { stage: 'complete'; result: CommandResult<unknown>; sourceFormat: Format; targetFormat: Format; filename: string; outputFilename: string };

export default function Home() {
  const [state, setState] = useState<ConversionState>({ stage: 'idle' });
  const [mode, setMode] = useState<Mode>('import');

  const handleFileLoaded = (data: unknown, filename: string) => {
    if (mode === 'import') {
      // importing from other format to PluralLog
      const result = autoImport(data);
      setState({ 
        stage: 'complete', 
        result, 
        sourceFormat: result.detectedFormat,
        targetFormat: 'plurallog',
        filename,
        outputFilename: 'plurallog_import.json',
      });
    } else {
      // exporting from PluralLog to other format
      // first validate it's a PluralLog file
      if (!isPluralLogFile(data)) {
        setState({ 
          stage: 'error', 
          message: 'This doesn\'t look like a PluralLog export. For exporting, upload a file exported from PluralLog (Settings > Data > Export).' 
        });
        return;
      }
      // show format selection
      setState({ 
        stage: 'select_export_format', 
        data: data as PluralLogExport, 
        filename 
      });
    }
  };

  const handleExportFormat = (targetFormat: Format, data: PluralLogExport, filename: string) => {
    const result = exportTo(data, targetFormat);
    const ext = targetFormat === 'pluralkit' ? 'pk' : targetFormat === 'simplyplural' ? 'sp' : targetFormat;
    setState({
      stage: 'complete',
      result,
      sourceFormat: 'plurallog',
      targetFormat,
      filename,
      outputFilename: `plurallog_export_${ext}.json`,
    });
  };

  const handleError = (message: string) => {
    setState({ stage: 'error', message });
  };

  const handleReset = () => {
    setState({ stage: 'idle' });
  };

  const importFormats = getAvailableImports();
  const exportFormats = getAvailableExports();

  return (
    <main className="container">
      <header className="header">
        <h1>PluralLog Converter</h1>
        <p className="header-subtitle">
          Convert between PluralLog and other plural system apps
        </p>
      </header>

      {state.stage === 'idle' && (
        <>
          {/* Mode toggle */}
          <div className="card" style={{ padding: '0.75rem' }}>
            <div className="flex gap-1">
              <button
                className={`btn ${mode === 'import' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setMode('import')}
                style={{ flex: 1 }}
              >
                Import to PluralLog
              </button>
              <button
                className={`btn ${mode === 'export' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setMode('export')}
                style={{ flex: 1 }}
              >
                Export from PluralLog
              </button>
            </div>
          </div>

          <FileDropzone
            onFileLoaded={handleFileLoaded}
            onError={handleError}
          />

          {mode === 'import' ? (
            <>
              <div className="card mt-3">
                <h2>Import From</h2>
                <p>Supported formats for importing into PluralLog:</p>
                <ul style={{ listStyle: 'none', marginTop: '1rem' }}>
                  {importFormats.map(c => (
                    <li key={c.format} className="flex items-center gap-2 mb-1">
                      <span className="status-badge status-success" style={{ padding: '0.125rem 0.5rem' }}>
                        <CheckIcon />
                      </span>
                      <span>
                        <strong>{c.name.replace('Import from ', '')}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="card">
                <h2>How to Import</h2>
                <ol style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)' }}>
                  <li style={{ marginBottom: '0.5rem' }}>
                    Export your data from your current app
                  </li>
                  <li style={{ marginBottom: '0.5rem' }}>
                    Drop the exported .json file above
                  </li>
                  <li style={{ marginBottom: '0.5rem' }}>
                    Download the converted PluralLog file
                  </li>
                  <li>
                    Import into PluralLog: Settings &gt; Data &gt; Import
                  </li>
                </ol>
              </div>
            </>
          ) : (
            <>
              <div className="card mt-3">
                <h2>Export To</h2>
                <p>Export your PluralLog data to these formats:</p>
                <ul style={{ listStyle: 'none', marginTop: '1rem' }}>
                  {exportFormats.map(c => (
                    <li key={c.format} className="flex items-center gap-2 mb-1">
                      <span className="status-badge status-success" style={{ padding: '0.125rem 0.5rem' }}>
                        <CheckIcon />
                      </span>
                      <span>
                        <strong>{c.name.replace('Export to ', '')}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="card">
                <h2>How to Export</h2>
                <ol style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)' }}>
                  <li style={{ marginBottom: '0.5rem' }}>
                    Export your data from PluralLog: Settings &gt; Data &gt; Export
                  </li>
                  <li style={{ marginBottom: '0.5rem' }}>
                    Drop the exported .json file above
                  </li>
                  <li style={{ marginBottom: '0.5rem' }}>
                    Choose your target format
                  </li>
                  <li>
                    Download and import into the other app
                  </li>
                </ol>
              </div>
            </>
          )}

          <div className="card" style={{ background: 'var(--accent-dim)', borderColor: 'var(--accent)' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <LockIcon />
              Privacy First
            </h2>
            <p style={{ marginBottom: 0 }}>
              All conversion happens entirely in your browser. Your data never leaves your device 
              and is never sent to any server. This page works completely offline once loaded.
            </p>
          </div>
        </>
      )}

      {state.stage === 'error' && (
        <div className="card">
          <div className="flex items-center gap-2 mb-2">
            <span className="status-badge status-error">
              <WarningIcon />
              Error
            </span>
          </div>
          <p style={{ color: 'var(--danger)' }}>{state.message}</p>
          <button className="btn btn-secondary mt-2" onClick={handleReset}>
            Try Again
          </button>
        </div>
      )}

      {state.stage === 'select_export_format' && (
        <div className="card">
          <h2>Choose Export Format</h2>
          <p className="mb-3">Select which format to export your PluralLog data to:</p>
          <div className="flex flex-col gap-2">
            {exportFormats.map(c => (
              <button
                key={c.format}
                className="btn btn-secondary"
                onClick={() => handleExportFormat(c.format, state.data, state.filename)}
                style={{ justifyContent: 'flex-start' }}
              >
                <ArrowRightIcon />
                {c.name}
              </button>
            ))}
          </div>
          <button className="btn btn-secondary mt-3" onClick={handleReset} style={{ opacity: 0.7 }}>
            Cancel
          </button>
        </div>
      )}

      {state.stage === 'complete' && (
        <ConversionResults
          result={state.result}
          sourceFormat={state.sourceFormat}
          targetFormat={state.targetFormat}
          filename={state.filename}
          outputFilename={state.outputFilename}
          onReset={handleReset}
        />
      )}

      <footer className="footer">
        <p>
          Built for <a href="https://plurallog.app" target="_blank" rel="noopener noreferrer">PluralLog</a>
          {' '}&middot;{' '}
          <a href="https://github.com/plurallog/converter" target="_blank" rel="noopener noreferrer">
            Source Code
          </a>
        </p>
        <p className="mt-1">
          Not affiliated with Simply Plural, PluralKit, or any other apps.
        </p>
      </footer>
    </main>
  );
}

// helper to check if data looks like a PluralLog export
function isPluralLogFile(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  
  // check for PluralLog-specific structure
  const plKeys = ['members', 'switchEvents', 'journal', 'config', 'frontMessages', 'folders'];
  const present = plKeys.filter(k => k in obj);
  
  if (present.length >= 2) {
    if ('members' in obj && Array.isArray(obj.members) && obj.members.length > 0) {
      const first = obj.members[0] as Record<string, unknown>;
      // PluralLog uses 'id' + 'customFields' (string), not '_id' or 'uuid'
      if ('id' in first && !('_id' in first) && !('uuid' in first)) {
        return true;
      }
    }
    if ('switchEvents' in obj && Array.isArray(obj.switchEvents) && obj.switchEvents.length > 0) {
      const first = obj.switchEvents[0] as Record<string, unknown>;
      if ('memberId' in first) {
        return true;
      }
    }
    // if it has config and at least one other PL key, probably PL
    if ('config' in obj && present.length >= 2) {
      return true;
    }
  }
  
  return false;
}

// small icon components used on this page
function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}
