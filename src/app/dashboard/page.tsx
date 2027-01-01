import { redirect } from "next/navigation";
import Link from "next/link";
import { Settings } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Masthead } from "@/components/widgets/Masthead";
import { TopUtilityBar } from "@/components/widgets/TopUtilityBar";
import { AnalogClock } from "@/components/AnalogClock";
import { PrayersVerseCard } from "@/components/widgets/PrayersVerseCard";
import { CalendarCard } from "@/components/widgets/CalendarCard";
import { NewsCard } from "@/components/widgets/NewsCard";
import { EisenhowerMatrix } from "@/components/widgets/EisenhowerMatrix";
import { MoversCard } from "@/components/widgets/MoversCard";
import { SuperLigCard } from "@/components/widgets/SuperLigCard";
import { TodaySummaryCard } from "@/components/widgets/TodaySummaryCard";
import { UfcCard } from "@/components/widgets/UfcCard";
import { BodyCard } from "@/components/widgets/BodyCard";
import { SignOutButton } from "@/components/SignOutButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FullscreenToggle } from "@/components/FullscreenToggle";
import { Scratchpad } from "@/components/Scratchpad";
import { Calculator } from "@/components/Calculator";
import { Bookmarks } from "@/components/Bookmarks";
import { RadioButton } from "@/components/RadioButton";
import { ThemeVariantButton } from "@/components/ThemeVariantButton";
import { FocusButton } from "@/components/FocusButton";
import { ClaudeChat } from "@/components/ClaudeChat";
import { DashboardGrid } from "@/components/dashboard/DashboardGrid";
import { DayRibbon } from "@/components/widgets/DayRibbon";
import { ClassicHero } from "@/components/restarea/ClassicHero";
import { RoadHero } from "@/components/restarea/RoadHero";
import { DASHBOARD_BLOCKS } from "@/lib/dashboard-blocks";

export const dynamic = "force-dynamic";

export default async function Page() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const name =
    (user.user_metadata?.full_name as string | undefined)?.split(" ")[0] ??
    (user.user_metadata?.name as string | undefined) ??
    user.email?.split("@")[0];

  const nodes: Record<string, React.ReactNode> = {
    calendar: <CalendarCard />,
    news: <NewsCard />,
    prayer: <PrayersVerseCard />,
    tasks: <EisenhowerMatrix userId={user.id} />,
    body: <BodyCard />,
    watchlist: <MoversCard />,
    superlig: <SuperLigCard />,
    ufc: <UfcCard />,
  };

  return (
    <main className="dash">
      <RoadHero name={name} />
      <div className="dash-body max-w-[1480px] mx-auto px-5 md:px-10 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-4 pb-6 md:pb-8 space-y-5">
      <section className="dash-head relative z-30 grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-6 items-stretch lg:min-h-[220px]">
        <div className="flex flex-col gap-4 min-w-0">
          <TopUtilityBar
            context="dashboard"
            right={
              <>
                <RadioButton />
                <Scratchpad />
                <Bookmarks />
                <Calculator />
                <FocusButton />
                <ClaudeChat />
                <ThemeVariantButton />
                <ThemeToggle />
                <Link href="/dashboard/settings" className="btn-ghost" aria-label="Settings" title="Settings">
                  <Settings className="h-4 w-4" />
                </Link>
                <FullscreenToggle />
                <SignOutButton />
              </>
            }
          />
          <ClassicHero className="flex flex-col justify-center gap-3 flex-1">
            <Masthead name={name} />
            <TodaySummaryCard />
            <DayRibbon />
          </ClassicHero>
        </div>
        <ClassicHero className="flex items-center justify-center lg:justify-end">
          <AnalogClock />
        </ClassicHero>
      </section>

      {/* The inventory and default order live in lib/dashboard-blocks so the
          command palette can name cards too; this map is only what each id
          renders. Once the user rearranges anything, their saved order wins. */}
      <DashboardGrid blocks={DASHBOARD_BLOCKS.map((b) => ({ ...b, node: nodes[b.id] ?? null }))} />
      </div>
    </main>
  );
}
