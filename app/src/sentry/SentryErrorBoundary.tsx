/**
 * React error boundary that captures component errors via Sentry and renders a
 * graceful fallback UI instead of crashing the whole app.
 *
 * Place this around navigation content (e.g. the `Slot` in the root layout) so
 * that a throw in any screen is caught, reported to Sentry, and replaced with a
 * fallback rather than unmounting the entire React tree.
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Text, View } from 'react-native';
import * as Sentry from '$/sentry/sentry';

interface Props {
  children: ReactNode;
  /** Custom fallback rendered when an error is caught. */
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class SentryErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Report to Sentry; the SDK's `beforeSend` (configured in initSentry)
    // strips PII such as passwords, tokens and authIds before the event leaves
    // the device.
    Sentry.captureException(error, {
      contexts: {
        react: {
          componentStack: errorInfo.componentStack ?? '',
        },
      },
    });
  }

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <View className="flex-1 items-center justify-center p-4">
          <Text className="text-center text-red-600 font-semibold">
            Something went wrong
          </Text>
          <Text className="text-center text-gray-600 mt-2">
            This screen encountered an error. It has been reported and the rest
            of the app should keep working.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}
