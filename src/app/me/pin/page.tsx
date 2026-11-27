import { requireUser } from "@/lib/session";
import { PinForm } from "./form";

export default async function PinPage() {
  await requireUser(true);
  return <main className="mx-auto max-w-md p-5">
    <h1 className="mb-6 text-2xl font-bold">পিন পরিবর্তন</h1>
    <PinForm />
  </main>;
}
