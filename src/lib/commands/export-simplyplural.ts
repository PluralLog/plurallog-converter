// plurallog-converter/src/lib/commands/export-simplyplural.ts
//
// exports PluralLog data to Simply Plural format.
// SP has more features than PK, so we can map more stuff,
// but some things like encrypted chat still won't work.

import {
  SimplyPluralExport,
  SPMember,
  SPFrontEntry,
  SPCustomField,
  SPChannel,
  SPBoardMessage,
  SPGroup,
  SPPoll,
  SPNote,
} from '../types/simplyplural';

import {
  PluralLogExport,
  PluralLogMember,
  PluralLogSwitchEvent,
  PluralLogChannel,
  PluralLogJournalEntry,
  PluralLogPoll,
  PluralLogCustomFieldDef,
  PluralLogFrontMessage,
  PluralLogFolder,
} from '../types/plurallog';

import {
  ExportCommand,
  CommandResult,
  CommandWarning,
  createEmptyStats,
} from './types';

import { flutterColorToHex, splitTriplePipe } from '../utils';

export class ExportSimplyPluralCommand implements ExportCommand<SimplyPluralExport> {
  readonly name = 'Export to Simply Plural';
  readonly sourceFormat = 'plurallog' as const;
  readonly targetFormat = 'simplyplural' as const;
  readonly outputExtension = 'json';
  readonly outputMimeType = 'application/json';

  // map from PluralLog IDs to generated SP IDs
  private memberIdMap: Map<string, string> = new Map();
  private fieldIdMap: Map<string, string> = new Map();
  private channelIdMap: Map<string, string> = new Map();
  
  // fake uid for SP export (normally this would be the user's account ID)
  private uid = 'exported_from_plurallog';

  canExecute(input: unknown): boolean {
    if (!input || typeof input !== 'object') return false;
    const obj = input as Record<string, unknown>;
    return 'members' in obj || 'switchEvents' in obj || 'config' in obj;
  }

  execute(data: PluralLogExport): CommandResult<SimplyPluralExport> {
    this.memberIdMap.clear();
    this.fieldIdMap.clear();
    this.channelIdMap.clear();
    
    const warnings: CommandWarning[] = [];
    const stats = createEmptyStats();
    
    try {
      const output: SimplyPluralExport = {};
      
      // 1. custom field definitions first (members reference them)
      if (data.customFieldDefs?.length) {
        const { fields, fieldWarnings } = this.convertCustomFields(data.customFieldDefs);
        output.customFields = fields;
        warnings.push(...fieldWarnings);
        stats.customFields.total = data.customFieldDefs.length;
        stats.customFields.converted = fields.length;
      }
      
      // 2. members
      if (data.members?.length) {
        const { members, memberWarnings } = this.convertMembers(data.members);
        output.members = members;
        warnings.push(...memberWarnings);
        stats.members.total = data.members.length;
        stats.members.converted = members.length;
      }
      
      // 3. switch events -> front history
      if (data.switchEvents?.length) {
        const { fronts, frontWarnings } = this.convertSwitches(data.switchEvents);
        output.frontHistory = fronts;
        warnings.push(...frontWarnings);
        stats.switchEvents.total = data.switchEvents.length;
        stats.switchEvents.converted = fronts.length;
      }
      
      // 4. channels
      if (data.channels?.length) {
        const { channels, channelWarnings } = this.convertChannels(data.channels);
        output.channels = channels;
        warnings.push(...channelWarnings);
        stats.channels.total = data.channels.length;
        stats.channels.converted = channels.length;
      }
      
      // 5. front messages -> board messages
      if (data.frontMessages?.length) {
        const { boards, boardWarnings } = this.convertFrontMessages(data.frontMessages);
        output.boardMessages = boards;
        warnings.push(...boardWarnings);
        stats.frontMessages.total = data.frontMessages.length;
        stats.frontMessages.converted = boards.length;
      }
      
      // 6. journal -> notes (semantic shift)
      if (data.journal?.length) {
        const { notes, noteWarnings } = this.convertJournal(data.journal);
        output.notes = notes;
        warnings.push(...noteWarnings);
        stats.journal.total = data.journal.length;
        stats.journal.converted = notes.length;
      }
      
      // 7. folders -> groups
      if (data.folders?.length) {
        const { groups, groupWarnings } = this.convertFolders(data.folders);
        output.groups = groups;
        warnings.push(...groupWarnings);
        stats.folders.total = data.folders.length;
        stats.folders.converted = groups.length;
      }
      
      // 8. polls
      if (data.polls?.length) {
        const { polls, pollWarnings } = this.convertPolls(data.polls);
        output.polls = polls;
        warnings.push(...pollWarnings);
        stats.polls.total = data.polls.length;
        stats.polls.converted = polls.length;
      }
      
      // warnings about things that don't map well
      if (data.messages?.length) {
        warnings.push({
          type: 'unsupported',
          message: `${data.messages.length} chat messages not fully exported`,
          details: 'Simply Plural encrypts chat messages. Exported messages will not have encryption and may not import correctly into SP.',
        });
      }
      
      // vault warning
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
          details: 'Simply Plural does not have a vault feature. Private vault data is not included.',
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

  private generateSpId(): string {
    // SP uses longer hex-like IDs
    const chars = '0123456789abcdef';
    let id = '';
    for (let i = 0; i < 24; i++) {
      id += chars[Math.floor(Math.random() * chars.length)];
    }
    return id;
  }

  private convertCustomFields(plDefs: PluralLogCustomFieldDef[]): {
    fields: SPCustomField[];
    fieldWarnings: CommandWarning[];
  } {
    const fields: SPCustomField[] = [];
    const fieldWarnings: CommandWarning[] = [];
    
    for (let i = 0; i < plDefs.length; i++) {
      const pl = plDefs[i];
      
      const spId = this.generateSpId();
      this.fieldIdMap.set(pl.id, spId);
      
      // map field type to SP numeric type
      let spType = 0; // default text
      if (pl.fieldType === 'markdown') spType = 1;
      else if (pl.fieldType === 'boolean') spType = 4;
      // SP doesn't have choice or image_url as distinct types
      
      fields.push({
        _id: spId,
        name: pl.name,
        order: String(pl.sortOrder),
        type: spType,
        supportMarkdown: pl.fieldType === 'markdown',
        uid: this.uid,
      });
    }
    
    return { fields, fieldWarnings };
  }

  private convertMembers(plMembers: PluralLogMember[]): {
    members: SPMember[];
    memberWarnings: CommandWarning[];
  } {
    const members: SPMember[] = [];
    const memberWarnings: CommandWarning[] = [];
    
    for (const pl of plMembers) {
      if (!pl.id || !pl.name) {
        memberWarnings.push({
          type: 'skipped',
          message: 'Skipped member: missing ID or name',
        });
        continue;
      }
      
      const spId = this.generateSpId();
      this.memberIdMap.set(pl.id, spId);
      
      // build description
      let desc = pl.description || '';
      if (pl.role) {
        desc = desc ? `${desc}\n\nRole: ${pl.role}` : `Role: ${pl.role}`;
      }
      if (pl.profileMarkdown) {
        desc = desc ? `${desc}\n\n${pl.profileMarkdown}` : pl.profileMarkdown;
      }
      
      // convert custom fields
      const info: Record<string, string> = {};
      try {
        const customFields = JSON.parse(pl.customFields || '{}');
        for (const [plFieldId, value] of Object.entries(customFields)) {
          const spFieldId = this.fieldIdMap.get(plFieldId);
          if (spFieldId && value) {
            info[spFieldId] = String(value);
          }
        }
      } catch {
        // ignore
      }
      
      members.push({
        _id: spId,
        name: pl.name,
        pronouns: pl.pronouns || undefined,
        color: flutterColorToHex(pl.color),
        desc: desc || undefined,
        avatarUrl: pl.profileImagePath || undefined,
        supportDescMarkdown: !!pl.profileMarkdown,
        info: Object.keys(info).length > 0 ? info : undefined,
        uid: this.uid,
      });
    }
    
    return { members, memberWarnings };
  }

  private convertSwitches(plEvents: PluralLogSwitchEvent[]): {
    fronts: SPFrontEntry[];
    frontWarnings: CommandWarning[];
  } {
    const fronts: SPFrontEntry[] = [];
    const frontWarnings: CommandWarning[] = [];
    
    for (const pl of plEvents) {
      if (!pl.memberId) {
        frontWarnings.push({
          type: 'skipped',
          message: 'Skipped switch: missing member',
        });
        continue;
      }
      
      const spMemberId = this.memberIdMap.get(pl.memberId);
      if (!spMemberId) {
        frontWarnings.push({
          type: 'missing_reference',
          message: `Skipped switch: member ${pl.memberId} not found`,
        });
        continue;
      }
      
      // SP tracks each fronter as a separate entry
      // create entry for primary fronter
      fronts.push({
        _id: this.generateSpId(),
        member: spMemberId,
        startTime: pl.startTime,
        endTime: pl.endTime || undefined,
        live: pl.endTime === null,
        custom: false,
        customStatus: pl.notes || undefined,
        uid: this.uid,
      });
      
      // create entries for co-fronters
      if (pl.cofronterIds) {
        const coIds = pl.cofronterIds.split(',').filter(id => id.trim());
        for (const coId of coIds) {
          const spCoId = this.memberIdMap.get(coId.trim());
          if (spCoId) {
            fronts.push({
              _id: this.generateSpId(),
              member: spCoId,
              startTime: pl.startTime,
              endTime: pl.endTime || undefined,
              live: pl.endTime === null,
              custom: false,
              uid: this.uid,
            });
          }
        }
      }
    }
    
    return { fronts, frontWarnings };
  }

  private convertChannels(plChannels: PluralLogChannel[]): {
    channels: SPChannel[];
    channelWarnings: CommandWarning[];
  } {
    const channels: SPChannel[] = [];
    const channelWarnings: CommandWarning[] = [];
    
    for (const pl of plChannels) {
      const spId = this.generateSpId();
      this.channelIdMap.set(pl.id, spId);
      
      channels.push({
        _id: spId,
        name: pl.name,
        desc: undefined,
        uid: this.uid,
      });
    }
    
    return { channels, channelWarnings };
  }

  private convertFrontMessages(plMessages: PluralLogFrontMessage[]): {
    boards: SPBoardMessage[];
    boardWarnings: CommandWarning[];
  } {
    const boards: SPBoardMessage[] = [];
    const boardWarnings: CommandWarning[] = [];
    
    for (const pl of plMessages) {
      const spFromId = this.memberIdMap.get(pl.fromMemberId);
      const spToId = this.memberIdMap.get(pl.toMemberId);
      
      if (!spFromId || !spToId) {
        boardWarnings.push({
          type: 'missing_reference',
          message: 'Skipped front message: sender or recipient not found',
        });
        continue;
      }
      
      boards.push({
        _id: this.generateSpId(),
        message: pl.text,
        writtenBy: spFromId,
        writtenFor: spToId,
        read: pl.read === 1,
        writtenAt: pl.createdAt,
        uid: this.uid,
      });
    }
    
    return { boards, boardWarnings };
  }

  private convertJournal(plJournal: PluralLogJournalEntry[]): {
    notes: SPNote[];
    noteWarnings: CommandWarning[];
  } {
    const notes: SPNote[] = [];
    const noteWarnings: CommandWarning[] = [];
    
    // semantic shift: PluralLog journal entries are "by" a member,
    // SP notes are "about" a member. we'll convert as-is but warn.
    noteWarnings.push({
      type: 'modified',
      message: 'Journal entries converted to notes',
      details: 'PluralLog journal entries are written by a member. SP notes are about a member. These have been converted as notes about the author.',
    });
    
    for (const pl of plJournal) {
      const spMemberId = this.memberIdMap.get(pl.authorId);
      if (!spMemberId) {
        noteWarnings.push({
          type: 'missing_reference',
          message: `Skipped journal entry: author ${pl.authorId} not found`,
        });
        continue;
      }
      
      // skip hidden entries
      if (pl.hidden) {
        noteWarnings.push({
          type: 'skipped',
          message: 'Skipped hidden journal entry',
        });
        continue;
      }
      
      // map emotion to color (rough approximation)
      let color: string | undefined;
      switch (pl.emotion) {
        case 'happy': color = '#7ec96a'; break;
        case 'sad': color = '#6b9ed4'; break;
        case 'angry': color = '#d46b6b'; break;
        case 'anxious': color = '#d4a84b'; break;
        case 'dissociated': color = '#9a9ca8'; break;
        default: color = undefined;
      }
      
      notes.push({
        _id: this.generateSpId(),
        title: pl.tags || undefined,
        note: pl.text,
        color,
        member: spMemberId,
        date: pl.timestamp,
        uid: this.uid,
      });
    }
    
    return { notes, noteWarnings };
  }

  private convertFolders(plFolders: PluralLogFolder[]): {
    groups: SPGroup[];
    groupWarnings: CommandWarning[];
  } {
    const groups: SPGroup[] = [];
    const groupWarnings: CommandWarning[] = [];
    
    for (const pl of plFolders) {
      // convert member IDs
      const memberIds: string[] = [];
      if (pl.memberIds) {
        const ids = pl.memberIds.split(',').filter(id => id.trim());
        for (const id of ids) {
          const spId = this.memberIdMap.get(id.trim());
          if (spId) {
            memberIds.push(spId);
          }
        }
      }
      
      groups.push({
        _id: this.generateSpId(),
        name: pl.name,
        color: flutterColorToHex(pl.colorValue),
        emoji: pl.icon || undefined,
        members: memberIds,
        uid: this.uid,
      });
    }
    
    return { groups, groupWarnings };
  }

  private convertPolls(plPolls: PluralLogPoll[]): {
    polls: SPPoll[];
    pollWarnings: CommandWarning[];
  } {
    const polls: SPPoll[] = [];
    const pollWarnings: CommandWarning[] = [];
    
    for (const pl of plPolls) {
      // parse options
      const options = splitTriplePipe(pl.options).map(name => ({
        name,
        color: undefined,
      }));
      
      // parse votes
      const votes: { id: string; vote: string; comment?: string }[] = [];
      if (pl.votes) {
        const voteEntries = pl.votes.split(',').filter(v => v.trim());
        for (const entry of voteEntries) {
          const [memberId, optionIndex] = entry.split(':');
          const spMemberId = this.memberIdMap.get(memberId?.trim());
          if (spMemberId && optionIndex) {
            votes.push({
              id: spMemberId,
              vote: optionIndex.trim(),
            });
          }
        }
      }
      
      polls.push({
        _id: this.generateSpId(),
        name: pl.question,
        custom: false,
        endTime: pl.closed ? Date.now() : undefined,
        options,
        votes,
        uid: this.uid,
      });
    }
    
    return { polls, pollWarnings };
  }
}
