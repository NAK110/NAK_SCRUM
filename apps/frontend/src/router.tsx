import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { AppShell } from "@/components/AppShell";
import { configQuery, meQuery } from "@/lib/api";
import { AwaitingAcceptancePage } from "@/pages/AwaitingAcceptancePage";
import { BoardPage } from "@/pages/BoardPage";
import { HomePage } from "@/pages/HomePage";
import { MyWorkPage } from "@/pages/MyWorkPage";
import { NotificationsPage } from "@/pages/NotificationsPage";
import { PeoplePage } from "@/pages/PeoplePage";
import { ProjectPage } from "@/pages/ProjectPage";
import { SignInPage } from "@/pages/SignInPage";
import { WorkItemPage } from "@/pages/WorkItemPage";

type RouterContext = { queryClient: QueryClient };

const rootRoute = createRootRouteWithContext<RouterContext>()({
  loader: ({ context }) => context.queryClient.ensureQueryData(configQuery),
  component: function Root() {
    const { data: config } = useQuery(configQuery);
    useEffect(() => {
      if (config) document.title = config.appName;
    }, [config]);
    return (
      <AppShell>
        <Outlet />
      </AppShell>
    );
  },
});

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
    return { person: me.person };
  },
  component: function Home() {
    const { person } = homeRoute.useRouteContext();
    return <HomePage person={person} />;
  },
});

const peopleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/people",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
    if (!me.person.isAdministrator) throw redirect({ to: "/" });
    return { person: me.person };
  },
  component: function People() {
    const { person } = peopleRoute.useRouteContext();
    return <PeoplePage currentPersonId={person.id} />;
  },
});

const projectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projects/$projectId",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
    return { person: me.person };
  },
  component: function Project() {
    const { person } = projectRoute.useRouteContext();
    const { projectId } = projectRoute.useParams();
    return <ProjectPage projectId={Number(projectId)} isAdministrator={person.isAdministrator} />;
  },
});

const boardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projects/$projectId/board",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
  },
  component: function Board() {
    const { projectId } = boardRoute.useParams();
    return <BoardPage projectId={Number(projectId)} />;
  },
});

const myWorkRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/my-work",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
  },
  component: MyWorkPage,
});

const awaitingAcceptanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/awaiting-acceptance",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
  },
  component: AwaitingAcceptancePage,
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/notifications",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
  },
  component: NotificationsPage,
});

const workItemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/work-items/$key",
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (!me) throw redirect({ to: "/sign-in" });
  },
  component: function WorkItem() {
    const { key } = workItemRoute.useParams();
    return <WorkItemPage workItemKey={key} />;
  },
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  validateSearch: z.object({ error: z.string().optional() }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    if (me) throw redirect({ to: "/" });
  },
  component: function SignIn() {
    const { error } = signInRoute.useSearch();
    return <SignInPage error={error} />;
  },
});

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree: rootRoute.addChildren([homeRoute, peopleRoute, projectRoute, boardRoute, myWorkRoute, awaitingAcceptanceRoute, notificationsRoute, workItemRoute, signInRoute]),
    context: { queryClient },
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
