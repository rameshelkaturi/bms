"use client";

import { useMeQuery } from "./api";
import type { Me, Permission } from "./types";

export function can(me: Me | undefined, permission: Permission): boolean {
  return !!me?.permissions.includes(permission);
}

/** Current user for pages inside the authenticated shell (the shell guarantees it is loaded). */
export function useMe(): Me | undefined {
  return useMeQuery().data;
}

export function useCan(permission: Permission): boolean {
  return can(useMe(), permission);
}
