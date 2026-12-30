# AGENTS.md

## Project overview

This workspace contains Obsidian desktop plugin development focused on lightweight, floating, dynamically sized notes.

The primary development platform is macOS.

## Workspace structure

- `foli/` — Standalone Foli plugin.
- `upstream/` — Dynamic height contribution.
- `translucency/` — Scratchpad translucency feature.
- `drag-fix/` — Window dragging fix.
- Root source files — Local Floating Notes development build.
- `original/`, `before-*/`, `pre-edge/` — Historical backups.
- `share-build/`, `share-files/` — Distribution and sharing files.

These are separate development targets. Confirm the intended target from the request and check its Git branch before editing.

## Development principles

- Keep implementations simple and maintainable.
- Prefer native Obsidian and Electron APIs.
- Avoid unnecessary dependencies.
- Preserve existing functionality unless explicitly changing it.
- Keep changes focused on the requested feature.
- Investigate root causes before adding workarounds.

## Product principles

- Prioritize fast, frictionless note-taking.
- Keep the interface minimal and visually quiet.
- Preserve native macOS window behavior.
- Avoid unnecessary controls, dialogs, and settings.
- Respect existing Obsidian themes and user preferences.

## Behavior to protect

Where supported by the target plugin, preserve the following behaviors.

- Dynamic height as content grows and shrinks.
- Manual resizing and user-defined dimensions.
- Window dragging and positioning.
- Keyboard focus and cursor position.
- Transparency and background effects.
- Existing notes and persisted settings.
- Reliable opening, hiding, and reopening.

## Testing

- Review the target's `package.json` before running commands.
- Run the relevant build and automated tests after changes.
- For Foli, run `npm test` and `npm run build`.
- For `fork-main/`, run `npm test`.

## File management

- Edit source files and regenerate compiled outputs.
- Leave historical backups untouched.
- Never overwrite vault notes or user settings.
- Avoid creating additional backup directories unnecessarily.
- Keep distribution archives separate from development files.

## Git workflow

- Check the current branch and working tree before editing.
- Preserve unrelated user changes.
- Keep upstream contributions isolated from personal features.
- Do not commit, push, publish, or release unless requested.

## Working conventions

Foli (`foli/`) is the primary project and default development target.

Treat `fork-main/` and other Floating Notes working copies as read-only references. Do not modify or synchronize them unless explicitly requested.

Foli should evolve independently.

## References

- [Raycast Notes](https://www.raycast.com/core-features/notes)

## Living feature inventory

For every added, changed or removed Foli feature, update `docs/feature-checklist.md` in the same change. Keep stable IDs, document availability and the entry point, add a repeatable check with its expected result, and append the change history. Update affected checks in `docs/mac-testing.md` and `docs/windows-testing.md`, the implementation log and README. Keep automated coverage separate from observed device results.
