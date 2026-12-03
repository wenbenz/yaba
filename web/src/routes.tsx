import type { RouteObject } from "react-router";
import Dashboard from "./pages/Dashboard";
import Shell from "./Shell";

export const routes: RouteObject[] = [
  { path: "/login", element: <h1>Sign in</h1> },
  {
    path: "/",
    element: <Shell />,
    children: [{ index: true, element: <Dashboard /> }],
  },
];
