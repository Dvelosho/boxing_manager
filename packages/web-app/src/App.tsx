import { Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LoginPage } from "./components/auth/LoginPage";
import { GameAudio } from "./components/common/GameAudio";
import { RegisterPage } from "./components/auth/RegisterPage";
import { PrivacyNoticePage } from "./components/legal/PrivacyNoticePage";
import { AppShell } from "./components/layout/AppShell";
import { HomePage } from "./components/home/HomePage";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { RouteFallback } from "./components/common/RouteFallback";
import { lazyWithRetry } from "./lib/lazyWithRetry";
import { EVENTS_PATH } from "./data/navigation";

const CreateGymPage = lazyWithRetry(() =>
  import("./components/gym/CreateGymPage").then((m) => ({
    default: m.CreateGymPage,
  })),
);
const GymLogoPage = lazyWithRetry(() =>
  import("./components/gym/GymLogoPage").then((m) => ({
    default: m.GymLogoPage,
  })),
);
const OnboardingPrepPage = lazyWithRetry(() =>
  import("./components/onboarding/OnboardingPrepPage").then((m) => ({
    default: m.OnboardingPrepPage,
  })),
);
const BoxersPage = lazyWithRetry(() =>
  import("./components/boxers/BoxersPage").then((m) => ({
    default: m.BoxersPage,
  })),
);
const BoxerFormPage = lazyWithRetry(() =>
  import("./components/boxers/BoxerFormPage").then((m) => ({
    default: m.BoxerFormPage,
  })),
);
const BoxerProfilePage = lazyWithRetry(() =>
  import("./components/boxers/BoxerProfilePage").then((m) => ({
    default: m.BoxerProfilePage,
  })),
);
const SponsorsPage = lazyWithRetry(() =>
  import("./components/sponsors/SponsorsPage").then((m) => ({
    default: m.SponsorsPage,
  })),
);
const MailPage = lazyWithRetry(() =>
  import("./components/mail/MailPage").then((m) => ({ default: m.MailPage })),
);
const MailDetailPage = lazyWithRetry(() =>
  import("./components/mail/MailDetailPage").then((m) => ({
    default: m.MailDetailPage,
  })),
);
const GymPage = lazyWithRetry(() =>
  import("./components/gym/GymPage").then((m) => ({ default: m.GymPage })),
);
const ShopPage = lazyWithRetry(() =>
  import("./components/gym/ShopPage").then((m) => ({ default: m.ShopPage })),
);
const OjeadorPage = lazyWithRetry(() =>
  import("./components/scout/OjeadorPage").then((m) => ({
    default: m.OjeadorPage,
  })),
);
const TrainingPage = lazyWithRetry(() =>
  import("./components/training/TrainingPage").then((m) => ({
    default: m.TrainingPage,
  })),
);
const MyEventsPage = lazyWithRetry(() =>
  import("./components/event/MyEventsPage").then((m) => ({
    default: m.MyEventsPage,
  })),
);
const TournamentHubPage = lazyWithRetry(() =>
  import("./components/event/TournamentHubPage").then((m) => ({
    default: m.TournamentHubPage,
  })),
);
const EventHubPage = lazyWithRetry(() =>
  import("./components/event/EventHubPage").then((m) => ({
    default: m.EventHubPage,
  })),
);
const EventLobbyPage = lazyWithRetry(() =>
  import("./components/event/EventLobbyPage").then((m) => ({
    default: m.EventLobbyPage,
  })),
);
const DailyLobbyPage = lazyWithRetry(() =>
  import("./components/event/DailyLobbyPage").then((m) => ({
    default: m.DailyLobbyPage,
  })),
);
const EventPrepPage = lazyWithRetry(() =>
  import("./components/event/EventPrepPage").then((m) => ({
    default: m.EventPrepPage,
  })),
);
const EventWeighInPage = lazyWithRetry(() =>
  import("./components/event/EventWeighInPage").then((m) => ({
    default: m.EventWeighInPage,
  })),
);
const EventFightPage = lazyWithRetry(() =>
  import("./components/event/EventFightPage").then((m) => ({
    default: m.EventFightPage,
  })),
);
const EventResultPage = lazyWithRetry(() =>
  import("./components/event/EventResultPage").then((m) => ({
    default: m.EventResultPage,
  })),
);
const EventReplayPage = lazyWithRetry(() =>
  import("./components/event/EventReplayPage").then((m) => ({
    default: m.EventReplayPage,
  })),
);
const CloudDailyReplayPage = lazyWithRetry(() =>
  import("./components/event/CloudDailyReplayPage").then((m) => ({
    default: m.CloudDailyReplayPage,
  })),
);
const QuickBattleLobbyPage = lazyWithRetry(() =>
  import("./components/quickBattle/QuickBattleLobbyPage").then((m) => ({
    default: m.QuickBattleLobbyPage,
  })),
);
const QuickBattlePrepPage = lazyWithRetry(() =>
  import("./components/quickBattle/QuickBattlePrepPage").then((m) => ({
    default: m.QuickBattlePrepPage,
  })),
);
const QuickBattleFightPage = lazyWithRetry(() =>
  import("./components/quickBattle/QuickBattleFightPage").then((m) => ({
    default: m.QuickBattleFightPage,
  })),
);
const QuickBattleResultPage = lazyWithRetry(() =>
  import("./components/quickBattle/QuickBattleResultPage").then((m) => ({
    default: m.QuickBattleResultPage,
  })),
);
const DailyVeladaPage = lazyWithRetry(() =>
  import("./components/event/DailyVeladaPage").then((m) => ({
    default: m.DailyVeladaPage,
  })),
);
const SettingsPage = lazyWithRetry(() =>
  import("./components/settings/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  })),
);
const SocialHubPage = lazyWithRetry(() =>
  import("./components/social/SocialHubPage").then((m) => ({
    default: m.SocialHubPage,
  })),
);
const SocialCategoryPage = lazyWithRetry(() =>
  import("./components/social/SocialCategoryPage").then((m) => ({
    default: m.SocialCategoryPage,
  })),
);
const SocialCategoryEventsPage = lazyWithRetry(() =>
  import("./components/social/SocialCategoryEventsPage").then((m) => ({
    default: m.SocialCategoryEventsPage,
  })),
);
const SocialGymProfilePage = lazyWithRetry(() =>
  import("./components/social/SocialGymProfilePage").then((m) => ({
    default: m.SocialGymProfilePage,
  })),
);
const PrepUiDemoPage =
  import.meta.env.VITE_DEMO_AUTH === "1"
    ? lazyWithRetry(() =>
        import("./components/dev/PrepUiDemoPage").then((m) => ({
          default: m.PrepUiDemoPage,
        })),
      )
    : null;

function LazyPage({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary scope="route">
      <Suspense fallback={<RouteFallback />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary scope="app">
        <AuthProvider>
          <GameAudio />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/aviso-privacidad" element={<PrivacyNoticePage />} />

            <Route element={<ProtectedRoute requireGym={false} />}>
              <Route
                path="/gimnasio/nuevo"
                element={
                  <LazyPage>
                    <CreateGymPage />
                  </LazyPage>
                }
              />
              {PrepUiDemoPage ? (
                <Route
                  path="/demo/prep-ui"
                  element={
                    <LazyPage>
                      <PrepUiDemoPage />
                    </LazyPage>
                  }
                />
              ) : null}
            </Route>

            <Route element={<ProtectedRoute requireGym />}>
              <Route
                path="/gimnasio/logo"
                element={
                  <LazyPage>
                    <GymLogoPage />
                  </LazyPage>
                }
              />
              <Route element={<AppShell />}>
                <Route
                  path="onboarding/pelea"
                  element={
                    <LazyPage>
                      <OnboardingPrepPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="onboarding/pelea/combate"
                  element={
                    <LazyPage>
                      <EventFightPage eventId="onboarding-demo-fight" />
                    </LazyPage>
                  }
                />
                <Route
                  path="onboarding/pelea/resultado"
                  element={
                    <LazyPage>
                      <EventResultPage eventId="onboarding-demo-fight" />
                    </LazyPage>
                  }
                />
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
                  element={<Navigate to={EVENTS_PATH} replace />}
                />
                <Route
                  path="eventos/mios"
                  element={
                    <LazyPage>
                      <MyEventsPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="torneo/:id"
                  element={
                    <LazyPage>
                      <TournamentHubPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="evento/:id"
                  element={
                    <LazyPage>
                      <EventHubPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="evento/:id/lobby"
                  element={
                    <LazyPage>
                      <EventLobbyPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="velada/:dayKey/:bandKey"
                  element={
                    <LazyPage>
                      <DailyVeladaPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="velada/:dayKey/:bandKey/lobby"
                  element={
                    <LazyPage>
                      <DailyLobbyPage />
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
                  path="batalla-rapida"
                  element={
                    <LazyPage>
                      <QuickBattleLobbyPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="batalla-rapida/:id/prep"
                  element={
                    <LazyPage>
                      <QuickBattlePrepPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="batalla-rapida/:id/pelea"
                  element={
                    <LazyPage>
                      <QuickBattleFightPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="batalla-rapida/:id/resultado"
                  element={
                    <LazyPage>
                      <QuickBattleResultPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="velada/:dayKey/:bandKey/pelea/:fightId"
                  element={
                    <LazyPage>
                      <CloudDailyReplayPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="social"
                  element={
                    <LazyPage>
                      <SocialHubPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="social/gym/:gymId"
                  element={
                    <LazyPage>
                      <SocialGymProfilePage />
                    </LazyPage>
                  }
                />
                <Route
                  path="social/categoria/:weightClass"
                  element={
                    <LazyPage>
                      <SocialCategoryPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="social/categoria/:weightClass/eventos"
                  element={
                    <LazyPage>
                      <SocialCategoryEventsPage />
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
      </ErrorBoundary>
    </BrowserRouter>
  );
}
