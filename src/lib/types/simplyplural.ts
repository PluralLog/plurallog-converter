// plurallog-converter/src/lib/types/simplyplural.ts
//
// types for SimplyPlural's export format. derived from actual user exports
// and the API schema. SP exports are pretty chunky - they include a lot of
// internal state we don't need, but we'll pull out what matters.

export interface SimplyPluralExport {
  // the main stuff we care about
  members?: SPMember[];
  frontHistory?: SPFrontEntry[];
  customFields?: SPCustomField[];
  channels?: SPChannel[];
  chatMessages?: SPChatMessage[];
  boardMessages?: SPBoardMessage[];
  groups?: SPGroup[];
  polls?: SPPoll[];
  notes?: SPNote[];
  users?: SPUser[];
  
  // stuff we'll mostly ignore but might be present
  securityLogs?: unknown[];
  events?: unknown[];
  private?: unknown[];
  sharedFront?: unknown[];
  channelCategories?: SPChannelCategory[];
  automatedReminders?: unknown[];
  repeatedReminders?: unknown[];
  avatarExports?: unknown[];
  fronters?: unknown[];
  subscribers?: unknown[];
  tokens?: unknown[];
  queuedEvents?: unknown[];
  reports?: unknown[];
  messages?: unknown[];
  privateFront?: unknown[];
  comments?: unknown[];
  notifications?: unknown[];
  privacyBuckets?: SPPrivacyBucket[];
  friends?: unknown[];
  verifiedKeys?: unknown[];
  invalidJwtTokens?: unknown[];
  usage?: unknown[];
  frontStatuses?: unknown[];
  socketNotifications?: unknown[];
}

export interface SPMember {
  _id: string;
  name: string;
  pronouns?: string;
  color?: string; // hex string like "#ff0000" or "ff0000"
  desc?: string;
  avatarUrl?: string;
  avatarUuid?: string;
  supportDescMarkdown?: boolean;
  pkId?: string; // PluralKit ID if synced
  preventsFrontNotifs?: boolean;
  private?: boolean;
  preventTrusted?: boolean;
  archived?: boolean;
  archivedReason?: string;
  receiveMessageBoardNotifs?: boolean;
  uid: string;
  lastOperationTime?: number;
  buckets?: string[];
  
  // custom field values - keys are field IDs, values are the data
  info?: Record<string, string>;
  
  // avatar frame settings
  frame?: {
    bgShape?: string;
    bgClip?: string;
    bgStartColor?: string;
    bgEndColor?: string;
  };
}

export interface SPFrontEntry {
  _id: string;
  member: string; // member ID
  startTime: number; // unix timestamp in milliseconds
  endTime?: number;
  live?: boolean; // true if this is the current front
  custom?: boolean; // true if this is a "custom front" rather than a member
  customStatus?: string;
  uid: string;
  lastOperationTime?: number;
}

export interface SPCustomField {
  _id: string;
  name: string;
  order?: string; // yes, it's a string in their schema
  type: number; // 0=text, 1=?, etc - we'll map these
  supportMarkdown?: boolean;
  buckets?: string[];
  uid: string;
  lastOperationTime?: number;
  oid?: string;
}

export interface SPChannel {
  _id: string;
  name: string;
  desc?: string;
  uid: string;
  lastOperationTime?: number;
}

export interface SPChannelCategory {
  _id: string;
  name: string;
  desc?: string;
  channels: string[];
  uid: string;
  lastOperationTime?: number;
}

export interface SPChatMessage {
  _id: string;
  message: string;
  channel: string; // channel ID
  writer: string; // member ID
  writtenAt: number;
  iv?: string; // encryption IV - messages are encrypted at rest
  uid: string;
  lastOperationTime?: number;
  updatedAt?: number;
  replyTo?: string;
}

export interface SPBoardMessage {
  _id: string;
  title?: string;
  message: string;
  writtenBy: string; // member ID
  writtenFor: string; // member ID
  read: boolean;
  writtenAt: number;
  supportMarkdown?: boolean;
  uid: string;
  lastOperationTime?: number;
}

export interface SPGroup {
  _id: string;
  parent?: string; // parent group ID for nested groups
  name: string;
  color?: string;
  desc?: string;
  emoji?: string;
  supportDescMarkdown?: boolean;
  members: string[]; // member IDs
  uid: string;
  lastOperationTime?: number;
  buckets?: string[];
}

export interface SPPoll {
  _id: string;
  name: string;
  desc?: string;
  custom?: boolean;
  endTime?: number;
  options: SPPollOption[];
  votes?: SPPollVote[];
  supportDescMarkdown?: boolean;
  uid: string;
  lastOperationTime?: number;
}

export interface SPPollOption {
  name: string;
  color?: string;
}

export interface SPPollVote {
  id: string; // member ID
  vote: string; // option index as string
  comment?: string;
}

export interface SPNote {
  _id: string;
  title?: string;
  note: string;
  color?: string;
  member: string; // member ID this note is about
  date: number;
  supportMarkdown?: boolean;
  uid: string;
  lastOperationTime?: number;
}

export interface SPUser {
  _id: string;
  uid: string;
  username?: string;
  avatarUrl?: string;
  avatarUuid?: string;
  color?: string;
  desc?: string;
  supportDescMarkdown?: boolean;
  isAsystem?: boolean;
  fields?: Record<string, SPUserField>;
  frame?: Record<string, unknown>;
  lastOperationTime?: number;
}

export interface SPUserField {
  name: string;
  order: number;
  private: boolean;
  preventTrusted: boolean;
  type: number;
  supportMarkdown?: boolean;
}

export interface SPPrivacyBucket {
  _id: string;
  uid: string;
  name: string;
  icon?: string;
  rank?: string;
  desc?: string;
  color?: string;
}
