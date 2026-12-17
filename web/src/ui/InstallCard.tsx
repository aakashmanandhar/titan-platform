import { Share, Smartphone, X } from "lucide-react";
import { useState } from "react";
import { useInstall } from "../app/pwa";
import { update, useStore } from "../store/store";
import { Button, Card, Ic } from "./core";
import { toast } from "./Toast";

/** Phone-only "Install Titan" card on Today. Hidden once installed or dismissed. */
export function InstallCard() {
  const install = useInstall();
  const dismissed = useStore("settings").installDismissed;
  const [iosSteps, setIosSteps] = useState(false);
  if (install.standalone || dismissed || (!install.canPrompt && !install.ios)) return null;
  return (
    <Card className="install-card">
      <div className="install">
        <span className="install-ic" aria-hidden="true"><Ic icon={Smartphone} size={22} /></span>
        <div className="grow">
          <div className="strong">Install Titan</div>
          <p className="small muted">{iosSteps ? <>Tap <Share size={14} aria-label="Share" style={{ verticalAlign: -2 }} /> in Safari, then <strong>Add to Home Screen</strong>.</> : "Opens full screen, works offline, keeps your data on this phone."}</p>
        </div>
        <button type="button" className="m-icon-btn" aria-label="Dismiss install suggestion" onClick={() => update("settings", { installDismissed: true })}><Ic icon={X} size={18} /></button>
      </div>
      {!iosSteps && (
        <Button variant="primary" block onClick={async () => {
          if (install.ios) { setIosSteps(true); return; }
          if (await install.install()) toast("Titan is installed.");
        }}>{install.ios ? "Show me how" : "Install"}</Button>
      )}
    </Card>
  );
}
