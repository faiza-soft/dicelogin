"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Check, Loader2 } from "lucide-react";
import { useProfileStore } from "@/store/createNewProfileStore";
import { btn } from "@/components/common/buttons";
import { tr } from "@/i18n/t";

const NewProfilePageFooter = () => {
  const router = useRouter();
  const submitProfile = useProfileStore((state) => state.submitProfile);
  const resetProfile = useProfileStore((state) => state.reset);
  const editing = useProfileStore((state) => state.editingId !== null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    // সাধারণ ভুল আগেই ধরা — সংশ্লিষ্ট section-এ scroll করে
    const s = useProfileStore.getState();
    const problem =
      s.proxyMode === "custom" && (!s.proxyHost.trim() || !s.proxyPort)
        ? { id: "network", msg: tr("Add the proxy host and port, or switch to Direct.") }
        : s.proxyMode === "saved" && !s.savedProxyId
        ? { id: "network", msg: tr("Choose one of your saved proxies, or switch to Direct.") }
        : s.accounts.some((a) => !a.site.trim() && (a.username || a.password))
          ? { id: "accounts", msg: tr("Each account needs a website.") }
          : null;
    if (problem) {
      toast.error(problem.msg);
      document.getElementById(problem.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    setLoading(true);
    try {
      await submitProfile();
      toast.success(editing ? tr("Changes saved") : tr("Profile created"));
      resetProfile();
      router.push("/dashboard/profiles");
    } catch (err) {
      const message = (err as AxiosError<{ message?: string }>).response?.data?.message;
      toast.error(message || (editing ? tr("Could not save the changes") : tr("Could not create the profile")));
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    resetProfile();
    router.push("/dashboard/profiles");
  };

  return (
    <div className="flex items-center justify-end gap-2 border-t border-border bg-card px-6 py-3">
      <button type="button" onClick={handleCancel} className={btn.ghost}>
        {tr("Cancel")}
      </button>
      <button type="button" onClick={handleSubmit} disabled={loading} className={btn.primary}>
        {loading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
        {loading ? (editing ? tr("Saving…") : tr("Creating…")) : editing ? tr("Save changes") : tr("Create profile")}
      </button>
    </div>
  );
};

export default NewProfilePageFooter;
