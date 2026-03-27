// plurallog-converter/src/lib/commands/index.ts
//
// command registry. this is the main entry point for all conversion operations.
// uses the Command pattern to support bidirectional conversion between formats.

import { PluralLogExport } from '../types/plurallog';
import {
  Format,
  ImportCommand,
  ExportCommand,
  CommandResult,
  CommandWarning,
  createEmptyStats,
} from './types';

import { ImportSimplyPluralCommand } from './import-simplyplural';
import { ImportPluralKitCommand } from './import-pluralkit';
import { ExportPluralKitCommand } from './export-pluralkit';
import { ExportSimplyPluralCommand } from './export-simplyplural';

// ─── Command Registry ─────────────────────────────────────────

// all available import commands
const importCommands: ImportCommand[] = [
  new ImportSimplyPluralCommand(),
  new ImportPluralKitCommand(),
];

// all available export commands
const exportCommands: ExportCommand[] = [
  new ExportPluralKitCommand(),
  new ExportSimplyPluralCommand(),
];

// ─── Import Operations ────────────────────────────────────────

export interface DetectionResult {
  format: Format;
  command: ImportCommand | null;
  confidence: number;
  allScores: { format: Format; confidence: number }[];
}

// try to auto-detect what format the input data is
export function detectFormat(data: unknown): DetectionResult {
  const scores: { format: Format; confidence: number; command: ImportCommand }[] = [];
  
  for (const cmd of importCommands) {
    const confidence = cmd.detect(data);
    scores.push({
      format: cmd.sourceFormat,
      confidence,
      command: cmd,
    });
  }
  
  scores.sort((a, b) => b.confidence - a.confidence);
  
  const allScores = scores.map(s => ({ format: s.format, confidence: s.confidence }));
  
  const best = scores[0];
  if (best && best.confidence >= 0.5) {
    return {
      format: best.format,
      command: best.command,
      confidence: best.confidence,
      allScores,
    };
  }
  
  return {
    format: 'plurallog', // might be a PluralLog file already
    command: null,
    confidence: 0,
    allScores,
  };
}

// get a specific import command by format
export function getImportCommand(format: Format): ImportCommand | null {
  return importCommands.find(c => c.sourceFormat === format) || null;
}

// get all available import commands (for UI listing)
export function getAvailableImports(): {
  format: Format;
  name: string;
}[] {
  return importCommands.map(c => ({
    format: c.sourceFormat,
    name: c.name,
  }));
}

// auto-detect and import in one go
export function autoImport(data: unknown): CommandResult<PluralLogExport> & { detectedFormat: Format } {
  const detection = detectFormat(data);
  
  if (!detection.command) {
    // check if it's already a PluralLog file
    if (isPluralLogExport(data)) {
      return {
        success: true,
        data: data as PluralLogExport,
        warnings: [{
          type: 'modified',
          message: 'File appears to already be in PluralLog format',
          details: 'No conversion was needed.',
        }],
        errors: [],
        stats: createEmptyStats(),
        detectedFormat: 'plurallog',
      };
    }
    
    return {
      success: false,
      warnings: [],
      errors: ['Could not detect file format. Make sure you\'re uploading a valid export file from a supported app.'],
      stats: createEmptyStats(),
      detectedFormat: 'plurallog',
    };
  }
  
  const result = detection.command.execute(data);
  return {
    ...result,
    detectedFormat: detection.format,
  };
}

// ─── Export Operations ────────────────────────────────────────

// get a specific export command by target format
export function getExportCommand(targetFormat: Format): ExportCommand | null {
  return exportCommands.find(c => c.targetFormat === targetFormat) || null;
}

// get all available export commands (for UI listing)
export function getAvailableExports(): {
  format: Format;
  name: string;
  extension: string;
}[] {
  return exportCommands.map(c => ({
    format: c.targetFormat,
    name: c.name,
    extension: c.outputExtension,
  }));
}

// export PluralLog data to a specific format
export function exportTo(
  data: PluralLogExport,
  targetFormat: Format
): CommandResult<unknown> {
  const command = getExportCommand(targetFormat);
  
  if (!command) {
    return {
      success: false,
      warnings: [],
      errors: [`No export command available for format: ${targetFormat}`],
      stats: createEmptyStats(),
    };
  }
  
  return command.execute(data);
}

// ─── Helpers ──────────────────────────────────────────────────

// check if data looks like a PluralLog export
function isPluralLogExport(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  
  const obj = data as Record<string, unknown>;
  
  // PluralLog exports have these distinctive keys
  const plKeys = ['members', 'switchEvents', 'journal', 'config', 'frontMessages', 'folders'];
  const presentKeys = plKeys.filter(k => k in obj);
  
  if (presentKeys.length >= 2) {
    // check for PluralLog-specific structure
    if ('members' in obj && Array.isArray(obj.members)) {
      const members = obj.members as unknown[];
      if (members.length > 0) {
        const first = members[0] as Record<string, unknown>;
        // PluralLog members have 'id' (not '_id' like SP, not 'uuid' like PK)
        // and 'customFields' as a JSON string
        if ('id' in first && 'customFields' in first && typeof first.customFields === 'string') {
          return true;
        }
      }
    }
    
    // switchEvents with memberId (not 'member' like SP, not 'members' array like PK)
    if ('switchEvents' in obj && Array.isArray(obj.switchEvents)) {
      const events = obj.switchEvents as unknown[];
      if (events.length > 0) {
        const first = events[0] as Record<string, unknown>;
        if ('memberId' in first && 'cofronterIds' in first) {
          return true;
        }
      }
    }
  }
  
  return false;
}

// ─── Re-exports ───────────────────────────────────────────────

export * from './types';
export { ImportSimplyPluralCommand } from './import-simplyplural';
export { ImportPluralKitCommand } from './import-pluralkit';
export { ExportPluralKitCommand } from './export-pluralkit';
export { ExportSimplyPluralCommand } from './export-simplyplural';
