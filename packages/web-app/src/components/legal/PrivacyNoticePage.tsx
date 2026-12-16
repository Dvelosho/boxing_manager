import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { AppLogo } from "../common/AppLogo";

const UPDATED = "16 de diciembre de 2026";

/**
 * Aviso mínimo de privacidad para la beta cerrada multijugador.
 * Ruta pública: /aviso-privacidad
 */
export function PrivacyNoticePage() {
  const { user } = useAuth();

  return (
    <div
      className="auth-screen mx-auto flex min-h-dvh max-w-lg flex-col px-4 py-8"
      data-testid="privacy-notice-page"
    >
      <div className="mb-6">
        <AppLogo variant="stacked" className="h-20 w-auto" />
        <h1 className="mt-4 font-display text-2xl">Aviso de privacidad</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Beta cerrada de Boxing Manager · Actualizado el {UPDATED}
        </p>
      </div>

      <article className="flex flex-col gap-5 text-sm leading-relaxed text-white/90">
        <section>
          <h2 className="font-display text-base text-white">1. Quién opera esto</h2>
          <p className="mt-1.5 text-[var(--color-muted)]">
            Este aviso describe cómo tratamos datos personales en la beta cerrada
            del juego web Boxing Manager (proyecto Firebase{" "}
            <span className="text-white/80">boxingmanager-9334e</span>). El
            operador es quien te invitó a la beta. No es un servicio público ni
            comercial.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base text-white">2. Qué datos usamos</h2>
          <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-[var(--color-muted)]">
            <li>
              <span className="text-white/85">Cuenta (Firebase Auth):</span>{" "}
              correo, contraseña (solo Auth; no la guardamos en claro) o datos
              básicos de Google (correo y nombre mostrado) si entras con Google.
            </li>
            <li>
              <span className="text-white/85">Perfil de manager:</span> nombre
              mostrado y fechas de creación / último acceso.
            </li>
            <li>
              <span className="text-white/85">Partida en la nube (Firestore):</span>{" "}
              el progreso del gimnasio (roster, economía, correo del juego, etc.)
              asociado a tu usuario, para sincronizar entre dispositivos.
            </li>
            <li>
              <span className="text-white/85">Perfil social del gym:</span> nombre,
              marca/logo y datos cosméticos visibles a otros jugadores
              autenticados.
            </li>
            <li>
              <span className="text-white/85">Multijugador:</span> likes diarios,
              inscripción y resultados de la velada diaria, premios reclamables
              y metadatos de servidor necesarios para el fair play.
            </li>
            <li>
              <span className="text-white/85">Moderación:</span> si reportas un
              gym, el reporte (quién, qué gym, día) queda en cola interna para
              revisión. No es público.
            </li>
            <li>
              <span className="text-white/85">En tu dispositivo:</span>{" "}
              preferencias locales (p. ej. música/sonidos) y, si exportas, una
              copia JSON que solo tú controlas.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-base text-white">3. Para qué</h2>
          <p className="mt-1.5 text-[var(--color-muted)]">
            Autenticarte, guardar y sincronizar tu partida, operar el hub social
            y la velada diaria, moderar nombres/reportes y mantener el juego
            estable durante la beta. No vendemos datos. En esta fase no usamos
            analítica de producto (GA4 / similares).
          </p>
        </section>

        <section>
          <h2 className="font-display text-base text-white">4. Dónde se alojan</h2>
          <p className="mt-1.5 text-[var(--color-muted)]">
            Infraestructura de Google Firebase / Google Cloud: Authentication,
            Cloud Firestore, Cloud Functions y Hosting. El procesamiento sigue
            las políticas de Google para esos servicios.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base text-white">5. Conservación</h2>
          <p className="mt-1.5 text-[var(--color-muted)]">
            Mientras tengas cuenta y dure la beta, o hasta que pidas el borrado.
            Al cerrar la beta o tu cuenta, podemos eliminar partidas, perfiles y
            reportes asociados.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base text-white">6. Tus opciones</h2>
          <p className="mt-1.5 text-[var(--color-muted)]">
            Puedes exportar tu partida desde Configuración. Para ver, corregir o
            borrar tu cuenta y datos en la nube, escribe a quien te invitó a la
            beta (el operador). Responderemos en un plazo razonable dentro del
            círculo de la beta.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base text-white">7. Cambios</h2>
          <p className="mt-1.5 text-[var(--color-muted)]">
            Si el tratamiento cambia de forma relevante (p. ej. analítica o
            beta más abierta), actualizaremos este aviso y la fecha arriba.
          </p>
        </section>
      </article>

      <p className="mt-8 text-center text-sm text-[var(--color-muted)]">
        {user ? (
          <Link
            className="text-brand-light underline"
            to="/configuracion"
            data-testid="privacy-to-settings"
          >
            Volver a Configuración
          </Link>
        ) : (
          <Link
            className="text-brand-light underline"
            to="/login"
            data-testid="privacy-back-login"
          >
            Volver al inicio de sesión
          </Link>
        )}
      </p>
    </div>
  );
}
