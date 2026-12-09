import { createContext, useContext, useState, type ReactNode } from "react";
import { getStoredUserId, storeUserId } from "../api/http";
import { getUsers } from "../api/users";
import { useApi } from "../hooks/useApi";
import type { Role, User } from "../types";

/** Which demo user is "logged in". The id is also sent to the API by api/http.ts. */
interface CurrentUserValue {
  userId: number | null;
  setUserId: (id: number | null) => void;
  /** Every active user, for the picker. */
  users: User[];
  usersError: string | null;
  /** The picked user, once the list has loaded. */
  user: User | null;
  /** True if the picked user has one of these roles. Hides actions the API would reject anyway. */
  hasRole: (...roles: Role[]) => boolean;
}

const CurrentUserContext = createContext<CurrentUserValue | null>(null);

export const ANY_ROLE: Role[] = ["CLERK", "MANAGER", "ADMIN"];
export const MANAGER_ROLES: Role[] = ["MANAGER", "ADMIN"];

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [userId, setUserIdState] = useState<number | null>(getStoredUserId);
  const { data, error } = useApi(getUsers);
  const users = data ?? [];
  const user = users.find((u) => u.userId === userId) ?? null;

  const setUserId = (id: number | null) => {
    storeUserId(id);
    setUserIdState(id);
  };

  const hasRole = (...roles: Role[]) => !!user && roles.includes(user.role);

  return (
    <CurrentUserContext.Provider value={{ userId, setUserId, users, usersError: error, user, hasRole }}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser() {
  const value = useContext(CurrentUserContext);
  if (!value) throw new Error("useCurrentUser must be used inside <CurrentUserProvider>");
  return value;
}
