import { FlaskConical, LogOut } from "lucide-react";
import { leaveSample, useStore } from "../store/store";
import { Ic } from "./core";
import { toast } from "./Toast";

/** Shown on every app screen while sample data is loaded, so it's never mistaken for real data. */
export function SampleBanner() {
  const sample = useStore("settings").sample;
  if (!sample) return null;
  return (
    <div className="sample-banner chrome" role="status">
      <Ic icon={FlaskConical} size={16} />
      <span>You're exploring <strong>sample data</strong>. Your own data is set aside.</span>
      <button type="button" onClick={async () => { await leaveSample(); toast("Sample data removed. Your own data is back.", "info"); }}>
        <Ic icon={LogOut} size={15} />Leave sample mode
      </button>
    </div>
  );
}
