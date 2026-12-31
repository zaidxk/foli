# Foli feature inventory and regression checklist

Baseline · 0.1.0 · Desktop · [Mac sign-off](mac-testing.md) · [Windows tests](windows-testing.md) · [Implementation evidence](cross-platform-plan.md)

This is the living record of what Foli does. Each ID describes a user action and the expected result. A box means a manual check for one build on one machine. Copy the checklist for each run or record IDs in the run log. An empty box makes no claim about automated coverage. Use **blocked** for missing hardware and **N/A** for a feature outside the build.

**Keep this current.** In the same change as each feature, add a new stable ID, entry point, platform or helper requirement, default if applicable, test and expected outcome. Update changed behavior in place. Retire removed IDs in the history, never reuse them. Update affected platform checks, README and automated tests. Keep historical results tied to their archive. Review commands, actions, settings, toolbar, integrations and platform paths before every release.

## Test setup

Use a temporary vault with two Markdown files named Alpha and Beta, a small image and a folder named Inbox. Start with the standard plugin, default theme and no other community plugins. Keep a second test vault for the optional Mac helper. Use disposable text for clipboard, capture, move and deletion tests. Record the build hash, OS and Obsidian versions. Reset capture to Fixed and exit special window modes between groups.

## Start, edit and navigate

- [ ] F01 **Install and enable.** Put the extracted foli folder under .obsidian/plugins. Enable it and use the feather ribbon or Toggle scratchpad command. The first open creates Scratchpad.md if absent. An existing file opens with its contents intact.
- [ ] F02 **Hide and return.** Use Hide Foli, Escape and Toggle scratchpad. Return to an editable note with the expected cursor and no extra window. Close the popout completely and open again.
- [ ] F03 **Native editor.** Type Markdown, click blank space below the text, undo and redo. Paste an image, embed it and follow a vault link. Confirm the saved file and attachment in the main vault after restart.
- [ ] F04 **Toolbar.** Hover to reveal the browser feather, filename, fit, plus and ellipsis. Drag the gaps beside the title. Buttons and editor clicks must not drag the window.
- [ ] F05 **Actions.** Open via ellipsis, Open actions or Cmd+Shift+K (Ctrl+Shift+K elsewhere). Filter by name, use arrows and Return, or click. Escape clears a query, closes Actions, then hides Foli on successive presses. Foli Settings opens the correct tab.
- [ ] F06 **Word and character counter.** Type “one two” without quotes. Expect 2 words or 7 characters after clicking the count. Select “one” and verify selection and total counts. Check persistence and editor focus. The count hides in collapsed or non-Markdown views.
- [ ] F07 **Browse Notes / Search and switch notes.** Search for Beta by path via the toolbar or command. Pin Note and reopen the picker. Pinned files sort first. Unpin Note restores normal ordering. This is separate from window pinning.
- [ ] F08 **Next recent scratchpad.** Visit Alpha and Beta. Cycle recent notes, skipping the current and missing files. With no other valid recent note the picker opens. Check after a restart.
- [ ] F09 **Go Back / Go Forward.** Visit several notes, navigate both directions, then branch to another note. Check renamed or deleted entries never open the wrong file.
- [ ] F10 **Find in Note.** Search in the open Markdown note. Escape dismisses search before hiding the window.
- [ ] F11 **Copy Note Link / Copy as Markdown.** Paste into a disposable note. Expect the vault’s link format and the entire current Markdown buffer, including recent edits.
- [ ] F12 **Open in Obsidian.** Return a file to an existing matching main tab or open a new tab when none exists.

## Capture and file operations

- [ ] C01 **Fixed.** Set Fixed note to Inbox/Ideas.md. Show Foli again. Verify the new path and existing text. A change to capture settings must leave an open editor intact until the next show.
- [ ] C02 **Active.** Select Alpha in the main window, show Foli, then repeat with Beta. With no tracked main note, check the fixed note fallback.
- [ ] C03 **New.** Set Folder for new notes, then use New scratchpad, the plus button or New Note. Expect a distinct timestamped file. New mode also creates a file on each ordinary show. Peek must never do so.
- [ ] C04 **Daily / Open Daily Note.** Check the core Daily Notes folder and date format, then test without its settings. Fallback is YYYY-MM-DD.md. A missing note starts empty without the daily template.
- [ ] C05 **View.** Set View ID to a registered view such as outline. Show the view, check unavailable file actions, then return to Fixed. Try a missing view ID and verify recovery.
- [ ] C06 **Refresh capture on every show.** In Fixed mode browse to Beta. Hide and reopen with refresh off, then on. The latter returns to the fixed target.
- [ ] C07 **Append to daily note.** Submit one line. Confirm one timestamped bullet at the end of today’s note without modifying earlier text. Cancel a second entry.
- [ ] C08 **Add task.** Submit to Tasks.md, then change Task inbox to Inbox/Tasks.md. Verify one unchecked task per submission. Blank and canceled input writes nothing.
- [ ] C09 **Rename.** Click the title. Test Escape, Return and clicking away. Preserve the folder and .md extension. Reject invalid or duplicate names. Check the fixed path, pins, history and recent entries follow a rename.
- [ ] C10 **Duplicate Note.** Duplicate a freshly edited note twice. Copies have distinct names in the same folder, contain the live contents and leave the original intact.
- [ ] C11 **Move Note / Move scratchpad to permanent note.** Move a disposable fixed scratchpad to Inbox/Keep.md. Confirm its contents moved and Foli provides a fresh pad. Reject an occupied destination, absolute path or parent traversal without overwriting either file.
- [ ] C12 **Move Note to Trash.** Use only a disposable copy. Check the path and warning, cancel, then confirm separately. Obsidian’s deletion preference applies and may delete permanently. A stale confirmation must not delete another file.

## Window behavior

- [ ] WN01 **Always on top** defaults on. Toggle always on top, switch apps and verify the level. With pinning off, Hide on blur hides Foli when focus leaves. Pinning overrides that option. In Chrome and Firefox on Windows and macOS, enter browser and video fullscreen with Foli pinned. On Mac enable WN09. Hide and reopen Foli, type a line, then click the video. Expect the note to remain above playback without switching desktops or stealing focus back.
- [ ] WN02 **Fit height to content** defaults on. Add and remove lines, wrap text and load an image. Grow and shrink from the appropriate edge. A long note scrolls around 80% of the work area. Check reduced motion.
- [ ] WN03 **Manual resize.** Drag an edge, type and move the window. Manual sizing pauses fitting. Fit to Content or the scan button resumes it. While fitting, click the scan button and verify the current size holds as you type. Click again to resume fitting. Ordinary reopen resumes fitting.
- [ ] WN04 **Fit width too / Automatic Width.** Enable while fitting. Add a long visible line and shorten it. Width adapts within display limits. Disable and check that height fitting still works.
- [ ] WN05 **Placement.** Center Window, drag, hide and reopen on each display. Test Open at pointer, Snap to nearby edges and disconnecting a display. Keep the window reachable.
- [ ] WN06 **Dock on the nearest side.** Enable, move the pointer away, hover over the tucked edge and repeat on the other side. Verify size restoration. Toggle scratchpad also reveals a tucked window.
- [ ] WN07 **Collapse or expand.** Use Collapse Window, the command or double-click a toolbar gap. Expand with the feather or toggle. Verify original size and content.
- [ ] WN08 **Toggle click-through.** Verify a keyboard recovery method first. Enable click-through, interact with the app underneath, then recover with Toggle scratchpad or the Foli URI. Confirm normal opacity and input return.
- [ ] WN09 **Show on all Spaces** where available. Turn on and off, change Spaces and enter a full-screen app. Verify the main Obsidian window and Dock icon remain available.
- [ ] WN10 **Hide tabs / Keep main window awake.** Toggle tab visibility. Try backgrounding Obsidian with the awake option on and off. It controls background throttling of the main window. Close Foli to restore normal behavior.
- [ ] WN11 **Side panels.** Enable Show panel controls. Toggle Left Panel and Right Panel, initially file-explorer and backlink. Change view IDs, resize and reopen. Check widths, focus and return to one pane.
- [ ] WN12 **Ordinary popout fallback.** In the isolated smoke suite remove the Electron bridge. Verify editable native chrome, saved edits across close/reopen, unavailable options hidden and normal Foli controls restored on the next capable window.

## Appearance

- [ ] A01 **Style.** Switch Paper, Midnight, Minimal, Native and Glass where available. Try a light and dark vault theme. Check text contrast, menus and the unchanged main window.
- [ ] A02 **Typography and spacing.** Set Font family and clear it to restore the vault default. Test Text size (12–30), Increase, Decrease and Reset Text Size (16), Editor inset (4–60) and Corner radius (0–32) outside Windows. On Windows the OS controls rounding. In Foli settings choose Paper, then Midnight. Focus and blur the scratchpad with frost off and on where available. Expect continuous fill to the native corners and no accent outline on supported hosts. Check reflow and persistence.
- [ ] A03 **Translucent background / Toggle Transparency** on Mac. Vary Background opacity from 0 to 30 to 100%. The text stays crisp. With transparency off, changing opacity turns it on again.
- [ ] A04 **Frosted glass.** Compare a moving patterned background with frost on and off, focused and inactive. Verify actual native blur, split-pane reset and single-pane recovery. On Mac, toggle frost in Appearance at 30% and verify Background opacity retains its value. Slide to zero to clear both tint and blur, then back to 30% to restore frost. The helper also fades native blur. Windows Acrylic is experimental. Unsupported effects should be absent, with no simulated blur.
- [ ] A05 **Zen mode.** Enter and exit via Actions, Toggle zen mode or Cmd+Shift+Period (Ctrl elsewhere). Hover must not restore hidden controls while Zen is active.
- [ ] A06 **Settings preview.** Test appearance changes with Foli open, hidden manually and hidden by blur. An automatically hidden window can preview changes without taking focus. A manually hidden window stays hidden.

## Shortcuts, integrations and optional Mac helper

- [ ] I01 **Global toggle.** Bind an unused accelerator in one vault, invoke from another app and clear it. Try a conflicting or invalid binding. Check the notice and command palette fallback. Verify shortcut cleanup after disabling the plugin.
- [ ] I02 **Toggle note preview / Toggle Peek.** Test a closed popout and a hidden one in New mode. Preview an existing note without changing the file count. Dismiss with a second press, blur or Escape. Clicking or typing keeps the editor open. An already visible editor is left alone. With no available note expect a notice.
- [ ] I03 **Hold to peek** with Mac helper. Hold a modified shortcut. Release all modifiers to dismiss. Test immediate release, a long hold and typing before release. Check no late dismissal of an editor and no new file.
- [ ] I04 **Separate notes by foreground app** with Mac helper. Invoke from two apps. Check separate Foli/Contexts/&lt;bundle-id&gt;.md files and that each app returns to its own text. Disable to restore ordinary capture.
- [ ] I05 **Capture selected text** with Mac helper. Assign a shortcut, select harmless text in a compatible app and invoke once. Expect one append to the target Markdown note. Missing permission or selection should produce a notice without writing text.
- [ ] I06 **Launcher.** With only the test vault active, try `obsidian://foli` and the Mac Raycast script `scripts/foli.sh`. Check launch and toggle behavior. Confirm click-through recovery.
- [ ] I07 **Local toggle port.** Default 0 disables it. In a disposable setup, choose an unused port and send GET and POST to `http://127.0.0.1:<port>/toggle`. Each toggles once. Check a wrong path is rejected. Reset to 0 and verify the listener stops. It has no authentication.
- [ ] I08 **Persistence and recovery.** Change preferences, pin a note and reload. Disable while previewing and re-enable. Check one window, saved files, no abandoned shortcuts and no old events affecting the replacement. Repeat with a copy of previous test settings.

## Test records and history

| Build / hash | OS / Obsidian / helper | Passed IDs | Failed or blocked IDs | Evidence / retest |
| --- | --- | --- | --- | --- |
| 0.1.0 baseline | Manual run pending | — | — | Automated evidence lives in the implementation log |

**Change history.** 0.1.0 establishes the inventory from commands, Actions, settings, native integrations and window behavior. Append version, IDs and behavior changes here with each feature.

0.1.0 · WN03 · The scan button now pauses fitting at the current size and resumes it on the next click.

0.1.0 · A03, A04 · Shared linear background opacity across frost modes and added native material opacity in the Mac helper.

0.1.0 A02 - Windows uses native corners and suppresses the active accent when supported.

0.1.0 · WN01, WN09 · Create the Mac scratchpad as a panel for native fullscreen Spaces. Raise a visible pinned Windows note without activating it. Use the existing Always on top and Show on all Spaces controls.
