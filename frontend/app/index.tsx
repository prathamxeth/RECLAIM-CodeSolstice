import { useEffect } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { darkColors } from "@/constants/theme";

export const ONBOARDING_COMPLETE_KEY = "reclaim_onboarding_complete";

export default function IndexGate() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(ONBOARDING_COMPLETE_KEY)
      .then((value) => {
        if (!active) return;
        if (value === "true") {
          router.replace("/home");
        } else {
          router.replace("/onboarding");
        }
      })
      .catch(() => {
        if (active) router.replace("/onboarding");
      });
    return () => {
      active = false;
    };
  }, [router]);

  return <View style={{ flex: 1, backgroundColor: darkColors.background }} />;
}
