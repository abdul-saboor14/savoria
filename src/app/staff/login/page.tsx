import { redirect } from "next/navigation";

export default function StaffLoginPage() {
  redirect("/admin/login?tab=staff");
}