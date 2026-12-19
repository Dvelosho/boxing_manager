/**
 * Local screenshot harness (VITE_DEMO_AUTH). Mounted only behind the demo route.
 */
import { useEffect, useState } from "react";
import { faceFromTemplate } from "../../data/boxerFaces";
import { emptyGymLogo, type GymLogoSpec } from "../../data/gymLogo";
import { usePreparationStore } from "../../stores/preparationStore";
import { BoxerFaceEditor } from "../boxers/BoxerFaceEditor";
import { GymLogoComposer } from "../gym/GymLogoComposer";
import { RoundPreparation } from "../preparation/RoundPreparation";

const playerFace = faceFromTemplate("t-novato");
const rivalFace = faceFromTemplate("t-maestro");

export function PrepUiDemoPage() {
  const [logo, setLogo] = useState<GymLogoSpec>(() => emptyGymLogo());
  const [face, setFace] = useState(playerFace);
  const [section, setSection] = useState<"prep" | "face" | "logo">("prep");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const base = emptyGymLogo();
    usePreparationStore.getState().configureMatch({
      matchId: "demo-prep",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "demo-player",
        name: "Leo «Rayo»",
        imageUrl: null,
        face: playerFace,
        gymLogo: base,
        fuerza: 62,
        agilidad: 55,
        vitalidad: 58,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
        skills: {
          jab: 40,
          cross: 35,
          hook: 30,
          uppercut: 25,
          esquiva: 20,
          clinch: 20,
        },
        combosSkill: 15,
        learnedCombos: ["jab_jab", "jab_cross"],
      },
      rival: {
        id: "demo-rival",
        name: "Rival Demo",
        imageUrl: null,
        face: rivalFace,
        gymLogo: {
          layers: [
            base.layers[0]!,
            { ...base.layers[1]!, sourceId: "star" },
            { ...base.layers[2]!, sourceId: "gloves" },
          ],
        },
        fuerza: 58,
        agilidad: 60,
        vitalidad: 54,
        style: "fajador",
        availableStyles: ["fajador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta", "baja"],
        skills: { jab: 35, cross: 30 },
        combosSkill: 10,
        learnedCombos: [],
      },
    });
    setReady(true);
  }, []);

  return (
    <div className="mx-auto min-h-dvh max-w-lg bg-[var(--color-bg)] px-4 py-4 text-white">
      <div className="mb-4 flex flex-wrap gap-2" data-testid="demo-section-nav">
        {(
          [
            ["prep", "Preparación"],
            ["face", "Cara"],
            ["logo", "Escudo"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`min-h-touch rounded-md border px-3 text-sm ${
              section === id
                ? "border-brand bg-brand/20"
                : "border-white/20 bg-black/20"
            }`}
            onClick={() => setSection(id)}
            data-testid={`demo-tab-${id}`}
          >
            {label}
          </button>
        ))}
      </div>
      {section === "prep" && ready && (
        <RoundPreparation
          showPercents={
            new URLSearchParams(window.location.search).get("sin-porcentajes") !==
            "1"
          }
        />
      )}
      {section === "face" && (
        <BoxerFaceEditor value={face} onChange={setFace} />
      )}
      {section === "logo" && (
        <GymLogoComposer value={logo} onChange={setLogo} />
      )}
    </div>
  );
}
