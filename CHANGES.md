# Changes Summary

## 1. Tool Call Grouping (Collapsible)
**Created:**
- `apps/web/src/features/conversations/components/tool-call-group.tsx` - Component to group consecutive tool calls with expand/collapse

**Pattern:** Shows summary like "Sam used 5 tools" with expand to see individual calls.

## 2. Progress Bar Removal
**Edited:**
- `apps/web/src/features/conversations/components/work-panel.tsx` - Removed progress bar (line 37, the `<div className="mt-1 h-1...">` element)

## 3. Compact Mode Toggle
**Edited:**
- `apps/web/src/features/conversations/components/chat.tsx`:
  - Added `Minimize2` icon import
  - Added `compactMode` state (persisted to localStorage per conversation)
  - Added compact toggle button in header
  - Pass `compact` prop to MessageItem
  
- `apps/web/src/features/conversations/components/message-item.tsx`:
  - Added `compact` prop
  - Renders single-line view (timestamp + first line) when compact=true

## 4. Slash Commands
**Edited:**
- `apps/web/src/features/conversations/components/composer.tsx`:
  - Added slash command detection (triggers on `/` prefix)
  - Dropdown shows `/compact`, `/expand`, `/help`, `/clear`
  - `onSlashCommand` callback prop executes commands
  - Clears input after command execution

- `apps/web/src/features/conversations/components/chat.tsx`:
  - Wired slash commands `/compact` and `/expand` to toggle compact mode

## 5. Hierarchical Projects & Teams (Sub-projects / OUs)
**Created:**
- `db/migrations/00008_hierarchical_org.sql` - Adds `parent_id` columns to projects and teams tables

**Edited:**
- `api/openapi.json`:
  - Added `parentId` field (type: string | null) to Project schema
  - Added `parentId` field (type: string | null) to Team schema

**Created:**
- `apps/web/src/features/projects/components/project-tree.tsx` - Tree view with expand/collapse, move to root
- `apps/web/src/features/teams/components/team-tree.tsx` - Tree view with expand/collapse, move to root

**Integration needed:**
- Update Project/Team list pages to use tree views instead of flat lists
- Update API routes to accept parentId on create/update
- Update server-side query logic to handle hierarchical relationships
