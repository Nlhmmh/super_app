import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import CellularInfo from "@/components/info/CellularInfo";
import DeviceInfo from "@/components/info/DeviceInfo";
import { ThemedView } from "@/components/ThemedView";
import { useTranslation } from "react-i18next";

export default function PhoneInfoScreen() {
  const { t } = useTranslation();

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.phone-info.title")} />
      <CustomScrollView>
        <ThemedView style={{ flex: 1, padding: 16, gap: 14 }}>
          <DeviceInfo />
          <CellularInfo />
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
