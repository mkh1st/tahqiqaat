import { expect, test } from "vitest";
import { normalizePhone, normalizePin } from "../../src/lib/phone";
import { can } from "../../src/lib/authz";

test("normalizes Bangladeshi phone numbers and PINs", () => {
  expect(normalizePhone("০১৭১২-৩৪৫৬৭৮")).toBe("+8801712345678");
  expect(normalizePhone("8801712345678")).toBe("+8801712345678");
  expect(normalizePhone("+8801712345678")).toBe("+8801712345678");
  expect(normalizePhone("01712abc678")).toBeNull();
  expect(normalizePin("০১২৩")).toBe("0123");
  expect(normalizePin("12345")).toBeNull();
});

test("permissions fail closed and prohibit self-approval", () => {
  const member = { id: "u", role: "board_member", isActive: true, mustChangePin: false } as const;
  const approver = { ...member, role: "iftah_approver" } as const;
  const admin = { ...member, role: "super_admin" } as const;
  expect(can(member, "user.manage")).toBe(false);
  expect(can(admin, "user.manage")).toBe(true);
  expect(can({ ...admin, mustChangePin: true }, "user.manage")).toBe(false);
  expect(can({ ...admin, isActive: false }, "pin.change_own")).toBe(false);
  expect(can(approver, "revision.approve", { authorId: "u" })).toBe(false);
  expect(can(approver, "revision.approve", { authorId: "v" })).toBe(true);
  expect(can(approver, "revision.decline", { authorId: "v" })).toBe(false);
  expect(can(admin, "finaldoc.publish", { quorumMet: true, hasObjection: true })).toBe(false);
  expect(can(admin, "finaldoc.publish", { quorumMet: true, hasObjection: false })).toBe(true);
  expect(can(null, "finaldoc.read_published")).toBe(false);
  expect(can(null, "finaldoc.read_published", { status: "published" })).toBe(true);
  expect(can(admin, "unknown")).toBe(false);
});
