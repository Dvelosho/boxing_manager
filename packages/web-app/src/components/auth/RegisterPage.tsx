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
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/gimnasio/nuevo" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    clearError();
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
      error={error}
      submitLabel="Registrarme"
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link className="text-brand-light underline" to="/login">
            Inicia sesión
          </Link>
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
    </AuthForm>
  );
}
