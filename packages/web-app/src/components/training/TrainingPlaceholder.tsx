export function TrainingPlaceholder() {
  return (
    <section className="flex flex-col gap-4" data-testid="training-placeholder">
      <h1 className="font-display text-2xl">Entrenamiento</h1>
      <div className="rounded-md border border-dashed border-white/20 bg-white/5 p-6 text-center">
        <p className="font-display text-xl text-brand-light">Próximamente</p>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          El planificador de entrenamiento llegará en una entrega posterior.
          Mientras tanto puedes crear boxeadores y organizar peleas libres.
        </p>
      </div>
    </section>
  );
}
