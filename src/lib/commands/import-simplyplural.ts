// plurallog-converter/src/lib/commands/import-simplyplural.ts
//
// imports Simply Plural exports to PluralLog format.
// this is a refactored version using the Command pattern.

import {
  SimplyPluralExport,
  SPMember,
  SPFrontEntry,
  SPCustomField,
  SPChannel,
  SPChatMessage,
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
  PluralLogMessage,
  PluralLogJournalEntry,
  PluralLogPoll,
  PluralLogCustomFieldDef,
  PluralLogFrontMessage,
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
  normalizeTimestamp,
  cleanDescription,
  mapFieldType,
  guessEmotionFromColor,
  joinWithTriplePipe,
} from '../utils';

export class ImportSimplyPluralCommand implements ImportCommand {
  readonly name = 'Import from Simply Plural';
  readonly sourceFormat = 'simplyplural' as const;
  readonly targetFormat = 'plurallog' as const;

  // ID mappings
  private memberIdMap: Map<string, string> = new Map();
  private channelIdMap: Map<string, string> = new Map();
  private fieldIdMap: Map<string, string> = new Map();

  detect(data: unknown): number {
    if (!data || typeof data !== 'object') return 0;
    
    const obj = data as Record<string, unknown>;
    
    // SP exports have distinctive keys
    const spKeys = ['members', 'frontHistory', 'customFields', 'boardMessages', 'privacyBuckets'];
    const presentKeys = spKeys.filter(k => k in obj);
    
    // frontHistory with SP structure is very distinctive
    if ('frontHistory' in obj && Array.isArray(obj.frontHistory)) {
      const entries = obj.frontHistory as unknown[];
      if (entries.length > 0) {
        const first = entries[0] as Record<string, unknown>;
        if ('_id' in first && 'member' in first && 'startTime' in first) {
          return 0.9;
        }
      }
    }
    
    // members with _id and uid fields
    if ('members' in obj && Array.isArray(obj.members)) {
      const members = obj.members as unknown[];
      if (members.length > 0) {
        const first = members[0] as Record<string, unknown>;
        if ('_id' in first && 'uid' in first) {
          return 0.85;
        }
      }
    }
    
    // boardMessages is unique to SP
    if ('boardMessages' in obj) return 0.8;
    
    if (presentKeys.length >= 3) return 0.7;
    if (presentKeys.length >= 2) return 0.5;
    
    return 0;
  }

  canExecute(input: unknown): boolean {
    return this.detect(input) > 0.5;
  }

  execute(data: unknown): CommandResult<PluralLogExport> {
    this.memberIdMap.clear();
    this.channelIdMap.clear();
    this.fieldIdMap.clear();
    
    const warnings: CommandWarning[] = [];
    const stats = createEmptyStats();
    
    try {
      const sp = data as SimplyPluralExport;
      const output: PluralLogExport = {};
      
      // 1. custom fields first
      if (sp.customFields?.length) {
        const { fields, fieldWarnings } = this.convertCustomFields(sp.customFields);
        output.customFieldDefs = fields;
        warnings.push(...fieldWarnings);
        stats.customFields.total = sp.customFields.length;
        stats.customFields.converted = fields.length;
        stats.customFields.skipped = sp.customFields.length - fields.length;
      }
      
      // 2. members
      if (sp.members?.length) {
        const { members, memberWarnings } = this.convertMembers(sp.members);
        output.members = members;
        warnings.push(...memberWarnings);
        stats.members.total = sp.members.length;
        stats.members.converted = members.length;
        stats.members.skipped = sp.members.length - members.length;
      }
      
      // 3. front history
      if (sp.frontHistory?.length) {
        const { events, eventWarnings } = this.convertFrontHistory(sp.frontHistory);
        output.switchEvents = events;
        warnings.push(...eventWarnings);
        stats.switchEvents.total = sp.frontHistory.length;
        stats.switchEvents.converted = events.length;
        stats.switchEvents.skipped = sp.frontHistory.length - events.length;
      }
      
      // 4. channels
      if (sp.channels?.length) {
        const { channels, channelWarnings } = this.convertChannels(sp.channels);
        output.channels = channels;
        warnings.push(...channelWarnings);
        stats.channels.total = sp.channels.length;
        stats.channels.converted = channels.length;
      }
      
      // 5. chat messages
      if (sp.chatMessages?.length) {
        const { messages, messageWarnings } = this.convertChatMessages(sp.chatMessages);
        output.messages = messages;
        warnings.push(...messageWarnings);
        stats.messages.total = sp.chatMessages.length;
        stats.messages.converted = messages.length;
        stats.messages.skipped = sp.chatMessages.length - messages.length;
      }
      
      // 6. board messages -> front messages
      if (sp.boardMessages?.length) {
        const { frontMessages, fmWarnings } = this.convertBoardMessages(sp.boardMessages);
        output.frontMessages = frontMessages;
        warnings.push(...fmWarnings);
        stats.frontMessages.total = sp.boardMessages.length;
        stats.frontMessages.converted = frontMessages.length;
      }
      
      // 7. notes -> journal
      if (sp.notes?.length) {
        const { journal, journalWarnings } = this.convertNotes(sp.notes);
        output.journal = journal;
        warnings.push(...journalWarnings);
        stats.journal.total = sp.notes.length;
        stats.journal.converted = journal.length;
      }
      
      // 8. groups -> folders
      if (sp.groups?.length) {
        const { folders, folderWarnings } = this.convertGroups(sp.groups);
        output.folders = folders;
        warnings.push(...folderWarnings);
        stats.folders.total = sp.groups.length;
        stats.folders.converted = folders.length;
      }
      
      // 9. polls
      if (sp.polls?.length) {
        const { polls, pollWarnings } = this.convertPolls(sp.polls);
        output.polls = polls;
        warnings.push(...pollWarnings);
        stats.polls.total = sp.polls.length;
        stats.polls.converted = polls.length;
      }
      
      // 10. config
      if (sp.users?.length) {
        const user = sp.users[0];
        output.config = {
          systemName: user?.username || null,
          analyticsEnabled: 0,
          moodTrackingEnabled: 1,
          journalPromptsEnabled: 0,
          onboardingComplete: 1,
          federationEnabled: 0,
          federationServerUrl: null,
          federationHandle: null,
          federationUserId: null,
        };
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
        errors: [err instanceof Error ? err.message : 'Unknown conversion error'],
        stats,
      };
    }
  }

  private convertCustomFields(spFields: SPCustomField[]): { 
    fields: PluralLogCustomFieldDef[]; 
    fieldWarnings: CommandWarning[];
  } {
    const fields: PluralLogCustomFieldDef[] = [];
    const fieldWarnings: CommandWarning[] = [];
    
    for (let i = 0; i < spFields.length; i++) {
      const sp = spFields[i];
      
      if (!sp._id || !sp.name) {
        fieldWarnings.push({
          type: 'skipped',
          message: `Skipped custom field at index ${i}: missing required fields`,
        });
        continue;
      }
      
      const newId = generateId();
      this.fieldIdMap.set(sp._id, newId);
      
      fields.push({
        id: newId,
        name: sp.name,
        fieldType: mapFieldType(sp.type),
        choices: null,
        sortOrder: parseInt(sp.order || '0', 10) || i,
      });
    }
    
    return { fields, fieldWarnings };
  }

  private convertMembers(spMembers: SPMember[]): {
    members: PluralLogMember[];
    memberWarnings: CommandWarning[];
  } {
    const members: PluralLogMember[] = [];
    const memberWarnings: CommandWarning[] = [];
    let archivedCount = 0;
    
    for (const sp of spMembers) {
      if (!sp._id || !sp.name) {
        memberWarnings.push({ type: 'skipped', message: 'Skipped member: missing ID or name' });
        continue;
      }
      
      const newId = generateId();
      this.memberIdMap.set(sp._id, newId);
      
      // convert custom field values
      const customFields: Record<string, string> = {};
      if (sp.info) {
        for (const [spFieldId, value] of Object.entries(sp.info)) {
          const newFieldId = this.fieldIdMap.get(spFieldId);
          if (newFieldId && value) {
            customFields[newFieldId] = value;
          }
        }
      }
      
      // build description, noting if archived
      let description = cleanDescription(sp.desc);
      if (sp.archived) {
        archivedCount++;
        const archiveNote = sp.archivedReason 
          ? `[Archived: ${sp.archivedReason}]`
          : '[Archived]';
        description = description 
          ? `${archiveNote}\n\n${description}`
          : archiveNote;
      }
      
      members.push({
        id: newId,
        name: sp.name,
        pronouns: sp.pronouns || null,
        role: null,
        description,
        color: hexToFlutterColor(sp.color),
        avatarEmoji: null,
        profileImagePath: sp.avatarUrl || null,
        profileMarkdown: sp.supportDescMarkdown ? sp.desc : null,
        customFields: JSON.stringify(customFields),
        parentMemberId: null,
        createdAt: normalizeTimestamp(sp.lastOperationTime) || Date.now(),
        vault: '{}',
      });
    }
    
    if (archivedCount > 0) {
      memberWarnings.push({
        type: 'modified',
        message: `${archivedCount} archived member${archivedCount > 1 ? 's' : ''} imported with [Archived] note`,
        details: 'Archived members are included so their front history is preserved. You can delete them in PluralLog if desired.',
      });
    }
    
    return { members, memberWarnings };
  }

  private convertFrontHistory(spFronts: SPFrontEntry[]): {
    events: PluralLogSwitchEvent[];
    eventWarnings: CommandWarning[];
  } {
    const events: PluralLogSwitchEvent[] = [];
    const eventWarnings: CommandWarning[] = [];
    
    // filter out custom fronts and invalid entries first
    const validFronts: SPFrontEntry[] = [];
    let customFrontCount = 0;
    let invalidCount = 0;
    
    for (const sp of spFronts) {
      if (sp.custom) {
        customFrontCount++;
        continue;
      }
      if (!sp._id || !sp.member) {
        invalidCount++;
        continue;
      }
      const memberId = this.memberIdMap.get(sp.member);
      if (!memberId) {
        // this shouldn't happen now that we include archived members
        eventWarnings.push({
          type: 'missing_reference',
          message: `Skipped front entry: member ${sp.member} not found`,
        });
        continue;
      }
      validFronts.push(sp);
    }
    
    if (customFrontCount > 0) {
      eventWarnings.push({
        type: 'skipped',
        message: `${customFrontCount} custom front${customFrontCount > 1 ? 's' : ''} skipped`,
        details: 'PluralLog does not support custom fronts (front states without a member).',
      });
    }
    
    if (invalidCount > 0) {
      eventWarnings.push({
        type: 'skipped',
        message: `${invalidCount} invalid front entr${invalidCount > 1 ? 'ies' : 'y'} skipped`,
        details: 'Missing required ID or member reference.',
      });
    }
    
    if (validFronts.length === 0) {
      return { events, eventWarnings };
    }
    
    // sort by start time
    validFronts.sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
    
    // merge overlapping fronts into co-fronting events
    // SP stores each fronter as a separate entry; we need to combine concurrent ones
    const merged = this.mergeConcurrentFronts(validFronts);
    
    for (const group of merged) {
      const primaryMemberId = this.memberIdMap.get(group.members[0])!;
      const cofronterIds = group.members
        .slice(1)
        .map(spId => this.memberIdMap.get(spId))
        .filter((id): id is string => id !== undefined);
      
      events.push({
        id: generateId(),
        memberId: primaryMemberId,
        startTime: normalizeTimestamp(group.startTime),
        endTime: group.endTime ? normalizeTimestamp(group.endTime) : null,
        notes: group.notes || null,
        cofronterIds: cofronterIds.join(','),
      });
    }
    
    const totalCofronts = merged.filter(g => g.members.length > 1).length;
    if (totalCofronts > 0) {
      eventWarnings.push({
        type: 'modified',
        message: `${totalCofronts} co-fronting event${totalCofronts > 1 ? 's' : ''} detected and merged`,
        details: `Simply Plural tracks each fronter separately. Overlapping front times have been combined into co-fronting events.`,
      });
    }
    
    return { events, eventWarnings };
  }

  // merge SP front entries that overlap in time into single events with co-fronters
  private mergeConcurrentFronts(fronts: SPFrontEntry[]): Array<{
    members: string[];
    startTime: number;
    endTime: number | null;
    notes: string | null;
  }> {
    if (fronts.length === 0) return [];
    
    // build a timeline of all front start/end events
    type TimelineEvent = {
      time: number;
      type: 'start' | 'end';
      memberId: string;
      notes?: string;
    };
    
    const timeline: TimelineEvent[] = [];
    
    for (const f of fronts) {
      const start = f.startTime || 0;
      const end = f.live ? null : (f.endTime || null);
      
      timeline.push({
        time: start,
        type: 'start',
        memberId: f.member!,
        notes: f.customStatus,
      });
      
      if (end !== null) {
        timeline.push({
          time: end,
          type: 'end',
          memberId: f.member!,
        });
      }
    }
    
    // sort by time, with 'end' events before 'start' events at same time
    // this ensures clean transitions
    timeline.sort((a, b) => {
      if (a.time !== b.time) return a.time - b.time;
      // ends before starts at same timestamp
      if (a.type === 'end' && b.type === 'start') return -1;
      if (a.type === 'start' && b.type === 'end') return 1;
      return 0;
    });
    
    // walk through timeline, tracking who's currently fronting
    const result: Array<{
      members: string[];
      startTime: number;
      endTime: number | null;
      notes: string | null;
    }> = [];
    
    const currentFronters = new Set<string>();
    let currentStart: number | null = null;
    let currentNotes: string | null = null;
    
    const flushCurrent = (endTime: number | null) => {
      if (currentStart !== null && currentFronters.size > 0) {
        result.push({
          members: Array.from(currentFronters),
          startTime: currentStart,
          endTime,
          notes: currentNotes,
        });
      }
    };
    
    for (const event of timeline) {
      const prevSize = currentFronters.size;
      
      if (event.type === 'start') {
        // if fronters changed, close previous segment and start new one
        if (currentFronters.size > 0 && currentStart !== null && event.time > currentStart) {
          flushCurrent(event.time);
          currentStart = event.time;
        } else if (currentFronters.size === 0) {
          currentStart = event.time;
        }
        
        currentFronters.add(event.memberId);
        if (event.notes) currentNotes = event.notes;
        
      } else { // end
        if (currentFronters.has(event.memberId)) {
          // close current segment if this changes the composition
          if (currentStart !== null && event.time > currentStart) {
            flushCurrent(event.time);
          }
          currentFronters.delete(event.memberId);
          
          // start new segment with remaining fronters
          if (currentFronters.size > 0) {
            currentStart = event.time;
          } else {
            currentStart = null;
            currentNotes = null;
          }
        }
      }
    }
    
    // handle any still-active fronts (no end time)
    if (currentFronters.size > 0 && currentStart !== null) {
      result.push({
        members: Array.from(currentFronters),
        startTime: currentStart,
        endTime: null,
        notes: currentNotes,
      });
    }
    
    return result;
  }

  private convertChannels(spChannels: SPChannel[]): {
    channels: PluralLogChannel[];
    channelWarnings: CommandWarning[];
  } {
    const channels: PluralLogChannel[] = [];
    const channelWarnings: CommandWarning[] = [];
    
    for (const sp of spChannels) {
      if (!sp._id || !sp.name) {
        channelWarnings.push({ type: 'skipped', message: 'Skipped channel: missing ID or name' });
        continue;
      }
      
      const newId = `ch_${sp.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      this.channelIdMap.set(sp._id, newId);
      
      channels.push({
        id: newId,
        name: sp.name,
        icon: null,
      });
    }
    
    return { channels, channelWarnings };
  }

  private convertChatMessages(spMessages: SPChatMessage[]): {
    messages: PluralLogMessage[];
    messageWarnings: CommandWarning[];
  } {
    const messages: PluralLogMessage[] = [];
    const messageWarnings: CommandWarning[] = [];
    
    for (const sp of spMessages) {
      if (!sp._id || !sp.channel || !sp.writer) {
        messageWarnings.push({ type: 'skipped', message: 'Skipped message: missing required fields' });
        continue;
      }
      
      const channelId = this.channelIdMap.get(sp.channel);
      const authorId = this.memberIdMap.get(sp.writer);
      
      if (!channelId || !authorId) {
        messageWarnings.push({
          type: 'missing_reference',
          message: 'Skipped message: channel or author not found',
        });
        continue;
      }
      
      messages.push({
        id: generateId(),
        channelId,
        authorId,
        text: sp.message || '',
        timestamp: normalizeTimestamp(sp.writtenAt),
        pinned: 0,
        reactions: '',
      });
    }
    
    return { messages, messageWarnings };
  }

  private convertBoardMessages(spBoard: SPBoardMessage[]): {
    frontMessages: PluralLogFrontMessage[];
    fmWarnings: CommandWarning[];
  } {
    const frontMessages: PluralLogFrontMessage[] = [];
    const fmWarnings: CommandWarning[] = [];
    
    for (const sp of spBoard) {
      if (!sp._id || !sp.writtenBy || !sp.writtenFor) {
        fmWarnings.push({ type: 'skipped', message: 'Skipped board message: missing required fields' });
        continue;
      }
      
      const fromId = this.memberIdMap.get(sp.writtenBy);
      const toId = this.memberIdMap.get(sp.writtenFor);
      
      if (!fromId || !toId) {
        fmWarnings.push({ type: 'missing_reference', message: 'Skipped board message: sender or recipient not found' });
        continue;
      }
      
      let text = sp.message || '';
      if (sp.title) {
        text = `**${sp.title}**\n\n${text}`;
      }
      
      frontMessages.push({
        id: generateId(),
        fromMemberId: fromId,
        toMemberId: toId,
        text,
        createdAt: normalizeTimestamp(sp.writtenAt),
        read: sp.read ? 1 : 0,
      });
    }
    
    return { frontMessages, fmWarnings };
  }

  private convertNotes(spNotes: SPNote[]): {
    journal: PluralLogJournalEntry[];
    journalWarnings: CommandWarning[];
  } {
    const journal: PluralLogJournalEntry[] = [];
    const journalWarnings: CommandWarning[] = [];
    
    journalWarnings.push({
      type: 'modified',
      message: 'Notes converted to journal entries',
      details: 'SP notes are about a member. PluralLog journal entries are by a member.',
    });
    
    for (const sp of spNotes) {
      if (!sp._id || !sp.member) {
        journalWarnings.push({ type: 'skipped', message: 'Skipped note: missing ID or member' });
        continue;
      }
      
      const authorId = this.memberIdMap.get(sp.member);
      if (!authorId) {
        journalWarnings.push({ type: 'missing_reference', message: `Skipped note: member not found` });
        continue;
      }
      
      let text = sp.note || '';
      if (sp.title) {
        text = `# ${sp.title}\n\n${text}`;
      }
      
      journal.push({
        id: generateId(),
        authorId,
        text,
        emotion: guessEmotionFromColor(sp.color),
        timestamp: normalizeTimestamp(sp.date),
        tags: '',
        hidden: 0,
      });
    }
    
    return { journal, journalWarnings };
  }

  private convertGroups(spGroups: SPGroup[]): {
    folders: PluralLogFolder[];
    folderWarnings: CommandWarning[];
  } {
    const folders: PluralLogFolder[] = [];
    const folderWarnings: CommandWarning[] = [];
    
    for (let i = 0; i < spGroups.length; i++) {
      const sp = spGroups[i];
      
      if (!sp._id || !sp.name) {
        folderWarnings.push({ type: 'skipped', message: 'Skipped group: missing ID or name' });
        continue;
      }
      
      const memberIds = (sp.members || [])
        .map(spId => this.memberIdMap.get(spId))
        .filter((id): id is string => id !== undefined);
      
      folders.push({
        id: generateId(),
        name: sp.name,
        icon: sp.emoji || null,
        colorValue: hexToFlutterColor(sp.color),
        memberIds: memberIds.join(','),
        sortOrder: i,
      });
    }
    
    const hasNested = spGroups.some(g => g.parent);
    if (hasNested) {
      folderWarnings.push({
        type: 'data_loss',
        message: 'Nested group hierarchy not preserved',
        details: 'SP supports nested groups. PluralLog folders are flat.',
      });
    }
    
    return { folders, folderWarnings };
  }

  private convertPolls(spPolls: SPPoll[]): {
    polls: PluralLogPoll[];
    pollWarnings: CommandWarning[];
  } {
    const polls: PluralLogPoll[] = [];
    const pollWarnings: CommandWarning[] = [];
    
    for (const sp of spPolls) {
      if (!sp._id || !sp.name) {
        pollWarnings.push({ type: 'skipped', message: 'Skipped poll: missing ID or name' });
        continue;
      }
      
      const options = (sp.options || []).map(o => o.name);
      
      const votes: string[] = [];
      for (const v of sp.votes || []) {
        const memberId = this.memberIdMap.get(v.id);
        if (memberId) {
          votes.push(`${memberId}:${v.vote}`);
        }
      }
      
      const isClosed = sp.endTime ? sp.endTime < Date.now() : false;
      
      polls.push({
        id: generateId(),
        question: sp.name + (sp.desc ? `\n\n${sp.desc}` : ''),
        options: joinWithTriplePipe(options),
        votes: votes.join(','),
        createdAt: normalizeTimestamp(sp.lastOperationTime) || Date.now(),
        closed: isClosed ? 1 : 0,
      });
    }
    
    return { polls, pollWarnings };
  }
}
