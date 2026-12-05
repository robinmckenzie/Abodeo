// @vitest-environment node
import { describe, expect, it } from "vitest";

import { apiRoutes, findApiRoute } from "./api-routes.server";
import { isImagesPath } from "../projects/image-handler.server";
import { isProjectsPath } from "../projects/project-handler.server";

describe("findApiRoute", () => {
  it("sends a project's images to the images route, ahead of projects", () => {
    const imagesRoute = apiRoutes.find(
      (route) => route.matches === isImagesPath,
    );
    const projectsRoute = apiRoutes.find(
      (route) => route.matches === isProjectsPath,
    );

    expect(findApiRoute("/api/projects/p1/images")).toBe(imagesRoute);
    expect(findApiRoute("/api/projects/p1/tasks/t1/images")).toBe(
      imagesRoute,
    );
    expect(findApiRoute("/api/projects/p1")).toBe(projectsRoute);
    expect(findApiRoute("/api/projects")).toBe(projectsRoute);
  });

  it("finds no route for an unknown path or one of Better Auth's", () => {
    expect(findApiRoute("/api/other")).toBeUndefined();
    expect(findApiRoute("/api/account/other")).toBeUndefined();
    expect(findApiRoute("/api/auth/sign-in/social")).toBeUndefined();
    expect(findApiRoute("/api/auth/callback/google")).toBeUndefined();
  });

  it("gives Calendar alone its own answer when sign-in is not configured", () => {
    const withOwnAnswer = apiRoutes.filter(
      (route) => route.respondUnconfigured !== undefined,
    );

    expect(withOwnAnswer).toEqual([findApiRoute("/api/calendar/callback")]);
  });
});
