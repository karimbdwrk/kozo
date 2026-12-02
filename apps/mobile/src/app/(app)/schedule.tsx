import { addDays, mondayOf, utcToLocal, type LocalDate, type MySession } from "@kozo/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Screen } from "@/components/screen";
import { SCHEDULE_TIME_ZONE } from "@/features/schedule/repository";
import { useMyWeek } from "@/features/schedule/use-my-week";
import { t } from "@/lib/i18n";

const today = (): LocalDate => utcToLocal(new Date().toISOString(), SCHEDULE_TIME_ZONE).date;

// Calendar dates (no time zone): format them as UTC to keep the same day.
const dayTitle = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const shortDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const asDate = (date: LocalDate) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};
const time = (iso: string) => utcToLocal(iso, SCHEDULE_TIME_ZONE).time.replace(":", " h ");

function SessionCard({ session }: { session: MySession }) {
  const cancelled = session.status === "cancelled";
  const place =
    session.modality === "remote"
      ? t("schedule.remote")
      : [session.room_name, session.campus_name].filter(Boolean).join(" · ") || null;
  const visioUrl = session.visio_url;

  return (
    <View
      className={`border-border gap-1 rounded-lg border p-4 ${cancelled ? "opacity-60" : ""}`}
      accessible
      accessibilityLabel={cancelled ? `${t("schedule.cancelled")}. ` : undefined}
    >
      <Text className="text-muted-foreground text-sm">
        {time(session.starts_at)} – {time(session.ends_at)}
        {session.my_role === "trainer" ? ` · ${t("schedule.youTeach")}` : ""}
      </Text>
      <Text
        className={`text-foreground text-base font-semibold ${cancelled ? "line-through" : ""}`}
      >
        {session.module_name ?? session.cohort_name}
      </Text>
      {session.module_name ? (
        <Text className="text-foreground text-sm">{session.cohort_name}</Text>
      ) : null}
      {cancelled ? (
        <Text className="text-destructive text-sm font-medium">{t("schedule.cancelled")}</Text>
      ) : null}
      {place ? <Text className="text-foreground text-sm">{place}</Text> : null}
      {session.modality === "on_site" && session.campus_address ? (
        <Text className="text-muted-foreground text-sm">{session.campus_address}</Text>
      ) : null}
      {session.trainer_name && session.my_role === "learner" ? (
        <Text className="text-muted-foreground text-sm">
          {t("schedule.trainer").replace("{name}", session.trainer_name)}
        </Text>
      ) : null}
      {visioUrl && !cancelled ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(visioUrl)}
          className="mt-2 min-h-12 justify-center"
        >
          <Text className="text-primary text-base font-semibold underline">
            {t("schedule.join")}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function ScheduleScreen() {
  const router = useRouter();
  const [monday, setMonday] = useState<LocalDate>(() => mondayOf(today()));
  const { state, reload } = useMyWeek(monday);
  const isThisWeek = monday === mondayOf(today());

  const weekLabel = t("schedule.week")
    .replace("{start}", shortDay.format(asDate(monday)))
    .replace("{end}", shortDay.format(asDate(addDays(monday, 6))));

  return (
    <Screen title={t("schedule.title")}>
      <View className="flex-row items-center justify-between gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("schedule.previous")}
          onPress={() => setMonday(addDays(monday, -7))}
          className="min-h-12 min-w-12 items-center justify-center"
        >
          <Text className="text-foreground text-2xl">‹</Text>
        </Pressable>
        <Text className="text-foreground text-base font-medium">{weekLabel}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("schedule.next")}
          onPress={() => setMonday(addDays(monday, 7))}
          className="min-h-12 min-w-12 items-center justify-center"
        >
          <Text className="text-foreground text-2xl">›</Text>
        </Pressable>
      </View>
      {isThisWeek ? null : (
        <Button
          label={t("schedule.thisWeek")}
          variant="ghost"
          onPress={() => setMonday(mondayOf(today()))}
        />
      )}

      {state.status === "loading" ? (
        <ActivityIndicator accessibilityLabel={t("common.loading")} />
      ) : state.status === "error" ? (
        <View className="gap-3">
          <Text accessibilityRole="alert" className="text-destructive">
            {t("common.genericError")}
          </Text>
          <Button label={t("common.retry")} variant="ghost" onPress={reload} />
        </View>
      ) : state.days.length === 0 ? (
        <Text className="text-muted-foreground text-base">{t("schedule.empty")}</Text>
      ) : (
        <View className="gap-6">
          {state.days.map((day) => (
            <View key={day.date} className="gap-3">
              <Text accessibilityRole="header" className="text-foreground text-lg font-semibold">
                {dayTitle.format(asDate(day.date))}
                {day.date === today() ? ` · ${t("schedule.today")}` : ""}
              </Text>
              {day.sessions.map((session) => (
                <SessionCard key={session.id} session={session} />
              ))}
            </View>
          ))}
        </View>
      )}

      <Button
        label={t("schedule.back")}
        variant="ghost"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      />
    </Screen>
  );
}
