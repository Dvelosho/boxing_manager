import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { AuthField, AuthForm } from "./AuthForm";

export function RegisterPage() {
  const { user, loading, registerEmail, loginGoogle, error, clearError } =
    useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/gimnasio/nuevo" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    clearError();
    setLocalError(null);

    if (password !== confirmPassword) {
      setLocalError("Las contraseñas no coinciden.");
      return;
    }
    if (password.length < 6) {
      setLocalError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      await registerEmail(email.trim(), password, name);
      navigate("/gimnasio/nuevo", { replace: true });
    } catch {
      /* error in context */
    } finally {
      setSubmitting(false);
    }
  }

  async function onGoogle() {
    clearError();
    setLocalError(null);
    setSubmitting(true);
    try {
      await loginGoogle();
      navigate("/gimnasio/nuevo", { replace: true });
    } catch {
      /* error in context */
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthForm
      title="Crear cuenta"
      subtitle="Email o Google. Luego creas tu primer gimnasio."
      onSubmit={(e) => void onSubmit(e)}
      onGoogle={() => void onGoogle()}
      submitting={submitting}
      error={localError ?? error}
      submitLabel="Registrarme"
      googleLabel="Registrarme con Google"
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link className="text-brand-light underline" to="/login">
            Inicia sesión
          </Link>
          <br />
          Al registrarte aceptas el{" "}
          <Link
            className="text-brand-light underline"
            to="/aviso-privacidad"
            data-testid="privacy-link"
          >
            aviso de privacidad
          </Link>
          .
        </>
      }
    >
      <AuthField
        id="reg-name"
        label="Nombre de manager"
        autoComplete="nickname"
        value={name}
        onChange={setName}
        placeholder="Tu nombre"
      />
      <AuthField
        id="reg-email"
        label="Correo"
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        placeholder="tu@correo.com"
      />
      <AuthField
        id="reg-password"
        label="Contraseña"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        placeholder="Mínimo 6 caracteres"
      />
      <AuthField
        id="reg-confirm-password"
        label="Confirmar contraseña"
        type="password"
        autoComplete="new-password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        placeholder="Repite la contraseña"
      />
    </AuthForm>
  );
}
