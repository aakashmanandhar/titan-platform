import { ChevronRight, HardDrive } from "lucide-react";
import { ROUTES } from "../app/routes";
import { useStore } from "../store/store";
import { Card, Ic, ListRow } from "../ui/core";
import { Page } from "../ui/Page";

// Phones only: everything that is not one of the five tabs.
export default function More() {
  const profile = useStore("profile");
  const items = ROUTES.filter((r) => (r.nav === "insight" || r.nav === "system"));
  return (
    <Page title="More" subtitle={profile.setupDone ? `${profile.sex === "female" ? "Female" : "Male"}, ${profile.age} · ${profile.heightCm} cm · ${profile.weightKg} kg` : "Set up your profile on Today to personalise Titan."}>
      <div className="stack">
        <Card pad={false}>
          {items.map((r) => (
            <ListRow key={r.id} to={r.path} icon={r.icon} title={r.title} subtitle={r.hint} trailing={<Ic icon={ChevronRight} size={18} />} />
          ))}
        </Card>
        <p className="row small muted"><Ic icon={HardDrive} size={16} /> Your profile, logs and chats are stored on this device only.</p>
      </div>
    </Page>
  );
}
