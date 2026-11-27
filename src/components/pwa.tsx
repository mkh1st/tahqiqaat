"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

export function Pwa() {
  const pathname = usePathname();
  const [install, setInstall] = useState<InstallPrompt>();
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const capture = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    const installed = () => setInstall(undefined);
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !/^\/t\/[a-f0-9-]{36}$/.test(pathname)) return;
    let cancelled = false;
    void navigator.serviceWorker.ready.then(({ active }) => {
      if (!cancelled) active?.postMessage({ path: pathname });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [pathname]);

  if (!install) return null;
  return <aside className="fixed right-3 z-20 print:hidden" style={{ bottom: "calc(env(safe-area-inset-bottom) + .75rem)" }}>
    <button className="min-h-12 rounded border bg-emerald-strong px-4 font-bold text-white shadow" onClick={() => {
      setInstall(undefined);
      void install.prompt().catch(() => {});
    }}>অ্যাপ ইনস্টল করুন</button>
  </aside>;
}
