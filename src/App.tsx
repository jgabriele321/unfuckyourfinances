import { Route, Routes } from "react-router-dom";
import AppShell from "./layouts/AppShell";
import CoachPage from "./pages/CoachPage";
import DashboardPage from "./pages/DashboardPage";
import ImportPage from "./pages/ImportPage";
import RecurringPage from "./pages/RecurringPage";
import TransactionsPage from "./pages/TransactionsPage";

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/recurring" element={<RecurringPage />} />
        <Route path="/coach" element={<CoachPage />} />
      </Routes>
    </AppShell>
  );
}
