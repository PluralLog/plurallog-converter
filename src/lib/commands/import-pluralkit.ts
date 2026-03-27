// plurallog-converter/src/lib/commands/import-pluralkit.ts
//
// converts PluralKit exports to PluralLog format.
// PK is Discord-focused so we lose proxy tags and some Discord-specific stuff,
// but the core member/switch data comes through fine.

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
  ImportCommand,
  CommandResult,
  CommandWarning,
  createEmptyStats,
} from './types';

import {
  generateId,
  hexToFlutterColor,
  cleanDescription,
} from '../utils';

export class ImportPluralKitCommand implements ImportCommand {
  readonly name = 'Import from PluralKit';
  readonly sourceFormat = 'pluralkit' as const;
  readonly targetFormat = 'plurallog' as const;

  // map from PK member IDs to our generated IDs
  private memberIdMap: Map<string, string> = new Map();

  detect(data: unknown): number {
    if (!data || typeof data !== 'object') return 0;
    
    const obj = data as Record<string, unknown>;
    
    // PK exports have very distinctive structure
    // they always have: id, uuid, members array, switches array
    if ('uuid' in obj && 'members' in obj && 'switches' in obj) {
      // check if members have PK structure (uuid, proxy_tags)
      if (Array.isArray(obj.members) && obj.members.length > 0) {
        const first = obj.members[0] as Record<string, unknown>;
        if ('uuid' in first && ('proxy_tags' in first || 'id' in first)) {
          return 0.95;
        }
      }
      // even without members, the uuid + switches combo is very PK
      if ('version' in obj || 'accounts' in obj) {
        return 0.9;
      }
      return 0.7;
    }
    
    // system_id is used in some PK contexts
    if ('system_id' in obj && 'members' in obj) {
      return 0.6;
    }
    
    return 0;
  }

  canExecute(input: unknown): boolean {
    return this.detect(input) > 0.5;
  }

  execute(data: unknown): CommandResult<PluralLogExport> {
    this.memberIdMap.clear();
    
    const warnings: CommandWarning[] = [];
    const stats = createEmptyStats();
    
    try {
      const pk = data as PluralKitExport;
      const output: PluralLogExport = {};
      
      // 1. convert members
      if (pk.members?.length) {
        const { members, memberWarnings } = this.convertMembers(pk.members);
        output.members = members;
        warnings.push(...memberWarnings);
        stats.members.total = pk.members.length;
        stats.members.converted = members.length;
        stats.members.skipped = pk.members.length - members.length;
      }
      
      // 2. convert switches
      if (pk.switches?.length) {
        const { events, switchWarnings } = this.convertSwitches(pk.switches);
        output.switchEvents = events;
        warnings.push(...switchWarnings);
        stats.switchEvents.total = pk.switches.length;
        stats.switchEvents.converted = events.length;
        stats.switchEvents.skipped = pk.switches.length - events.length;
      }
      
      // 3. convert groups to folders
      if (pk.groups?.length) {
        const { folders, groupWarnings } = this.convertGroups(pk.groups);
        output.folders = folders;
        warnings.push(...groupWarnings);
        stats.groups.total = pk.groups.length;
        stats.groups.converted = folders.length;
        stats.groups.skipped = pk.groups.length - folders.length;
      }
      
      // 4. system config
      output.config = {
        systemName: pk.name || null,
        analyticsEnabled: 0,
        moodTrackingEnabled: 1,
        journalPromptsEnabled: 0,
        onboardingComplete: 1,
        federationEnabled: 0,
        federationServerUrl: null,
        federationHandle: null,
        federationUserId: null,
      };
      
      // add warning about Discord-specific features
      warnings.push({
        type: 'unsupported',
        message: 'Discord-specific features not imported',
        details: 'Proxy tags, webhook avatars, Discord IDs, and server-specific settings are not used in PluralLog.',
      });
      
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
        errors: [err instanceof Error ? err.message : 'Unknown conversion error'],
        stats,
      };
    }
  }

  private convertMembers(pkMembers: PKMember[]): {
    members: PluralLogMember[];
    memberWarnings: CommandWarning[];
  } {
    const members: PluralLogMember[] = [];
    const memberWarnings: CommandWarning[] = [];
    
    for (const pk of pkMembers) {
      if (!pk.id || !pk.name) {
        memberWarnings.push({
          type: 'skipped',
          message: 'Skipped member: missing ID or name',
        });
        continue;
      }
      
      const newId = generateId();
      // map both short ID and UUID to our new ID
      this.memberIdMap.set(pk.id, newId);
      if (pk.uuid) {
        this.memberIdMap.set(pk.uuid, newId);
      }
      
      // parse birthday if present
      let createdAt = Date.now();
      if (pk.created) {
        const parsed = Date.parse(pk.created);
        if (!isNaN(parsed)) {
          createdAt = parsed;
        }
      }
      
      // build description from PK fields
      let description = cleanDescription(pk.description);
      
      // if there's a display name different from name, note it
      if (pk.display_name && pk.display_name !== pk.name) {
        const displayNote = `Display name: ${pk.display_name}`;
        description = description ? `${displayNote}\n\n${description}` : displayNote;
      }
      
      // note proxy tags in description since we can't use them
      if (pk.proxy_tags?.length) {
        const tags = pk.proxy_tags
          .map(t => `${t.prefix || ''}text${t.suffix || ''}`)
          .join(', ');
        const proxyNote = `[PK proxy tags: ${tags}]`;
        description = description ? `${description}\n\n${proxyNote}` : proxyNote;
      }
      
      members.push({
        id: newId,
        name: pk.name,
        pronouns: pk.pronouns || null,
        role: null, // PK doesn't have roles
        description,
        color: hexToFlutterColor(pk.color),
        avatarEmoji: null,
        profileImagePath: pk.avatar_url || null,
        profileMarkdown: null,
        customFields: '{}',
        parentMemberId: null,
        createdAt,
        vault: '{}',
      });
    }
    
    return { members, memberWarnings };
  }

  private convertSwitches(pkSwitches: PKSwitch[]): {
    events: PluralLogSwitchEvent[];
    switchWarnings: CommandWarning[];
  } {
    const events: PluralLogSwitchEvent[] = [];
    const switchWarnings: CommandWarning[] = [];
    
    // sort by timestamp ascending
    const sorted = [...pkSwitches].sort((a, b) => {
      const aTime = Date.parse(a.timestamp) || 0;
      const bTime = Date.parse(b.timestamp) || 0;
      return aTime - bTime;
    });
    
    for (let i = 0; i < sorted.length; i++) {
      const pk = sorted[i];
      
      if (!pk.members?.length) {
        // this is a "switch out" - no one fronting
        // PluralLog requires a member, so we skip these
        switchWarnings.push({
          type: 'skipped',
          message: 'Skipped switch-out event (no fronters)',
          details: 'PluralLog requires at least one fronter per switch event.',
        });
        continue;
      }
      
      // PK stores all fronters in the members array
      // PluralLog has one primary fronter + co-fronters
      const primaryPkId = pk.members[0];
      const primaryId = this.memberIdMap.get(primaryPkId);
      
      if (!primaryId) {
        switchWarnings.push({
          type: 'missing_reference',
          message: `Skipped switch: primary fronter ${primaryPkId} not found`,
        });
        continue;
      }
      
      // map co-fronters
      const cofronterIds: string[] = [];
      for (let j = 1; j < pk.members.length; j++) {
        const coId = this.memberIdMap.get(pk.members[j]);
        if (coId) {
          cofronterIds.push(coId);
        }
      }
      
      const startTime = Date.parse(pk.timestamp) || Date.now();
      
      // calculate end time from next switch
      let endTime: number | null = null;
      if (i < sorted.length - 1) {
        const nextTime = Date.parse(sorted[i + 1].timestamp);
        if (!isNaN(nextTime)) {
          endTime = nextTime;
        }
      }
      
      events.push({
        id: generateId(),
        memberId: primaryId,
        startTime,
        endTime,
        notes: null,
        cofronterIds: cofronterIds.join(','),
      });
    }
    
    return { events, switchWarnings };
  }

  private convertGroups(pkGroups: PKGroup[]): {
    folders: PluralLogFolder[];
    groupWarnings: CommandWarning[];
  } {
    const folders: PluralLogFolder[] = [];
    const groupWarnings: CommandWarning[] = [];
    
    for (let i = 0; i < pkGroups.length; i++) {
      const pk = pkGroups[i];
      
      if (!pk.id || !pk.name) {
        groupWarnings.push({
          type: 'skipped',
          message: 'Skipped group: missing ID or name',
        });
        continue;
      }
      
      // map member IDs
      const memberIds: string[] = [];
      for (const pkMemberId of pk.members || []) {
        const id = this.memberIdMap.get(pkMemberId);
        if (id) {
          memberIds.push(id);
        }
      }
      
      folders.push({
        id: generateId(),
        name: pk.display_name || pk.name,
        icon: null, // PK uses URLs for icons, we use emoji
        colorValue: hexToFlutterColor(pk.color),
        memberIds: memberIds.join(','),
        sortOrder: i,
      });
    }
    
    return { folders, groupWarnings };
  }
}
