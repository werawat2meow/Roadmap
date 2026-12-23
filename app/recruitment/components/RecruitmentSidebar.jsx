"use client";

import { ArrowLeftOutlined } from "@ant-design/icons";
import Link from "next/link";
import PortalSidebar from "@/app/admin/components/portal/PortalSidebar";
import { selectRecruitmentMenus } from "../lib/selectRecruitmentMenus.mjs";

export default function RecruitmentSidebar(props) {
  return (
    <PortalSidebar
      {...props}
      selectMenus={selectRecruitmentMenus}
      renderFooter={({ collapsed }) => (
        <Link
          href="/admin"
          onClick={() => props.setMobileOpen?.(false)}
          aria-label="Back to Main"
          title="Back to Main"
          className="mx-3 mt-auto mb-3 flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold !text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-sky-300"
        >
          <ArrowLeftOutlined />
          {!collapsed && "Back to Main"}
        </Link>
      )}
    />
  );
}
