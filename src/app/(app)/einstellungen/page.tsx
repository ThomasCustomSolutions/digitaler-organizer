import { cookies } from "next/headers";
import { requireUser } from "@/lib/session";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { NameForm, PasswordForm } from "./forms";
import { PushSettings } from "./push-settings";

export const metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  const user = await requireUser();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Einstellungen" description={user.email} />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Darstellung" />
          <div className="flex flex-col gap-2 p-4">
            <ThemeSwitcher current={theme} />
            <p className="text-xs text-muted">Gilt für dieses Gerät.</p>
          </div>
        </Card>
        <Card>
          <CardHeader title="Benachrichtigungen" />
          <div className="p-4">
            <PushSettings publicKey={process.env.VAPID_PUBLIC_KEY ?? null} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Profil" />
          <div className="p-4">
            <NameForm name={user.name} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Passwort ändern" />
          <div className="p-4">
            <PasswordForm />
          </div>
        </Card>
      </div>
    </div>
  );
}
