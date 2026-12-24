"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const menuItems = [
  {
    label: "Dashboard",
    href: "/driver",
    icon: "◈",
  },
  {
    label: "My Trips",
    href: "/driver/trips",
    icon: "▣",
  },
  {
    label: "My Profile",
    href: "/driver/profile",
    icon: "♙",
  },
];

export default function DriverSidebar() {
  const pathname = usePathname();

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden min-h-screen w-60 shrink-0 flex-col bg-[#111111] text-white md:flex">
        <div className="border-b border-white/10 px-6 py-7">
          <p className="text-lg font-bold tracking-[0.18em] text-[#e3ae70]">
            TORONTO RIO
          </p>

          <p className="mt-1 text-[10px] tracking-[0.25em] text-gray-400">
            DRIVER PORTAL
          </p>
        </div>

        <nav className="flex-1 space-y-2 p-4">
          <p className="mb-5 px-3 text-[10px] font-bold tracking-[0.2em] text-[#b58a5b]">
            WORKSPACE
          </p>

          {menuItems.map((item) => {
            const active =
              item.href === "/driver"
                ? pathname === "/driver"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm transition ${
                  active
                    ? "bg-[#34291f] font-semibold text-[#e3ae70]"
                    : "text-gray-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="text-lg">{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-5">
          <p className="text-[10px] tracking-wider text-gray-500">
            TORONTO RIO LIMO
          </p>
          <p className="mt-1 text-[10px] text-gray-500">
            Driver Management
          </p>
        </div>
      </aside>

      {/* Mobile Navigation */}
      <nav className="flex items-center gap-2 overflow-x-auto border-b border-white/10 bg-[#111111] px-3 py-3 md:hidden">
        {menuItems.map((item) => {
          const active =
            item.href === "/driver"
              ? pathname === "/driver"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium ${
                active
                  ? "bg-[#34291f] text-[#e3ae70]"
                  : "text-gray-300 hover:bg-white/10"
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}