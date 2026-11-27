import type { users } from "@/db/schema";

type Actor = Pick<typeof users.$inferSelect, "id" | "role" | "isActive" | "mustChangePin">;
type Resource = {
  authorId?: string;
  status?: string;
  reason?: string;
  decision?: string;
  quorumMet?: boolean;
  hasObjection?: boolean;
};

export function can(user: Actor | null, action: string, resource: Resource = {}) {
  if (action === "finaldoc.read_published") return resource.status === "published";
  if (!user?.isActive) return false;
  if (action === "pin.change_own") return true;
  if (user.mustChangePin) return false;

  const admin = user.role === "super_admin";
  const approver = user.role === "iftah_approver";
  if (!admin && !approver && user.role !== "board_member") return false;
  const own = resource.authorId === user.id;
  const reviewable = Boolean(resource.authorId) && !own && (admin || approver);

  switch (action) {
    case "topic.read":
    case "topic.create":
    case "post.create":
    case "remark.create":
      return true;
    case "topic.edit":
      return admin || (own && resource.status === "active");
    case "post.edit (new revision)":
      return own;
    case "revision.approve":
      return reviewable;
    case "revision.decline":
    case "revision.revoke":
      return reviewable && Boolean(resource.reason?.trim());
    case "finaldoc.signoff":
      return approver && (resource.decision === "approve" ||
        (resource.decision === "object" && Boolean(resource.reason?.trim())));
    case "finaldoc.publish":
      return admin && resource.quorumMet === true && resource.hasObjection === false;
    case "user.manage":
    case "finaldoc.generate_ai":
    case "finaldoc.edit":
    case "finaldoc.submit":
      return admin;
    default:
      return false;
  }
}
