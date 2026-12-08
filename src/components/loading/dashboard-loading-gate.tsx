"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { VoxelLogoLoader } from "@/components/loading/voxel-logo-loader";

type LoadingGateContextValue = {
  markReady: () => void;
};

const LoadingGateContext = createContext<LoadingGateContextValue | null>(null);

/**
 * Rendered inside the async server subtree once data fetching completes.
 * Signals the surrounding loading gate that the application content is ready.
 */
export function DashboardReadySignal() {
  const ctx = useContext(LoadingGateContext);

  useEffect(() => {
    ctx?.markReady();
  }, [ctx]);

  return null;
}

type DashboardLoadingGateProps = {
  children: ReactNode;
  label?: string;
};

/**
 * Coordinates the 6-second 3D voxel loading animation with async dashboard readiness:
 * - Keeps the loading screen mounted until BOTH the app is ready AND at least one
 *   complete 6-second animation cycle has finished.
 * - Loops seamlessly if loading takes longer than 6 seconds.
 * - Cross-fades smoothly into the dashboard without flashing black/white or
 *   exposing the dashboard underneath prematurely.
 */
export function DashboardLoadingGate({
  children,
  label = "Loading analyses…",
}: DashboardLoadingGateProps) {
  const [appReady, setAppReady] = useState(false);
  const [cycleComplete, setCycleComplete] = useState(false);
  const [phase, setPhase] = useState<"loading" | "fading" | "done">("loading");
  const cycleRecordedRef = useRef(false);

  const markReady = useCallback(() => {
    setAppReady(true);
  }, []);

  const handleCycleComplete = useCallback(() => {
    if (cycleRecordedRef.current) return;
    cycleRecordedRef.current = true;
    setCycleComplete(true);
  }, []);

  useEffect(() => {
    if (phase === "loading" && appReady && cycleComplete) {
      queueMicrotask(() => setPhase("fading"));
    }
  }, [phase, appReady, cycleComplete]);

  useEffect(() => {
    if (phase !== "fading") return;
    const timer = window.setTimeout(() => {
      setPhase("done");
    }, 500);
    return () => window.clearTimeout(timer);
  }, [phase]);

  return (
    <LoadingGateContext.Provider value={{ markReady }}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* Dashboard subtree stays hidden behind the opaque loader until fade-out starts */}
        <div
          aria-hidden={phase === "loading"}
          className={`flex min-h-0 flex-1 flex-col transition-opacity duration-300 ${
            phase === "loading"
              ? "pointer-events-none select-none opacity-0"
              : "opacity-100"
          }`}
        >
          {children}
        </div>

        {/* Opaque 3D voxel loading overlay */}
        {phase !== "done" && (
          <div
            className={`absolute inset-0 z-30 bg-[#08090d] transition-opacity duration-500 ease-out ${
              phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          >
            <VoxelLogoLoader
              label={label}
              compact
              onCycleComplete={handleCycleComplete}
            />
          </div>
        )}
      </div>
    </LoadingGateContext.Provider>
  );
}
