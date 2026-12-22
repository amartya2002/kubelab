/**
 * Development-only quick sign-in accounts. Shown only when Vite runs in dev mode
 * (import.meta.env.DEV), so they never appear in the production build.
 * Add more entries here when roles exist (e.g. a read-only learner).
 */
export interface DevAccount { label: string; role: string; name: string; email: string; password: string }

// The password comes from VITE_DEV_ADMIN_PASSWORD (written by deploy/dev.sh). No password, no quick sign-in.
const devAdminPassword: string = import.meta.env.VITE_DEV_ADMIN_PASSWORD ?? "";

export const DEV_ACCOUNTS: DevAccount[] = devAdminPassword
  ? [{ label: "Admin", role: "owner", name: "Admin", email: "admin@kubelab.local", password: devAdminPassword }]
  : [];

export const devAccountsEnabled = import.meta.env.DEV;
