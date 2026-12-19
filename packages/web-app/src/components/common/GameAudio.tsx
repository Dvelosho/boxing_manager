import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useManagerStore } from "../../stores/managerStore";
import { INTRO_STATE_EVENT } from "../../utils/introPrefs";
import {
  isFightMusicRoute,
  isGymCreateRoute,
  setBattleMusicActive,
  setMusicFightSilent,
  setMusicIntroSilent,
  setMusicSessionReady,
  syncMusicPlayback,
} from "../../utils/music";
import { preloadSfx, unlockAudio } from "../../utils/sfx";
import { GameIntro } from "./GameIntro";

/** Intro overlay + looping music + audio unlock on first tap. */
export function GameAudio() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const gym = useManagerStore((s) => s.gym);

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
    const onIntro = (event: Event) => {
      const open = Boolean(
        (event as CustomEvent<{ open?: boolean }>).detail?.open,
      );
      setMusicIntroSilent(open);
      void syncMusicPlayback();
    };
    window.addEventListener("bm-audio-prefs", onPrefs);
    window.addEventListener(INTRO_STATE_EVENT, onIntro);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("bm-audio-prefs", onPrefs);
      window.removeEventListener(INTRO_STATE_EVENT, onIntro);
    };
  }, []);

  useEffect(() => {
    const ready = Boolean(user) && (Boolean(gym) || isGymCreateRoute(pathname));
    setMusicSessionReady(ready);
    const fightRoute = isFightMusicRoute(pathname);
    setMusicFightSilent(fightRoute);
    if (!fightRoute) setBattleMusicActive(false);
    void syncMusicPlayback();
  }, [pathname, user, gym]);

  return <GameIntro />;
}
