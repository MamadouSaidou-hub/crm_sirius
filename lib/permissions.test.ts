import { describe, expect, it } from "vitest";
import {
  ROLE_ORDER,
  canAccessTechnicalSettings,
  canDeletePayroll,
  canEditRates,
  canManageClients,
  canSetManagerObjectives,
  canSetObjectives,
  canToggleActive,
  canManageTeam,
  canWritePayroll,
  creatableRoles,
  isAdminLevel,
  seesAllPayroll,
} from "@/lib/permissions";
import type { UserRole } from "@/lib/types";

const ROLES: UserRole[] = ["super_admin", "admin", "gestionnaire", "manager", "commercial"];

describe("rate editing", () => {
  it("is reserved to the director and the technician", () => {
    expect(ROLES.filter(canEditRates)).toEqual(["super_admin", "admin"]);
  });
});

describe("payroll", () => {
  it("everyone but the commercial can record contracts, payments and policies", () => {
    expect(ROLES.filter(canWritePayroll)).toEqual(["super_admin", "admin", "gestionnaire", "manager"]);
  });

  it("the gestionnaire records and sees everything but cannot delete", () => {
    expect(canWritePayroll("gestionnaire")).toBe(true);
    expect(seesAllPayroll("gestionnaire")).toBe(true);
    expect(canDeletePayroll("gestionnaire")).toBe(false);
    expect(canEditRates("gestionnaire")).toBe(false);
  });

  it("the manager only sees their team, not all the payroll", () => {
    expect(seesAllPayroll("manager")).toBe(false);
    expect(seesAllPayroll("commercial")).toBe(false);
  });

  it("only the administrative level deletes", () => {
    expect(ROLES.filter(canDeletePayroll)).toEqual(["super_admin", "admin"]);
  });
});

describe("accounts", () => {
  it("only the super admin creates admins", () => {
    expect(creatableRoles("super_admin")).toContain("admin");
    expect(creatableRoles("admin")).not.toContain("admin");
    expect(creatableRoles("admin")).not.toContain("super_admin");
  });

  it("the director creates gestionnaires, managers and commercials", () => {
    expect(creatableRoles("admin")).toEqual(["gestionnaire", "manager", "commercial"]);
  });

  it("a manager only creates commercials; others create nothing", () => {
    expect(creatableRoles("manager")).toEqual(["commercial"]);
    expect(creatableRoles("gestionnaire")).toEqual([]);
    expect(creatableRoles("commercial")).toEqual([]);
  });

  it("the Team page is for admins and managers, not the gestionnaire", () => {
    expect(ROLES.filter(canManageTeam)).toEqual(["super_admin", "admin", "manager"]);
  });
});

describe("activating and deactivating accounts", () => {
  const caller = (role: UserRole) => ({ id: "me", role });
  const target = (role: UserRole, managerId: string | null = null) => ({
    id: "other",
    role,
    managerId,
  });

  it("nobody deactivates their own account", () => {
    expect(canToggleActive({ id: "me", role: "super_admin" }, { id: "me", role: "super_admin", managerId: null })).toBe(false);
  });

  it("the director handles everyone except admins", () => {
    expect(canToggleActive(caller("admin"), target("commercial"))).toBe(true);
    expect(canToggleActive(caller("admin"), target("gestionnaire"))).toBe(true);
    expect(canToggleActive(caller("admin"), target("admin"))).toBe(false);
    expect(canToggleActive(caller("admin"), target("super_admin"))).toBe(false);
  });

  it("the technician handles everyone, admins included", () => {
    expect(canToggleActive(caller("super_admin"), target("admin"))).toBe(true);
    expect(canToggleActive(caller("super_admin"), target("commercial"))).toBe(true);
  });

  it("a manager only handles their own commercials", () => {
    expect(canToggleActive(caller("manager"), target("commercial", "me"))).toBe(true);
    expect(canToggleActive(caller("manager"), target("commercial", "someone-else"))).toBe(false);
    expect(canToggleActive(caller("manager"), target("manager", "me"))).toBe(false);
  });

  it("gestionnaires and commercials handle nobody", () => {
    expect(canToggleActive(caller("gestionnaire"), target("commercial", "me"))).toBe(false);
    expect(canToggleActive(caller("commercial"), target("commercial", "me"))).toBe(false);
  });
});

describe("objectives", () => {
  it("managers and the direction fix a commercial's objective", () => {
    expect(ROLES.filter(canSetObjectives)).toEqual(["super_admin", "admin", "manager"]);
  });

  it("only the direction fixes a manager's own objective", () => {
    expect(ROLES.filter(canSetManagerObjectives)).toEqual(["super_admin", "admin"]);
  });
});

describe("the cabinet clients", () => {
  it("only the gestionnaire and the direction see them", () => {
    expect(ROLES.filter(canManageClients)).toEqual(["super_admin", "admin", "gestionnaire"]);
  });
});

describe("technical settings and ordering", () => {
  it("technical settings belong to the super admin alone", () => {
    expect(ROLES.filter(canAccessTechnicalSettings)).toEqual(["super_admin"]);
  });

  it("administrative level is admin and super admin", () => {
    expect(ROLES.filter(isAdminLevel)).toEqual(["super_admin", "admin"]);
  });

  it("lists most privileged first", () => {
    const sorted = [...ROLES].sort((a, b) => ROLE_ORDER[a] - ROLE_ORDER[b]);
    expect(sorted).toEqual(ROLES);
  });
});
