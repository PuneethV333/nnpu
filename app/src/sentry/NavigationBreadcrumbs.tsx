/**
 * Adds a Sentry breadcrumb whenever the expo-router navigation state changes,
 * so Sentry shows the screen the user was on before a crash.
 *
 * Uses `useRootNavigationState()` from expo-router and only emits a breadcrumb
 * when the active route name actually changes (avoids duplicate crumbs on
 * re-renders).
 */

import { useEffect, useRef, ReactNode } from 'react';
import { useRootNavigationState } from 'expo-router';
import * as Sentry from '$/sentry/sentry';

export function NavigationBreadcrumbs(): ReactNode {
  const state = useRootNavigationState();
  const routes = state.routes ?? [];
  // The leaf route is the screen the user is currently looking at.
  const current = routes[routes.length - 1]?.name ?? '(root)';
  const previous = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (previous.current === current) return;
    previous.current = current;
    Sentry.addBreadcrumb({
      category: 'navigation',
      message: current,
      level: 'info',
      data: { screen: current, routeCount: routes.length },
    });
  }, [current, routes.length]);

  return null;
}
