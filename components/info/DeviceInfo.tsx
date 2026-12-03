import InfoCard from "@/components/info/InfoCard";
import InfoSection from "@/components/info/InfoSection";
import { formatDisplayMemory } from "@/utils/utils";
import * as Device from "expo-device";
import { useTranslation } from "react-i18next";

const DeviceInfo = () => {
  const { t } = useTranslation();
  const unknown = t("info.unknown");
  return (
    <InfoSection title={t("info.device-info")} icon="phone-portrait-outline">
      <InfoCard title={t("info.brand")} info={Device.brand ?? unknown} />
      <InfoCard
        title={t("info.manufacturer")}
        info={Device.manufacturer ?? unknown}
      />
      <InfoCard
        title={t("info.model-name")}
        info={Device.modelName ?? unknown}
      />
      <InfoCard
        title={t("info.device-type")}
        info={
          Device.deviceType === Device.DeviceType.PHONE
            ? t("info.phone")
            : Device.deviceType === Device.DeviceType.TABLET
              ? t("info.tablet")
              : unknown
        }
      />
      <InfoCard
        title={t("info.device-year")}
        info={Device.deviceYearClass ?? unknown}
      />
      <InfoCard title={t("info.os-name")} info={Device.osName ?? unknown} />
      <InfoCard
        title={t("info.os-version")}
        info={Device.osVersion ?? unknown}
      />
      <InfoCard
        title={t("info.platform-api-level")}
        info={Device.platformApiLevel ?? unknown}
      />
      <InfoCard
        title={t("info.total-memory")}
        info={formatDisplayMemory(Device.totalMemory)}
      />
    </InfoSection>
  );
};

export default DeviceInfo;
