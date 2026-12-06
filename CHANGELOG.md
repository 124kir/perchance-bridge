# Changelog

## 0.9.2 Reliability Update · 2026-12-06

- Bind drafts, image attachments, tag replacements, and imported images to the original character or group and chat. Detect leaving and reopening a chat while work is pending.
- Validate the entire style import before replacing saved styles. Report malformed entries, duplicate IDs, and unsupported versions.
- Run the red apple connection check once on the standard channel. Show its result in the preview and preserve the draft, settings, and chat.
- Offer manual prompt entry when the quiet text route returns no final text. Reuse the existing recovery path from raw chat completions.
- Reject a response reserve that leaves no room in the configured context window. Stop the native OpenAI quiet request if SillyTavern still assembles an empty message list.
- Add regression tests and an isolated SillyTavern browser check. Companion remains at 0.6.1 with the same transport protocol.

See the [verification report and scene-selection investigation](docs/reliability-0.9.2.md).
