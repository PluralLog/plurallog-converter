# PluralLog Converter

a browser-based tool for converting between PluralLog and other plural system apps.

## what it does

**Import TO PluralLog** - converts exports from other apps into PluralLog's format:
- **Simply Plural** - members, front history, channels, board messages, notes (as journal), groups (as folders), polls, custom fields
- **PluralKit** - members, switches, groups (as folders)

**Export FROM PluralLog** - converts your PluralLog data to other formats:
- **PluralKit** - members, switches, folders (as groups)  
- **Simply Plural** - members, switches, channels, journal (as notes), folders (as groups), polls, front messages (as board messages)

everything runs client-side in your browser - your data never touches any server.

## running locally

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # static export to out/
```

the build output goes to `out/` and can be deployed to any static hosting.

## architecture

uses the **Command pattern** for bidirectional conversion:

```
src/lib/commands/
  types.ts              # command interfaces
  import-simplyplural.ts
  import-pluralkit.ts
  export-simplyplural.ts
  export-pluralkit.ts
  index.ts              # registry + dispatch
```

each command implements either `ImportCommand` (external → PluralLog) or `ExportCommand` (PluralLog → external). the registry handles format detection and dispatching.

to add a new format:
1. create types in `src/lib/types/`
2. implement import command, export command, or both
3. add to the arrays in `src/lib/commands/index.ts`

## data mapping notes

some stuff doesn't map 1:1:

| Feature | Notes |
|---------|-------|
| SP notes ↔ PL journal | semantic shift: SP notes are *about* a member, PL journal is *by* a member |
| SP/PK groups ↔ PL folders | nested hierarchies flattened (PL folders are flat) |
| PK proxy tags | Discord-specific, stored in description but not used |
| PL vault | private data not exported (other apps don't have this) |
| PL front messages | only SP has board messages |
| SP custom fronts | skipped (PL requires a member) |
| co-fronting | SP tracks fronters separately, may lose relationships |

## privacy

static site, so no backend needed. conversion happens entirely in your browser. we can't see your data.

## license

MIT
