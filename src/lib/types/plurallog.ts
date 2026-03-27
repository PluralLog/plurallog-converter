// plurallog-converter/src/lib/types/plurallog.ts
// 
// these types match the PluralLog export schema exactly.
// see plurallog_export_schema.txt for the full spec.

export interface PluralLogExport {
  config?: PluralLogConfig;
  members?: PluralLogMember[];
  switchEvents?: PluralLogSwitchEvent[];
  channels?: PluralLogChannel[];
  messages?: PluralLogMessage[];
  journal?: PluralLogJournalEntry[];
  polls?: PluralLogPoll[];
  customFieldDefs?: PluralLogCustomFieldDef[];
  frontMessages?: PluralLogFrontMessage[];
  folders?: PluralLogFolder[];
}

export interface PluralLogConfig {
  systemName?: string | null;
  analyticsEnabled?: 0 | 1;
  moodTrackingEnabled?: 0 | 1;
  journalPromptsEnabled?: 0 | 1;
  onboardingComplete?: 0 | 1;
  federationEnabled?: 0 | 1;
  federationServerUrl?: string | null;
  federationHandle?: string | null;
  federationUserId?: string | null;
}

export interface PluralLogMember {
  id: string;
  name: string;
  pronouns?: string | null;
  role?: string | null;
  description?: string | null;
  color: number; // Flutter Color.value (0xAARRGGBB)
  avatarEmoji?: string | null;
  profileImagePath?: string | null;
  profileMarkdown?: string | null;
  customFields: string; // JSON-encoded Map<String,String>
  parentMemberId?: string | null;
  createdAt: number; // milliseconds since epoch
  vault?: string; // JSON-encoded Map<String,String> - private data shared separately
}

export interface PluralLogSwitchEvent {
  id: string;
  memberId: string;
  startTime: number; // milliseconds since epoch
  endTime?: number | null;
  notes?: string | null;
  cofronterIds: string; // comma-separated member IDs
}

export interface PluralLogChannel {
  id: string;
  name: string;
  icon?: string | null;
}

export interface PluralLogMessage {
  id: string;
  channelId: string;
  authorId: string;
  text: string;
  timestamp: number;
  pinned: 0 | 1;
  reactions: string; // comma-separated emoji
}

export interface PluralLogJournalEntry {
  id: string;
  authorId: string;
  text: string;
  emotion?: string | null; // "happy" | "neutral" | "sad" | "anxious" | "angry" | "dissociated"
  timestamp: number;
  tags: string; // comma-separated
  hidden: 0 | 1;
}

export interface PluralLogPoll {
  id: string;
  question: string;
  options: string; // "|||"-delimited
  votes: string; // comma-separated "memberId:optionIndex" pairs
  createdAt: number;
  closed: 0 | 1;
}

export interface PluralLogCustomFieldDef {
  id: string;
  name: string;
  fieldType: 'text' | 'markdown' | 'boolean' | 'choice' | 'image_url';
  choices?: string | null; // "|||"-delimited
  sortOrder: number;
}

export interface PluralLogFrontMessage {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  text: string;
  createdAt: number;
  read: 0 | 1;
}

export interface PluralLogFolder {
  id: string;
  name: string;
  icon?: string | null;
  colorValue: number;
  memberIds: string; // comma-separated
  sortOrder: number;
}
