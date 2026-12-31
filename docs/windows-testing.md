# Foli Windows test record

**Status — awaiting first Windows PC run.** Start with W01–W08 on the available PC. Each checkbox means a real Windows observation. Mac smoke results and mocked tests do not check these boxes. Keep the IDs stable and add a dated results entry after each run. Update the related row whenever the [implementation plan](cross-platform-plan.md) changes. Cross-check the [full feature inventory](feature-checklist.md) for shared workflows.

## Build under test

**Fullscreen retest · W05.** Use the standard `foli-fullscreen-test.zip` directly, with SHA-256 `4bcc83fafead48d5925a6efe835e8c61ba1ce987086e9f2cbfeaa371cad7cbed`. This build includes the Windows pinning change. Follow the disposable vault steps below using this archive in place of the older inner ZIP. Record the browser versions and test entering fullscreen both before and after opening Foli.

The second desktop pass uses Foli 0.1.0. Extract `foli-windows-test.zip` to a local folder first. Only `foli.zip` goes into the installation steps below. The separate `source` folder is for W15. The expected SHA-256 of the **inner** `foli.zip` is

```text
ec55e8e30b338d137b9d922592ccb367c4023bafcb7df3da15f36a3c0a761b49
```

**Mac preflight only.** Both archives were inspected. Automated tests cover the Acrylic settings, material calls and fallback, synced preferences, delayed sizing and shortcut conflicts. These do not establish Windows behavior.

## Prepare the PC

1. Record the Windows edition and build from `winver`, Obsidian app and installer versions, display count and scaling, theme, transparency effects, and test build identifier. For the supplied archive, record `Get-FileHash .\foli.zip` in PowerShell.
2. Create a disposable local Obsidian vault. Close Obsidian. Extract the standard archive into the vault's `.obsidian\plugins` directory. Confirm `.obsidian\plugins\foli\manifest.json`, `main.js` and `styles.css` are siblings. No Mac helper or copied settings. Do not use a real notes vault.
3. Open that vault and enable Foli under Community plugins. Use only synthetic notes, a test image and a harmless app such as Notepad. Leave other plugins disabled for the first run. Restore any Windows preferences changed during testing.

## First run

- [ ] **W01 Install and persist.** Open **Foli: Toggle scratchpad** from the command palette. Type a unique line, hide, reopen and restart Obsidian. Verify the same Scratchpad.md, text, editability and one window. Check the developer console for Foli errors.
- [ ] **W02 Controls.** Check Settings → Foli and Ctrl+Shift+K. No Mac Spaces, context, selection, Hold to peek, Glass preset, clear transparency toggle or Toggle Transparency action. Toggle Peek is available when global shortcuts are supported.
- [ ] **W03 True blur.** On Windows 11 build 22621+ with Electron material support, turn on Frosted glass with a single Markdown pane. Move the note over a high-contrast pattern in Notepad. Look for real blurred movement behind crisp text. Adjust background opacity to 0, 30 and 100 percent. Check the tint follows the selected percentage without extra darkening. Turn frost off. The background becomes opaque and the slider disappears. Record any flat tint, black rectangle, unreadable text or ignored setting as a failure.
- [ ] **W04 Unsupported effects.** On an older build or host without material support, expect a normal solid theme with no frost or opacity controls. Test Windows transparency effects off and high contrast separately if available. Report visible controls that have no effect, including silent OS refusal. Restore prior settings. Mark unavailable configurations blocked.
- [ ] **W05 Window.** Drag the title gaps, resize from all edges, pin over Notepad, unpin and enable Hide on blur. Check focus, caret, topmost state, hide and reopen, minimize and restore, Alt+Tab and taskbar. Verify native controls remain usable.
  - [ ] **Fullscreen video.** Enable Always on top. In Chrome and Firefox separately, check a normal window, browser fullscreen, then player fullscreen on YouTube and another video site. Enter fullscreen with Foli visible, then hide and reopen it by shortcut during playback. Confirm the note stays above moving video, typing works without leaving fullscreen, and clicking the player returns keyboard control to it. Exit fullscreen and verify unpinning restores normal stacking.
- [ ] **W06 Fit.** Add 40 lines, paste an image, wrap a long line, delete and undo. Expect smooth growth and shrinkage, scrolling near 80% of work area and no shaking. Resize manually, type again, then Fit to Content. Manual size should hold until fitting resumes. Click the scan button while fitting, type and verify the size holds. Click again to resume fitting. Move alone must not pause fitting.
- [ ] **W07 Shortcuts.** Assign unused global toggle and Peek combinations, for example Control+Shift+F8 and Control+Shift+F9. Try from Notepad with Obsidian minimized. Try duplicate and invalid combinations. Expect a notice on conflicts and working palette commands. Clear bindings, disable and re-enable Foli. Check no duplicate callbacks or stolen shortcuts.
- [ ] **W08 Peek.** Use New capture mode with an existing note. Count files before and after a cold preview, rapid hide/reopen and repeated presses. No new file. Press again or Escape to dismiss, click or type to keep editing. Check focus loss to Notepad, release after a long key hold, and ordinary editor visibility. Record auto-repeat and cursor changes.

## Extended regression pass

- [ ] **W09 Materials.** Switch light/dark, custom theme, presets, side panels and preview/edit mode. Frost clears on split panes and returns with one note. Hide, reopen and recreate the window. No effect leaks into the main app. Check a synthetic Mac settings copy retains Glass and Mac-only preferences across unrelated edits.
- [ ] **W10 Displays.** Test 100%, 125% and 150% scaling where available, mixed-DPI monitors, a monitor left of primary, taskbar edges, pointer opening, snapping, centering, docking and unplugging a monitor. Verify visible bounds, correct position memory and no drift. Test automatic width, lower-half upward growth and reduced motion.
- [ ] **W11 Recovery.** Collapse and expand, enter and exit Zen with Ctrl+Shift+Period, enable click-through only after verifying a recovery shortcut. Recover via Toggle scratchpad or `obsidian://foli`. Check edge tuck and hover, pin after focus changes, and recovery after sleep/wake.
- [ ] **W12 Editing.** Test blank-space clicks, selections, undo/redo, Ctrl+Shift+K, search, Escape through menus, rename, pin note, duplicate, navigation, moving and trashing only disposable files. Confirm links, embedded images and word/character count.
- [ ] **W13 Capture.** Check Fixed, Active, New, Daily and View, missing folders, side panels, tasks, and filenames with spaces and Unicode. Verify valid Windows paths, no unintended duplicates and visible errors on invalid names.
- [ ] **W14 Lifecycle.** With an unrelated normal popout and the managed Foli note open, quit and reopen Obsidian three times. Repeat with Foli hidden. Count ordinary versus managed copies after each toggle. The unrelated popout should survive without extra unmanaged Foli windows. See [Mac M09](mac-testing.md). Disable during preview and re-enable. Immediately close and reopen the window, then move it and check that old events do not resize or repin its replacement. Check no orphaned windows, input hooks or duplicate commands. Repeat ten open/hide cycles. Test a second temporary vault with conflicting shortcuts and verify disabling one leaves the other's binding working.
- [ ] **W15 Automated checks.** Run the optional source tests below. Check ordinary editable popout fallback, saved edits and native recovery. Keep console output and separate host limitations from plugin failures.

## Optional source tests

Use the matching working tree including uncommitted changes, Node 24, npm and Obsidian Desktop. A plugin-only zip does not contain the test suite. From the kit’s `source` folder in PowerShell, with other Obsidian instances closed, run

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd run smoke
```

The runner searches the per-user and Program Files installations. For a custom install set `$env:OBSIDIAN_EXECUTABLE = 'D:\Apps\Obsidian\Obsidian.exe'` first. It creates a disposable profile, prints the path and exercises a synthetic vault. Stop on a failed step and record the first error. Do not infer successful native blur from an automated pass.

## Run history

| Date / build hash | Windows / Obsidian / Electron | Displays and theme | Passed IDs | Failed or blocked IDs | Evidence and follow-up |
| --- | --- | --- | --- | --- | --- |
| Pending | No Windows session yet | — | — | W01–W15 untested | Start with W01–W08 |

For each failure, record the ID, steps, expected and observed behavior, repeat count, and a screenshot or log limited to the test vault. Retest fixes on the original configuration before marking them passed.

- A02 - In Foli settings choose Paper, then Midnight. Focus and blur the scratchpad with frost off and on where available. Expect continuous fill to the native corners and no accent outline on supported hosts. Confirm Corner radius is hidden and keyboard focus remains visible on controls.
