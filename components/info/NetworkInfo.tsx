import InfoCard from "@/components/info/InfoCard";
import InfoSection from "@/components/info/InfoSection";
import { NetworkStateType, useNetworkState } from "expo-network";
import { useTranslation } from "react-i18next";

const NetworkInfo = () => {
  const { t } = useTranslation();
  const networkState = useNetworkState();

  const formatNetworkType = (type: NetworkStateType | undefined) => {
    switch (type) {
      case NetworkStateType.NONE:
        return t("info.none");
      case NetworkStateType.WIFI:
        return t("info.wifi");
      case NetworkStateType.CELLULAR:
        return t("info.cellular");
      case NetworkStateType.BLUETOOTH:
        return t("info.bluetooth");
      case NetworkStateType.ETHERNET:
        return t("info.ethernet");
      case NetworkStateType.VPN:
        return t("info.vpn");
      default:
        return t("info.unknown");
    }
  };

  return (
    <InfoSection title={t("info.network-info")} icon="globe-outline">
      <InfoCard
        title={t("info.network-status")}
        info={
          networkState.isConnected === true
            ? t("info.connected")
            : networkState.isConnected === false
              ? t("info.disconnected")
              : t("info.unknown")
        }
      />
      <InfoCard
        title={t("info.network-reachability")}
        info={
          networkState.isInternetReachable === true
            ? t("info.internet-reachable")
            : networkState.isInternetReachable === false
              ? t("info.internet-unreachable")
              : t("info.unknown")
        }
      />
      <InfoCard
        title={t("info.network-type")}
        info={formatNetworkType(networkState.type)}
      />
    </InfoSection>
  );
};

export default NetworkInfo;
