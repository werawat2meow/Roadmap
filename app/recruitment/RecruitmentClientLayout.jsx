"use client";

import PortalLayout from "@/app/components/portal/PortalLayout";
import RecruitmentSidebar from "./components/RecruitmentSidebar";

export default function RecruitmentClientLayout({ children }) {
  return (
    <PortalLayout Sidebar={RecruitmentSidebar}>
      {children}
    </PortalLayout>
  );
}
