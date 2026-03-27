'use client';

// plurallog-converter/src/components/ConversionResults.tsx
//
// displays the results of a conversion: stats, warnings, and download button.
// supports both import (to PluralLog) and export (from PluralLog) modes.

import { useState } from 'react';
import { CommandResult, CommandStats, CommandWarning } from '@/lib/commands/types';

interface ConversionResultsProps {
  result: CommandResult<unknown>;
  sourceFormat: string;
  targetFormat: string;
  filename: string;
  outputFilename?: string;
  onReset: () => void;
}

export function ConversionResults({ 
  result, 
  sourceFormat,
  targetFormat,
  filename,
  outputFilename,
  onReset 
}: ConversionResultsProps) {
  const [showWarnings, setShowWarnings] = useState(false);

  const handleDownload = () => {
    if (!result.data) return;

    const json = JSON.stringify(result.data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = outputFilename || 'converted_export.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const formatDisplayName = (format: string) => {
    switch (format) {
      case 'simplyplural': return 'Simply Plural';
      case 'pluralkit': return 'PluralKit';
      case 'plurallog': return 'PluralLog';
      default: return format;
    }
  };

  const isExport = sourceFormat === 'plurallog';
  const actionWord = isExport ? 'Exported' : 'Converted';

  if (!result.success) {
    return (
      <div className="card">
        <div className="flex items-center gap-2 mb-2">
          <span className="status-badge status-error">
            <WarningIcon />
            Conversion Failed
          </span>
        </div>
        
        <div className="mt-2">
          {result.errors.map((error, i) => (
            <p key={i} style={{ color: 'var(--danger)' }}>{error}</p>
          ))}
        </div>
        
        <button className="btn btn-secondary mt-3" onClick={onReset}>
          Try Another File
        </button>
      </div>
    );
  }

  const totalConverted = Object.values(result.stats).reduce(
    (sum, s) => sum + s.converted, 0
  );
  const totalSkipped = Object.values(result.stats).reduce(
    (sum, s) => sum + s.skipped, 0
  );

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="status-badge status-success">
            <CheckIcon />
            {actionWord} Successfully
          </span>
        </div>
        <span className="status-badge status-info">
          {formatDisplayName(sourceFormat)} to {formatDisplayName(targetFormat)}
        </span>
      </div>

      <p className="text-muted mb-2">
        {actionWord} <strong>{filename}</strong>
      </p>

      <StatsGrid stats={result.stats} />

      {result.warnings.length > 0 && (
        <div className="mt-3">
          <button
            className="collapsible-header"
            onClick={() => setShowWarnings(!showWarnings)}
          >
            <span>
              <span style={{ color: 'var(--warning)' }}>
                {result.warnings.length} warning{result.warnings.length !== 1 ? 's' : ''}
              </span>
              {' '}- some data may not have converted perfectly
            </span>
            <ChevronIcon rotated={showWarnings} />
          </button>
          
          {showWarnings && (
            <div className="mt-2">
              <WarningsList warnings={result.warnings} />
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 mt-3">
        <button className="btn btn-primary" onClick={handleDownload}>
          <DownloadIcon />
          Download {formatDisplayName(targetFormat)} File
        </button>
        <button className="btn btn-secondary" onClick={onReset}>
          Convert Another
        </button>
      </div>

      {!isExport && (
        <p className="text-muted mt-3" style={{ fontSize: '0.875rem' }}>
          Import this file in PluralLog: Settings &gt; Data &gt; Import
        </p>
      )}
    </div>
  );
}

function StatsGrid({ stats }: { stats: CommandStats }) {
  const items = [
    { label: 'Members', key: 'members' },
    { label: 'Switches', key: 'switchEvents' },
    { label: 'Messages', key: 'messages' },
    { label: 'Journal', key: 'journal' },
    { label: 'Fields', key: 'customFields' },
    { label: 'Folders', key: 'folders' },
    { label: 'Groups', key: 'groups' },
    { label: 'Polls', key: 'polls' },
    { label: 'Front Msgs', key: 'frontMessages' },
  ].filter(item => {
    const stat = stats[item.key];
    return stat && (stat.converted > 0 || stat.total > 0);
  }).map(item => ({
    label: item.label,
    value: stats[item.key]?.converted || 0,
  }));

  return (
    <div className="stats-grid">
      {items.map(item => (
        <div key={item.label} className="stat-item">
          <div className="stat-value">{item.value}</div>
          <div className="stat-label">{item.label}</div>
        </div>
      ))}
    </div>
  );
}

function WarningsList({ warnings }: { warnings: CommandWarning[] }) {
  // group warnings by type to avoid repetition
  const grouped = warnings.reduce((acc, w) => {
    const key = w.type;
    if (!acc[key]) acc[key] = [];
    acc[key].push(w);
    return acc;
  }, {} as Record<string, CommandWarning[]>);

  return (
    <ul className="warnings-list">
      {Object.entries(grouped).map(([type, items]) => (
        <li key={type} className="warning-item">
          <div className="warning-icon" style={{ color: getWarningColor(type) }}>
            {getWarningIcon(type)}
          </div>
          <div className="warning-content">
            {items.length === 1 ? (
              <>
                <div className="warning-message">{items[0].message}</div>
                {items[0].details && (
                  <div className="warning-details">{items[0].details}</div>
                )}
              </>
            ) : (
              <>
                <div className="warning-message">
                  {items.length} {type === 'skipped' ? 'items skipped' : 
                    type === 'modified' ? 'items modified' :
                    type === 'missing_reference' ? 'missing references' :
                    'data transformations'}
                </div>
                <details className="warning-details">
                  <summary style={{ cursor: 'pointer' }}>Show details</summary>
                  <ul style={{ marginTop: '0.5rem', paddingLeft: '1rem' }}>
                    {items.slice(0, 10).map((w, i) => (
                      <li key={i}>{w.message}</li>
                    ))}
                    {items.length > 10 && (
                      <li>...and {items.length - 10} more</li>
                    )}
                  </ul>
                </details>
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function getWarningColor(type: string): string {
  switch (type) {
    case 'skipped': return 'var(--text-muted)';
    case 'modified': return 'var(--accent)';
    case 'missing_reference': return 'var(--warning)';
    case 'data_loss': return 'var(--danger)';
    default: return 'var(--text-secondary)';
  }
}

function getWarningIcon(type: string) {
  switch (type) {
    case 'skipped':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </svg>
      );
    case 'modified':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
      );
    case 'data_loss':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      );
    default:
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      );
  }
}

// icon components
function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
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

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ChevronIcon({ rotated }: { rotated: boolean }) {
  return (
    <svg 
      width="20" 
      height="20" 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2"
      style={{ 
        transition: 'transform 0.2s',
        transform: rotated ? 'rotate(180deg)' : 'rotate(0deg)'
      }}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
