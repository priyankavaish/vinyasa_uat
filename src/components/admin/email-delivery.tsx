"use client";
import { useState } from "react";
import Link from "next/link";
import Pager, { paginate } from "@/components/admin/pager";
import type { EmailStateWithContact } from "@/lib/email-notifications";
export default function EmailDelivery({ states }: { states: EmailStateWithContact[] }) {
 const [page,setPage]=useState(1);
 const pending=states.filter(s=>s.state!=="sent");const {current,pageCount,offset,visible}=paginate(pending,page,5);
 return <section className="mt-6 border border-line bg-white p-4">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">Email notifications</h2><Link href="/admin/settings" className="text-sm text-accent underline">Email settings</Link></div><p className="mt-2 text-sm">{states.filter(s=>s.state==="sent").length} sent · {pending.length} need attention · Admin recipients: configured in Email settings. Payment confirmations also go separately to the customer.</p>
 {pending.length>0 && <div className="mt-3 space-y-3">{visible.map(s=><div key={s.kind+s.entryId} className="min-w-0 border-t border-line pt-3"><p className="text-sm capitalize">{s.kind.endsWith("customer") ? "Customer payment confirmation" : s.kind.startsWith("payment") ? "Admin payment confirmation" : s.kind} · {s.state}</p>{(s.name || s.email) && <p className="break-words text-sm font-medium">{s.name}{s.name && s.email ? " · " : ""}{s.email && <a href={"mailto:" + s.email} className="font-normal text-accent underline">{s.email}</a>}</p>}<p className="break-all text-xs text-foreground-soft">Reference: {s.entryId}</p><p className="text-xs text-foreground-soft">{s.error || "Sending."}</p></div>)}</div>}<Pager label="notifications" total={pending.length} offset={offset} shown={visible.length} current={current} pageCount={pageCount} onPage={setPage} /></section>;
}
