import { FormEvent, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  CREATE_GUARD_COUNT,
  CREATE_GUARDS,
  CREATE_MOVE_COUNT,
  CREATE_MOVES,
  DEFAULT_BOXER_STYLE,
  NOVICE_MOVE_SKILL,
  pickRandom,
  RANDOM_MALE_NAMES,
  RANDOM_NICKNAMES,
  skillsFromMoves,
  STAT_INFO,
  togglePick,
} from "../../data/boxerCreate";
import { DEFAULT_BOXER_AGE } from "../../data/boxerTraining";
import { targetLabel, formatLevel } from "../../data/trainingLabels";
import { trainingConfig } from "@boxing-manager/sim-core/training";
import {
  baseWeight,
  bodyConfig,
  classLimitKg,
  defaultReach,
  clampReach,
  heightRange,
  reachRange,
} from "@boxing-manager/sim-core/body";
import {
  classLimitText,
  complexionOptions,
  formatCm,
  formatKg,
  weightClassOptions,
} from "../../data/bodyLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { AuthField } from "../auth/AuthForm";

const PRIMARY_BASE = 35;
const PRIMARY_POOL = 30;

export function BoxerFormPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === "nuevo";
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const addBoxer = useManagerStore((s) => s.addBoxer);
  const updateBoxer = useManagerStore((s) => s.updateBoxer);
  const rosterFull = useManagerStore((s) => s.rosterFull());
  const navigate = useNavigate();

  const existing = useMemo(
    () => (!isNew && id ? getBoxer(id) : undefined),
    [getBoxer, id, isNew],
  );

  const existingMoves = useMemo(() => {
    if (!existing?.skills) return ["jab", "cross"];
    const keys = Object.keys(existing.skills).filter((k) =>
      CREATE_MOVES.some((m) => m.id === k),
    );
    return keys.length > 0 ? keys : ["jab", "cross"];
  }, [existing]);

  const [name, setName] = useState(existing?.name ?? "");
  const [nickname, setNickname] = useState(existing?.nickname ?? "");
  const [weightClass, setWeightClass] = useState(
    existing?.weightClass ?? DEFAULT_WEIGHT_CLASS,
  );
  const [age, setAge] = useState(existing?.age ?? DEFAULT_BOXER_AGE);
  const [heightCm, setHeightCm] = useState(
    existing?.heightCm ?? defaultHeight(DEFAULT_WEIGHT_CLASS, DEFAULT_BOXER_AGE),
  );
  const [reachCm, setReachCm] = useState(
    existing?.reachCm ?? defaultReach(defaultHeight(DEFAULT_WEIGHT_CLASS, DEFAULT_BOXER_AGE)),
  );
  const [complexion, setComplexion] = useState(
    existing?.complexion ?? bodyConfig.defaultComplexion,
  );
  const [fuerza, setFuerza] = useState(existing?.fuerza ?? PRIMARY_BASE + 10);
  const [agilidad, setAgilidad] = useState(
    existing?.agilidad ?? PRIMARY_BASE + 10,
  );
  const [vitalidad, setVitalidad] = useState(
    existing?.vitalidad ?? PRIMARY_BASE + 10,
  );
  const [moves, setMoves] = useState<string[]>(
    existingMoves.slice(0, CREATE_MOVE_COUNT),
  );
  const [guards, setGuards] = useState<string[]>(
    (existing?.learnedGuards ?? ["alta", "baja"]).slice(0, CREATE_GUARD_COUNT),
  );
  const [statInfoOpen, setStatInfoOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isNew && (!existing || existing.isRival)) {
    return <Navigate to="/boxeadores" replace />;
  }

  if (isNew && rosterFull) {
    return (
      <section className="flex flex-col gap-4" data-testid="roster-full">
        <Link to="/boxeadores" className="text-sm text-brand-light underline">
          ← Boxeadores
        </Link>
        <h1 className="font-display text-2xl">Sin cupos en el gym</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Todos los cupos de boxeador están ocupados. Compra un cupo o sube el
          nivel del gym en la tienda para sumar otro boxeador.
        </p>
        <Link
          to="/gym"
          className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          Ir a la tienda del gym
        </Link>
      </section>
    );
  }

  const spent = fuerza + agilidad + vitalidad - PRIMARY_BASE * 3;
  const remaining = PRIMARY_POOL - spent;
  const heights = heightRange(weightClass, age);
  const reaches = reachRange(heightCm);
  const weightKg = baseWeight(heightCm, complexion, weightClass);

  function pickClass(next: string, nextAge = age) {
    setWeightClass(next);
    const range = heightRange(next, nextAge);
    const h = Math.min(range.maxCm, Math.max(range.minCm, heightCm));
    setHeightCm(h);
    setReachCm(clampReach(h, reachCm));
  }

  function pickAge(next: number) {
    setAge(next);
    pickClass(weightClass, next);
  }

  function pickHeight(h: number) {
    const keepsGap = reachCm - heightCm;
    setHeightCm(h);
    setReachCm(clampReach(h, h + keepsGap));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("El nombre es obligatorio.");
      return;
    }
    if (isNew && remaining < 0) {
      setError(`Te pasaste del pool de ${PRIMARY_POOL} puntos.`);
      return;
    }
    if (
      isNew &&
      (age < trainingConfig.calendar.minAge ||
        age > trainingConfig.calendar.maxAge)
    ) {
      setError(
        `La edad debe estar entre ${trainingConfig.calendar.minAge} y ${trainingConfig.calendar.maxAge}.`,
      );
      return;
    }
    if (isNew && moves.length !== CREATE_MOVE_COUNT) {
      setError(`Elige exactamente ${CREATE_MOVE_COUNT} movimientos.`);
      return;
    }
    if (isNew && guards.length !== CREATE_GUARD_COUNT) {
      setError(`Elige exactamente ${CREATE_GUARD_COUNT} guardias.`);
      return;
    }
    const payload = {
      name,
      nickname,
      weightClass,
      heightCm,
      reachCm,
      complexion,
      style: existing?.style ?? DEFAULT_BOXER_STYLE,
      age,
      fuerza,
      agilidad,
      vitalidad,
      learnedGuards: guards,
      skills: skillsFromMoves(moves, NOVICE_MOVE_SKILL),
    };
    if (isNew) {
      addBoxer(payload);
    } else if (id) {
      // Stats, moves and guards evolve with training: never reset them here.
      updateBoxer(id, {
        name: name.trim(),
        nickname: nickname.trim(),
        heightCm,
        reachCm,
        complexion,
      });
    }
    navigate("/boxeadores");
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Link to="/boxeadores" className="text-sm text-brand-light underline">
          ← Boxeadores
        </Link>
        <h1 className="mt-2 font-display text-2xl">
          {isNew ? "Nuevo boxeador" : "Editar boxeador"}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {isNew
            ? `Primarios base ${PRIMARY_BASE}; reparte ${PRIMARY_POOL} puntos extra. Novato: ${CREATE_MOVE_COUNT} golpes y ${CREATE_GUARD_COUNT} guardias.`
            : "Stats, golpes y guardias evolucionan con el entrenamiento."}
        </p>
      </div>

      <div
        className="mx-auto flex aspect-[3/4] w-[120px] flex-col items-center justify-center border border-dashed border-white/25 bg-gradient-to-b from-white/10 to-black/40"
        data-testid="boxer-portrait-placeholder"
        aria-label="Imagen del boxeador (placeholder)"
        role="img"
      >
        <span className="font-display text-2xl text-white/40" aria-hidden>
          BOX
        </span>
        <span className="mt-1 px-1 text-center text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
          Sin imagen
        </span>
      </div>

      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <AuthField
              id="boxer-name"
              label="Nombre"
              value={name}
              onChange={setName}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            className="!min-h-touch shrink-0"
            onClick={() => setName(pickRandom(RANDOM_MALE_NAMES, name))}
            aria-label="Nombre aleatorio"
          >
            Random
          </Button>
        </div>

        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <AuthField
              id="boxer-nick"
              label="Apodo"
              value={nickname}
              onChange={setNickname}
              required={false}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            className="!min-h-touch shrink-0"
            onClick={() => setNickname(pickRandom(RANDOM_NICKNAMES, nickname))}
            aria-label="Apodo aleatorio"
          >
            Random
          </Button>
        </div>

        <label className="flex flex-col gap-1.5 text-sm" htmlFor="boxer-weight">
          <span className="font-semibold">Categoría</span>
          <select
            id="boxer-weight"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3 disabled:opacity-60"
            value={weightClass}
            disabled={!isNew}
            onChange={(e) => pickClass(e.target.value)}
          >
            {weightClassOptions().map((w) => (
              <option key={w.id} value={w.id}>
                {w.label}
              </option>
            ))}
          </select>
          <span
            className="text-xs text-[var(--color-muted)]"
            data-testid="weight-range"
          >
            Límite de la categoría: {classLimitText(weightClass)}
            {isNew ? "" : ". No se cambia después de crearlo."}
          </span>
        </label>

        <div className="flex flex-col gap-3 rounded-md border border-white/10 bg-white/5 p-3" data-testid="body-picker">
          <RangeField
            id="boxer-height"
            label="Altura"
            value={heightCm}
            min={heights.minCm}
            max={heights.maxCm}
            display={formatCm(heightCm)}
            onChange={pickHeight}
          />
          <RangeField
            id="boxer-reach"
            label="Alcance"
            value={reachCm}
            min={reaches.minCm}
            max={reaches.maxCm}
            display={formatCm(reachCm)}
            onChange={setReachCm}
          />
          <p className="-mt-1 text-xs text-[var(--color-muted)]">
            Más alcance que el rival ayuda con jab y cross desde lejos.
          </p>
          <label className="flex flex-col gap-1.5 text-sm" htmlFor="boxer-complexion">
            <span className="font-semibold">Complexión</span>
            <select
              id="boxer-complexion"
              className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
              value={complexion}
              onChange={(e) => setComplexion(e.target.value)}
            >
              {complexionOptions().map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <p className="text-sm" data-testid="body-weight">
            Peso: <span className="font-semibold">{formatKg(weightKg)}</span>
            <span className="text-xs text-[var(--color-muted)]">
              {" "}
              (según altura y complexión
              {classLimitKg(weightClass) === null ? "" : `, límite ${classLimitKg(weightClass)} kg`})
            </span>
          </p>
        </div>

        {isNew ? (
          <label className="flex flex-col gap-1.5 text-sm" htmlFor="boxer-age">
            <span className="font-semibold">Edad</span>
            <select
              id="boxer-age"
              className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
              value={age}
              onChange={(e) => pickAge(Number(e.target.value))}
            >
              {Array.from(
                {
                  length:
                    trainingConfig.calendar.maxAge -
                    trainingConfig.calendar.minAge +
                    1,
                },
                (_, i) => trainingConfig.calendar.minAge + i,
              ).map((n) => (
                <option key={n} value={n}>
                  {n} años
                </option>
              ))}
            </select>
            <span className="text-xs text-[var(--color-muted)]">
              Entre {trainingConfig.calendar.minAge} y{" "}
              {trainingConfig.calendar.maxAge}. Cada{" "}
              {trainingConfig.calendar.daysPerYear} días de carrera cumple un
              año; la edad cambia cómo progresa.
            </span>
          </label>
        ) : (
          <div className="text-sm" data-testid="boxer-age-readonly">
            <span className="font-semibold">Edad</span>
            <p className="text-[var(--color-muted)]">
              {existing?.age} años (avanza con el calendario)
            </p>
          </div>
        )}

        {!isNew && existing && (
          <div
            className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
            data-testid="boxer-progress-summary"
          >
            <p>
              Fuerza {formatLevel(existing.fuerza)} · Agilidad{" "}
              {formatLevel(existing.agilidad)} · Vitalidad{" "}
              {formatLevel(existing.vitalidad)}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Golpes:{" "}
              {Object.entries(existing.skills)
                .map(
                  ([k, v]) =>
                    `${targetLabel({ kind: "move", id: k })} ${formatLevel(v)}`,
                )
                .join(" · ")}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Guardias:{" "}
              {existing.learnedGuards
                .map((g) => targetLabel({ kind: "guard", id: g }))
                .join(" · ")}
            </p>
          </div>
        )}

        {isNew && (
          <>
            <StatSlider
              label="Fuerza"
              value={fuerza}
              onChange={setFuerza}
              infoOpen={statInfoOpen === "Fuerza"}
              onToggleInfo={() =>
                setStatInfoOpen((s) => (s === "Fuerza" ? null : "Fuerza"))
              }
            />
            <StatSlider
              label="Agilidad"
              value={agilidad}
              onChange={setAgilidad}
              infoOpen={statInfoOpen === "Agilidad"}
              onToggleInfo={() =>
                setStatInfoOpen((s) => (s === "Agilidad" ? null : "Agilidad"))
              }
            />
            <StatSlider
              label="Vitalidad"
              value={vitalidad}
              onChange={setVitalidad}
              infoOpen={statInfoOpen === "Vitalidad"}
              onToggleInfo={() =>
                setStatInfoOpen((s) => (s === "Vitalidad" ? null : "Vitalidad"))
              }
            />

            <p
              className={`text-sm ${remaining < 0 ? "text-brand-light" : "text-[var(--color-muted)]"}`}
            >
              Puntos restantes: {remaining}
            </p>

            <fieldset data-testid="move-picker">
              <legend className="mb-2 font-semibold">
                Movimientos ({moves.length}/{CREATE_MOVE_COUNT})
              </legend>
              <p className="mb-2 text-xs text-[var(--color-muted)]">
                Elige exactamente {CREATE_MOVE_COUNT}. El resto queda bloqueado.
              </p>
              <div className="flex flex-col gap-2">
                {CREATE_MOVES.map((m) => {
                  const checked = moves.includes(m.id);
                  const disabled =
                    !checked && moves.length >= CREATE_MOVE_COUNT;
                  return (
                    <label
                      key={m.id}
                      className={`flex min-h-touch items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                        checked
                          ? "border-brand bg-brand/20"
                          : "border-white/15 bg-black/20"
                      } ${disabled ? "opacity-40" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-brand"
                        checked={checked}
                        disabled={disabled}
                        onChange={() =>
                          setMoves((prev) =>
                            togglePick(prev, m.id, CREATE_MOVE_COUNT),
                          )
                        }
                      />
                      <span className="font-semibold">{m.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset data-testid="guard-picker">
              <legend className="mb-2 font-semibold">
                Guardias ({guards.length}/{CREATE_GUARD_COUNT})
              </legend>
              <p className="mb-2 text-xs text-[var(--color-muted)]">
                Elige exactamente {CREATE_GUARD_COUNT} de 6.
              </p>
              <div className="flex flex-col gap-2">
                {CREATE_GUARDS.map((g) => {
                  const checked = guards.includes(g.id);
                  const disabled =
                    !checked && guards.length >= CREATE_GUARD_COUNT;
                  return (
                    <label
                      key={g.id}
                      className={`flex min-h-touch items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                        checked
                          ? "border-brand bg-brand/20"
                          : "border-white/15 bg-black/20"
                      } ${disabled ? "opacity-40" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-brand"
                        checked={checked}
                        disabled={disabled}
                        onChange={() =>
                          setGuards((prev) =>
                            togglePick(prev, g.id, CREATE_GUARD_COUNT),
                          )
                        }
                      />
                      <span className="font-semibold">{g.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </>
        )}

        {error && (
          <p className="text-sm text-brand-light" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full">
          {isNew ? "Crear" : "Guardar"}
        </Button>
      </form>
    </section>
  );
}

function StatSlider({
  label,
  value,
  onChange,
  infoOpen,
  onToggleInfo,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  infoOpen: boolean;
  onToggleInfo: () => void;
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold">
          {label}
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 text-xs text-[var(--color-muted)]"
            aria-label={`Info de ${label}`}
            aria-expanded={infoOpen}
            onClick={onToggleInfo}
          >
            i
          </button>
        </span>
        <span>{value}</span>
      </div>
      {infoOpen && (
        <p
          className="rounded-md bg-white/5 px-2 py-1.5 text-xs text-[var(--color-muted)]"
          role="note"
        >
          {STAT_INFO[label]}
        </p>
      )}
      <input
        type="range"
        min={PRIMARY_BASE}
        max={PRIMARY_BASE + PRIMARY_POOL}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-h-touch accent-brand"
        aria-label={label}
      />
    </div>
  );
}

const DEFAULT_WEIGHT_CLASS = "ligero";

function defaultHeight(classId: string, age: number): number {
  const { minCm, maxCm } = heightRange(classId, age);
  return Math.round((minCm + maxCm) / 2);
}

function RangeField({
  id,
  label,
  value,
  min,
  max,
  display,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  display: string;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className="flex items-center justify-between gap-2 font-semibold" htmlFor={id}>
        {label}
        <span data-testid={`${id}-value`}>{display}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-h-touch accent-brand"
      />
      <span className="flex justify-between text-[10px] text-[var(--color-muted)]">
        <span>{min} cm</span>
        <span>{max} cm</span>
      </span>
    </div>
  );
}
