import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useManagerStore } from "../../stores/managerStore";
import {
  hasSeenIntro,
  INTRO_REPLAY_EVENT,
  markIntroSeen,
  notifyIntroState,
} from "../../utils/introPrefs";
import { unlockAudio } from "../../utils/sfx";
import { Button } from "./Button";

export const INTRO_VIDEO_SRC = "/video/introduccion.mp4";
export const INTRO_VIDEO_SRC_ALT = "/video/Introduccion.mp4";
export const INTRO_POSTER_SRC = "/video/Introduccion.jpg";

function shouldOfferIntro(input: {
  uid: string | null;
  hasBoxer: boolean;
  demoFightDone: boolean;
  replay: boolean;
  holdForResult: boolean;
}): boolean {
  if (!input.uid) return false;
  if (input.replay) return true;
  if (input.holdForResult) return false;
  if (!input.hasBoxer && !input.demoFightDone) return false;
  return !hasSeenIntro(input.uid);
}

/** Cinematic after the first-run prep fight, before the first boxer. */
export function GameIntro() {
  const { user } = useAuth();
  const hasBoxer = useManagerStore((s) =>
    s.boxers.some((boxer) => !boxer.isRival && !boxer.isOnboardingDemo),
  );
  const demoFightDone = useManagerStore((s) => s.onboarding.demoFightDone);
  const location = useLocation();
  const holdForResult = location.pathname.startsWith("/onboarding/pelea");
  const uid = user?.uid ?? null;
  const [replay, setReplay] = useState(false);
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState(INTRO_VIDEO_SRC_ALT);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  const close = useCallback(() => {
    markIntroSeen(uid);
    setReplay(false);
    setOpen(false);
    setNeedsGesture(false);
    notifyIntroState(false);
    void unlockAudio();
  }, [uid]);

  useEffect(() => {
    const onReplay = () => setReplay(true);
    window.addEventListener(INTRO_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(INTRO_REPLAY_EVENT, onReplay);
  }, []);

  useEffect(() => {
    const next = shouldOfferIntro({
      uid,
      hasBoxer,
      demoFightDone,
      replay,
      holdForResult,
    });
    setOpen(next);
    notifyIntroState(next);
  }, [uid, hasBoxer, demoFightDone, replay, holdForResult]);

  const tryPlay = useCallback(async (withSound: boolean) => {
    const video = videoRef.current;
    if (!video) return;
    video.playsInline = true;
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");
    video.muted = !withSound;
    setMuted(!withSound);
    try {
      await video.play();
      setNeedsGesture(false);
      if (!withSound) {
        video.muted = false;
        setMuted(false);
        if (video.paused) {
          video.muted = true;
          setMuted(true);
          await video.play();
        }
      }
    } catch {
      if (withSound) {
        video.muted = true;
        setMuted(true);
        try {
          await video.play();
          setNeedsGesture(false);
          return;
        } catch {
          /* fall through */
        }
      }
      setNeedsGesture(true);
    }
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
    void tryPlay(false);
    return () => video.removeEventListener("error", fail);
  }, [open, close, src, tryPlay]);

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
        poster={INTRO_POSTER_SRC}
        playsInline
        muted={muted}
        autoPlay
        preload="auto"
        controls={false}
        onEnded={close}
        onClick={() => {
          void tryPlay(true);
        }}
        data-testid="game-intro-video"
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent p-4">
        {needsGesture || muted ? (
          <Button
            variant="secondary"
            className="!min-h-touch"
            onClick={() => {
              void tryPlay(true);
            }}
            data-testid="game-intro-play"
          >
            {needsGesture ? "Reproducir intro" : "Activar sonido"}
          </Button>
        ) : (
          <span />
        )}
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
