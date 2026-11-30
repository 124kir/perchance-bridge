# Perchance Bridge — Free AI Image Generation for SillyTavern

**Turn your character chats into illustrated stories.**

Perchance Bridge is a SillyTavern extension that brings browser-based AI image generation into your character conversations, using Perchance as the image provider. Generate an illustration for the scene you are reading, continue the conversation, and generate another image when the story moves forward.

No local image model, dedicated GPU, ComfyUI installation or paid image-generation API subscription is required for the current browser-based workflow.

## Why Perchance Bridge?

Image generation is more interesting when it becomes a regular part of a conversation rather than an occasional extra. A long queue, a small daily allowance or a fee for every image can make that experience impractical.

Perchance Bridge was built around a different goal: make scene illustrations practical enough to use throughout a character chat.

- **Free image generation:** the current Perchance workflow has no per-image charge. Provider access and usage limits may change.
- **Practical turnaround:** the author's everyday experience has been fast enough to request illustrations between chat turns, although generation time varies with the provider and network.
- **Useful visual quality:** images can convey the mood, characters and setting of a scene without requiring local image-generation hardware. Results vary, and perfect visual consistency is not guaranteed.
- **Chat-aware prompts:** ask your configured text model to turn the conversation into a visual prompt, or write your own.
- **Control over the result:** review and edit prompts, choose styles and negative prompts, and request a batch when you want alternatives.

The aim is not to compete with the best paid image models or a carefully tuned local workflow on every quality metric. It is to strike a practical balance between quality, speed, cost and ease of use for everyday SillyTavern roleplay.

## What an illustrated conversation looks like

1. Your character sends a message and the story moves forward.
2. Request an image from the chat and let your connected text model draft a visual prompt, or enter one yourself.
3. Review the prompt if desired and generate the illustration.
4. The resulting image becomes part of the chat. Continue the conversation and repeat whenever another scene is worth illustrating.

You decide when to generate an image. This is a user-triggered workflow, not a promise of automatic illustrations after every message.

Perchance is an independent third-party service; this project is not affiliated with it. Availability, generation speed, content rules, quality and usage limits are controlled by that service. Use the integration only where permitted by the provider's rules; automated access may require authorization. Using a text model to prepare prompts may incur charges from your text-model provider; manual prompts are an alternative.

**Extension:** 0.9.1 · **Companion userscript:** 0.6.1 · **Minimum SillyTavern version:** 1.19.0

## Features

- Generate from a prompt, chat menu, slash command or AI tool.
- Draft prompts from the chat using the connected text model and SillyTavern's Image Generation templates.
- Review and edit prompts before sending; use negative prompts, text-based styles and batches of 1–8 images.
- Import images made manually, including in Perchance Professional.
- Optionally send the current character's avatar as a reference to Perchance rigen.
- English interface by default, with a Russian option in extension settings.

Bridge is separate from the built-in Image Generation backend: `/sd` continues to use its own configuration. Bridge's text styles are not Perchance Professional's native styles.

## Installation

1. Install this repository in SillyTavern's `public/scripts/extensions/third-party/perchance-bridge` directory and refresh SillyTavern.
2. Install a userscript manager in the same browser. Create a script from [perchance-companion.user.js](perchance-companion.user.js) and save it. If upgrading an existing companion, replace its contents with version 0.6.1 and accept the additional Perchance generator host permission.
3. Open SillyTavern on `localhost` or `127.0.0.1`, open the Perchance Bridge settings and click **Connect channel — open Perchance tab**.
4. Complete any Perchance access check manually. Keep the tab open, enter a prompt and generate from the panel or chat menu.

To change the interface language, select **Language / Язык** in the extension settings and refresh the SillyTavern page. The choice is saved.

The companion uses userscript-manager storage to communicate between local SillyTavern and the Perchance tab. It runs on local addresses, the Perchance Image API page and the embedded generator host listed in the script. Changes to the host, browser or site restrictions may break the connection. The experimental iframe mode can also be blocked; manual image import is available.

## Usage

`/perchance a red fox in the forest` generates from a supplied prompt. `/perchance` without an argument drafts a prompt from the chat. Other commands include `/perchance-you`, `/perchance-face`, `/perchance-me`, `/perchance-story`, `/perchance-last`, `/perchance-raw-last`, `/perchance-background`, `/perchance-cast`, `/perchance-count 3` and `/perchance-style anime`.

Raw Last uses the latest non-system message without calling the text model. Background adds an image to the chat; it does not change the interface background.

To use an avatar, open a one-character chat, enable **Image reference**, then connect the channel. The companion opens Perchance rigen; keep that tab open. Generate as usual from the panel or chat. The current avatar and visual prompt are passed through userscript-manager storage to rigen, whose page analyzes the image and generates the result. Values are deleted after transfer. This sends the avatar to the Perchance generator; check its privacy practices before using personal images. No separate SillyTavern Image Captioning provider is used. Disable background removal in this mode. Group chats are not supported. Reconnect after changing reference mode. The rigen page describes the image as text; exact identity is not guaranteed. This adapter relies on its current HTML controls and may break if the page changes.

Prompt review is enabled by default. A batch is confirmed once and generated sequentially. Cancellation or an error stops remaining requests; completed results are kept. Cancelling local waiting does not guarantee that generation in the Perchance tab has stopped.

## Data and limitations

When drafting from chat, SillyTavern sends context to your configured text-model provider. The final visual prompt and generation parameters are sent to Perchance. Transport messages temporarily pass through userscript-manager storage and are deleted after sending. Bridge diagnostics record technical events and counts rather than prompt or model response text.

The rigen page was tested with an image generated on that page and used as a reference; the subsequent result completed. The new companion adapter has synthetic tests only and has not yet been verified end to end with an installed userscript manager and a real avatar. Synthetic tests cannot guarantee compatibility with every browser, userscript manager or current state of Perchance.

## Development

Run the synthetic tests with a Node.js version that supports the built-in test runner:

```powershell
node --test tests/*.test.mjs
```

The tests do not require personal chats or a connection to Perchance. The HTML development fixtures in `tests/` may offer actions that make real requests; check their purpose before using them.

## License

[MIT](LICENSE).
