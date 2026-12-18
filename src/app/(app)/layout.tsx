import { requireMember } from "@/server/auth";
import { TabBar } from "@/components/TabBar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireMember();
  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-28">
      {children}
      <TabBar />
    </div>
  );
}
