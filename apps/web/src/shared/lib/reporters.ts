/**
 * The one place error reporters are plugged in. Pulse ships with none: errors are shown by the error boundary and
 * not sent or printed anywhere. To report them, register a reporter here, for example:
 *
 *   import * as Sentry from "@sentry/react";
 *   registerReporter({
 *     name: "sentry",
 *     captureException: (error, { steps, componentStack }) => Sentry.captureException(error, { extra: { steps, componentStack } }),
 *     setUser: (user) => Sentry.setUser(user && { id: user.userId, email: user.email ?? undefined }),
 *     addStep: (step) => Sentry.addBreadcrumb({ message: step.message, data: step.properties }),
 *   });
 *
 * The same interface fits Grafana Faro, a log pipeline or an endpoint of your own (see `ErrorReporter`).
 */
export function installReporters(): void {
  // Nothing registered yet.
}
