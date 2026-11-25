import { FormEvent, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { BOXER_STYLES, WEIGHT_CLASSES } from "../../data/types";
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
  const navigate = useNavigate();

  const existing = useMemo(
    () => (!isNew && id ? getBoxer(id) : undefined),
    [getBoxer, id, isNew],
  );

  const [name, setName] = useState(existing?.name ?? "");
  const [nickname, setNickname] = useState(existing?.nickname ?? "");
  const [weightClass, setWeightClass] = useState(
    existing?.weightClass ?? WEIGHT_CLASSES[3],
  );
  const [style, setStyle] = useState(existing?.style ?? BOXER_STYLES[0]);
  const [fuerza, setFuerza] = useState(existing?.fuerza ?? PRIMARY_BASE + 10);
  const [agilidad, setAgilidad] = useState(
    existing?.agilidad ?? PRIMARY_BASE + 10,
  );
  const [vitalidad, setVitalidad] = useState(
    existing?.vitalidad ?? PRIMARY_BASE + 10,
  );
  const [error, setError] = useState<string | null>(null);

  if (!isNew && (!existing || existing.isRival)) {
    return <Navigate to="/boxeadores" replace />;
  }

  const spent =
    fuerza + agilidad + vitalidad - PRIMARY_BASE * 3;
  const remaining = PRIMARY_POOL - spent;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("El nombre es obligatorio.");
      return;
    }
    if (remaining < 0) {
      setError(`Te pasaste del pool de ${PRIMARY_POOL} puntos.`);
      return;
    }
    if (isNew) {
      addBoxer({
        name,
        nickname,
        weightClass,
        style,
        fuerza,
        agilidad,
        vitalidad,
      });
    } else if (id) {
      updateBoxer(id, {
        name: name.trim(),
        nickname: nickname.trim(),
        weightClass,
        style,
        fuerza,
        agilidad,
        vitalidad,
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
          Primarios base {PRIMARY_BASE}; reparte {PRIMARY_POOL} puntos extra.
        </p>
      </div>

      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        <AuthField
          id="boxer-name"
          label="Nombre"
          value={name}
          onChange={setName}
        />
        <AuthField
          id="boxer-nick"
          label="Apodo"
          value={nickname}
          onChange={setNickname}
          required={false}
        />

        <label className="flex flex-col gap-1.5 text-sm" htmlFor="boxer-weight">
          <span className="font-semibold">Categoría</span>
          <select
            id="boxer-weight"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={weightClass}
            onChange={(e) => setWeightClass(e.target.value)}
          >
            {WEIGHT_CLASSES.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm" htmlFor="boxer-style">
          <span className="font-semibold">Estilo</span>
          <select
            id="boxer-style"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
          >
            {BOXER_STYLES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <StatSlider label="Fuerza" value={fuerza} onChange={setFuerza} />
        <StatSlider label="Agilidad" value={agilidad} onChange={setAgilidad} />
        <StatSlider
          label="Vitalidad"
          value={vitalidad}
          onChange={setVitalidad}
        />

        <p
          className={`text-sm ${remaining < 0 ? "text-brand-light" : "text-[var(--color-muted)]"}`}
        >
          Puntos restantes: {remaining}
        </p>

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
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="flex justify-between font-semibold">
        {label}
        <span>{value}</span>
      </span>
      <input
        type="range"
        min={PRIMARY_BASE}
        max={PRIMARY_BASE + PRIMARY_POOL}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-h-touch accent-brand"
      />
    </label>
  );
}
