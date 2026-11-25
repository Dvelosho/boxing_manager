/** Map Firebase Auth error codes to Spanish UI copy. */
export function authErrorMessage(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: string }).code)
      : "";

  switch (code) {
    case "auth/email-already-in-use":
      return "Ese correo ya está registrado.";
    case "auth/invalid-email":
      return "Correo no válido.";
    case "auth/weak-password":
      return "La contraseña debe tener al menos 6 caracteres.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Correo o contraseña incorrectos.";
    case "auth/popup-closed-by-user":
      return "Inicio con Google cancelado.";
    case "auth/network-request-failed":
      return "Sin conexión. Revisa tu red e inténtalo de nuevo.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Espera un momento.";
    case "auth/operation-not-allowed":
      return "Este método de acceso no está habilitado en Firebase.";
    default:
      if (err instanceof Error && err.message) return err.message;
      return "No se pudo completar la autenticación.";
  }
}
