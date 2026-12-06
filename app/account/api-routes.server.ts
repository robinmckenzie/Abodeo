// Every endpoint under /api that the app answers itself, in one ordered
// table: which paths each one claims, and which feature handler answers it.
// Better Auth's own endpoints are not here: the account handler sends
// whatever the table does not claim to Better Auth, if it is an endpoint the
// app uses (isEnabledAuthPath), and answers anything else with a 404.
import {
  handleAppointmentRequest,
  isAppointmentPath,
} from "../calendar/appointment-handler.server";
import {
  handleBinnedProjectRequest,
  isBinnedProjectsPath,
} from "../calendar/binned-project-handler.server";
import {
  handleCalendarRequest,
  isCalendarPath,
  respondCalendarUnavailable,
} from "../calendar/calendar-handler.server";
import {
  collectSeedAppointments,
  restoreSeedAppointments,
} from "../calendar/demo-seed-appointments.server";
import {
  handleImagesRequest,
  isImagesPath,
} from "../projects/image-handler.server";
import {
  handlePeopleRequest,
  isPeoplePath,
} from "../projects/people-handler.server";
import {
  handleProjectsRequest,
  isProjectsPath,
} from "../projects/project-handler.server";

import {
  accountActivityPath,
  accountProfilePath,
  accountSeedCalendarPath,
  accountSeedPath,
  demoActivityAccessPath,
  demoActivityPath,
  demoEventPath,
  siteVisitPath,
} from "./account-api";
import type { AccountRuntime } from "./account-handler.server";
import { handleActivityRequest } from "./account-history.server";
import { handleProfileRequest } from "./account-profile.server";
import { respondWithError } from "../server/json-response.server";
import {
  handleDemoActivityAccessRequest,
  handleDemoActivityRequest,
} from "./demo-activity.server";
import { handleDemoEventRequest } from "./demo-event.server";
import {
  handleSeedCalendarRequest,
  handleSeedRequest,
} from "./seed-handler.server";
import { handleSiteVisitRequest } from "./site-visit.server";

export type ApiRoute = {
  matches(pathname: string): boolean;
  handle(request: Request, runtime: AccountRuntime): Promise<Response>;
  // The answer when sign-in is not configured, where the usual 503 is wrong.
  respondUnconfigured?(request: Request): Response;
};

function isPath(path: string) {
  return (pathname: string) => pathname === path;
}

function readDemoActivityDependencies(runtime: AccountRuntime) {
  return {
    readSessionEmail: runtime.readSessionEmail,
    allowedEmail: runtime.demoActivityEmail,
    store: runtime.demoActivity,
  };
}

// The first match wins. Only images and projects overlap: images live under
// /api/projects, so they come first.
export const apiRoutes: ApiRoute[] = [
  {
    matches: isPath(accountSeedPath),
    handle: (request, runtime) =>
      handleSeedRequest(request, {
        readSessionUserId: runtime.readSessionUserId,
        store: runtime.seed,
        ignoredLabels: runtime.ignoredLabels,
        collectAppointments: (userId, projectIds) =>
          collectSeedAppointments(runtime.seedAppointments, userId, projectIds),
      }),
  },
  {
    matches: isPath(accountSeedCalendarPath),
    handle: (request, runtime) =>
      handleSeedCalendarRequest(request, {
        readSessionUserId: runtime.readSessionUserId,
        store: runtime.seed,
        restoreAppointments: (userId, appointments, timeZone) =>
          restoreSeedAppointments(
            runtime.seedAppointments,
            userId,
            appointments,
            timeZone,
          ),
      }),
  },
  {
    matches: isAppointmentPath,
    handle: (request, runtime) =>
      handleAppointmentRequest(request, {
        ...runtime.calendar,
        readSessionUserId: runtime.readSessionUserId,
      }),
  },
  {
    matches: isBinnedProjectsPath,
    handle: (request, runtime) =>
      handleBinnedProjectRequest(request, {
        ...runtime.calendar,
        readSessionUserId: runtime.readSessionUserId,
      }),
  },
  {
    // Google sends the browser back to the Calendar callback, so it gets a
    // page to return to rather than a 503.
    matches: isCalendarPath,
    handle: (request, runtime) =>
      handleCalendarRequest(request, {
        ...runtime.calendar,
        readSessionUserId: runtime.readSessionUserId,
      }),
    respondUnconfigured: respondCalendarUnavailable,
  },
  {
    matches: isPath(accountProfilePath),
    handle: (request, runtime) =>
      handleProfileRequest(request, {
        readSessionUserId: runtime.readSessionUserId,
        store: runtime.profiles,
      }),
  },
  {
    matches: isImagesPath,
    handle: (request, runtime) =>
      handleImagesRequest(request, {
        readSessionUserId: runtime.readSessionUserId,
        store: runtime.images,
      }),
  },
  {
    matches: isPeoplePath,
    handle: (request, runtime) =>
      handlePeopleRequest(request, {
        readSessionUserId: runtime.readSessionUserId,
        store: runtime.people,
      }),
  },
  {
    // After images, which share its paths.
    matches: isProjectsPath,
    handle: (request, runtime) =>
      handleProjectsRequest(request, {
        readSessionUserId: runtime.readSessionUserId,
        store: runtime.projects,
      }),
  },
  {
    matches: isPath(siteVisitPath),
    handle: (request, runtime) =>
      handleSiteVisitRequest(request, runtime.visits),
  },
  {
    matches: isPath(demoEventPath),
    handle: async (request, runtime) => {
      const { demoEvents, alerts } = runtime.visits;
      if (!demoEvents) return respondWithError(503, "unavailable");
      return handleDemoEventRequest(request, { store: demoEvents, alerts });
    },
  },
  {
    matches: isPath(demoActivityPath),
    handle: (request, runtime) =>
      handleDemoActivityRequest(request, readDemoActivityDependencies(runtime)),
  },
  {
    matches: isPath(demoActivityAccessPath),
    handle: (request, runtime) =>
      handleDemoActivityAccessRequest(
        request,
        readDemoActivityDependencies(runtime),
      ),
  },
  {
    matches: isPath(accountActivityPath),
    handle: (request, runtime) =>
      handleActivityRequest(request, {
        readSessionUserId: runtime.readSessionUserId,
        history: runtime.history,
      }),
  },
];

// The route that answers a path, or undefined if none in the table does.
export function findApiRoute(pathname: string) {
  return apiRoutes.find((route) => route.matches(pathname));
}
