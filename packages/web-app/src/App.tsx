import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LoginPage } from "./components/auth/LoginPage";
import { RegisterPage } from "./components/auth/RegisterPage";
import { CreateGymPage } from "./components/gym/CreateGymPage";
import { AppShell } from "./components/layout/AppShell";
import { HomePage } from "./components/home/HomePage";
import { BoxersPage } from "./components/boxers/BoxersPage";
import { BoxerFormPage } from "./components/boxers/BoxerFormPage";
import { BoxerProfilePage } from "./components/boxers/BoxerProfilePage";
import { SponsorsPage } from "./components/sponsors/SponsorsPage";
import { MailPage } from "./components/mail/MailPage";
import { MailDetailPage } from "./components/mail/MailDetailPage";
import { GymPage } from "./components/gym/GymPage";
import { ShopPage } from "./components/gym/ShopPage";
import { OjeadorPage } from "./components/scout/OjeadorPage";
import { TrainingPage } from "./components/training/TrainingPage";
import { NewEventPage } from "./components/event/NewEventPage";
import { EventPrepPage } from "./components/event/EventPrepPage";
import { EventWeighInPage } from "./components/event/EventWeighInPage";
import { EventFightPage } from "./components/event/EventFightPage";
import { EventResultPage } from "./components/event/EventResultPage";
import { EventReplayPage } from "./components/event/EventReplayPage";
import { SettingsPage } from "./components/settings/SettingsPage";

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute requireGym={false} />}>
            <Route path="/gimnasio/nuevo" element={<CreateGymPage />} />
          </Route>

          <Route element={<ProtectedRoute requireGym />}>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="boxeadores" element={<BoxersPage />} />
              <Route path="boxeadores/nuevo" element={<BoxerFormPage />} />
              <Route path="boxeadores/:id" element={<BoxerFormPage />} />
              <Route path="boxeadores/:id/perfil" element={<BoxerProfilePage />} />
              <Route path="entrenamiento" element={<TrainingPage />} />
              <Route
                path="nutricion"
                element={<Navigate to="/entrenamiento?tab=nutricion" replace />}
              />
              <Route path="ojeador" element={<OjeadorPage />} />
              <Route path="patrocinadores" element={<SponsorsPage />} />
              <Route path="correo" element={<MailPage />} />
              <Route path="correo/:id" element={<MailDetailPage />} />
              <Route path="finanzas" element={<GymPage />} />
              <Route path="gym" element={<Navigate to="/finanzas" replace />} />
              <Route path="tienda" element={<ShopPage />} />
              <Route path="evento/nuevo" element={<NewEventPage />} />
              <Route path="evento/:id/prep" element={<EventPrepPage />} />
              <Route path="evento/:id/pesaje" element={<EventWeighInPage />} />
              <Route path="evento/:id/pelea" element={<EventFightPage />} />
              <Route
                path="evento/:id/resultado"
                element={<EventResultPage />}
              />
              <Route path="evento/:id/repeticion" element={<EventReplayPage />} />
              <Route path="configuracion" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
