import { useEffect } from "react";
import { setBattleMusicActive, syncMusicPlayback } from "../../utils/music";

/**
 * Starts battle.mp3 while this fight view is mounted (boxer presentation
 * through the bout) and stops it when the fight ends or the player leaves.
 */
export function FightBattleMusic() {
  useEffect(() => {
    setBattleMusicActive(true);
    void syncMusicPlayback();
    return () => {
      setBattleMusicActive(false);
      void syncMusicPlayback();
    };
  }, []);
  return null;
}
