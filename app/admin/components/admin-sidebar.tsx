
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const menuItems = [
  { label: "Dashboard", icon: "◈", href: "/admin" },
  { label: "Bookings", icon: "▣", href: "/admin/bookings" },
  { label: "Dispatch Center", icon: "⇄", href: null },
  { label: "Fleet", icon: "🚘", href: "/admin/fleet" },
  { label: "Drivers", icon: "♙", href: "/admin/drivers" },
  { label: "Customers", icon: "♧", href: null },
  { label: "Pricing", icon: "$", href: null },
  { label: "Payments", icon: "▤", href: null },
  { label: "Reports", icon: "▥", href: null },
  { label: "Settings", icon: "⚙", href: null },
];

export default function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex min-h-screen w-64 shrink-0 flex-col border-r border-white/10 bg-[#111111] text-white">
      <div className="border-b border-white/10 px-6 py-7">
        <Link href="/admin" className="block">
          <h1 className="text-lg font-bold tracking-[0.18em] text-[#e3ae70]">
            TORONTO RIO
          </h1>
          <p className="mt-1 text-[10px] tracking-[0.25em] text-white/50">
            LIMO MANAGEMENT
          </p>
        </Link>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-7">
        <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.25em] text-[#e3ae70]/70">
          Main Menu
        </p>

        {menuItems.map((item) => {
          const isActive =
            item.href !== null &&
            (pathname === item.href ||
              (item.href !== "/admin" &&
                pathname.startsWith(`${item.href}/`)));

          const itemClass = `flex items-center gap-3 rounded-lg px-4 py-3 text-sm transition ${
            isActive
              ? "bg-[#e3ae70]/15 font-semibold text-[#e3ae70]"
              : "text-white/65 hover:bg-white/5 hover:text-white"
          }`;

          return item.href ? (
            <Link key={item.label} href={item.href} className={itemClass}>
              <span className="w-5 text-center">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          ) : (
            <div
              key={item.label}
              className="flex cursor-not-allowed items-center gap-3 rounded-lg px-4 py-3 text-sm text-white/35"
            >
              <span className="w-5 text-center">{item.icon}</span>
              <span>{item.label}</span>
              <span className="ml-auto text-[9px] tracking-wider text-[#e3ae70]/60">
                SOON
              </span>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="w-full rounded-lg border border-white/15 px-4 py-3 text-left text-sm text-white/75 transition hover:border-[#e3ae70] hover:text-[#e3ae70]"
        >
          ↪ Sign Out
        </button>
        <p className="mt-4 text-center text-[9px] tracking-wider text-white/30">
          TORONTO RIO · ADMIN
        </p>
      </div>
    </aside>
  );
}
