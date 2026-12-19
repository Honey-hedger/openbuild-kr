"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type ConnectContextValue = {
  open: boolean;
  openConnect: () => void;
  closeConnect: () => void;
};

const ConnectContext = createContext<ConnectContextValue | null>(null);

export function ConnectProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openConnect = useCallback(() => setOpen(true), []);
  const closeConnect = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ open, openConnect, closeConnect }), [open, openConnect, closeConnect]);
  return <ConnectContext.Provider value={value}>{children}</ConnectContext.Provider>;
}

export function useConnect() {
  const value = useContext(ConnectContext);
  if (!value) throw new Error("ConnectProvider가 필요합니다.");
  return value;
}
