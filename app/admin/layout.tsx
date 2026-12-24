import type { ReactNode } from "react";
import AdminSidebar from "./components/admin-sidebar";

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full bg-[#f7f4ef]">
      {/* ADMIN SIDEBAR */}
      <AdminSidebar />

      {/* PAGE CONTENT */}
      <main className="min-w-0 flex-1 overflow-x-hidden">
        {children}
      </main>
    </div>
  );
}