"use client";
import { createContext, useContext } from "react";
// One /dashboard fetch shared by the sidebar card, the notification bell and the Dashboard page.
export const DashContext = createContext({ data: null, refresh: () => {} });
export const useDash = () => useContext(DashContext);
