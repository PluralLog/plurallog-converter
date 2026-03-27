// plurallog-converter/src/lib/commands/export-pluralkit.ts
//
// exports PluralLog data to PluralKit format.
// PK is Discord-focused, so we can't populate proxy tags or Discord IDs,
// but the member/switch/group data comes through fine.

import {
  PluralKitExport,
  PKMember,
  PKSwitch,
  PKGroup,
} from '../types/pluralkit';

import {
  PluralLogExport,
  PluralLogMember,
  PluralLogSwitchEvent,
  PluralLogFolder,
} from '../types/plurallog';

import {
  ExportCommand,
  CommandResult,
  CommandWarning,
  createEmptyStats,
} from './types';

import { flutterColorToHex } from '../utils';

export class ExportPluralKitCommand implements ExportCommand<PluralKitExport> {
  readonly name = 'Export to PluralKit';
  readonly sourceFormat = 'plurallog' as const;
  readonly targetFormat = 'pluralkit' as const;
  readonly outputExtension = 'json';
  readonly outputMimeType = 'application/json';

  // map from PluralLog member IDs to generated PK short IDs
  private memberIdMap: Map<string, string> = new Map();
  private usedPkIds: Set<string> = new Set();

  canExecute(input: unknown): boolean {
    if (!input || typeof input !== 'object') return false;
    const obj = input as Record<string, unknown>;
    // check for PluralLog structure
    return 'members' in obj || 'switchEvents' in obj || 'config' in obj;
  }

  execute(data: PluralLogExport): CommandResult<PluralKitExport> {
    this.memberIdMap.clear();
    this.usedPkIds.clear();
    
    const warnings: CommandWarning[] = [];
    const stats = createEmptyStats();
    
    try {
      // build the PK export structure
      const output: PluralKitExport = {
        version: 2,
        id: this.generatePkId(), // system short ID
        uuid: crypto.randomUUID(),
        name: data.config?.systemName || null,
        description: null,
        tag: null,
        pronouns: null,
        avatar_url: null,
        banner: null,
        color: null,
        created: new Date().toISOString(),
        members: [],
        groups: [],
        switches: [],
      };
      
      // 1. convert members
      if (data.members?.length) {
        const { members, memberWarnings } = this.convertMembers(data.members);
        output.members = members;
        warnings.push(...memberWarnings);
        stats.members.total = data.members.length;
        stats.members.converted = members.length;
        stats.members.skipped = data.members.length - members.length;
      }
      
      // 2. convert switch events
      if (data.switchEvents?.length) {
        const { switches, switchWarnings } = this.convertSwitches(data.switchEvents);
        output.switches = switches;
        warnings.push(...switchWarnings);
        stats.switchEvents.total = data.switchEvents.length;
        stats.switchEvents.converted = switches.length;
        stats.switchEvents.skipped = data.switchEvents.length - switches.length;
      }
      
      // 3. convert folders to groups
      if (data.folders?.length) {
        const { groups, groupWarnings } = this.convertFolders(data.folders);
        output.groups = groups;
        warnings.push(...groupWarnings);
        stats.folders.total = data.folders.length;
        stats.folders.converted = groups.length;
        stats.folders.skipped = data.folders.length - groups.length;
      }
      
      // add warnings about PluralLog-specific features that don't map
      if (data.journal?.length) {
        warnings.push({
          type: 'unsupported',
          message: `${data.journal.length} journal entries not exported`,
          details: 'PluralKit does not have a journal feature. Journal entries are not included in the export.',
        });
      }
      
      if (data.messages?.length) {
        warnings.push({
          type: 'unsupported',
          message: `${data.messages.length} chat messages not exported`,
          details: 'PluralKit does not store internal chat messages. These are not included in the export.',
        });
      }
      
      if (data.polls?.length) {
        warnings.push({
          type: 'unsupported',
          message: `${data.polls.length} polls not exported`,
          details: 'PluralKit does not have a polls feature.',
        });
      }
      
      if (data.frontMessages?.length) {
        warnings.push({
          type: 'unsupported',
          message: `${data.frontMessages.length} front messages not exported`,
          details: 'PluralKit does not have front messages.',
        });
      }
      
      if (data.customFieldDefs?.length) {
        warnings.push({
          type: 'unsupported',
          message: `${data.customFieldDefs.length} custom field definitions not exported`,
          details: 'PluralKit does not support custom fields. Member custom field values have been merged into descriptions where possible.',
        });
      }
      
      // note about vault
      const hasVault = data.members?.some(m => {
        try {
          const v = JSON.parse(m.vault || '{}');
          return Object.keys(v).length > 0;
        } catch {
          return false;
        }
      });
      if (hasVault) {
        warnings.push({
          type: 'unsupported',
          message: 'Vault data not exported',
          details: 'PluralKit does not have a vault feature. Private vault data is not included in the export.',
        });
      }
      
      return {
        success: true,
        data: output,
        warnings,
        errors: [],
        stats,
      };
      
    } catch (err) {
      return {
        success: false,
        warnings,
        errors: [err instanceof Error ? err.message : 'Unknown export error'],
        stats,
      };
    }
  }

  private generatePkId(): string {
    // PK uses 5-6 character alphanumeric IDs
    const chars = 'abcdefghijklmnopqrstuvwxyz';
    let id: string;
    do {
      id = '';
      for (let i = 0; i < 5; i++) {
        id += chars[Math.floor(Math.random() * chars.length)];
      }
    } while (this.usedPkIds.has(id));
    this.usedPkIds.add(id);
    return id;
  }

  private convertMembers(plMembers: PluralLogMember[]): {
    members: PKMember[];
    memberWarnings: CommandWarning[];
  } {
    const members: PKMember[] = [];
    const memberWarnings: CommandWarning[] = [];
    
    for (const pl of plMembers) {
      if (!pl.id || !pl.name) {
        memberWarnings.push({
          type: 'skipped',
          message: 'Skipped member: missing ID or name',
        });
        continue;
      }
      
      const pkId = this.generatePkId();
      this.memberIdMap.set(pl.id, pkId);
      
      // build description from PluralLog fields
      let description = pl.description || '';
      
      // append role if present
      if (pl.role) {
        description = description 
          ? `${description}\n\nRole: ${pl.role}`
          : `Role: ${pl.role}`;
      }
      
      // append custom fields to description
      try {
        const customFields = JSON.parse(pl.customFields || '{}');
        const fieldEntries = Object.entries(customFields);
        if (fieldEntries.length > 0) {
          const fieldText = fieldEntries
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n');
          description = description
            ? `${description}\n\n--- Custom Fields ---\n${fieldText}`
            : `--- Custom Fields ---\n${fieldText}`;
        }
      } catch {
        // ignore parse errors
      }
      
      // append markdown profile if present
      if (pl.profileMarkdown) {
        description = description
          ? `${description}\n\n${pl.profileMarkdown}`
          : pl.profileMarkdown;
      }
      
      members.push({
        id: pkId,
        uuid: crypto.randomUUID(),
        name: pl.name,
        display_name: null,
        color: flutterColorToHex(pl.color).replace('#', ''),
        birthday: null,
        pronouns: pl.pronouns || null,
        avatar_url: pl.profileImagePath || null,
        webhook_avatar_url: null,
        banner: null,
        description: description || null,
        created: new Date(pl.createdAt).toISOString(),
        keep_proxy: false,
        tts: false,
        autoproxy_enabled: null,
        message_count: null,
        last_message_timestamp: null,
        proxy_tags: [],
        privacy: undefined,
      });
    }
    
    return { members, memberWarnings };
  }

  private convertSwitches(plEvents: PluralLogSwitchEvent[]): {
    switches: PKSwitch[];
    switchWarnings: CommandWarning[];
  } {
    const switches: PKSwitch[] = [];
    const switchWarnings: CommandWarning[] = [];
    
    for (const pl of plEvents) {
      if (!pl.id || !pl.memberId) {
        switchWarnings.push({
          type: 'skipped',
          message: 'Skipped switch: missing ID or member',
        });
        continue;
      }
      
      const pkMemberId = this.memberIdMap.get(pl.memberId);
      if (!pkMemberId) {
        switchWarnings.push({
          type: 'missing_reference',
          message: `Skipped switch: member ${pl.memberId} not found`,
        });
        continue;
      }
      
      // build members array (primary + co-fronters)
      const memberIds = [pkMemberId];
      if (pl.cofronterIds) {
        const coIds = pl.cofronterIds.split(',').filter(id => id.trim());
        for (const coId of coIds) {
          const pkCoId = this.memberIdMap.get(coId.trim());
          if (pkCoId) {
            memberIds.push(pkCoId);
          }
        }
      }
      
      switches.push({
        id: crypto.randomUUID(),
        timestamp: new Date(pl.startTime).toISOString(),
        members: memberIds,
      });
    }
    
    // sort by timestamp descending (PK convention)
    switches.sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    
    return { switches, switchWarnings };
  }

  private convertFolders(plFolders: PluralLogFolder[]): {
    groups: PKGroup[];
    groupWarnings: CommandWarning[];
  } {
    const groups: PKGroup[] = [];
    const groupWarnings: CommandWarning[] = [];
    
    for (const pl of plFolders) {
      if (!pl.id || !pl.name) {
        groupWarnings.push({
          type: 'skipped',
          message: 'Skipped folder: missing ID or name',
        });
        continue;
      }
      
      // convert member IDs
      const memberIds: string[] = [];
      if (pl.memberIds) {
        const ids = pl.memberIds.split(',').filter(id => id.trim());
        for (const id of ids) {
          const pkId = this.memberIdMap.get(id.trim());
          if (pkId) {
            memberIds.push(pkId);
          }
        }
      }
      
      groups.push({
        id: this.generatePkId(),
        uuid: crypto.randomUUID(),
        name: pl.name,
        display_name: null,
        description: null,
        icon: null, // PK uses URLs, PluralLog uses emoji
        banner: null,
        color: flutterColorToHex(pl.colorValue).replace('#', ''),
        created: new Date().toISOString(),
        members: memberIds,
        privacy: undefined,
      });
    }
    
    // note about emoji icons
    const hasIcons = plFolders.some(f => f.icon);
    if (hasIcons) {
      groupWarnings.push({
        type: 'modified',
        message: 'Folder icons not converted',
        details: 'PluralLog uses emoji for folder icons, PluralKit uses image URLs. Icons have been removed.',
      });
    }
    
    return { groups, groupWarnings };
  }
}
