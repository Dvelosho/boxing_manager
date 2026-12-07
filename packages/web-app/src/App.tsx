import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LoginPage } from "./components/auth/LoginPage";
import { RegisterPage } from "./components/auth/RegisterPage";
import { AppShell } from "./components/layout/AppShell";
import { HomePage } from "./components/home/HomePage";
import { RouteFallback } from "./components/common/RouteFallback";

const CreateGymPage = lazy(() =>
  import("./components/gym/CreateGymPage").then((m) => ({
    default: m.CreateGymPage,
  })),
);
const BoxersPage = lazy(() =>
  import("./components/boxers/BoxersPage").then((m) => ({
    default: m.BoxersPage,
  })),
);
const BoxerFormPage = lazy(() =>
  import("./components/boxers/BoxerFormPage").then((m) => ({
    default: m.BoxerFormPage,
  })),
);
const BoxerProfilePage = lazy(() =>
  import("./components/boxers/BoxerProfilePage").then((m) => ({
    default: m.BoxerProfilePage,
  })),
);
const SponsorsPage = lazy(() =>
  import("./components/sponsors/SponsorsPage").then((m) => ({
    default: m.SponsorsPage,
  })),
);
const MailPage = lazy(() =>
  import("./components/mail/MailPage").then((m) => ({ default: m.MailPage })),
);
const MailDetailPage = lazy(() =>
  import("./components/mail/MailDetailPage").then((m) => ({
    default: m.MailDetailPage,
  })),
);
const GymPage = lazy(() =>
  import("./components/gym/GymPage").then((m) => ({ default: m.GymPage })),
);
const ShopPage = lazy(() =>
  import("./components/gym/ShopPage").then((m) => ({ default: m.ShopPage })),
);
const OjeadorPage = lazy(() =>
  import("./components/scout/OjeadorPage").then((m) => ({
    default: m.OjeadorPage,
  })),
);
const TrainingPage = lazy(() =>
  import("./components/training/TrainingPage").then((m) => ({
    default: m.TrainingPage,
  })),
);
const NewEventPage = lazy(() =>
  import("./components/event/NewEventPage").then((m) => ({
    default: m.NewEventPage,
  })),
);
const EventPrepPage = lazy(() =>
  import("./components/event/EventPrepPage").then((m) => ({
    default: m.EventPrepPage,
  })),
);
const EventWeighInPage = lazy(() =>
  import("./components/event/EventWeighInPage").then((m) => ({
    default: m.EventWeighInPage,
  })),
);
const EventFightPage = lazy(() =>
  import("./components/event/EventFightPage").then((m) => ({
    default: m.EventFightPage,
  })),
);
const EventResultPage = lazy(() =>
  import("./components/event/EventResultPage").then((m) => ({
    default: m.EventResultPage,
  })),
);
const EventReplayPage = lazy(() =>
  import("./components/event/EventReplayPage").then((m) => ({
    default: m.EventReplayPage,
  })),
);
const SettingsPage = lazy(() =>
  import("./components/settings/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  })),
);

function LazyPage({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute requireGym={false} />}>
            <Route
              path="/gimnasio/nuevo"
              element={
                <LazyPage>
                  <CreateGymPage />
                </LazyPage>
              }
            />
          </Route>

          <Route element={<ProtectedRoute requireGym />}>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route
                path="boxeadores"
                element={
                  <LazyPage>
                    <BoxersPage />
                  </LazyPage>
                }
              />
              <Route
                path="boxeadores/nuevo"
                element={
                  <LazyPage>
                    <BoxerFormPage />
                  </LazyPage>
                }
              />
              <Route
                path="boxeadores/:id"
                element={
                  <LazyPage>
                    <BoxerFormPage />
                  </LazyPage>
                }
              />
              <Route
                path="boxeadores/:id/perfil"
                element={
                  <LazyPage>
                    <BoxerProfilePage />
                  </LazyPage>
                }
              />
              <Route
                path="entrenamiento"
                element={
                  <LazyPage>
                    <TrainingPage />
                  </LazyPage>
                }
              />
              <Route
                path="nutricion"
                element={<Navigate to="/entrenamiento?tab=nutricion" replace />}
              />
              <Route
                path="ojeador"
                element={
                  <LazyPage>
                    <OjeadorPage />
                  </LazyPage>
                }
              />
              <Route
                path="patrocinadores"
                element={
                  <LazyPage>
                    <SponsorsPage />
                  </LazyPage>
                }
              />
              <Route
                path="correo"
                element={
                  <LazyPage>
                    <MailPage />
                  </LazyPage>
                }
              />
              <Route
                path="correo/:id"
                element={
                  <LazyPage>
                    <MailDetailPage />
                  </LazyPage>
                }
              />
              <Route
                path="finanzas"
                element={
                  <LazyPage>
                    <GymPage />
                  </LazyPage>
                }
              />
              <Route path="gym" element={<Navigate to="/finanzas" replace />} />
              <Route
                path="tienda"
                element={
                  <LazyPage>
                    <ShopPage />
                  </LazyPage>
                }
              />
              <Route
                path="evento/nuevo"
                element={
                  <LazyPage>
                    <NewEventPage />
                  </LazyPage>
                }
              />
              <Route
                path="evento/:id/prep"
                element={
                  <LazyPage>
                    <EventPrepPage />
                  </LazyPage>
                }
              />
              <Route
                path="evento/:id/pesaje"
                element={
                  <LazyPage>
                    <EventWeighInPage />
                  </LazyPage>
                }
              />
              <Route
                path="evento/:id/pelea"
                element={
                  <LazyPage>
                    <EventFightPage />
                  </LazyPage>
                }
              />
              <Route
                path="evento/:id/resultado"
                element={
                  <LazyPage>
                    <EventResultPage />
                  </LazyPage>
                }
              />
              <Route
                path="evento/:id/repeticion"
                element={
                  <LazyPage>
                    <EventReplayPage />
                  </LazyPage>
                }
              />
              <Route
                path="configuracion"
                element={
                  <LazyPage>
                    <SettingsPage />
                  </LazyPage>
                }
              />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
