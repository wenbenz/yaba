import { Navigate, type RouteObject } from "react-router";
import { Budget } from "./pages/Budget";
import Dashboard from "./pages/Dashboard";
import Expenditure from "./pages/Expenditure";
import PaymentMethods from "./pages/PaymentMethods";
import Profile from "./pages/Profile";
import RewardCards from "./pages/RewardCards";
import Shell from "./Shell";
import Auth from "./pages/Auth";
import { privacy, terms } from "./pages/Legal";

export const routes: RouteObject[] = [
  { path: "/login", element: <Auth /> },
  { path: "/register", element: <Auth register /> },
  { path: "/privacy", element: privacy },
  { path: "/terms", element: terms },
  {
    path: "/",
    element: <Shell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "budget", element: <Budget /> },
      { path: "expenditure", element: <Expenditure /> },
      { path: "payment-methods", element: <PaymentMethods /> },
      { path: "profile", element: <Profile /> },
      { path: "reward-cards", element: <RewardCards /> },
      { path: "dashboard", element: <Navigate to="/" replace /> },
      { path: "browse", element: <Navigate to="/reward-cards" replace /> },
    ],
  },
];
