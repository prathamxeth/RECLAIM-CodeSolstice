export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <h1 className="text-xl font-semibold">You are offline</h1>
      <p className="mt-2 max-w-sm text-sm opacity-75">
        RECLAIM cannot reach the network right now. Reconnect to continue.
      </p>
    </main>
  );
}
