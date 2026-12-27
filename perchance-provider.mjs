import {ALLOWED_RESOLUTIONS, openPerchanceChannel, requestImage} from './perchance-client.mjs';

const commonCapabilities = Object.freeze({
    negativePrompt: true,
    seed: true,
    guidance: true,
    resolutions: ALLOWED_RESOLUTIONS,
    cancellation: 'stop-waiting',
});
const imageApi = Object.freeze({...commonCapabilities, references:0, promptProcessing:null, removeBackground:true});
const rigen = Object.freeze({...commonCapabilities, references:1, promptProcessing:'reference-description', removeBackground:false});
const batchVersions = new Set(['0.5.0', '0.6.0', '0.6.1', '0.6.2']);
const disconnectCodes = new Set([
    'companion-unavailable', 'remote-companion-unavailable', 'companion-error', 'tab-timeout',
    'tab-unavailable', 'channel-not-connected',
]);

/** Selects an immutable route for a job; the mutable connection belongs to this provider. */
export function createPerchanceProvider({request = requestImage, open = openPerchanceChannel, onConnectionChange = () => {}} = {}) {
    let channel = null;
    let portraitChannel = null;
    let connecting = false;
    return Object.freeze({
        get connecting() { return connecting; },
        async connect({reference, onDiagnostic, portrait = false}) {
            if (connecting) throw Error('Подключение Perchance уже выполняется.');
            connecting = true;
            if (!portrait) channel = null;
            try {
                onConnectionChange();
                const connected = await open({reference, onDiagnostic});
                if (portrait) portraitChannel = connected;
                else channel = connected;
            } finally {
                connecting = false;
                onConnectionChange();
            }
        },
        select({transport, reference = false, portrait = false}) {
            const tab = transport === 'tab';
            const matchesPortrait = candidate =>
                candidate?.sessionId && !candidate.closed && Boolean(candidate.reference) === reference;
            const selectedChannel = !tab ? null : portrait
                ? [channel, portraitChannel].find(matchesPortrait)
                : channel;
            const capabilities = reference && tab ? rigen : imageApi;
            let connection = 'ready';
            if (reference && !tab) connection = 'reference-unavailable';
            else if (tab && connecting) connection = 'connecting';
            else if (tab && (!selectedChannel || selectedChannel.closed)) connection = 'disconnected';
            else if (tab && Boolean(selectedChannel.reference) !== reference) connection = 'reference-mismatch';

            return Object.freeze({
                id: capabilities === rigen ? 'perchance-rigen' : 'perchance-image-api',
                capabilities,
                connection,
                maxCount: !tab || batchVersions.has(selectedChannel?.companionVersion) ? 8 : 1,
                async generate(imageRequest, {index = 0, signal, mount, onDiagnostic} = {}) {
                    if (connection !== 'ready' || (tab && (selectedChannel.closed ||
                        (selectedChannel !== channel && (!portrait || selectedChannel !== portraitChannel))))) {
                        throw Object.assign(Error('Канал Perchance не подключен. Команда не открывает окна автоматически.'), {code:'channel-not-connected'});
                    }
                    const baseSeed = Number(imageRequest.seed);
                    const seed = baseSeed + index;
                    try {
                        return await request(imageRequest.prompt, {
                            resolution: imageRequest.resolution, negativePrompt: imageRequest.negativePrompt,
                            guidanceScale: imageRequest.guidanceScale, removeBackground: imageRequest.removeBackground,
                            referenceImage: imageRequest.referenceImage, seed: baseSeed >= 0 ? (Number.isSafeInteger(seed) ? seed : index) : undefined,
                            signal, mount, onDiagnostic, transport,
                            channel: selectedChannel?.sessionId ? selectedChannel : undefined,
                            popup: selectedChannel?.sessionId ? null : selectedChannel,
                        });
                    } catch (error) {
                        if (tab && disconnectCodes.has(error?.code)) {
                            if (channel === selectedChannel) channel = null;
                            if (portraitChannel === selectedChannel) portraitChannel = null;
                        }
                        throw error;
                    }
                },
            });
        },
    });
}
