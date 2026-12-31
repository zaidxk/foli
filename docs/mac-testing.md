# Foli 0.1.0 · Mac manual sign-off

Use this sheet for the checks the automated runs could not settle. The [full feature checklist](feature-checklist.md) covers the wider regression pass. Record results for each archive separately. A pass on one does not imply a pass on the other.

## Setup

Use a fresh, disposable local vault for each archive. Test only one enabled vault at a time. Extract the inner foli directory into the vault’s .obsidian/plugins directory and enable Foli. Use **foli.zip** first, then **foli-mac.zip** if shipping the optional unsigned helper. Keep your normal installation separate. Use synthetic notes, a patterned image and harmless sample text in TextEdit. Record the Mac model, chip, macOS, Obsidian installer and app versions, monitor setup and theme.

## Run on both builds

- [ ] **M01 · Clean install.** Open Toggle scratchpad, type a unique sentence, paste an image and restart Obsidian. Confirm both survive and you can keep typing. The standard build should have Toggle Peek and no helper-only settings. Record any Gatekeeper or loading warning. Do not bypass protections.
- [ ] **M02 · Actual blur.** In a single Markdown pane place Foli over a patterned window. With frost off and then on, sweep Background opacity through 0%, 30% and 100%. Expect clear, tinted and opaque backgrounds with crisp text. The helper should fade the blur itself. The standard build should clear blur at zero. Toggle frost at 30% and check the slider stays there. Move the pattern with frost off, then on. Clear detail should become visibly blurred behind sharp text. Repeat after focusing another app and opening and closing a side panel. Compare both builds. A flat tint alone fails the blur check.
- [ ] **M03 · Accessibility and themes.** Compare light, dark and your regular theme. If comfortable, test macOS Accessibility → Display → Reduce transparency and Reduce motion, restoring your original settings afterward. Check legibility, opaque fallback and animation behavior. Record OS overrides.
- [ ] **M04 · Focus.** Bind an unused Global toggle in Foli settings. From TextEdit, invoke it, type in Foli, then dismiss. Type again and check which app received the text. Test pin on and off, Hide on blur and rapid hide/reopen. Verify the note caret stays put and no input goes to the wrong app.
- [ ] **M05 · Preview.** Open an existing test note, switch capture mode to New and count files. Invoke Toggle note preview from the palette. On the standard build also bind Toggle Peek and invoke it from TextEdit. Try cold and warm starts, repeat presses, Escape, switching apps, clicking and typing. Confirm zero new notes, no stuck preview and no dismissal once editing begins.
- [ ] **M06 · Spaces and recovery.** With Show on all Spaces enabled, switch desktops and enter full-screen Safari. Repeat disabled. Verify Foli follows the chosen behavior and the main app stays accessible. Try edge docking, collapse and Zen. Only enable click-through after checking the toggle shortcut restores input.
  - [ ] **Fullscreen video.** Enable Always on top and Show on all Spaces. In Chrome and Firefox separately, check a normal window, browser fullscreen, then player fullscreen on YouTube and another video site. Enter fullscreen with Foli visible, then hide and reopen it by shortcut during playback. Confirm the note stays above moving video, typing works without leaving fullscreen, and clicking the player returns keyboard control to it. Exit fullscreen and verify unpinning restores normal stacking.
  - **2026-12-31 · Native fullscreen retest.** macOS 26.5.1, Obsidian installer 1.12.7, Electron 39.8.3, disposable vaults. The original popout disappeared in Chrome’s native fullscreen Space despite reporting the correct flags. With the panel change, macOS window order showed Foli above Chrome 159 (helper build) and Firefox 162 (standard build) in their fullscreen Spaces while the main Obsidian window stayed on the original desktop. Tested a local video, hiding and showing, sending a character to the editor and closing and recreating the note window. Both retained the character and kept the Dock icon available. Physical keyboard shortcuts and multiple displays remain open.
- [ ] **M07 · Real resizing.** Drag all edges and move by the title gap. Paste and remove an image and several paragraphs. Manual size should hold while editing until Fit resumes. Click the scan button while fitting, type and verify the size holds. Click again to resume fitting. Check automatic width, scrolling and lower-edge growth. If available, move between different display scales, unplug a monitor, sleep and wake. Mark unavailable cases blocked.
- [x] **M08 · File safety.** In the disposable vault try renaming or moving onto an existing file. Confirm neither changes. Duplicate recent edits, cancel a trash prompt, and trash only a throwaway copy. Restart and verify the originals. Check cancellation and keyboard focus.
- [ ] **M09 · Upgrade and cleanup.** With a copy of test settings, replace just the plugin files, preserving data.json. Check settings, positions and pins. Disable during Peek, re-enable and verify no duplicate listeners, orphan popouts or shortcut conflicts.

## Additional helper checks

- [ ] **M10 · Physical Hold to peek.** Set an unused modified shortcut, for example Command+Shift+Space if free. Hold from TextEdit. Release Space while keeping the modifiers down, then release one modifier at a time. It should dismiss after the last one. Try a quick tap, a five-second hold, and click to edit before release. Confirm no empty note in New mode.
- [ ] **M11 · Foreground app.** Enable Separate notes by foreground app. Invoke from TextEdit and Safari. Write different test phrases, revisit each, verify two separate context files and check focus returns on dismissal. Disable context mode.
- [ ] **M12 · Selected text.** Use Fixed mode and select a harmless phrase in TextEdit. Trigger Capture selected text once. If Obsidian already has Accessibility access, expect one append and no change to the source. Try no selection. If access is denied, expect a notice and no write. Do not grant access solely for this test if you prefer to leave it off.

## 2026-12-30 · Local sign-off in progress

Mac16,8 · Apple M4 Pro · macOS 26.5.1 (25F80) · one 1512 × 982 display at 2× · Obsidian installer 1.12.7, Electron 39.8.3. The disposable profiles initially loaded the bundled app. Their own automatic updater loaded Obsidian 1.16.2 at restart. Both accessibility display overrides were off. No system preferences changed.

**How to read results.** Pass means the listed behavior was observed. Partial means only the described portions were checked. Blocked means the setup or physical input was unavailable. An unchecked box above still has outstanding coverage. Tests used two real Obsidian processes in sequence and separate disposable vaults, local release archives, synthetic notes and an image paste event. No personal notes or existing plugin settings were used.

| ID | Standard | Helper | Evidence and open checks |
| --- | --- | --- | --- |
| M01 | Partial | Partial | Both opened the packaged scratchpad. Unique text, a PNG and its Markdown reference survived restart. Both accepted more typing. Verified each embedded image rendered at 400 × 260. No loading warning observed. See restart finding below. |
| M02 | Partial | Partial | On both builds the frost class cleared on panel open and returned on close. Desktop effect needs visual verification. |
| M03 | Partial | Partial | Inspected isolated light and dark renders for each build. Both samples were legible. The isolated screenshots exclude the desktop compositor and cannot establish blur. OS overrides and the user's custom theme remain untested. |
| M04 | Partial | Partial | Real focus transfer to the Obsidian main window hid the unpinned pad and kept the pinned pad visible. Cross-app typing pending. |
| M05 | Partial | Partial | Toggle note preview in New mode preserved the current note and file count (2). Escape and focus loss dismissed it on both builds. |
| M06 | Partial | Partial | Native all-Spaces flag reported off and on as requested. Collapse produced 112 × 42, docking reduced width to 14 and restored 460. Zen toggled on both. Physical Spaces pending. |
| M07 | Partial | Partial | Image paste grew height from 220 to 369. Lower-edge growth went from y=640, height 220 to y=101, height 759, then reversed. Scroll height 2133 exceeded viewport 722 or 721. Automatic width grew from 340 to 907 or 904. Physical edges remain. Multiple displays blocked. |
| M08 | Pass | Pass | Both refused rename and move onto Occupied.md. Both duplicated the live text. Cancel kept the copy, confirmation moved only the copy to the test vault’s local trash. Both originals survived restart unchanged. |
| M09 | Fail | Fail | Reinstalling the same archive kept the pin, 31% opacity and display position. Disable during Peek closed the managed popout and left zero registered keys and no hold timer. Re-enable reopened the file. Reinstall is not a previous-version upgrade. |
| M10 | N/A | Partial | Physical Control+Option+Shift+K activated the isolated preview of Pattern.md at 15:54:16 local time. The observed state changed from focused to hidden about 1.2 seconds later. This is a sampled duration, not proof of individual key release order. |
| M11 | N/A | Blocked | The background automation did not put TextEdit in the foreground. No successful two-app context switch yet. |
| M12 | N/A | Blocked | Prepared a synthetic TextEdit selection. The foreground-app guard stopped the capture attempt. No other app’s selection was read. Still need one real append and the no-selection case. |

### Restart finding

After forced termination, Obsidian restored ordinary Markdown windows in addition to the newly opened Foli window. The first test selected the wrong popout and timed out. Inspecting all window titles and the Foli body class distinguished native restored windows from the single managed pad. File contents remained intact. The standard build also reproduced this after an orderly quit with exit code 0. With only Pattern.md open in Foli, relaunch restored Pattern.md as a regular popout. Toggle then opened the configured Scratchpad.md as a separate managed window. The prior popout remained open. A second controlled restart with only Scratchpad.md open reproduced two windows for that same file, one ordinary and one managed. Both standard runs exited with code 0. The vault contained only one Scratchpad.md file.

**Observed impact.** The helper test screenshot showed native Pattern and Scratchpad windows stacked over the test background. The isolated vault had two restored Scratchpad windows and one restored Pattern window in addition to the hidden managed pad. All three extras were closed in the disposable vault. The timestamped editor was outside the test vault, so its appearance and behavior are excluded from the test results.

**Retest criterion.** With one managed note and one unrelated normal popout open, quit Obsidian normally. Reopen and toggle three times across restarts. Expect one managed note window, no extra unmanaged copy and the unrelated popout preserved. Repeat with Foli hidden. Do not close unrelated user popouts as a workaround.

### Archive identity

- Standard `foli.zip` SHA-256 `ec55e8e30b338d137b9d922592ccb367c4023bafcb7df3da15f36a3c0a761b49`
- Helper `foli-mac.zip` SHA-256 `210d8869b6bbeba0e1a8bb3fa3e88a745d8f12002f8e0e73f27fc15ddfb5fffb`

Record exact steps, expected behavior, actual behavior and frequency for every failure. Recheck after fixes. Stop release of an affected build for lost or overwritten notes, unexpected capture, crashes, stuck windows or input, or failed installation. A helper-only issue can be addressed separately if only the standard build ships.

## Stop point and handoff · 2026-12-30, 15:59 local time

**Stopped during M10, physical Hold to peek, on the helper build. Resume at M10.** The last confirmed preview opened Pattern.md for roughly 1.2 seconds and hid again. The sequence of individual modifier releases was not observed. A separate five-second shortcut sent to TextEdit through background automation produced no corresponding global event in Foli. That attempt is inconclusive, not a product failure. Do not mark the hold test passed yet.

### Session closeout

- The helper harness ended with the pad hidden, Fixed mode, no test bindings and context capture off. The test app quit. The temporary shortcuts below are no longer active. The moving stripe overlay and three restored test windows were removed. The personal vault and its bindings were left unchanged. A disposable TextEdit document containing “Foli sample 729” may still be open.
- The screenshot showed the striped test background, ordinary restored Pattern and Scratchpad windows, and a timestamped pad. The managed helper pad was hidden at that time. The timestamped pad was outside the test vault. Do not count it as evidence of helper blur, a new file created by Peek, or a failed hold.
- M09 is the confirmed release blocker. In the standard profile, one normal restart restored an unmanaged Pattern window and another reproduced two Scratchpad windows for one Markdown file. The second run reported one ordinary leaf and one Foli-managed leaf. No duplicate file or lost text was found. In the helper profile, the three restored leaves were confirmed and removed. Repeat the controlled same-file normal quit test on the helper before closing this issue.
- M08 passed on both archives. M01–M07 have partial evidence in the table. M10 remains partial. M11 and M12 were blocked by foreground targeting. No new system permissions were granted. No plugin code was changed in this session.
- Temporary evidence directory on the test Mac was `/private/tmp/foli-signoff.Tb0FUe`. If still available, see `s1.log` and `h1.log` for file operations, `s3.log` and `h3.log` for sizing and reload, `standard-display.log`, `standard-verify.log` and `same.log` for restart, and `liveh.log` for the helper preview. The light and dark PNGs capture editor content only. Temporary files may expire. Do not distribute these profiles.

### Resume in this order

1. **M10 first.** Start one isolated test vault with the same helper archive. Confirm the helper loaded and only one managed pad exists. Use a distinct existing test note titled Pattern with visible text “Foli QA · Mac helper”. Reassign Control+Option+Shift+J to Global toggle and Control+Option+Shift+K to Hold to peek if free. Confirm the managed pad is hidden before testing. Do not use the personal vault’s shortcut.
2. From TextEdit hold Control+Option+Shift+K. Release K, then Shift, then Option, then Control. Record visibility after each release. Expect dismissal only after Control. Repeat with a quick tap, a five-second hold and a click before release. In New mode verify the file count stays unchanged. Check where the next typed character goes for M04. Separate physical observations from simulated checks.
3. **M11 and M12.** Test app-specific notes from TextEdit and Safari twice each, then disable context mode. Restore Fixed mode. Assign Control+Option+Shift+L if free, select only the synthetic phrase, check for one append and repeat with no selection. Record permission denial without changing permissions. Clear all test bindings afterward.
4. **Finish M01–M07.** Compare actual blur off and on over a pattern on both builds, active and inactive. Verify custom theme and accessibility overrides if available, global typing and focus, preview shortcuts, Spaces and full-screen Safari, click-through recovery, manual edge dragging and multi-display behavior. One display was available in this session. Keep unavailable hardware checks blocked.
5. **M09 before release.** Investigate restored popout ownership. Repeat the restart criterion above on both archives, test an actual previous-version upgrade and verify unrelated popouts survive. Record build hashes and fresh evidence before changing the failure status.

- A02 - In Foli settings change Corner radius from 0 to 32 and back. Confirm the note corners follow the setting with transparency enabled.
