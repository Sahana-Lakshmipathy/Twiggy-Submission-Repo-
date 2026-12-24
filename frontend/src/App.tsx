import { IconContext } from "@phosphor-icons/react";
import { Navigate, Route, Routes } from "react-router";
import { AuthProvider, useAuth } from "./auth";
import { CartProvider } from "./cart";
import { ErrorScreen } from "./components/ErrorScreen";
import { Shell } from "./components/Shell";
import { GenieProvider } from "./genie";
import { AuthPage } from "./pages/AuthPage";
import { BrowsePage } from "./pages/BrowsePage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { CreditsPage } from "./pages/CreditsPage";
import { GeniePage } from "./pages/GeniePage";
import { GetStartedPage } from "./pages/GetStartedPage";
import { MenuPage } from "./pages/MenuPage";
import { OrderPage } from "./pages/OrderPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ProfilePage } from "./pages/ProfilePage";

export function App() {
  return (
    <ErrorScreen>
      <IconContext value={{ size: 20 }}>
        <AuthProvider>
          <Routes>
            <Route path="/credits" element={<CreditsPage />} />
            <Route path="*" element={<Screens />} />
          </Routes>
        </AuthProvider>
      </IconContext>
    </ErrorScreen>
  );
}

function Screens() {
  const { signedIn, needsProfile } = useAuth();
  if (!signedIn) {
    return (
      <Routes>
        <Route path="/signup" element={<AuthPage key="signup" mode="signup" />} />
        <Route path="*" element={<AuthPage key="login" mode="login" />} />
      </Routes>
    );
  }
  if (needsProfile) return <GetStartedPage />;
  return (
    <CartProvider>
      <GenieProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<BrowsePage />} />
            <Route path="genie" element={<GeniePage />} />
            <Route path="restaurants/:id" element={<MenuPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </GenieProvider>
    </CartProvider>
  );
}
