import { useCurrentUser } from "../../context/CurrentUserContext";
import { Badge } from "../ui/badge";

/** Demo "login": choose which user you are acting as. No password — see docs/PROJECT_PLAN.md. */
export function UserPicker() {
  const { userId, setUserId, users, usersError, user } = useCurrentUser();

  if (usersError) return <span className="text-sm text-red-600">Users unavailable: {usersError}</span>;

  return (
    <div className="flex items-center gap-3">
      {user && <Badge variant={user.role === "CLERK" ? "info" : user.role === "MANAGER" ? "warning" : "success"}>{user.role}</Badge>}
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        Acting as
        <select
          className="h-9 rounded-md border bg-white px-2 text-sm text-foreground shadow-xs"
          value={userId ?? ""}
          onChange={(e) => setUserId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Pick a user…</option>
          {users.map((u) => (
            <option key={u.userId} value={u.userId}>
              {u.fullName} ({u.role})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
