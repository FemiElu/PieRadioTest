import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Audio, InterruptionModeIOS, InterruptionModeAndroid, type AVPlaybackStatus } from "expo-av";
import { parseStreamTitle, type StreamTrack } from "../lib/radio-track";

interface Track extends StreamTrack {
    artwork?: string;
}

interface MobileAudioContextType {
    isPlaying: boolean;
    isLoading: boolean;
    hasError: boolean;
    errorMessage: string;
    currentTrack: Track | null;
    isLiveStream: boolean;
    liveRequested: boolean;
    clipUrl: string | null;
    togglePlay: () => Promise<void>;
    playClip: (url: string, title: string, artist: string, artwork?: string) => Promise<void>;
    switchToLive: () => Promise<void>;
    retry: () => Promise<void>;
}

type Source = { kind: "live" } | { kind: "clip"; url: string; track: Track };

interface Playback {
    source: Source;
    sound: Audio.Sound;
    attempt: number;
    starting: boolean;
    ready: boolean;
    failed: boolean;
    wantsClipPlayback: boolean;
}

const MobileAudioContext = createContext<MobileAudioContextType | undefined>(undefined);
const STREAM_URL = "https://stream.aiir.com/dnjp99nozxavv";
const LIVE: Source = { kind: "live" };
const MAX_RETRIES = 3;

async function unload(playback: Playback | null) {
    if (!playback) return;
    playback.sound.setOnPlaybackStatusUpdate(null);
    await playback.sound.unloadAsync().catch(() => undefined);
}

export function MobileAudioProvider({ children }: { children: React.ReactNode }) {
    const [source, setSource] = useState<Source>(LIVE);
    const [liveRequested, setLiveRequested] = useState(false);
    const [streamTitle, setStreamTitle] = useState<string | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    const selectedSource = useRef<Source>(LIVE);
    const activePlayback = useRef<Playback | null>(null);
    const operations = useRef(Promise.resolve());
    const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const liveTrack = useMemo(() => parseStreamTitle(streamTitle), [streamTitle]);

    useEffect(() => {
        void Audio.setAudioModeAsync({
            allowsRecordingIOS: false,
            staysActiveInBackground: true,
            playsInSilentModeIOS: true,
            shouldDuckAndroid: true,
            playThroughEarpieceAndroid: false,
            interruptionModeIOS: InterruptionModeIOS.DoNotMix,
            interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
        }).catch(error => console.warn("Error configuring audio mode", error));

        return () => {
            clearTimeout(retryTimer.current);
            const previous = activePlayback.current;
            activePlayback.current = null;
            void operations.current.then(() => unload(previous));
        };
    }, []);

    function queue(operation: () => Promise<void>) {
        const next = operations.current.then(operation);
        operations.current = next.catch(() => undefined);
        return next;
    }

    function fail(playback: Playback, message: string) {
        if (activePlayback.current !== playback || playback.failed) return;

        playback.failed = true;
        setIsPlaying(false);
        setIsLoading(false);
        setStreamTitle(null);

        const nextAttempt = playback.ready ? 1 : playback.attempt + 1;
        if (playback.source.kind === "live" && nextAttempt <= MAX_RETRIES) {
            setErrorMessage(`Connecting to the live stream… (retry ${nextAttempt}/${MAX_RETRIES})`);
            retryTimer.current = setTimeout(() => {
                if (activePlayback.current === playback) void startPlayback(playback.source, nextAttempt);
            }, 2 ** nextAttempt * 1000);
        } else {
            setErrorMessage(message);
        }
    }

    function onStatus(playback: Playback, status: AVPlaybackStatus) {
        if (activePlayback.current !== playback || playback.failed) return;

        if (!status.isLoaded) {
            if (status.error) fail(playback, status.error);
            return;
        }

        const isLive = playback.source.kind === "live";
        if (status.didJustFinish) {
            if (isLive) fail(playback, "The live stream disconnected. Try listening again.");
            else {
                playback.wantsClipPlayback = false;
                setIsPlaying(false);
            }
            return;
        }

        // Android can keep filling the buffer while the stream is audible.
        if (status.isPlaying) playback.ready = true;
        setIsPlaying(status.isPlaying);

        if (isLive) {
            // The native bridge puts the current ICY title on load and timed status updates.
            const title = "radioStreamTitle" in status ? status.radioStreamTitle : null;
            // Some native status updates omit metadata while the audio keeps playing.
            // Keep the last usable title until a new title or playback reset arrives.
            if (typeof title === "string" && parseStreamTitle(title)) setStreamTitle(title);
        }
    }

    function startPlayback(target: Source, attempt = 0) {
        clearTimeout(retryTimer.current);
        const previous = activePlayback.current;
        const playback: Playback = {
            source: target,
            sound: new Audio.Sound(),
            attempt,
            starting: true,
            ready: false,
            failed: false,
            wantsClipPlayback: target.kind === "clip",
        };
        activePlayback.current = playback;
        selectedSource.current = target;
        setSource(target);
        setLiveRequested(target.kind === "live");
        setStreamTitle(null);
        setIsPlaying(false);
        setIsLoading(true);
        setErrorMessage("");

        return queue(async () => {
            await unload(previous);
            if (activePlayback.current !== playback) return;

            try {
                playback.sound.setOnPlaybackStatusUpdate(status => onStatus(playback, status));
                const uri = target.kind === "live" ? STREAM_URL : target.url;
                const audioSource = target.kind === "live"
                    ? { uri, headers: { "Icy-MetaData": "1" } }
                    : { uri };
                await playback.sound.loadAsync(audioSource, { shouldPlay: false });
                if (activePlayback.current !== playback || playback.failed) return;
                await playback.sound.playAsync();
            } catch (error) {
                fail(playback, error instanceof Error ? error.message : "Unable to play audio.");
            } finally {
                playback.starting = false;
                if (activePlayback.current === playback) setIsLoading(false);
            }
        });
    }

    async function togglePlay() {
        const target = selectedSource.current;
        const playback = activePlayback.current;
        if (playback?.starting && !playback.failed) return;
        if (!playback || playback.failed) return startPlayback(target);

        if (target.kind === "live") {
            activePlayback.current = null;
            setLiveRequested(false);
            setStreamTitle(null);
            setIsPlaying(false);
            return queue(() => unload(playback));
        }

        const resume = !playback.wantsClipPlayback;
        playback.wantsClipPlayback = resume;
        return queue(async () => {
            if (activePlayback.current !== playback || playback.failed) return;
            try {
                if (resume) await playback.sound.playAsync();
                else await playback.sound.pauseAsync();
            } catch (error) {
                fail(playback, error instanceof Error ? error.message : "Playback failed. Please try again.");
            }
        });
    }

    function playClip(url: string, title: string, artist: string, artwork?: string) {
        return startPlayback({ kind: "clip", url, track: { title, artist, artwork } });
    }

    const isLiveStream = source.kind === "live";
    return (
        <MobileAudioContext.Provider value={{
            isPlaying,
            isLoading,
            hasError: errorMessage !== "",
            errorMessage,
            currentTrack: source.kind === "clip" ? source.track : liveTrack,
            isLiveStream,
            liveRequested,
            clipUrl: source.kind === "clip" ? source.url : null,
            togglePlay,
            playClip,
            switchToLive: () => startPlayback(LIVE),
            retry: () => startPlayback(selectedSource.current),
        }}>
            {children}
        </MobileAudioContext.Provider>
    );
}

export function useMobileAudio() {
    const context = useContext(MobileAudioContext);
    if (context === undefined) {
        throw new Error("useMobileAudio must be used within a MobileAudioProvider");
    }
    return context;
}
