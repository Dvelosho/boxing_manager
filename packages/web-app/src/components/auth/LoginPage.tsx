import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { AuthField, AuthForm } from "./AuthForm";

export function LoginPage() {
  const { user, loading, loginEmail, loginGoogle, error, clearError } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to={from} replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    clearError();
    setSubmitting(true);
    try {
      await loginEmail(email.trim(), password);
      navigate(from, { replace: true });
    } catch {
      /* error in context */
    } finally {
      setSubmitting(false);
    }
  }

  async function onGoogle() {
    clearError();
    setSubmitting(true);
    try {
      await loginGoogle();
      navigate(from, { replace: true });
    } catch {
      /* error in context */
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthForm
      title="Iniciar sesión"
      subtitle="Gestiona tu gimnasio desde el móvil."
      onSubmit={(e) => void onSubmit(e)}
      onGoogle={() => void onGoogle()}
      submitting={submitting}
      error={error}
      submitLabel="Entrar"
      googleLabel="Continuar con Google"
      footer={
        <>
          ¿No tienes cuenta?{" "}
          <Link className="text-brand-light underline" to="/register">
            Regístrate
          </Link>
          <br />
          <Link
            className="text-brand-light underline"
            to="/aviso-privacidad"
            data-testid="privacy-link"
          >
            Aviso de privacidad
          </Link>
        </>
      }
    >
      <AuthField
        id="login-email"
        label="Correo"
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        placeholder="tu@correo.com"
      />
      <AuthField
        id="login-password"
        label="Contraseña"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
      />
    </AuthForm>
  );
}
