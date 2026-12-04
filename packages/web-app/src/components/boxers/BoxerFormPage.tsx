import { FormEvent, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  CREATE_DEFAULT_STANCES,
  CREATE_DEFENSE_COUNT,
  CREATE_DEFENSES,
  CREATE_MOVE_COUNT,
  CREATE_MOVES,
  CREATE_STANCES,
  createSelectableStances,
  DEFAULT_BOXER_STYLE,
  MANUAL_CREATE_AGE,
  NOVICE_MOVE_SKILL,
  pickRandom,
  PRIMARY_BASE,
  PRIMARY_MAX,
  PRIMARY_POOL,
  RANDOM_MALE_NAMES,
  RANDOM_NICKNAMES,
  skillsFromMoves,
  STAT_INFO,
  togglePick,
  TUTORIAL_FIRST_BOXER,
  TUTORIAL_LEARNED_GUARDS,
} from "../../data/boxerCreate";
import { randomFaceId } from "../../data/boxerFaces";
import { targetLabel, formatLevel } from "../../data/trainingLabels";
import {
  baseWeight,
  bodyConfig,
  classLimitKg,
  heightRange,
  reachFromHeight,
} from "@boxing-manager/sim-core/body";
import {
  classLimitText,
  formatCm,
  formatKg,
  weightClassOptions,
} from "../../data/bodyLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { AuthField } from "../auth/AuthForm";
import { BoxerFacePortrait } from "./BoxerFacePortrait";
import { StatRadar } from "./StatRadar";

export function BoxerFormPage() {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const isNew = !id || id === "nuevo";
  const isTutorialFirst = isNew && params.get("primer") === "1";
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const addBoxer = useManagerStore((s) => s.addBoxer);
  const updateBoxer = useManagerStore((s) => s.updateBoxer);
  const rosterFull = useManagerStore((s) => s.rosterFull());
  const rosterEmpty = useManagerStore((s) => s.roster().length === 0);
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

  const existingDefense = useMemo(() => {
    if (!existing?.skills) return "juegoPies";
    const key = Object.keys(existing.skills).find((k) =>
      CREATE_DEFENSES.some((d) => d.id === k),
    );
    return key ?? "juegoPies";
  }, [existing]);

  const fixedAge = isTutorialFirst
    ? TUTORIAL_FIRST_BOXER.age
    : isNew
      ? MANUAL_CREATE_AGE
      : (existing?.age ?? MANUAL_CREATE_AGE);
  const fixedClass = isTutorialFirst
    ? TUTORIAL_FIRST_BOXER.weightClass
    : (existing?.weightClass ?? DEFAULT_WEIGHT_CLASS);
  const fixedHeight = isTutorialFirst
    ? TUTORIAL_FIRST_BOXER.heightCm
    : (existing?.heightCm ?? defaultHeight(fixedClass, fixedAge));

  const [name, setName] = useState(existing?.name ?? "");
  const [nickname, setNickname] = useState(existing?.nickname ?? "");
  const [weightClass, setWeightClass] = useState(fixedClass);
  const age = fixedAge;
  const [heightCm, setHeightCm] = useState(fixedHeight);
  const complexion = existing?.complexion ?? bodyConfig.defaultComplexion;
  const [faceId, setFaceId] = useState(
    existing?.faceId ?? randomFaceId(),
  );
  const [fuerza, setFuerza] = useState(existing?.fuerza ?? PRIMARY_BASE);
  const [agilidad, setAgilidad] = useState(
    existing?.agilidad ?? PRIMARY_BASE,
  );
  const [vitalidad, setVitalidad] = useState(
    existing?.vitalidad ?? PRIMARY_BASE,
  );
  const [moves, setMoves] = useState<string[]>(
    existingMoves.slice(0, CREATE_MOVE_COUNT),
  );
  const [defense, setDefense] = useState(existingDefense);
  const [statInfoOpen, setStatInfoOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createdBoxerId, setCreatedBoxerId] = useState<string | null>(null);

  const freeBoxerUsed = useManagerStore((s) => s.freeBoxerUsed());
  const freeCreateBlocked = useRef(isNew && freeBoxerUsed);

  if (!isNew && (!existing || existing.isRival)) {
    return <Navigate to="/boxeadores" replace />;
  }

  if (isNew && freeCreateBlocked.current) {
    return <Navigate to="/ojeador" replace />;
  }

  if (createdBoxerId) {
    return (
      <section className="flex flex-col gap-4" data-testid="boxer-create-done">
        <h1 className="font-display text-2xl">¡Listo!</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Ahora tienes a tu primer boxeador en tu gym; si quieres ver detalles
          entra a la sección Boxeador; luego ve a tu correo para continuar.
        </p>
        <BoxerFacePortrait faceId={faceId} />
        <div className="flex flex-col gap-2">
          <Link
            to={`/boxeadores/${createdBoxerId}`}
            className="touch-target inline-flex w-full items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
            data-testid="boxer-create-to-profile"
          >
            Ver en Boxeador
          </Link>
          <Link
            to="/correo"
            className="touch-target inline-flex w-full items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
            data-testid="boxer-create-to-mail"
          >
            Ir al correo
          </Link>
        </div>
      </section>
    );
  }

  if (isNew && rosterFull && !freeCreateBlocked.current) {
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
          to="/tienda"
          className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          Ir a la tienda
        </Link>
      </section>
    );
  }

  const spent = fuerza + agilidad + vitalidad - PRIMARY_BASE * 3;
  const remaining = PRIMARY_POOL - spent;
  const heights = heightRange(weightClass, age);
  const reachCm = reachFromHeight(heightCm);
  const weightKg = baseWeight(heightCm, complexion, weightClass);
  const primaryRadar = [
    { key: "fuerza", label: "FUE", value: fuerza },
    { key: "agilidad", label: "AGI", value: agilidad },
    { key: "vitalidad", label: "VIT", value: vitalidad },
  ];
  const selectableStances = createSelectableStances();
  const createStanceId = selectableStances[0] ?? "orthodox";

  function pickClass(next: string) {
    if (isTutorialFirst) return;
    setWeightClass(next);
    const range = heightRange(next, age);
    const h = Math.min(range.maxCm, Math.max(range.minCm, heightCm));
    setHeightCm(h);
  }

  function pickHeight(h: number) {
    if (isTutorialFirst) return;
    setHeightCm(h);
  }

  function clampStat(next: number, others: [number, number]): number {
    const bounded = Math.max(
      PRIMARY_BASE,
      Math.min(PRIMARY_BASE + PRIMARY_POOL, Math.round(next)),
    );
    const otherSpent = others[0] + others[1] - PRIMARY_BASE * 2;
    const maxForThis = PRIMARY_BASE + Math.max(0, PRIMARY_POOL - otherSpent);
    return Math.min(bounded, maxForThis, PRIMARY_BASE + PRIMARY_POOL);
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
    if (isNew && moves.length !== CREATE_MOVE_COUNT) {
      setError(`Elige exactamente ${CREATE_MOVE_COUNT} movimientos.`);
      return;
    }
    if (isNew && !CREATE_DEFENSES.some((d) => d.id === defense)) {
      setError("Elige 1 movimiento defensivo.");
      return;
    }
    const skillIds = isNew ? [...moves, defense] : moves;
    const payload = {
      name,
      nickname,
      weightClass: isTutorialFirst ? TUTORIAL_FIRST_BOXER.weightClass : weightClass,
      heightCm: isTutorialFirst ? TUTORIAL_FIRST_BOXER.heightCm : heightCm,
      reachCm: reachFromHeight(
        isTutorialFirst ? TUTORIAL_FIRST_BOXER.heightCm : heightCm,
      ),
      complexion,
      faceId,
      style: existing?.style ?? DEFAULT_BOXER_STYLE,
      age: isTutorialFirst ? TUTORIAL_FIRST_BOXER.age : age,
      fuerza,
      agilidad,
      vitalidad,
      learnedGuards: isTutorialFirst
        ? TUTORIAL_LEARNED_GUARDS
        : (existing?.learnedGuards ?? TUTORIAL_LEARNED_GUARDS),
      learnedStances: isNew
        ? [...CREATE_DEFAULT_STANCES]
        : (existing?.learnedStances ?? [...CREATE_DEFAULT_STANCES]),
      skills: skillsFromMoves(skillIds, NOVICE_MOVE_SKILL),
      ...(isTutorialFirst ? { tutorialChosenMoves: moves } : {}),
    };
    if (isNew) {
      const created = addBoxer(payload);
      if (isTutorialFirst || rosterEmpty) {
        setCreatedBoxerId(created.id);
        return;
      }
      navigate("/boxeadores");
    } else if (id) {
      updateBoxer(id, {
        name: name.trim(),
        nickname: nickname.trim(),
        heightCm,
        reachCm,
        faceId,
      });
      navigate("/boxeadores");
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Link to="/boxeadores" className="text-sm text-brand-light underline">
          ← Boxeadores
        </Link>
        <h1 className="mt-2 font-display text-2xl">
          {isTutorialFirst
            ? "Tu primer boxeador"
            : isNew
              ? "Nuevo boxeador"
              : "Editar boxeador"}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {isTutorialFirst
            ? `Novato fijo: ${TUTORIAL_FIRST_BOXER.age} años · ${TUTORIAL_FIRST_BOXER.heightCm} cm · welter. Elegí 2 golpes y 1 defensa.`
            : isNew
              ? `Primarios base ${PRIMARY_BASE}; reparte ${PRIMARY_POOL} puntos extra. Novato: ${CREATE_MOVE_COUNT} golpes + 1 defensa.`
              : "Stats, golpes y guardias evolucionan con el entrenamiento."}
        </p>
      </div>

      <div className="flex flex-col items-center gap-2">
        <BoxerFacePortrait faceId={faceId} />
        {(isNew || existing) && (
          <Button
            type="button"
            variant="secondary"
            className="!min-h-touch"
            onClick={() => setFaceId(randomFaceId(faceId))}
            data-testid="boxer-face-random"
            aria-label="Generar cara aleatoria"
          >
            Generar cara
          </Button>
        )}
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

        {isTutorialFirst ? (
          <div
            className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
            data-testid="tutorial-boxer-fixed"
          >
            <p>
              Categoría: <span className="font-semibold">Welter</span>
            </p>
            <p className="mt-1">
              Edad: <span className="font-semibold">{age} años</span>
            </p>
            <p className="mt-1">
              Altura: <span className="font-semibold">{formatCm(heightCm)}</span>
              {" · "}
              Alcance: <span className="font-semibold">{formatCm(reachCm)}</span>
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Límite welter: {classLimitText(weightClass)}
            </p>
            <p className="mt-1 text-sm" data-testid="body-weight">
              Peso: <span className="font-semibold">{formatKg(weightKg)}</span>
            </p>
          </div>
        ) : (
          <>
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

            <div
              className="flex flex-col gap-3 rounded-md border border-white/10 bg-white/5 p-3"
              data-testid="body-picker"
            >
              <RangeField
                id="boxer-height"
                label="Altura"
                value={heightCm}
                min={heights.minCm}
                max={heights.maxCm}
                display={formatCm(heightCm)}
                onChange={pickHeight}
              />
              <p
                className="-mt-1 text-xs text-[var(--color-muted)]"
                data-testid="height-reach-help"
              >
                La altura fija el alcance ({formatCm(reachCm)}) y el peso base.
              </p>
              <div className="text-sm" data-testid="boxer-reach-readonly">
                <span className="font-semibold">Alcance</span>
                <p className="text-[var(--color-muted)]">{formatCm(reachCm)}</p>
              </div>
              <p className="text-sm" data-testid="body-weight">
                Peso: <span className="font-semibold">{formatKg(weightKg)}</span>
                <span className="text-xs text-[var(--color-muted)]">
                  {" "}
                  (según altura
                  {classLimitKg(weightClass) === null
                    ? ""
                    : `, límite ${classLimitKg(weightClass)} kg`}
                  )
                </span>
              </p>
            </div>

            {isNew ? (
              <div className="text-sm" data-testid="boxer-age-fixed">
                <span className="font-semibold">Edad</span>
                <p className="text-[var(--color-muted)]">
                  {MANUAL_CREATE_AGE} años al crear. Luego avanza con el
                  calendario de carrera.
                </p>
              </div>
            ) : (
              <div className="text-sm" data-testid="boxer-age-readonly">
                <span className="font-semibold">Edad</span>
                <p className="text-[var(--color-muted)]">
                  {existing?.age} años (avanza con el calendario)
                </p>
              </div>
            )}
          </>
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
            <div
              className="flex flex-col gap-3 rounded-md border border-white/10 bg-white/5 p-3"
              data-testid="primary-stats-panel"
            >
              <StatRadar
                stats={primaryRadar}
                max={PRIMARY_MAX}
                testId="create-stat-radar"
              />
              <StatStepper
                label="Fuerza"
                value={fuerza}
                onChange={(n) => setFuerza(clampStat(n, [agilidad, vitalidad]))}
                infoOpen={statInfoOpen === "Fuerza"}
                onToggleInfo={() =>
                  setStatInfoOpen((s) => (s === "Fuerza" ? null : "Fuerza"))
                }
                max={
                  PRIMARY_BASE +
                  (fuerza - PRIMARY_BASE) +
                  Math.max(0, remaining)
                }
              />
              <StatStepper
                label="Agilidad"
                value={agilidad}
                onChange={(n) =>
                  setAgilidad(clampStat(n, [fuerza, vitalidad]))
                }
                infoOpen={statInfoOpen === "Agilidad"}
                onToggleInfo={() =>
                  setStatInfoOpen((s) =>
                    s === "Agilidad" ? null : "Agilidad",
                  )
                }
                max={
                  PRIMARY_BASE +
                  (agilidad - PRIMARY_BASE) +
                  Math.max(0, remaining)
                }
              />
              <StatStepper
                label="Vitalidad"
                value={vitalidad}
                onChange={(n) =>
                  setVitalidad(clampStat(n, [fuerza, agilidad]))
                }
                infoOpen={statInfoOpen === "Vitalidad"}
                onToggleInfo={() =>
                  setStatInfoOpen((s) =>
                    s === "Vitalidad" ? null : "Vitalidad",
                  )
                }
                max={
                  PRIMARY_BASE +
                  (vitalidad - PRIMARY_BASE) +
                  Math.max(0, remaining)
                }
              />
              <p
                className={`text-sm ${remaining < 0 ? "text-brand-light" : "text-[var(--color-muted)]"}`}
                data-testid="attr-points-remaining"
              >
                Puntos restantes: {remaining}
              </p>
            </div>

            <fieldset data-testid="stance-picker">
              <legend className="mb-2 font-semibold">Postura</legend>
              <p className="mb-2 text-xs text-[var(--color-muted)]">
                Empiezas en ortodoxa. La zurda se desbloquea con el talento
                Zurdo.
              </p>
              <div className="flex flex-col gap-2">
                {CREATE_STANCES.map((s) => {
                  const unlocked = selectableStances.includes(s.id);
                  const checked = createStanceId === s.id;
                  return (
                    <label
                      key={s.id}
                      className={`flex min-h-touch items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                        checked
                          ? "border-brand bg-brand/20"
                          : "border-white/15 bg-black/20"
                      } ${unlocked ? "" : "opacity-50"}`}
                      data-testid={`stance-option-${s.id}`}
                      title={
                        unlocked
                          ? undefined
                          : "unlockHint" in s
                            ? s.unlockHint
                            : undefined
                      }
                    >
                      <input
                        type="radio"
                        name="boxer-stance"
                        className="h-5 w-5 accent-brand"
                        checked={checked}
                        disabled={!unlocked}
                        onChange={() => {
                          /* Solo ortodoxa hasta talento zurdo (JUE-124). */
                        }}
                        value={s.id}
                        aria-label={s.label}
                        data-testid={`stance-radio-${s.id}`}
                      />
                      <span className="flex flex-col">
                        <span className="font-semibold">{s.label}</span>
                        {!unlocked && "unlockHint" in s && (
                          <span className="text-xs text-[var(--color-muted)]">
                            {s.unlockHint}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset data-testid="move-picker">
              <legend className="mb-2 font-semibold">
                Movimientos ({moves.length}/{CREATE_MOVE_COUNT})
              </legend>
              <p className="mb-2 text-xs text-[var(--color-muted)]">
                Elige exactamente {CREATE_MOVE_COUNT} de 4 básicos. Empiezan en{" "}
                {NOVICE_MOVE_SKILL}; el resto en 0 hasta entrenarlos.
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

            <fieldset data-testid="defense-picker">
              <legend className="mb-2 font-semibold">
                Defensa ({defense ? 1 : 0}/{CREATE_DEFENSE_COUNT})
              </legend>
              <p className="mb-2 text-xs text-[var(--color-muted)]">
                Elige 1 movimiento defensivo. Empieza en {NOVICE_MOVE_SKILL}.
              </p>
              <div className="flex flex-col gap-2">
                {CREATE_DEFENSES.map((d) => {
                  const checked = defense === d.id;
                  return (
                    <label
                      key={d.id}
                      className={`flex min-h-touch items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                        checked
                          ? "border-brand bg-brand/20"
                          : "border-white/15 bg-black/20"
                      }`}
                    >
                      <input
                        type="radio"
                        name="boxer-defense"
                        className="h-5 w-5 accent-brand"
                        checked={checked}
                        onChange={() => setDefense(d.id)}
                      />
                      <span className="font-semibold">{d.label}</span>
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

        <Button type="submit" className="w-full" data-testid="boxer-create-submit">
          {isNew ? "Crear" : "Guardar"}
        </Button>
      </form>
    </section>
  );
}

function StatStepper({
  label,
  value,
  onChange,
  infoOpen,
  onToggleInfo,
  max,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  infoOpen: boolean;
  onToggleInfo: () => void;
  max: number;
}) {
  const hi = Math.max(
    PRIMARY_BASE,
    Math.min(PRIMARY_MAX, max),
  );
  const canDec = value > PRIMARY_BASE;
  const canInc = value < hi;
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid={`stat-stepper-${label}`}>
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
      </div>
      {infoOpen && (
        <p
          className="rounded-md bg-white/5 px-2 py-1.5 text-xs text-[var(--color-muted)]"
          role="note"
        >
          {STAT_INFO[label]}
        </p>
      )}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          className="touch-target inline-flex min-h-touch min-w-touch items-center justify-center rounded-md border border-white/20 bg-black/30 text-lg font-semibold disabled:opacity-35"
          aria-label={`Bajar ${label}`}
          disabled={!canDec}
          onClick={() => onChange(value - 1)}
          data-testid={`stat-dec-${label}`}
        >
          {"<"}
        </button>
        <span
          className="min-w-[3ch] text-center font-display text-xl tabular-nums"
          aria-label={label}
          data-testid={`stat-value-${label}`}
        >
          {value}
        </span>
        <button
          type="button"
          className="touch-target inline-flex min-h-touch min-w-touch items-center justify-center rounded-md border border-white/20 bg-black/30 text-lg font-semibold disabled:opacity-35"
          aria-label={`Subir ${label}`}
          disabled={!canInc}
          onClick={() => onChange(value + 1)}
          data-testid={`stat-inc-${label}`}
        >
          {">"}
        </button>
      </div>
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
