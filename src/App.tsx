import { BrowserRouter } from "react-router-dom";
import AppRoutes from "./Routes";
import { RegistrationDraftProvider } from "./services/registrationDraft";
import SessionGuard from "./components/SessionGuard";
import TermsUpdateGate from "./components/terms/TermsUpdateGate";

export default function App() {
  return (
    <BrowserRouter>
      <RegistrationDraftProvider>
        <AppRoutes />
        <TermsUpdateGate />
        <SessionGuard />
      </RegistrationDraftProvider>
    </BrowserRouter>
  );
}
