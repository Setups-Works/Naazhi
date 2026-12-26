import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Icon as FA } from "@/components/ui/Icon";
import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { redirect } from "next/navigation";
import { accountInfo, currentUser, isAdmin, serverConfigured, userDb } from "../../server/session";
import { CATEGORIES } from "../../lib/notes";
import { cleanPrefs } from "../../lib/prefs";
import AppNav from "../../components/app/AppNav";
import { SettingsDataProvider } from "../../components/app/SettingsData";
import QueryProvider from "../../components/providers/QueryProvider";
import AnnouncementBanner from "../../components/app/AnnouncementBanner";
import ImpersonationBanner from "../../components/app/ImpersonationBanner";
import AnalyticsProvider from "../../components/app/AnalyticsProvider";
import AcquisitionSync from "../../components/app/AcquisitionSync";
import ChatWidget from "../../components/app/ChatWidget";
import CountryGate from "../../features/billing/CountryGate";
import DesktopBridge from "../../components/app/DesktopBridge";
import Reminders from "../../features/notifications/Reminders";
import { cleanOnboarding, shouldShowOnboarding } from "../../lib/onboarding";

export const metadata: Metadata = { title: "Dashboard — Naazhi", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  if (!serverConfigured())
    return (
      <main className="section">
        <div className="container" style={{ maxWidth: 640 }}>
          <div className="panel" data-tone="amber">
            <p className="au-note">
              <FA icon={faTriangleExclamation} />{" "}
              <span>
                We can’t reach the server right now. Please try again in a moment.
              </span>
            </p>
          </div>
        </div>
      </main>
    );
  const user = await currentUser();
  if (!user) redirect("/login?next=/dashboard&stale=1");
  const name = user.name || user.email.split("@")[0];
  const db = userDb(user.id);
  // Settings, onboarding progress and announcements are read with the user's own permissions. A failure must never break the app.
  const [profile, ann, info] = await Promise.all([
    db.from("profiles").select("preferences,onboarding,phone,country,address_line1,address_line2,city,region,postal_code").maybeSingle(),
    db.from("announcements").select("id,message,tone").eq("active", true).in("placement", ["app", "both"]).order("created_at", { ascending: false }).limit(3),
    accountInfo(user.id),
  ]);
  const announcements = (ann.data ?? []) as { id: string; message: string; tone: string }[];
  const prefs = cleanPrefs(profile.data?.preferences, CATEGORIES);
  // New accounts, and ones that never finished (and did not choose "Finish later" recently), are taken to the setup first.
  if (shouldShowOnboarding(cleanOnboarding(profile.data?.onboarding))) redirect("/onboarding");
  const account = {
    name: user.name,
    email: user.email,
    username: user.username ?? null,
    displayUsername: user.displayUsername ?? null,
    hasPassword: info.providers.includes("email"),
    providers: info.providers,
    createdAt: user.createdAt,
    avatarUrl: user.image,
    lastSignIn: info.lastSignIn,
    phone: typeof profile.data?.phone === "string" ? profile.data.phone : "",
    country: typeof profile.data?.country === "string" ? profile.data.country : "",
    address: {
      line1: typeof profile.data?.address_line1 === "string" ? profile.data.address_line1 : "",
      line2: typeof profile.data?.address_line2 === "string" ? profile.data.address_line2 : "",
      city: typeof profile.data?.city === "string" ? profile.data.city : "",
      region: typeof profile.data?.region === "string" ? profile.data.region : "",
      postalCode: typeof profile.data?.postal_code === "string" ? profile.data.postal_code : "",
    },
  };
  return (
    <QueryProvider>
      <SettingsDataProvider value={{ account, prefs }}>
      {/* data-clarity-mask: Microsoft Clarity records clicks and scrolling here but never the text people write (see lib/analytics/clarity.ts). */}
      <div className="ap" data-clarity-mask="True">
        <AppNav
          name={name}
          email={user.email}
          admin={isAdmin(user)}
          prefs={prefs}
          account={account}
        />
        {!account.country && <CountryGate />}
        <AnalyticsProvider userId={user.id} />
        <AcquisitionSync userId={user.id} />
        <DesktopBridge />
        <ImpersonationBanner />
        <AnnouncementBanner items={announcements} />
        <div className="ap-body">{children}</div>
        <Reminders enabled={prefs.webBrief} settings={prefs.reminders} />
        <ChatWidget />
      </div>
      </SettingsDataProvider>
    </QueryProvider>
  );
}
