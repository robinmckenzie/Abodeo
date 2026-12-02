import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  // The left-hand column and the account, shared by every screen.
  layout("routes/app-layout.tsx", [
    route("dashboard", "routes/dashboard.tsx"),
    route("people", "routes/people.tsx"),
    route("bin", "routes/bin.tsx"),
    route("demo-activity", "routes/demo-activity.tsx"),
  ]),
  // PROTOTYPE, throwaway: the discovery tutorial.
  route("discover", "routes/discover.tsx"),
  route("demo", "routes/demo.ts"),
  route("api/*", "routes/api.ts"),
] satisfies RouteConfig;
