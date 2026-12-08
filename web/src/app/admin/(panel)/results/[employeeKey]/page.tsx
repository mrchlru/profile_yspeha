import React, { Suspense } from "react";

import { AdminShell } from "@/components/admin/AdminShell";
import { EmployeeFolderView } from "@/components/admin/EmployeeFolderView";

export default function AdminEmployeeFolderPage(): React.ReactElement {
  return (
    <AdminShell title="">
      <Suspense fallback={<p className="text-[#8C8C8C]">Загрузка папки…</p>}>
        <EmployeeFolderView />
      </Suspense>
    </AdminShell>
  );
}
