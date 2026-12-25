# Showcase evaluation status

On 2026-12-05, Perchance Bridge 0.9.1 was exercised in a local SillyTavern installation with the installed companion, a fictional character and fictional scenes. Automatically drafted prompts were sent without manual edits. Four scene outputs and an additional reference comparison are shown in the READMEs. The reference route used a cropped avatar derived from the first output; rigen described that avatar in text and returned an image to the chat.

The sample is exploratory, not a benchmark. Reference and ordinary modes use different Perchance routes and random seeds. One ordinary request failed with `remote-companion-unavailable`, then succeeded after reconnecting. Twice, a market-scene request produced a draft describing the previous scene; the reason is not established. The two off-target results and all drafts, scene contexts and observed parameters are kept locally in the ignored `backups/showcase-experiments/` directory. Actual random seeds were not exposed in the interface.

Remaining work: clean, public-safe screenshots of the interface and prompt-review dialog; further controlled reference comparisons; a successful market scene; and repeated tests for consistency. The interface's visible reference route depends on current Perchance page controls and can break when the service changes. Results should not be presented as a guarantee of character identity or prompt accuracy.

Earlier project fixtures include [an Image API apple](../tests/perchance-apple.jpg) and [a Professional apple](../tests/professional-apple.jpg), generated from a manually supplied prompt. They are separate from the current conversation-based showcase.
