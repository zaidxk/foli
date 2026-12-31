# Foli

A floating Markdown scratchpad for Obsidian Desktop. Foli opens a real vault note in an Obsidian popout, so links, embedded images, pasted screenshots, editing and undo work through the native editor. Designed for macOS. This is an independent, early implementation inspired by the Floating Notes workflow and Raycast Notes.

## Try it

1. Extract one archive. The standard build is JavaScript and CSS. The Mac build adds an optional, unsigned universal native module for additional window effects, foreground app detection, selected text and hold-to-Peek. The standard build supports macOS vibrancy and toggle Peek. Only use native code you trust.
2. With Obsidian closed, place the extracted **foli** directory in your vault under **.obsidian/plugins/**. Keep main.js, styles.css and manifest.json together.
3. Enable Foli in Community plugins. Run **Foli: Toggle scratchpad** from the command palette. Foli opens or creates **Scratchpad.md** at the vault root. If another plugin uses that path, both will edit the same note. Change the path under Foli settings to keep them separate.

Hover to reveal the toolbar. The feather browses vault notes, the centered filename renames the file, and the plus creates a timestamped note. Drag the gaps beside the title to move the window. Manual resizing pauses automatic sizing. Click the scan icon to pause automatic sizing at the current size. Click it again to fit the content and resume automatic sizing.

Open the ellipsis menu or press Cmd+Shift+K (Ctrl+Shift+K on Windows/Linux) inside Foli to search Actions. Use the arrow keys and Return to choose. Escape clears the search, closes the menu, then hides the window on separate presses. Pin Note puts a file at the top of the browser. Foli stays above other apps by default. To hide it when you switch apps, open Foli settings → Advanced, turn off Always on top, and enable Hide on blur. Click the bottom-right count to switch between words and characters. Selecting text shows the selection count alongside the total.

For fullscreen video, keep **Always on top** enabled. On macOS, also enable **Show on all Spaces**. Both are on by default. Set a global toggle shortcut to hide and reopen Foli during playback. The standard build supports fullscreen Spaces without the Mac helper. Windows fullscreen behavior still needs device testing.

Zen hides the controls even on hover. Press Cmd+Shift+. (Ctrl+Shift+. on Windows/Linux) to enter or exit Zen. Use Toggle scratchpad to recover from click-through. Moving a note to trash requires confirmation and uses the vault’s deletion preference.

## Workflows

- Select Fixed, Active, New, Daily or View. Daily reads the core Daily Notes folder and date format when available and creates an empty note if needed. Foli does not apply the daily template. View accepts a registered view ID. Side panes accept view IDs too.
- Search notes, cycle recent pads, append a timestamped daily entry, capture a task, or move a note into a permanent location via Foli commands. Moving renames the actual vault file and refuses existing destinations.
- Turn on automatic width, pointer placement, edge docking or hide-on-blur individually. Width uses visible editor lines. Position is saved per display. Long content scrolls after 80% of the work area. Presets, type size, font, inset, radius, frost and tint are adjustable. Native effects apply to single-note windows. On macOS, Background opacity adjusts the regular background with Frosted glass off and the tinted glass with it on. The Mac helper also fades the native blur layer. The standard build keeps native blur at full strength until 0%, when both builds clear it. Text stays opaque. Windows 11 22H2 and later have an experimental Acrylic option when Electron exposes it. Other desktops use the regular theme or preset background. Windows and Linux still need device testing.
- Bind a global accelerator such as CommandOrControl+Shift+Space in Foli settings. Leave it blank to disable. Bind in one running vault only. For Raycast or Shortcuts, use scripts/foli.sh or the obsidian://foli URI to launch Obsidian. The optional loopback endpoint accepts GET or POST on /toggle at 127.0.0.1 on your chosen port. It is off by default and has no authentication. Local processes can toggle the window.
- Run **Toggle note preview** from the command palette to preview an existing note. Without the helper, assign **Toggle Peek** in Integrations for global access. Press again or use Escape to dismiss. Click in the note to keep editing.
- With the Mac helper, assign Peek a modified shortcut. Hold to preview an existing note without creating one, even in New mode. Release all modifiers to dismiss or click into the note to keep editing. Context mode opens Foli/Contexts/<bundle-id>.md for the foreground application. Capture selected text reads the focused control only when invoked via shortcut. It needs macOS Accessibility access for Obsidian and support in the source app.

## Development

Use Node 24 and npm ci. Run npm run build for type checking and bundling, npm test for layout tests, npm run package for foli.zip or npm run mac for foli-mac.zip. The native build needs Xcode Command Line Tools and Node headers. Run `npm run smoke` on a Mac with Obsidian installed in Applications. Use `FOLI_NO_HELPER=1 npm run smoke` to test the standard install. Set `OBSIDIAN_EXECUTABLE` to override the executable path. It launches an isolated temporary profile, enables the local build there and edits synthetic notes. It prints the temporary profile path for inspection.

This alpha uses Obsidian's Electron bridge, editor DOM and optional macOS window APIs. Compatibility can change across releases. Global shortcuts, Spaces, application-specific focus behavior, third-party views and themes need testing on your setup. No cloud service or analytics. MIT licensed.


## Desktop compatibility testing

If Electron window controls are unavailable, Foli opens an ordinary editable Obsidian popout. Toggle closes that window and opens it again on the next use. Foli checks for native controls again when it creates a window.

See the [implementation log](docs/cross-platform-plan.md) and the [Windows test record](docs/windows-testing.md) for coverage and open device checks.

The [feature inventory and regression checklist](docs/feature-checklist.md) covers all current workflows. Use the [Mac manual sign-off](docs/mac-testing.md) for checks that require a real desktop session.

- Windows controls scratchpad corners. Foli hides the radius slider there and disables the accent outline when Electron supports it. Saved radius preferences remain available on other platforms.
