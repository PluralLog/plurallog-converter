// plurallog-converter/src/lib/utils.ts
//
// misc utilities for the converter. nothing fancy here.

// generate a uuid v4. we're not using the uuid package because this runs
// client-side and crypto.randomUUID() is available in all modern browsers.
export function generateId(): string {
  // use crypto.randomUUID if available (modern browsers)
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  
  // fallback for older environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// convert a hex color string to Flutter's Color.value format (0xAARRGGBB)
// SP uses various formats: "#ff0000", "ff0000", "#f00", etc.
export function hexToFlutterColor(hex: string | undefined | null): number {
  if (!hex) {
    // default to a neutral gray if no color provided
    return 0xff808080;
  }
  
  // strip leading # if present
  let clean = hex.replace(/^#/, '');
  
  // expand shorthand like "f00" to "ff0000"
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  
  // handle 8-character ARGB format
  if (clean.length === 8) {
    return parseInt(clean, 16);
  }
  
  // standard 6-character RGB - add full alpha
  if (clean.length === 6) {
    return parseInt('ff' + clean, 16);
  }
  
  // if we can't parse it, return gray
  return 0xff808080;
}

// the reverse - flutter color to hex string (for debugging mostly)
export function flutterColorToHex(color: number): string {
  const hex = color.toString(16).padStart(8, '0');
  return '#' + hex.slice(2); // drop the alpha for display
}

// plurallog uses "|||" as a delimiter for poll options and choices.
// this handles escaping if needed (though in practice it rarely is)
export function joinWithTriplePipe(items: string[]): string {
  return items.join('|||');
}

export function splitTriplePipe(str: string): string[] {
  if (!str) return [];
  return str.split('|||');
}

// timestamps in SP are usually unix milliseconds, same as JS Date.
// but sometimes they're seconds. this normalizes to milliseconds.
export function normalizeTimestamp(ts: number | undefined | null): number {
  if (!ts) return Date.now();
  
  // if it looks like seconds (before year 2001 in ms), convert to ms
  if (ts < 1000000000000) {
    return ts * 1000;
  }
  
  return ts;
}

// clean up markdown/description text. SP allows some HTML that we
// might want to strip or convert.
export function cleanDescription(text: string | undefined | null): string | null {
  if (!text) return null;
  
  // for now, just trim whitespace. we could do more aggressive
  // sanitization here if needed.
  const trimmed = text.trim();
  return trimmed || null;
}

// map SP's numeric field types to PluralLog's string types
export function mapFieldType(spType: number): 'text' | 'markdown' | 'boolean' | 'choice' | 'image_url' {
  // these are based on observing SP exports. the exact mapping isn't
  // documented anywhere, so this is educated guessing:
  // 0 = text
  // 1 = long text / markdown
  // 2 = color (we'll treat as text)
  // 3 = date (we'll treat as text)
  // 4 = checkbox / boolean
  // others = text fallback
  switch (spType) {
    case 0: return 'text';
    case 1: return 'markdown';
    case 4: return 'boolean';
    default: return 'text';
  }
}

// SP emotion/mood isn't stored the same way as PluralLog, but notes
// might have color-coded moods. this is a rough mapping.
export function guessEmotionFromColor(color: string | undefined): string | null {
  if (!color) return null;
  
  const hex = color.replace('#', '').toLowerCase();
  
  // very rough heuristics based on color psychology
  if (hex.startsWith('ff') || hex.startsWith('f00') || hex.startsWith('e00')) {
    return 'angry';
  }
  if (hex.startsWith('00f') || hex.startsWith('00e') || hex.startsWith('0000')) {
    return 'sad';
  }
  if (hex.startsWith('0f0') || hex.startsWith('0e0') || hex.startsWith('00ff00')) {
    return 'happy';
  }
  if (hex.startsWith('ff0') || hex.startsWith('ffa') || hex.startsWith('ffff00')) {
    return 'anxious';
  }
  if (hex.startsWith('808') || hex.startsWith('888') || hex.startsWith('aaa')) {
    return 'dissociated';
  }
  
  return 'neutral';
}
