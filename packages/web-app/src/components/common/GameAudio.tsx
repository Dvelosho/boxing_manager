import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  isFightMusicRoute,
  setMusicFightDuck,
  syncMusicPlayback,
} from "../../utils/music";
import { preloadSfx, unlockAudio } from "../../utils/sfx";
import { GameIntro } from "./GameIntro";

/** Intro overlay + looping music + audio unlock on first tap. */
export function GameAudio() {
  const { pathname } = useLocation();

  useEffect(() => {
    preloadSfx();
    const unlock = () => {
      void unlockAudio().then(() => syncMusicPlayback());
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    void syncMusicPlayback();
    const onPrefs = () => {
      void syncMusicPlayback();
    };
    window.addEventListener("bm-audio-prefs", onPrefs);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("bm-audio-prefs", onPrefs);
    };
  }, []);

  useEffect(() => {
    setMusicFightDuck(isFightMusicRoute(pathname));
    void syncMusicPlayback();
  }, [pathname]);

  return <GameIntro />;
}
