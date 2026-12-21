"use client";

import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Member = { user_id: string; first_name: string; surname: string; account_email: string };
type Official = { user_id: string; role: string; active: boolean };
type AdminRole = { user_id: string; role: string };

export function ExecutiveRoleManager() {
  const [members, setMembers] = useState<Member[]>([]);
  const [officials, setOfficials] = useState<Official[]>([]);
  const [admins, setAdmins] = useState<AdminRole[]>([]);
  const [superAdminId, setSuperAdminId] = useState("");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const sb = createSupabaseBrowserClient();
      const [memberResult, officialResult, adminResult, superAdminResult] = await Promise.all([
        sb.from("member_profiles").select("user_id,first_name,surname,account_email").eq("profile_status", "active").order("surname").limit(5000),
        sb.from("member_official_roles").select("user_id,role,active"),
        sb.from("admin_roles").select("user_id,role").eq("role", "admin"),
        sb.from("super_admin_roles").select("user_id").maybeSingle(),
      ]);
      const failure = memberResult.error ?? officialResult.error ?? adminResult.error ?? superAdminResult.error;
      if (failure) throw failure;
      setMembers((memberResult.data ?? []) as Member[]);
      setOfficials((officialResult.data ?? []) as Official[]);
      setAdmins((adminResult.data ?? []) as AdminRole[]);
      setSuperAdminId(superAdminResult.data?.user_id ?? "");
    } catch {
      setMessage("Could not load assignments. Confirm the governance migration is applied.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function setExecutive(userId: string, enabled: boolean) {
    setBusy(userId);
    setMessage("");
    try {
      const { error } = await createSupabaseBrowserClient().rpc("assign_member_official_role", {
        target_user: userId,
        target_role: "executive",
        enabled,
      });
      if (error) throw error;
      setMessage("Executive access updated.");
      await load();
    } catch {
      setMessage("Could not update executive access. Super Admin access is required.");
    } finally {
      setBusy("");
    }
  }

  async function setAdmin(userId: string, enabled: boolean) {
    setBusy(userId);
    setMessage("");
    try {
      const { error } = await createSupabaseBrowserClient().rpc("set_member_admin_role", {
        target_user: userId,
        enabled,
      });
      if (error) throw error;
      setMessage("Administrator access updated.");
      await load();
    } catch {
      setMessage("Could not update administrator access. Super Admin access is required.");
    } finally {
      setBusy("");
    }
  }

  const memberName = (userId: string) => {
    const member = members.find((item) => item.user_id === userId);
    return member ? `${member.first_name} ${member.surname} · ${member.account_email}` : userId;
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
        <h2 className="text-lg font-extrabold">Administrator access</h2>
        <p className="mt-1 text-sm text-[#68756e]">Assign or remove operational administrator access. The Super Admin account cannot be removed here.</p>
        <label className="mt-4 block text-sm font-semibold">Active member
          <select value={selected} onChange={(event) => setSelected(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe6df] bg-white p-3">
            <option value="">Select an active member</option>
            {members.map((member) => <option key={member.user_id} value={member.user_id}>{member.first_name} {member.surname} · {member.account_email}</option>)}
          </select>
        </label>
        <button disabled={!selected || busy !== "" || admins.some((item) => item.user_id === selected)} onClick={() => void setAdmin(selected, true)} className="mt-3 rounded-full bg-[#126b4a] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">Assign administrator access</button>
        <div className="mt-5 space-y-2">
          {admins.map((admin) => <div key={admin.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f8f4] p-3 text-sm">
            <span>{memberName(admin.user_id)}{admin.user_id === superAdminId ? " · Super Admin" : ""}</span>
            {admin.user_id !== superAdminId && <button disabled={busy !== ""} onClick={() => void setAdmin(admin.user_id, false)} className="rounded-full border border-[#dfe6df] bg-white px-3 py-1.5">Remove access</button>}
          </div>)}
        </div>
      </section>

      <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
        <h2 className="text-lg font-extrabold">Executive access</h2>
        <p className="mt-1 text-sm text-[#68756e]">Executives can oversee state dues and approve zonal leader applications.</p>
        <div className="mt-5 space-y-2">
          {members.map((member) => {
            const role = officials.find((item) => item.user_id === member.user_id && item.role === "executive");
            return <div key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f8f4] p-3 text-sm">
              <span>{member.first_name} {member.surname} · {member.account_email} · {role?.active ? "Executive" : "Member"}</span>
              <button disabled={busy !== ""} onClick={() => void setExecutive(member.user_id, !role?.active)} className="rounded-full border border-[#dfe6df] bg-white px-3 py-1.5">{role?.active ? "Remove executive access" : "Assign executive access"}</button>
            </div>;
          })}
        </div>
        {members.length === 0 && <p className="mt-3 text-sm text-[#849087]">No active members found.</p>}
        {message && <p role="status" className="mt-4 text-sm text-[#315942]">{message}</p>}
      </section>
    </div>
  );
}
