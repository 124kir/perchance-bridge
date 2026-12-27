# Perchance Bridge — Free AI Image Generation for SillyTavern

**Turn your character chats into illustrated stories.**

[English](README.md) · [Русский](README.ru.md)

![Mara in a rain-lit city — generated through Perchance Bridge](docs/assets/rain.jpg)

<sub>Generated from a fictional SillyTavern scene with an automatically drafted prompt and the Cinema text preset.</sub>

Bring a scene, portrait, or imagined setting to life with browser-based image generation through Perchance. Write the visual prompt yourself or use your connected text model to draft one from the conversation, review it, and add the result to your chat.

**Free image generation · Chat-aware prompts · Optional character avatar reference · No dedicated image-generation GPU**

The current image workflow does not require a paid image-generation API subscription or a per-image fee. Perchance Bridge is independent of Perchance, a third-party service whose availability, speed, content rules, access checks, quality and usage limits can change. Use the service in accordance with its rules; automated access may require authorization. Your text-model provider may charge for drafting prompts; manual prompts do not require a text-model request.

## From conversation to illustration

> “Last train is gone. That means we take the long way.” Rain runs off Mara’s dark coat beneath a flickering neon sign; a tram glows in the distance.

The extension drafted a visual prompt from the fictional conversation, added the selected Cinema preset, and returned the image above to the chat. The draft was not manually edited.

## One character, different stories

| Portrait | Fantasy | A reunion |
|:---:|:---:|:---:|
| ![Mara in her map studio](docs/assets/portrait.jpg) | ![Mara above a fantasy city](docs/assets/fantasy.jpg) | ![Mara and Elias at a station](docs/assets/reunion.jpg) |

These are real outputs from the extension, using automatically drafted prompts and text presets. Results vary: a prompt can pick the wrong scene, and facial details may change between images.

### Character avatar reference

| Without reference | With the portrait as avatar reference |
|:---:|:---:|
| ![Rainy street without reference](docs/assets/rain.jpg) | ![Rainy street using the portrait as reference](docs/assets/rain-reference.jpg) |

Both use the same unedited automatic draft. The reference route sends the avatar to Perchance rigen, which adds a textual description. End-to-end generation through the companion and rigen has been verified, but consistent character identity has not: these runs use different generation paths and random seeds.

## What you can do

- **Illustrate the conversation:** draft an image prompt from the current chat, a portrait template, the last message, the whole story, a background, or a cast of characters.
- **Stay in control:** edit the draft and negative prompt before sending, inspect the final text with its style, and generate 1–8 images sequentially.
- **Try different looks:** use text-based presets such as cinema, photorealism, anime and fantasy, or edit your own. These are prompt additions, not Perchance Professional's native style controls.
- **Use a character avatar:** optionally send the current character's avatar to Perchance rigen as a reference. The example above was generated through the installed companion; resemblance is not guaranteed.
- **Work from the chat:** use the extension panel, chat menu, slash commands, or an optional AI tool. Generated images can be attached directly to the chat.

## Quick start

Requires SillyTavern **1.19.0 or newer**, a browser with a userscript manager, and access to Perchance. The tab-based companion supports `localhost`, `127.0.0.1`, and private IPv4 addresses. LAN access requires companion **0.6.2**. See the [changelog](CHANGELOG.md).

1. In SillyTavern's **Extensions → Install extension**, enter `https://github.com/124kir/perchance-bridge`, or place this repository in `public/scripts/extensions/third-party/perchance-bridge`. Refresh SillyTavern.
2. Install a userscript manager in the same browser. Create a userscript using the contents of [perchance-companion.user.js](perchance-companion.user.js), save it, and allow the addresses listed in its metadata. If the companion is already installed, replace its contents with version 0.6.2.
3. Open **Extensions → Perchance Bridge** and select **Connect channel — open Perchance tab**. Complete any Perchance access check yourself and keep that tab open.
4. Enter a description and choose **Generate image**, or choose a Perchance action from the chat extensions menu. Review the prompt and confirm.

On a phone, open SillyTavern using the computer's private IP address, for example `http://192.168.31.213:8000`. Install the companion in the phone's userscript manager, connect the channel there, and keep the Perchance tab open in that browser.

For a chat-based draft, configure a text model in SillyTavern first. `/perchance a red fox in the forest` uses a supplied prompt; `/perchance` drafts from the chat. `/perchance-face` uses the portrait mode, and `/perchance-raw-last` uses the last non-system message without calling the text model. The built-in `/sd` remains a separate backend.

**Test: red apple** checks the standard connection with one image in the preview and preserves the current draft and chat. Style import validates the entire file before replacing the list. If the text-model response contains no final prompt, the chat generation flow can open a blank editor without retrying the model.

### Using an avatar reference

Open a chat with one character, expand **Image reference** and enable the avatar option. Reconnect the channel, keep the resulting rigen tab open, and generate as usual. Turn off background removal in this mode. Group chats are not supported. Rigen describes the reference image and uses that description for generation; it does not promise an exact likeness. Reconnect when switching reference mode.

## Privacy and limitations

- An automatically drafted prompt can sometimes describe a previous scene instead of the current one. Review it before generating.
- Chat-based drafting sends conversation context to your configured text-model provider. The visual prompt and generation parameters go to Perchance; reference mode also sends the selected character avatar. Review those providers' privacy practices before use.
- The companion exchanges request data through userscript-manager storage; transport values are deleted after transfer. It is limited to the local and Perchance hosts listed in the script.
- Browser restrictions, Perchance access checks or changes to its pages can break the connection. The reference adapter relies on rigen's current page controls. The iframe transport is experimental and may be blocked.
- Perchance Professional's native styles must be selected on that site; Bridge can import an image generated there manually. A text preset in Bridge is not a native Professional style.
- Batches run sequentially. Cancelling stops remaining local requests but may not stop a generation already running on Perchance.

## Development

Run the synthetic suite with a Node.js version supporting the built-in test runner:

```powershell
node --test tests/*.test.mjs
```

These tests do not establish end-to-end service compatibility.

## License and feedback

[MIT](LICENSE). Found a problem or have an idea? [Open an issue](https://github.com/124kir/perchance-bridge/issues), share feedback, or star the project if it helps your stories.
