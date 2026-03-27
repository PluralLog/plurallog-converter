// plurallog-converter/src/lib/commands/types.ts
//
// Command pattern for bidirectional conversion operations.
// each command encapsulates a conversion in one direction.
// this makes it easy to add new source/target formats without
// touching existing code.

import { PluralLogExport } from '../types/plurallog';

// the formats we support converting to/from
export type Format = 'plurallog' | 'simplyplural' | 'pluralkit';

// result of any conversion command
export interface CommandResult<T = unknown> {
  success: boolean;
  data?: T;
  warnings: CommandWarning[];
  errors: string[];
  stats: CommandStats;
}

export interface CommandWarning {
  type: 'skipped' | 'modified' | 'missing_reference' | 'data_loss' | 'unsupported';
  message: string;
  details?: string;
}

export interface CommandStats {
  [key: string]: { total: number; converted: number; skipped: number };
}

// base interface for all conversion commands
export interface ConversionCommand<TInput = unknown, TOutput = unknown> {
  // human-readable name for this conversion
  readonly name: string;
  
  // what format are we converting from?
  readonly sourceFormat: Format;
  
  // what format are we converting to?
  readonly targetFormat: Format;
  
  // can this command handle the given input?
  canExecute(input: unknown): boolean;
  
  // do the conversion
  execute(input: TInput): CommandResult<TOutput>;
}

// import command: converts from external format to PluralLog
export interface ImportCommand<TInput = unknown> extends ConversionCommand<TInput, PluralLogExport> {
  readonly targetFormat: 'plurallog';
  
  // confidence score 0-1 that this command can handle the input
  detect(input: unknown): number;
}

// export command: converts from PluralLog to external format
export interface ExportCommand<TOutput = unknown> extends ConversionCommand<PluralLogExport, TOutput> {
  readonly sourceFormat: 'plurallog';
  
  // file extension for the output
  readonly outputExtension: string;
  
  // MIME type for download
  readonly outputMimeType: string;
}

// helper to create empty stats
export function createEmptyStats(): CommandStats {
  return {
    members: { total: 0, converted: 0, skipped: 0 },
    switchEvents: { total: 0, converted: 0, skipped: 0 },
    channels: { total: 0, converted: 0, skipped: 0 },
    messages: { total: 0, converted: 0, skipped: 0 },
    journal: { total: 0, converted: 0, skipped: 0 },
    polls: { total: 0, converted: 0, skipped: 0 },
    customFields: { total: 0, converted: 0, skipped: 0 },
    frontMessages: { total: 0, converted: 0, skipped: 0 },
    folders: { total: 0, converted: 0, skipped: 0 },
    groups: { total: 0, converted: 0, skipped: 0 },
  };
}
