export const PROBE_INTERVAL_MS = 15_000;
const MAINTENANCE_STATUSES = new Set([502, 503, 504]);

type Listener = () => void;

let unavailable = false;
let probeTimer: ReturnType<typeof setTimeout> | undefined;
let probing: Promise<boolean> | null = null;
const listeners = new Set<Listener>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

export const subscribeServerAvailability = (listener: Listener) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const isServerUnavailable = () => unavailable;

interface MaybeAxiosError {
  response?: {
    status?: number;
    headers?: Record<string, unknown>;
    data?: unknown;
  };
}

export const isMaintenanceResponse = (error: unknown): boolean => {
  const response = (error as MaybeAxiosError | undefined)?.response;
  if (!response?.status || !MAINTENANCE_STATUSES.has(response.status)) {
    return false;
  }

  const contentType = response.headers?.['content-type'];
  if (typeof contentType === 'string') return contentType.includes('text/html');

  return typeof response.data === 'string';
};

const scheduleProbe = () => {
  clearTimeout(probeTimer);
  probeTimer = setTimeout(() => {
    void probeServer();
  }, PROBE_INTERVAL_MS);
};

export const markServerAvailable = () => {
  clearTimeout(probeTimer);
  probeTimer = undefined;
  if (!unavailable) return;

  unavailable = false;
  notify();
};

export const markServerUnavailable = () => {
  if (unavailable) return;

  unavailable = true;
  scheduleProbe();
  notify();
};

export const probeServer = (): Promise<boolean> => {
  if (probing) return probing;

  probing = fetch('/health', { cache: 'no-store', credentials: 'same-origin' })
    .then((response) => response.ok)
    .catch(() => false)
    .then((ok) => {
      if (ok) {
        markServerAvailable();
      } else if (unavailable) {
        scheduleProbe();
      }

      return ok;
    })
    .finally(() => {
      probing = null;
    });

  return probing;
};

export const resetServerAvailabilityForTests = () => {
  clearTimeout(probeTimer);
  probeTimer = undefined;
  probing = null;
  unavailable = false;
  listeners.clear();
};
