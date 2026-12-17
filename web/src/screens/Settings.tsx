import { Download, FlaskConical, HardDrive, MonitorSmartphone, Moon, Share, Smartphone, Sun, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { usePlatform } from "../app/platform";
import { useInstall } from "../app/pwa";
import { setPref, useTheme, type ThemePref } from "../app/theme";
import { deleteAll, exportData, importData, leaveSample, update, useStore } from "../store/store";
import { startSample } from "../domain/sample";
import { Badge, Button, Card, Disclaimer, Ic, Segmented, Switch } from "../ui/core";
import { Page } from "../ui/Page";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/Toast";

const SOURCES = [
  ["Open Food Facts", "Protein powder labels and photos", "ODbL"],
  ["Open Prices", "Shelf prices", "ODbL"],
  ["CDC NHANES 2011–2018", "Body-composition model training data (DXA)", "Public domain"],
  ["USDA FoodData Central", "Whole-food nutrients", "Public domain"],
  ["wger", "Exercise library", "CC BY-SA"],
];

export default function Settings() {
  const platform = usePlatform();
  const { pref } = useTheme();
  const settings = useStore("settings");
  const install = useInstall();
  const [confirm, setConfirm] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const download = () => {
    const blob = new Blob([exportData()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `titan-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Your data was exported as a JSON file.");
  };

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      importData(await f.text());
      toast("Your data was imported.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "That file could not be read.", "risk");
    }
  };

  return (
    <Page title="Settings" subtitle="Appearance, the installed app, and your data.">
      <div className="grid">
        <Card title="Appearance" className="span-6">
          <div className="stack">
            <Segmented<ThemePref> label="Theme" block value={pref} onChange={setPref}
              options={[
                { value: "system", label: <span className="row" style={{ "--gap": "6px" } as React.CSSProperties}><Ic icon={MonitorSmartphone} size={16} />System</span> },
                { value: "light", label: <span className="row" style={{ "--gap": "6px" } as React.CSSProperties}><Ic icon={Sun} size={16} />Light</span> },
                { value: "dark", label: <span className="row" style={{ "--gap": "6px" } as React.CSSProperties}><Ic icon={Moon} size={16} />Dark</span> },
              ]} />
            <p className="small muted">System follows your device and switches with it. Light or Dark is remembered here.</p>
          </div>
        </Card>

        <Card title="Install Titan" className="span-6">
          <div className="stack">
            {install.standalone ? (
              <Badge tone="good">Installed: you are using the app</Badge>
            ) : install.canPrompt ? (
              <Button variant="primary" icon={Smartphone} onClick={async () => (await install.install()) && toast("Titan is installed.")}>Install the app</Button>
            ) : install.ios ? (
              <Button variant="primary" icon={Share} onClick={() => setIosHelp(true)}>How to install on iPhone</Button>
            ) : (
              <p className="small muted">Open Titan in Chrome, Edge or Safari on your phone to install it on your home screen.</p>
            )}
            <p className="small muted">The installed app opens full screen, works offline for everything except estimates and the coach, and keeps your data on this device.</p>
          </div>
        </Card>

        <Card title="Your data" className="span-12">
          <div className="stack">
            <p className="row small"><Ic icon={HardDrive} size={16} className="t-good" /> Profile, weight log, meals, workouts and coach chats are stored in this browser only. Titan has no accounts.</p>
            <div className="row wrap">
              <Button icon={Download} onClick={download}>Export my data</Button>
              <Button icon={Upload} onClick={() => file.current?.click()}>Import</Button>
              <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
              <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>Delete all my data</Button>
            </div>
            <div className="row wrap">
              {settings.sample
                ? <Button icon={FlaskConical} onClick={async () => { await leaveSample(); toast("Sample data removed. Your own data is back.", "info"); }}>Leave sample mode</Button>
                : <Button icon={FlaskConical} onClick={async () => { await startSample(); toast("Sample data loaded. Your own data is set aside until you leave sample mode.", "info"); }}>Explore with sample data</Button>}
              <span className="small muted">Ten weeks of example weigh-ins, meals and workouts, to see every chart. Your data is kept safe meanwhile.</span>
            </div>
            <Switch label="Send my numbers with coach questions" hint="Lets the coach tailor answers to your weight, goal and targets. Off by default."
              checked={settings.coachConsent} onChange={(v) => update("settings", { coachConsent: v })} />
          </div>
        </Card>

        <Card title="Sources and licences" className="span-12" pad={false}>
          <table className="kv-table">
            <tbody>
              {SOURCES.map(([name, use, lic]) => (
                <tr key={name}><th scope="row">{name}</th><td>{use}</td><td className="muted">{lic}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
        <div className="span-12"><Disclaimer /></div>
      </div>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete all your data?"
        footer={<>
          <Button onClick={() => setConfirm(false)}>Cancel</Button>
          <Button variant="danger" icon={Trash2} onClick={async () => { await deleteAll(); setConfirm(false); toast("All your Titan data was deleted from this device.", "info"); }}>Delete everything</Button>
        </>}>
        <p>This removes your profile, weight log, meals, workouts and coach chats from this device. It cannot be undone{platform === "mobile" ? "" : ", so export first if you want a copy"}.</p>
      </Sheet>
      <Sheet open={iosHelp} onClose={() => setIosHelp(false)} title="Install on iPhone or iPad">
        <ol className="steps">
          <li>Tap the <strong>Share</strong> button in Safari's toolbar.</li>
          <li>Scroll and tap <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong>. Titan opens full screen from your home screen.</li>
        </ol>
      </Sheet>
    </Page>
  );
}
