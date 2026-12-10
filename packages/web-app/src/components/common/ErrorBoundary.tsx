import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./Button";
import { clearChunkReloadFlag, isChunkLoadError } from "../../lib/chunkLoad";

type Props = {
  children: ReactNode;
  /** Narrower copy when wrapping a single route. */
  scope?: "app" | "route";
  /** Optional extra action (e.g. go home) besides reload. */
  onRetry?: () => void;
};

type State = {
  error: Error | null;
};

/**
 * Catches render and lazy-load errors so the dark body does not become a blank
 * black screen. Shows a Spanish recovery UI with reload / retry.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Chunk reload-once lives in lazyWithRetry; here we only surface recovery UI.
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  private reset = (): void => {
    clearChunkReloadFlag();
    this.setState({ error: null });
    this.props.onRetry?.();
  };

  private reload = (): void => {
    clearChunkReloadFlag();
    window.location.reload();
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    const scope = this.props.scope ?? "app";
    const title =
      scope === "route"
        ? "No se pudo mostrar esta sección"
        : "Algo salió mal";
    const detail = isChunkLoadError(error)
      ? "Falló la carga de una parte de la app (a veces pasa tras una actualización). Recarga la página."
      : "Ocurrió un error inesperado. Puedes reintentar o recargar la página.";

    return (
      <div
        className="mx-auto flex min-h-[50vh] max-w-lg flex-col justify-center gap-4 px-4 py-8"
        role="alert"
        data-testid="error-boundary"
        data-scope={scope}
      >
        <p className="font-display text-2xl tracking-wide text-brand">
          Mochero Boxing Manager
        </p>
        <h1 className="font-display text-xl text-white">{title}</h1>
        <p className="text-sm leading-relaxed text-[var(--color-muted)]">
          {detail}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            onClick={this.reset}
            data-testid="error-boundary-retry"
          >
            Reintentar
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={this.reload}
            data-testid="error-boundary-reload"
          >
            Recargar página
          </Button>
        </div>
      </div>
    );
  }
}
