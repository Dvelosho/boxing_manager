import { useCallback, useEffect, useRef, useState } from "react";
import {
  hasSeenIntro,
  INTRO_REPLAY_EVENT,
  markIntroSeen,
} from "../../utils/introPrefs";
import { unlockAudio } from "../../utils/sfx";
import { Button } from "./Button";

export const INTRO_VIDEO_SRC = "/video/introduccion.mp4";
export const INTRO_VIDEO_SRC_ALT = "/video/Introduccion.mp4";

/** First-launch cinematic. Missing file or error → skip without blocking the app. */
export function GameIntro() {
  const [open, setOpen] = useState(() => !hasSeenIntro());
  const [src, setSrc] = useState(INTRO_VIDEO_SRC_ALT);
  const videoRef = useRef<HTMLVideoElement>(null);

  const close = useCallback(() => {
    markIntroSeen();
    setOpen(false);
    void unlockAudio();
  }, []);

  useEffect(() => {
    const onReplay = () => setOpen(true);
    window.addEventListener(INTRO_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(INTRO_REPLAY_EVENT, onReplay);
  }, []);

  useEffect(() => {
    if (!open) return;
    const video = videoRef.current;
    if (!video) return;
    const fail = () => {
      if (src !== INTRO_VIDEO_SRC) {
        setSrc(INTRO_VIDEO_SRC);
        return;
      }
      close();
    };
    video.addEventListener("error", fail);
    try {
      const playResult = video.play();
      if (playResult && typeof playResult.catch === "function") {
        void playResult.catch(() => {
          /* user can tap play / skip */
        });
      }
    } catch {
      /* jsdom / autoplay */
    }
    return () => video.removeEventListener("error", fail);
  }, [open, close, src]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-black"
      data-testid="game-intro"
      role="dialog"
      aria-label="Introducción"
    >
      <video
        ref={videoRef}
        className="h-full w-full object-contain"
        src={src}
        playsInline
        controls={false}
        onEnded={close}
        data-testid="game-intro-video"
      />
      <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-black/80 to-transparent p-4">
        <Button
          variant="secondary"
          className="!min-h-touch"
          onClick={close}
          data-testid="game-intro-skip"
        >
          Saltar
        </Button>
      </div>
    </div>
  );
}
