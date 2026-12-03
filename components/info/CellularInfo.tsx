import InfoCard from "@/components/info/InfoCard";
import InfoSection from "@/components/info/InfoSection";
import { askCellularPermission } from "@/utils/permission";
import {
  CellularGeneration,
  getCarrierNameAsync,
  getCellularGenerationAsync,
  getIsoCountryCodeAsync,
  getMobileCountryCodeAsync,
  getMobileNetworkCodeAsync,
} from "expo-cellular";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const CellularInfo = () => {
  const { t } = useTranslation();
  const [carrierName, setCarrierName] = useState<string | null>(null);
  const [cellularGeneration, setCellularGeneration] =
    useState<CellularGeneration | null>(null);
  const [isoCountryCode, setIsoCountryCode] = useState<string | null>(null);
  const [mobileCountryCode, setMobileCountryCode] = useState<string | null>(
    null,
  );
  const [mobileNetworkCode, setMobileNetworkCode] = useState<string | null>(
    null,
  );

  useEffect(() => {
    (async () => {
      askCellularPermission({
        alertTitle: t("info.permission-needed"),
        alertMessage: t("info.cellular-permission"),
      });
      setCarrierName(await getCarrierNameAsync());
      setCellularGeneration(await getCellularGenerationAsync());
      setIsoCountryCode(await getIsoCountryCodeAsync());
      setMobileCountryCode(await getMobileCountryCodeAsync());
      setMobileNetworkCode(await getMobileNetworkCodeAsync());
    })();
  }, [t]);

  const formatCellularGeneration = (gen: CellularGeneration) => {
    switch (gen) {
      case CellularGeneration.CELLULAR_2G:
        return t("info.cellular-2g");
      case CellularGeneration.CELLULAR_3G:
        return t("info.cellular-3g");
      case CellularGeneration.CELLULAR_4G:
        return t("info.cellular-4g");
      case CellularGeneration.CELLULAR_5G:
        return t("info.cellular-5g");
      default:
        return t("info.unknown");
    }
  };

  return (
    <InfoSection title={t("info.cellular-info")} icon="radio-outline">
      <InfoCard
        title={t("info.carrier-name")}
        info={carrierName || t("info.unknown")}
      />
      <InfoCard
        title={t("info.cellular-generation")}
        info={
          cellularGeneration
            ? formatCellularGeneration(cellularGeneration)
            : t("info.unknown")
        }
      />
      <InfoCard
        title={t("info.iso-country-code")}
        info={isoCountryCode || t("info.unknown")}
      />
      <InfoCard
        title={t("info.mobile-country-code")}
        info={mobileCountryCode || t("info.unknown")}
      />
      <InfoCard
        title={t("info.mobile-network-code")}
        info={mobileNetworkCode || t("info.unknown")}
      />
    </InfoSection>
  );
};

export default CellularInfo;
