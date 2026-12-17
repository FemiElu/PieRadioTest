import { selectHomeNowPlaying } from "@/lib/home-now-playing";

const show = { title: "The Breakroom", presenter_name: "Steven Finch", image_url: null };
const song = { title: "Bout U", artist: "Rema" };

it("shows the scheduled show before live playback is requested", () => {
  expect(selectHomeNowPlaying({
    isLiveStream: true, liveRequested: false, hasError: false,
    currentTrack: null, broadcastTrack: song, currentShow: show,
  })).toMatchObject({ title: "The Breakroom", artist: "Steven Finch", label: "On Air" });
});

it("shows the broadcast song throughout a live session, even when native metadata is absent", () => {
  expect(selectHomeNowPlaying({
    isLiveStream: true, liveRequested: true, hasError: false,
    currentTrack: null, broadcastTrack: song, currentShow: show,
  })).toMatchObject({ title: "Bout U", artist: "Rema", label: "Now Playing" });
});

it("shows a loading message instead of reverting to the show while awaiting the first song", () => {
  expect(selectHomeNowPlaying({
    isLiveStream: true, liveRequested: true, hasError: false,
    currentTrack: null, broadcastTrack: null, currentShow: show,
  })).toMatchObject({ title: "Finding the current song…", label: "Now Playing" });
});
