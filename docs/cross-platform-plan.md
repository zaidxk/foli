# Cross-platform Foli implementation plan

Target one desktop plugin, one plugin ID and one standard release containing main.js, manifest.json and styles.css. Use built-in desktop capabilities without requiring any additional downloads. Show only settings that work on the current system. This is a proposed plan, not a support claim.

## Product contract

| Feature | Preferred experience | When unavailable |
| --- | --- | --- |
| Glass and frost | macOS vibrancy or Windows 11 22H2+ Acrylic through Electron | Hide Frosted glass. Use real transparency if enabled and supported, otherwise use the normal theme background. |
| Transparency | Adjustable background with crisp text | Hide Background opacity when it has no effect. Hide Glass too if neither transparency nor frost works. |
| Floating window | Obsidian popout with optional pinning and position memory | Let the desktop place the popout. If window controls are unavailable, keep a normal editable popout with native controls. |
| Dynamic sizing | Fit content within the display, growing and shrinking from the chosen anchor | Adapt content inside the available window, scroll on overflow and retain manual resizing. |
| Global shortcuts | User-assigned shortcuts while Obsidian runs | Same commands in Obsidian hotkeys and the command palette. Retain the existing toggle URI for desktop shortcut tools. |
| Peek | Hold modifiers to view, release to dismiss where release events are reliable | Press once to preview, again or Escape to dismiss. Allow click to keep editing. |

## 1. Validate the risky assumptions first

Use an isolated vault and the standard three files only. Record Obsidian installer version, Electron version, OS build, desktop session and results. Test macOS, Windows 11 22H2+, Windows 10 if supported by the host, Linux X11 and native Wayland (GNOME and KDE). Test real sessions for visual effects and keyboard handling.

- Use the existing openPopoutLeaf path in src/main.ts. Test transparent background and native material independently over a moving, patterned desktop. Verify text stays opaque, resizing works and turning the effect off restores the original surface. A successful API call or transparent CSS alone proves neither effect.
- From another app, trigger a shortcut and release modifiers immediately, after focus changes and after a long hold. Repeat with a cold popout. Record which window receives keyup and where typing goes. Check whether showing a preview without activation works.
- Test pinning, positioning and resizing separately. Compare requested and observed bounds after settling. Test shortcuts with portal permission granted, denied and unavailable. Never change Obsidian launch flags or portal identity.

**Decision gate** Record working combinations before enabling effects by default. Treat unknown combinations conservatively. If hold fails even on fast taps, use press-again Peek there.

## 2. Separate desktop operations from note behavior

- Extend src/bridge.ts with a small typed wrapper for the current popout, shortcut registration and optional window operations. Centralize platform checks here. Use platform, host version, API availability and verified behavior together. Re-evaluate on popout recreation.
- Keep capture, navigation, Markdown editing and saved preferences in the existing plugin. Separate requested settings from effective behavior. Never save a fallback over the user's preference when a vault syncs across desktops.
- Replace the early failure in show() when the Electron bridge is missing with an ordinary Obsidian popout path. Audit hide, reopen, style, resize and teardown for missing handles. Preserve native chrome when Foli cannot move or close the window. Ensure a failed operation cannot orphan a window or make a note inaccessible.
- Keep existing optional Mac integrations isolated for users who installed them. Context capture and selected text are outside this milestone. No helper downloads, shell-based keyboard polling or new dependencies.

## 3. Share window management and sizing

- Reuse src/layout.ts and the existing fit and animation code. Gate pinning, workspace visibility, focus and positioning separately. Preserve Mac pin level and Spaces behavior. Keep OS-specific resize event handling inside the wrapper.
- Distinguish manual resizing from delayed fit events using pending bounds and a bounded settling period. Stop animation if the desktop ignores repeated requests. Never overwrite saved positions with unsupported coordinates. Preserve manual dimensions, current reopen behavior and explicit Fit.
- Test moving across displays, scaling changes, dragging, growth and shrinkage, image loads, manual resize, hide/reopen and reduced motion. A compositor refusal must leave a usable editor without a resize loop.

## 4. Preserve native frost without extra downloads

Use true behind-window blur wherever the host supports it. Never simulate glass with CSS blur, gradients, textures or decorative overlays. When effects are off or unavailable, use the normal opaque theme or preset background.

- In src/main.ts, keep the single Markdown pane requirement. Evaluate native blur, clear transparency and adjustable background opacity separately. Keep text opaque.
- On macOS use Electron `setVibrancy("popover")` in the standard build. Compare it against the existing optional helper before retiring that path. Test both focused and inactive windows.
- On Windows 11 22H2 and newer, test Electron `setBackgroundMaterial("acrylic")`. On Linux and other hosts, expose frost only where the compositor provides verified behind-window blur. Never require a separate installation.
- In src/settings.ts, omit unsupported controls entirely. Apply the same rules to appearance actions and presets. Keep saved preferences intact when moving between systems or temporarily opening multiple panes.

| Verified capabilities | Visible appearance controls |
| --- | --- |
| Native blur and clear transparency | Glass, Frosted glass |
| Clear transparency only | Glass |
| Native blur only | Frosted glass |
| Neither | None of these effects |

Show **Background opacity** only when it can adjust the actual background independently of text. Keep whole-window ghost opacity separate.

If applying frost fails, clear the native material and use transparency only if requested and supported. Otherwise restore the opaque background. Reset effects on pane changes, disable and unload. Recheck capabilities when recreating the popout.

## 5. Share shortcuts and Peek

- Route command palette, Obsidian hotkeys and Electron accelerators into the same actions. Keep shortcuts opt-in. Handle conflicts, invalid bindings and portal denial. Remove only Foli-owned bindings on changes or unload. Check actual activation on Wayland.
- Extract a small Peek controller with idle, opening and preview states. A normal visible editor stays untouched. Preview the current or last note without invoking New capture, changing the cursor or creating a note. Preserve the existing Mac hold behavior when its helper is present.
- Electron globalShortcut reports presses. For helper-free hold, test modifier release listeners in focused Obsidian windows only. Register before opening, handle release during opening and cancel stale asynchronous completions. Do not steal focus solely to observe keyup. Use press-again mode when the invoking app retains focus and release is unobservable.
- Ignore key repeat. Dismiss on Escape or preview focus loss when appropriate. Clicking into the editor converts preview to normal editing and cancels dismissal. Clean up listeners on hide, close and unload. Never hide an ordinary editing session due to a late release.
- Label the active interaction accurately in settings. Preserve the existing peek binding. If global registration fails, keep an in-app Peek command available.

## 6. Release checks

- Add mocked tests for capability selection, rejected operations, no bridge, shortcut conflicts, cleanup, rapid Peek dismissal and saved settings across platform changes. Run npm test and npm run build.
- Test every row of the appearance table with and without adjustable opacity. Verify unsupported settings are absent, saved preferences survive fallback and no simulated material appears. Confirm real blur over a moving background without a helper, including after hide and reopen.
- Parameterize tests/smoke.cjs for each Obsidian executable and isolated profile. Replace unconditional glass assertions with checks for the expected effective surface. Run npm run smoke per supported host. Verify actual desktop effects manually alongside automation.
- Release only after each target can open, edit, save, dismiss and reopen the same note without a helper. Check cursor retention, no accidental new notes, no stuck previews and no leaked shortcuts after reload. Document verified differences in README before publishing.

## Technical references

- [Electron window materials and opacity](https://www.electronjs.org/docs/latest/api/base-window)
- [Electron window management and Wayland limitations](https://www.electronjs.org/docs/latest/api/browser-window)
- [Electron global shortcuts and Linux portal behavior](https://www.electronjs.org/docs/latest/api/global-shortcut)
- [Obsidian developer policies](https://docs.obsidian.md/community-directory/developer-policies)

## Implementation log — first desktop pass

### Completed in source

| Area | Implementation | Remaining checks |
| --- | --- | --- |
| Native appearance | Added `src/surface.ts` to select the effective surface separately from saved preferences. Kept the Mac helper path and Electron popover vibrancy fallback. Retained single-pane eligibility and restored the frost class alongside glass after Obsidian resets body classes. | Visually compare actual desktop blur with and without the helper, including inactive windows and macOS Reduce Transparency. |
| Windows | Added an opt-in Acrylic path for build 22621 or newer with Electron material support. Clear the material and restore the opaque theme when switching it off. On a thrown material error, fall back to solid for the session. Skip Mac Spaces controls and calls on Windows. | Experimental until real Windows tests confirm blur, opacity, theme changes, scaling and window controls. A silent compositor refusal cannot be detected from API presence. |
| Appearance controls | Filtered settings, presets and the transparency action. Mac keeps its existing controls. Acrylic offers frost and shows opacity while frost is enabled. Other desktops currently use opaque theme or preset backgrounds. A saved Glass preset resolves to Native on those desktops without rewriting the preference. No simulated effects or added dependencies. | Test Linux compositors for actual independent transparency. Support clear-only configurations when verified. |
| Peek and shortcuts | Added the Toggle note preview command and reused the saved Peek binding for toggle behavior without the helper. Preview reuses an existing note, skips New capture and leaves a visible editor alone. Press again or Escape to hide. Pointer interaction or editing keeps the preview open. Track confirmed focus to avoid dismissal by a stale blur after rapid reopening. Retained the original Mac helper hold shortcut. Only register selection capture when available and hide helper-only settings when absent. | Exercise real global key repeat, permissions, conflicts and app focus on each OS. The existing helper hold path still uses normal capture. Validate cold starts, switching apps and modifier release separately. |
| Dynamic sizing | Limited each fitting animation to 60 frames if a desktop ignores bounds. This leaves the saved sizing mode intact. | Test delayed resize events, multiple monitors and native Wayland placement. |
| Testing and documentation | Extended the isolated smoke harness with an executable override, explicit helper-free mode, capability-specific checks and rapid Peek checks. Added unit tests for surfaces, saved preferences, failed Acrylic calls, preview and ignored bounds. Updated README. | The harness still assumes a desktop that allows focus, resizing, pinning and docking. Adapt those checks for restricted compositors. |

### Remaining work in priority order

1. Verify real visual effects and keyboard behavior on Mac and Windows. Record the host and Electron versions. Test Windows with transparency disabled, then check X11 and Wayland separately. Keep unverified desktop combinations out of support claims.
2. Complete the desktop bridge and ordinary-popout fallback. The current window path still requires the Electron bridge. Isolate remaining pinning, positioning, shortcut and resize operations, and recheck capabilities on popout recreation.
3. Finish the Peek lifecycle tests and shortcut conflict handling. Check portal denial, rapid repeats, unload, cursor retention and return to the previous app. Keep helper-only Mac integrations available.
4. Run the release matrix above before publishing. No deployment or migration of existing vault settings is part of this pass.

### Verification record

- Local host used macOS 26.5.1, Obsidian installer 1.12.7 and Electron 39.8.3. Ran against temporary profiles and synthetic notes only.
- `npm run build` succeeded and `npm test` passed 31 of 31 tests. Coverage includes native Mac vibrancy calls and multi-pane cleanup, shortcut conflicts and cleanup, both Acrylic outcomes and ignored resize requests.
- `FOLI_NO_HELPER=1 npm run smoke` passed. Rapid hide and preview initially revealed delayed blur events, now covered by a regression check. The test also verifies that previewing in New mode keeps the existing file and note count.
- Automated checks exercise API calls, settings and window behavior. They do not establish the visual quality of OS blur or validate actual system-wide key release, app detection or selected-text capture. Windows and Linux have no device results yet.
- `npm run smoke` also passed with the existing Mac helper loaded. Both runs covered editing, actions, pinning, hide and reopen, dynamic and manual sizing, width fitting, panel changes, click-through, docking and toggle preview. Formatting and `git diff --check` passed.

## Implementation log — second desktop pass

This entry supersedes the first pass's outstanding bridge and helper Peek items. Windows device evidence belongs in the [Windows test record](windows-testing.md). Keep both documents in sync when behavior changes. Check a Windows item only after observing it on Windows.

### Completed and how

| Work | What changed | Windows checks |
| --- | --- | --- |
| Ordinary popout fallback | `src/bridge.ts` handles failed display and window lookups. `src/main.ts` opens a normal editable Obsidian popout if no usable handle appears. The native window keeps its chrome. Toggle closes this fallback and reopens the saved note. Recreating the window probes for controls again. | W01, W05, W15 |
| Desktop capabilities | Wrapped pinning, Spaces, focus, bounds, shortcut registration and cleanup. Suppress unsupported desktop settings and actions. Keep the Mac status-level pin, Spaces options and native dragging. Re-evaluate native surfaces per window. If the helper throws, try Electron vibrancy. If native effects fail, restore an opaque surface without a simulated effect. | W02–W05, W09 |
| Resize and teardown | Track dimensions requested by Foli for 600 ms. Ignore delayed matching resize events, keep explicit user resize events authoritative and cap each animation. Ignore queued events after closing or replacing a window. Cancel the held-key timer when editing begins or the preview ends. | W06, W10–W11, W14 |
| Peek | The Mac hold shortcut now uses the same existing-note preview as toggle Peek. It preserves the modifier release gesture, ignores repeated hold activations, avoids New capture and keeps the editor open on click or typing. With no existing note, the command asks the user to open one. No new note is created. The helper-free shortcut still toggles. | W07–W08, W14 |
| Test harness | `tests/smoke.cjs` uses native paths, finds common Windows installations, accepts an executable override and logs the host. Added cold Peek, cursor, unload/reload, real Mac shortcut registration and removal, plain-popout persistence and native recovery checks. The runner now waits for unload before the cold preview. `FOLI_LIFECYCLE_ONLY=1 npm run smoke` runs the focused lifecycle checks. | W15 |
| Distribution | Rebuilt the standard and optional Mac archives. Verified each archive's member list and compared every file to the build. The Windows kit includes the standard archive, this run's checklist and matching sources for optional automated tests. No publish or vault installation. | W01, W15 |

### Verification and remaining work

- macOS 26.5.1, Obsidian 1.12.7, Electron 39.8.3. `npm test` passed all 38 tests. TypeScript, bundling, both packaging scripts and formatting passed. The optional native module rebuilt byte-for-byte identically.
- The first expanded run reported an intermittent cold-preview failure. A focused reproduction and subsequent full runs passed. A later run logged an already queued blur callback after unload. Added a window identity guard and a stale-callback regression test. Keep rapid close/reopen in the manual regression pass.
- **Mac visual and physical checks still open.** Inspect actual desktop blur in both builds over a moving pattern, active and inactive, with Reduce Transparency on and off. Try the assigned shortcut from another app with quick and long key holds, confirm typing returns to that app, test full-screen Spaces and mixed-scale displays. Test helper-only app context and selection with synthetic text in a consenting app. Automated tests did not change system privacy settings or sample other apps' text.
- **Windows next.** Run W01–W08 first and record the exact build and observed behavior. Follow with W09–W15. Windows Acrylic and scaling remain experimental. Verify silent compositor refusal, global repeat behavior and focus before claiming support.
- **Linux later.** Test X11 and native Wayland under GNOME and KDE, including shortcut portal denial, ignored placement, resizing and positioning. The current guards cover errors, matching delayed resizes and bounded animations. They cannot prove a desktop honored a request. Validate before enabling any additional transparency modes.
- **Release gate.** Resolve reproducible failures, retain device evidence and update the README support matrix before publishing. No automatic dependency installation or release is part of this pass.

### Final checks for this pass

Both full Obsidian smoke runs passed after the stale-event fix, with and without the Mac helper. Neither final log reported the earlier warning. The runs verified fitting, manual dimensions, hide/reopen, pinning, preview in New mode, caret retention, real temporary global shortcut registration and removal, plugin disable/reload and saved fallback edits after deliberately removing the bridge. The helper run also exercised dismissal with modifiers released. These checks used temporary profiles. They do not replace the manual checks above.

## 0.1.0 release readiness

- [x] Catalogued the current features in the [living inventory](feature-checklist.md). Added the update rule to Foli's AGENTS.md. Added [Mac manual sign-off](mac-testing.md) alongside the [Windows test record](windows-testing.md).
- [x] Rechecked the local build and 38 tests. Both existing ZIPs contain the rebuilt main.js, manifest.json and styles.css. Previous Mac smoke runs are recorded above.
- [ ] Record manual results per build, fix release-blocking issues and repeat affected checks. Only advertise verified platforms. Keep the optional helper separate from the standard package.
- [ ] Verify the manifest's minimum Obsidian version (currently 1.8.0) or raise it to a verified baseline. Test a clean install and upgrade from the actual candidate archives.
- [ ] Review README, helper permissions, loopback endpoint, license, known limitations and release notes. Replace alpha wording as appropriate. Check the final working tree includes new source, tests and documentation before tagging.
- [ ] Once authorized, publish the reviewed source and a GitHub release tagged 0.1.0. Attach the three standard files individually and the desired ZIPs. Verify a clean install from the published assets.
- [ ] For Community Plugins distribution, follow the [official submission guide](https://docs.obsidian.md/plugins/releasing/submit-plugin) and resolve review errors. A GitHub release can be available before directory listing.


## Mac sign-off finding · 2026-12-30

[Mac tests M01 and M09](mac-testing.md) found extra native popouts after restart on the 0.1.0 candidate. The managed scratchpad reopened successfully, but restored windows from a previous session remained. Investigate Obsidian workspace serialization and ownership of restored leaves before release. Retest normal quit, force quit, hidden windows and preservation of unrelated popouts. Include [Windows W14](windows-testing.md) in the regression pass.

The scan button, command and height setting now preserve current bounds when fitting stops. Automated tests cover toggling during a resize. Live device verification remains pending.

### Shared background opacity

The slider applies the selected tint percentage directly on clear and frosted backgrounds. The Mac helper also sets the visual effect view alpha. Electron vibrancy clears at zero and returns above zero. Windows retains its Acrylic-only control. Automated tests cover slider values, toggling and zero-opacity recovery. Visual checks remain pending under M02 and W03.

- Windows frame (A02) - Fill the native clip and disable the scratchpad accent when available. Restore the previous accent on release. Automated build passed, 39 tests passed and one Mac test skipped. Visual retest pending.

### Fullscreen browser and video windows

The macOS scratchpad requests Electron’s panel type during the synchronous Obsidian popout call. A normal popout stayed on the original desktop even with the native pin and Spaces flags set. Keep the per-window Spaces preference and leave the Dock visible. Recheck the popup features after Obsidian or Electron upgrades. Windows requests the screen-saver level and calls moveTop only while visible and pinned. The ordinary pin remains the fallback.

Automated coverage checks the one-shot window creation change, cleanup after cancellation, platform-specific pin calls and hidden windows. The smoke test checks native pinning and Mac Spaces and Dock state. Device results are tracked separately under [M06](mac-testing.md) and [W05](windows-testing.md). The original Windows kit predates this change.
