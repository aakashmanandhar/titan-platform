import { Suspense, useEffect } from "react";
import { usePlatform } from "./app/platform";
import { navigate, useLocation } from "./app/router";
import { resolve, ROUTES } from "./app/routes";
import { MobileShell } from "./shells/MobileShell";
import { WebShell } from "./shells/WebShell";
import { EmptyArt } from "./ui/art";
import { Button, EmptyState, Skeleton } from "./ui/core";
import { Page } from "./ui/Page";
import { Toaster } from "./ui/Toast";
import { get } from "./store/store";

function Loading() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading">
      <div className="stack">
        <Skeleton h={28} w="40%" />
        <Skeleton h={180} r={16} />
        <Skeleton h={120} r={16} />
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <Page title="Not found">
      <EmptyState art={<EmptyArt kind="search" />} title="This page doesn't exist" action={<Button variant="primary" onClick={() => navigate("/")}>Go to Today</Button>}>
        The link may be old or mistyped.
      </EmptyState>
    </Page>
  );
}

export default function App() {
  const platform = usePlatform();
  const { path } = useLocation();
  const found = resolve(path);
  const route = found?.route ?? ROUTES[0];

  // components outside the shell (sheets, toasts) read the platform from <html data-platform>
  useEffect(() => {
    document.documentElement.dataset.platform = platform;
  }, [platform]);

  // first visit with no profile: show the home page once, then the app opens straight to Today
  useEffect(() => {
    const s = get("settings");
    if (path === "/" && !s.welcomed && !get("profile").setupDone) navigate("/welcome", { replace: true });
  }, [path]);

  // the More screen only exists on phones; wider screens have the sidebar
  useEffect(() => {
    if (found?.route.id === "more" && platform !== "mobile") navigate("/", { replace: true });
  }, [found, platform]);

  const Screen = found?.route.screen;
  const content = (
    <Suspense fallback={<Loading />}>
      {Screen ? <Screen key={path} params={found.params} /> : <NotFound />}
    </Suspense>
  );

  return (
    <>
      {platform === "mobile" ? <MobileShell route={route}>{content}</MobileShell> : <WebShell route={route}>{content}</WebShell>}
      <Toaster />
    </>
  );
}
