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
    case "auth/popup-blocked":
      return "El navegador bloqueó la ventana de Google. Permite popups e inténtalo de nuevo.";
    case "auth/cancelled-popup-request":
      return "Inicio con Google cancelado.";
    case "auth/unauthorized-domain":
      return "Este dominio no está autorizado en Firebase Auth.";
    case "auth/network-request-failed":
      return "Sin conexión. Revisa tu red e inténtalo de nuevo.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Espera un momento.";
    case "auth/operation-not-allowed":
      return "Este método de acceso no está habilitado en Firebase.";
    case "auth/api-key-not-valid":
    case "auth/invalid-api-key":
      return "Configuración de Firebase inválida (API key). Revisa los secretos VITE_FIREBASE_* del deploy.";
    default:
      // Firebase sometimes appends the human message to the code slug.
      if (code.includes("api-key-not-valid") || code.includes("invalid-api-key")) {
        return "Configuración de Firebase inválida (API key). Revisa los secretos VITE_FIREBASE_* del deploy.";
      }
      if (err instanceof Error && err.message) return err.message;
      return "No se pudo completar la autenticación.";
  }
}
