type WalletRefreshListener = () => Promise<void> | void;

const listeners = new Set<WalletRefreshListener>();

export function subscribeToWalletRefresh(listener: WalletRefreshListener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function requestWalletRefresh() {
  await Promise.allSettled(Array.from(listeners, (listener) => Promise.resolve().then(listener)));
}
