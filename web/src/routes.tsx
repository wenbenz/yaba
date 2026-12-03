import type { RouteObject } from "react-router";
import PaymentMethods from "./pages/PaymentMethods";
import RewardCards from "./pages/RewardCards";
import { Budget } from "./pages/Budget";
import Expenditure from "./pages/Expenditure";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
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
      { path: "payment-methods", element: <PaymentMethods /> },
      { path: "reward-cards", element: <RewardCards /> },
      { path: "budget", element: <Budget /> },
      { path: "expenditure", element: <Expenditure /> },
      { path: "profile", element: <Profile /> },
    ],
  },
];
