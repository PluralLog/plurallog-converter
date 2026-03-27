// plurallog-converter/src/lib/types/pluralkit.ts
//
// types for PluralKit's export format. PK is a Discord bot so the export
// is focused on Discord-related stuff (proxy tags, webhooks, etc).
// we won't be able to preserve all of that in PluralLog.

export interface PluralKitExport {
  // system info
  version: number; // export format version, usually 2
  id: string; // 5-6 char system ID
  uuid: string;
  name?: string | null;
  description?: string | null;
  tag?: string | null;
  pronouns?: string | null;
  avatar_url?: string | null;
  banner?: string | null;
  color?: string | null; // hex without #
  created: string; // ISO datetime
  
  // privacy settings (we don't really use these)
  privacy?: PKSystemPrivacy;
  
  // the good stuff
  members: PKMember[];
  groups?: PKGroup[];
  switches: PKSwitch[];
  
  // settings we mostly ignore
  config?: PKConfig;
  accounts?: string[]; // linked Discord account IDs
}

export interface PKSystemPrivacy {
  name_privacy?: 'public' | 'private';
  description_privacy?: 'public' | 'private';
  avatar_privacy?: 'public' | 'private';
  banner_privacy?: 'public' | 'private';
  pronoun_privacy?: 'public' | 'private';
  member_list_privacy?: 'public' | 'private';
  group_list_privacy?: 'public' | 'private';
  front_privacy?: 'public' | 'private';
  front_history_privacy?: 'public' | 'private';
}

export interface PKMember {
  id: string; // 5-6 char member ID
  uuid: string;
  name: string;
  display_name?: string | null;
  color?: string | null; // hex without #
  birthday?: string | null; // YYYY-MM-DD, year 0004 means hidden
  pronouns?: string | null;
  avatar_url?: string | null;
  webhook_avatar_url?: string | null;
  banner?: string | null;
  description?: string | null;
  created?: string | null; // ISO datetime
  keep_proxy?: boolean;
  tts?: boolean;
  autoproxy_enabled?: boolean | null;
  message_count?: number | null;
  last_message_timestamp?: string | null;
  
  // proxy tags for Discord - we can't use these but might show them
  proxy_tags?: PKProxyTag[];
  
  // privacy
  privacy?: PKMemberPrivacy;
}

export interface PKProxyTag {
  prefix?: string | null;
  suffix?: string | null;
}

export interface PKMemberPrivacy {
  visibility?: 'public' | 'private';
  name_privacy?: 'public' | 'private';
  description_privacy?: 'public' | 'private';
  birthday_privacy?: 'public' | 'private';
  pronoun_privacy?: 'public' | 'private';
  avatar_privacy?: 'public' | 'private';
  banner_privacy?: 'public' | 'private';
  metadata_privacy?: 'public' | 'private';
  proxy_privacy?: 'public' | 'private';
}

export interface PKGroup {
  id: string;
  uuid: string;
  name: string;
  display_name?: string | null;
  description?: string | null;
  icon?: string | null;
  banner?: string | null;
  color?: string | null;
  created?: string | null;
  members?: string[]; // member IDs
  privacy?: PKGroupPrivacy;
}

export interface PKGroupPrivacy {
  name_privacy?: 'public' | 'private';
  description_privacy?: 'public' | 'private';
  icon_privacy?: 'public' | 'private';
  list_privacy?: 'public' | 'private';
  metadata_privacy?: 'public' | 'private';
  visibility?: 'public' | 'private';
}

export interface PKSwitch {
  id: string; // UUID
  timestamp: string; // ISO datetime
  members: string[]; // array of member IDs (5-6 char IDs, not UUIDs)
}

export interface PKConfig {
  timezone?: string;
  pings_enabled?: boolean;
  latch_timeout?: number | null;
  member_default_private?: boolean;
  group_default_private?: boolean;
  show_private_info?: boolean;
  member_limit?: number;
  group_limit?: number;
}
