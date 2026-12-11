import { fatigueConfig } from "@boxing-manager/sim-core/fatigue";
import { fatigueSummary, multText } from "../../data/boxerFatigue";

const BAND_COLOR: Record<string, { bar: string; text: string }> = {
  fresco: { bar: "bg-green-400", text: "text-green-300" },
  cansado: { bar: "bg-amber-300", text: "text-amber-200" },
  muy_cansado: { bar: "bg-orange-400", text: "text-orange-300" },
  agotado: { bar: "bg-red-500", text: "text-red-300" },
};

export function fatigueBandColor(bandId: string): { bar: string; text: string } {
  return BAND_COLOR[bandId] ?? BAND_COLOR.fresco!;
}

type Props = {
  fatigue: number;
  /** Compact chip for lists (roster). */
  compact?: boolean;
  testId?: string;
};

/** Training fatigue bar with its band, gain multiplier and fight energy. */
export function FatigueMeter({ fatigue, compact = false, testId = "fatigue-meter" }: Props) {
  const s = fatigueSummary(fatigue);
  const color = fatigueBandColor(s.band.id);
  const value = Math.round(s.value);
  const pct = Math.round((s.value / fatigueConfig.max) * 100);

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] ${color.text}`}
        data-testid={testId}
        data-band={s.band.id}
        title={`Fatiga ${value}: ${s.band.label}`}
      >
        <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${color.bar}`} />
        {s.band.label} · {value}
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-1" data-testid={testId} data-band={s.band.id}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold">
          Fatiga <span className={color.text}>{s.band.label}</span>
        </span>
        <span className="text-[var(--color-muted)]">{value} / {fatigueConfig.max}</span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-white/10"
        role="meter"
        aria-label="Fatiga"
        aria-valuemin={0}
        aria-valuemax={fatigueConfig.max}
        aria-valuenow={value}
      >
        <div className={`h-full ${color.bar}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[11px] text-[var(--color-muted)]">
        Rendimiento del entrenamiento {multText(s.gainMult)} · energía al pelear{" "}
        {Math.round(s.startEnergy * 100)} %
      </p>
    </div>
  );
}
